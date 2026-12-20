import { randomBytes } from 'node:crypto';
import { AppError } from '../shared/errors.js';
import { iso } from '../calendar/models.js';
import { json } from '../services/models.js';
import demoTerms from '../finance/demo-policy.json' with {type:'json'};

export const demoPaymentPolicyOf = row => json(row.terms_snapshot)?.contract?.demoPaymentPolicy;

export function demoPaymentOptions(env) {
  if (env.BOOKING_PAYMENT_MODE !== 'demo') return null;
  if (env.NODE_ENV !== 'test') {
    throw new Error('Demo payments require the isolated UI test server');
  }
  const advancePercent = Number(env.BOOKING_DEMO_ADVANCE_PERCENT ?? demoTerms.advancePercent);
  const paymentMinutes = Number(env.BOOKING_DEMO_PAYMENT_MINUTES ?? demoTerms.paymentMinutes);
  if (!Number.isInteger(advancePercent) || advancePercent < 1 || advancePercent > 100 ||
      !Number.isInteger(paymentMinutes) || paymentMinutes < 1 || paymentMinutes > 1440) {
    throw new Error('Invalid booking demo payment policy');
  }
  return { version: 1, advancePercent, paymentMinutes };
}

export function createBookingPaymentQueries(execute, rows, insert) {
  return {
    // Commands already hold the booking lock. Use current reads even if the
    // transaction took its snapshot before waiting for that lock.
    paymentIntents: (id,lock=true) => rows(`SELECT * FROM booking_payment_intents WHERE booking_id=? ORDER BY id${lock?' FOR UPDATE':''}`, [id]),
    demoTransactions: (bookingId,lock=true) => rows(`SELECT t.* FROM booking_demo_payment_transactions t
      JOIN booking_payment_intents i ON i.id=t.intent_id WHERE i.booking_id=? ORDER BY t.id${lock?' FOR UPDATE':''}`, [bookingId]),
    demoPaymentProgress: bookingIds => rows(`SELECT i.booking_id,i.purpose,SUM(COALESCE(t.applied_vnd,0)) applied_vnd
      FROM booking_payment_intents i LEFT JOIN booking_demo_payment_transactions t ON t.intent_id=i.id
      WHERE i.booking_id IN (${bookingIds.map(()=>'?').join(',')}) GROUP BY i.booking_id,i.purpose`,bookingIds),
    createPaymentIntent: data => insert('booking_payment_intents', data),
    createDemoTransaction: data => insert('booking_demo_payment_transactions', data),
    async shortenPaymentHold(booking, deadline) {
      await execute('UPDATE bookings SET hold_expires_at=? WHERE id=?', [deadline, booking.id]);
      await execute('UPDATE reservation_sets SET expires_at=? WHERE id=?', [deadline, booking.current_reservation_set_id]);
    },
  };
}

const sum = (items, column) => items.reduce((total, row) => total + Number(row[column]), 0);
const paymentOpen = status => status==='PENDING'||status==='CONFIRMED';

export function demoPaymentStage(row,intents,appliedVnd){
  if(row.status==='PENDING')return intents.length?'AWAITING_ADVANCE':'AWAITING_HOST';
  if(['CONFIRMED','COMPLETED'].includes(row.status)){
    return appliedVnd>=Number(row.total_vnd)?'PAID':'AWAITING_BALANCE';
  }
  return 'CLOSED';
}

export async function bookingDemoPayment(tx, row, at, { cancellation = false } = {}) {
  if (!demoPaymentPolicyOf(row)) return null;
  const intents = await tx.paymentIntents(row.id);
  const transfers = await tx.demoTransactions(row.id);
  const totalVnd = Number(row.total_vnd);
  const appliedVnd = sum(transfers, 'applied_vnd');
  const active = row.status === 'PENDING' ? 'BOOKING_ADVANCE' : row.status === 'CONFIRMED' ? 'BOOKING_BALANCE' : null;
  return {
    mode: 'DEMO', totalVnd, appliedVnd, outstandingVnd: paymentOpen(row.status)?totalVnd-appliedVnd:0,
    unappliedVnd: sum(transfers, 'received_vnd') - appliedVnd,
    needsReview: sum(transfers, 'received_vnd') > appliedVnd || (!active && row.status !== 'COMPLETED' && appliedVnd > 0),
    intents: intents.map(intent => {
      const paid = sum(transfers.filter(t => String(t.intent_id) === String(intent.id)), 'applied_vnd');
      const canApply = !cancellation && intent.purpose === active && +at < +intent.expires_at && appliedVnd < totalVnd;
      return { id: String(intent.id), purpose: intent.purpose, referenceCode: intent.reference_code,
        requiredVnd: Number(intent.required_vnd), paidVnd: paid, expiresAt: iso(intent.expires_at), canApply };
    }),
    transactions: transfers.map(t => ({ id: String(t.id), intentId: String(t.intent_id), receivedVnd: Number(t.received_vnd),
      appliedVnd: Number(t.applied_vnd), receivedAt: iso(t.received_at) })),
  };
}

function createIntent(tx, row, purpose, requiredVnd, deadline) {
  return tx.createPaymentIntent({ booking_id: row.id, purpose,
    reference_code: `NEP${randomBytes(12).toString('hex').toUpperCase()}`, required_vnd: requiredVnd, expires_at: deadline });
}

export async function openDemoAdvance(tx, row, at) {
  const policy = demoPaymentPolicyOf(row);
  const advance = (BigInt(row.total_vnd) * BigInt(policy.advancePercent) + 99n) / 100n;
  const deadline = new Date(Math.min(+row.hold_expires_at, +at + policy.paymentMinutes * 60000));
  await createIntent(tx, row, 'BOOKING_ADVANCE', Number(advance), deadline);
  await tx.shortenPaymentHold(row, deadline);
}

export async function applyDemoTransfer(tx, state, intentId, input) {
  const { row, actor, at } = state;
  const cancellation = (await tx.cancellations(row.id)).some(request => request.status === 'OPEN');
  const payment = await bookingDemoPayment(tx, row, at, { cancellation });
  const intent = payment?.intents.find(item => item.id === intentId);
  if (!intent) throw new AppError('NOT_FOUND');
  const transfers = await tx.demoTransactions(row.id);
  const key = input.idempotencyKey.toLowerCase();
  const existing = transfers.find(item => String(item.intent_id) === intentId && item.request_key === key);
  if (existing) {
    if (Number(existing.received_vnd) !== input.amountVnd) throw new AppError('IDEMPOTENCY_CONFLICT');
    return { replayed: true };
  }
  if (sum(transfers, 'received_vnd') + input.amountVnd > 999999999999999) throw new AppError('FINANCIAL_CONFLICT');
  const eligible = state.household.approval_status === 'APPROVED' && !state.household.archived_at;
  const applied = intent.canApply && eligible ? Math.min(payment.outstandingVnd, input.amountVnd) : 0;
  const receiptId = await tx.createDemoTransaction({ intent_id: intentId, request_key: key,
    recorded_by: actor.id, received_vnd: input.amountVnd, applied_vnd: applied, received_at: at });
  const confirmed = intent.purpose === 'BOOKING_ADVANCE' && applied > 0 && intent.paidVnd + applied >= intent.requiredVnd;
  if (confirmed) {
    const reason = 'Đã đủ khoản thanh toán trước trong chế độ mô phỏng';
    await tx.transition(row, 'CONFIRMED', reason, at);
    await tx.history(row.household_id, row.id, 'PENDING', 'CONFIRMED', null, 'SYSTEM', reason);
    const balance = payment.outstandingVnd - applied;
    if (balance > 0) await createIntent(tx, row, 'BOOKING_BALANCE', balance, row.first_starts_at);
  }
  return { receiptId, applied, confirmed, replayed: false };
}
