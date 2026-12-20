import assert from 'node:assert/strict';

// Operate on the single D snapshot. Scenarios that need a different instant
// remain separate instead of advancing the clock for other bookings.
export async function seedOperations(context) {
  const { data, api, list, host, tokens, admin, id, day, local, key, once, map, state, result, block, record } = context;
  const pending = new Set(['HOLD_PENDING', 'AWAIT_PAYMENT', 'CONFIRMED', 'CANCEL_REQUEST', 'CANCELLED', 'OFFLINE',
    'REJECT_OR_EXPIRE', 'DATE_CHANGE', 'REFUND_MOCK']);
  const reason = 'Thao tác trong bộ trình diễn Task 2.';
  const scope = '/households/me/bookings';
  const roomQuery = item => new URLSearchParams({ checkInDate: item.checkInDate, checkOutDate: item.checkOutDate, guests: item.participants });
  const guests = code => tokens.get(code)?.accessToken;
  const draft = item => item.kind === 'ROOM' ? {
    kind: 'ROOM', roomId: id(item.room), checkInDate: day(item.checkInDay), checkOutDate: day(item.checkOutDay),
    participants: item.participants,
  } : { kind: 'SERVICE', slotId: id(item.slot), offerId: id(item.offer), participants: item.participants,
    ...(item.units && { units: item.units }), ...(item.addons && { addons: item.addons.map(part => {
      const dish = data.menu.find(row => row.code === part.item && row.offer === item.offer);
      assert.ok(dish, 'Không tìm được món đúng offer ' + part.item);
      return { key: dish.payloadDraft.key, quantity: part.quantity };
    }) }) };
  const audit = {};
  result.checks.bookingCases = audit;

  async function availability(row, phase) {
    const item = draft(row.items[0]);
    if (item.kind !== 'ROOM') return;
    const current = await api('/public/rooms/' + item.roomId + '/availability?' + roomQuery(item));
    result.checks[row.code + '/' + phase] = { available: current.available, reason: current.reason };
    assert.equal(current.available, phase !== 'held');
  }
  async function clearPayment(code, adminPath, guest, bookingId) {
    let current = await api(adminPath, admin);
    let step = 0;
    while ((current.payment?.outstandingVnd ?? 0) > 0 && step < 4) {
      let intent = current.payment.intents.find(item => item.canApply && !item.appliedVnd);
      if (!intent && step === 0) {
        await once(code + '/attempt', () => api('/bookings/' + bookingId + '/payment-attempts', guest,
          { mode: 'FULL', idempotencyKey: key(code, 'attempt') }));
        current = await api(adminPath, admin);
        intent = current.payment.intents.find(item => item.canApply && !item.appliedVnd);
      }
      assert.ok(intent, 'Không tìm được intent Mock có thể áp dụng');
      const amountVnd = Number(intent.outstandingVnd ?? intent.amountVnd ?? current.payment.outstandingVnd);
      assert.ok(Number.isSafeInteger(amountVnd) && amountVnd > 0);
      await once(code + '/payment/' + intent.id, () => api(adminPath + '/demo-payments/' + intent.id, admin,
        { amountVnd, idempotencyKey: key(code, 'payment', intent.id) }), async () => {
        const after = await api(adminPath, admin);
        return after.payment.outstandingVnd < current.payment.outstandingVnd;
      });
      current = await api(adminPath, admin);
      step++;
    }
    assert.equal(current.payment?.outstandingVnd, 0, 'Khoản Mock chưa tất toán');
    assert.equal(current.booking.status, 'CONFIRMED');
    return current;
  }

  async function changeDate(row, owner, guest, guestPath, adminPath, bookingId) {
    const code = row.code;
    const proposed = draft(row.proposedReplacement);
    const snapshot = await api(guestPath, guest);
    const date = item => item.kind === 'ROOM' ? item.checkInDate : item.slotId;
    const originalDate = date(draft(row.items[0]));
    const alreadyApplied = date(snapshot.items[0]) === date(proposed);
    const request = await once(code + '/change-request', () => api(guestPath + '/change-requests', guest, {
      expectedToken: snapshot.booking.token, idempotencyKey: key(code, 'change-request'), message: row.variant,
    }), async () => {
      const after = await api(guestPath, guest);
      return after.currentChange?.requestId ? { request: { id: after.currentChange.requestId } } : null;
    }, value => ({ id: value.request.id }));
    const requests = '/households/me/schedule-requests/' + request.id;
    const changes = requests + '/proposals';
    const proposal = await once(code + '/proposal', async () => {
      const { request: view } = await api(requests, owner);
      const outline = { expectedRequestToken: view.token, items: [proposed],
        sourceItemIds: [snapshot.items[0].id], terms: reason };
      const { quote } = await api(changes + '/quote', owner, outline);
      return api(changes, owner, { ...outline, expectedQuoteToken: quote.token, idempotencyKey: key(code, 'proposal') });
    }, async () => {
      const values = (await api(changes, owner)).items;
      return values.length === 1 ? { proposal: values[0] } : null;
    }, value => ({ id: value.proposal.id }));
    const proposals = '/schedule-requests/' + request.id + '/proposals';
    const pending = (await api(proposals, guest)).items.find(item => item.id === proposal.id);
    const decision = code === 'BKD030' ? 'reject' : 'accept';
    if (!alreadyApplied && pending.status === 'SENT') assert.equal(date((await api(guestPath, guest)).items[0]), originalDate);
    await once(code + '/proposal-decision', () => api('/booking-proposals/' + proposal.id + '/' + decision,
      guest, { expectedToken: pending.token, idempotencyKey: key(code, 'proposal-decision') }),
    async () => (await api(proposals, guest)).items.some(item => item.id === proposal.id && item.status !== 'SENT'));
    if (decision === 'accept') {
      const before = await api(adminPath, admin);
      const adjustment = before.payment.intents.find(item => item.purpose === 'BOOKING_ADJUSTMENT' && item.canApply);
      if (adjustment) {
        const amountVnd = adjustment.requiredVnd - adjustment.paidVnd;
        assert.ok(amountVnd > 0);
        await once(code + '/adjustment-payment', () => api(adminPath + '/demo-payments/' + adjustment.id, admin,
          { amountVnd, idempotencyKey: key(code, 'adjustment-payment') }),
        async () => date((await api(guestPath, guest)).items[0]) === date(proposed));
        result.checks[code + '/adjustment-payment'] = { status: 'PASS', amountVnd, source: 'DEMO' };
      }
      await clearPayment(code, adminPath, guest, bookingId);
    }
    const observed = await api(guestPath, guest);
    assert.equal(date(observed.items[0]), decision === 'accept' ? date(proposed) : originalDate);
    result.checks[code + '/change'] = { status: 'PASS', decision, previous: originalDate, current: date(observed.items[0]) };
  }

  async function refund(row, guest, guestPath, adminPath, bookingId) {
    const code = row.code;
    const detail = await api(adminPath, admin);
    const amount = detail.outbound.refundVnd;
    assert.ok(amount > 0, 'API chưa xác định nghĩa vụ hoàn.');
    if (code !== 'BKD041') {
      const number = '000000' + code.replace('BKD', '').padStart(4, '0');
      const getRecipient = () => api(adminPath + '/refund-recipient', admin);
      const saved = await once(code + '/refund-recipient', () => api(guestPath + '/refund-recipient', guest,
        { bank: 'Ngân hàng Mock', holder: 'Khách mô phỏng Task 2', accountNumber: number }, 'PUT'),
      getRecipient, value => ({ version: value.version, last4: value.last4 }));
      await once(code + '/refund-verified', () => api(adminPath + '/refund-recipient/verify', admin,
        { ...saved, reason }), async () => (await getRecipient()).verifiedAt);
      if (code === 'BKD043') {
        const path = '/admin/finance/outbound-orders';
        const formed = await once(code + '/refund-order', () => api(path, admin,
          { kind: 'REFUND', bookingIds: [bookingId], idempotencyKey: key(code, 'refund-order') }),
        async () => {
          const view = (await api(adminPath, admin)).outbound;
          const orders = view.orders.filter(x => x.kind === 'REFUND');
          return orders.length === 1 ? { order: orders[0] } : null;
        }, x => ({ id: x.order.id }));
        const order = path + '/' + formed.id;
        const read = async () => (await api(order, admin)).order;
        await once(code + '/refund-execute', () => api(order + '/start', admin, {}),
          async () => (await read()).status !== 'READY');
        await once(code + '/refund-record', () => api(order + '/record', admin,
          { reference: 'TASK2-' + key(code, 'mock-refund'), outcome: 'MATCH' }),
        async () => ['RECONCILING', 'COMPLETED'].includes((await read()).status));
        await once(code + '/refund-reconcile', () => api(order + '/reconcile', admin, {}),
          async () => (await read()).status === 'COMPLETED');
        assert.equal((await read()).status, 'COMPLETED');
      }
    }
    const { outbound } = await api(adminPath, admin);
    assert.equal(outbound.refundPaidVnd + outbound.refundDueVnd, amount);
    if (code === 'BKD043') assert.equal(outbound.refundPaidVnd, amount);
    result.checks[code + '/refund'] = { status: 'PASS', obligationVnd: amount, dueVnd: outbound.refundDueVnd,
      paidVnd: outbound.refundPaidVnd, verifiedRecipient: Boolean(outbound.refundRecipient?.verifiedAt) };
  }

  async function one(row) {
    const code = row.code;
    if (!pending.has(row.fixture) || ['BKD059', 'BKD060'].includes(code)) {
      block('booking', code, 'Checkpoint cần nhánh phục vụ/lịch sử/điều chỉnh/tiền ra hoặc đồng hồ tách riêng; chưa tạo đơn thay cho trạng thái thiết kế.');
      return;
    }
    const owner = host(row.household), guest = row.customer ? guests(row.customer) : null;
    const offline = row.source === 'OFFLINE';
    const sourcePath = offline ? scope + '/offline' : '/bookings';
    const actor = offline ? owner : guest;
    const user = row.customer ? tokens.get(row.customer).user : null;
    const contact = { name: row.code + ' · ' + (user?.displayName ?? 'Khách vãng lai mô phỏng'), phone: '0000000000', email: user?.email ?? null };
    const cart = { items: row.items.map(draft), ...(!offline && { householdId: id(row.household) }) };
    let bookingId = state.entities[code]?.id;
    if (!bookingId) {
      const prefix = code + '/create';
      const reconcile = async () => {
        const route = offline ? scope : '/bookings';
        const rows = (await list(route + '?q=' + code, actor)).items;
        const match = rows.filter(item => (item.contact?.name ?? item.contactName ?? '').startsWith(code + ' · '));
        if (match.length !== 1) return null;
        return { booking: match[0] };
      };
      if (code === 'BKD001' && !state.commands[prefix]) await availability(row, 'before');
      const created = await once(prefix, async () => {
        const { quote } = await api(sourcePath + '/quote', actor, cart);
        assert.equal(quote.blockers?.length ?? 0, 0, JSON.stringify(quote.blockers));
        return api(sourcePath, actor, { ...cart, expectedQuoteToken: quote.token, contact, idempotencyKey: key(code, 'booking'),
          ...(offline && { channel: row.offlineChannelPlan, agreementNote: row.offlineAgreementDraft }) });
      }, reconcile, item => ({ id: item.booking.id }));
      bookingId = await map(code, 'booking', created.id, id(row.household), { source: row.source });
    }
    const ownerPath = scope + '/' + bookingId;
    const adminPath = '/admin/bookings/' + bookingId;
    const guestPath = '/bookings/' + bookingId;
    const get = () => api(ownerPath, owner);
    let value = await get();
    if (row.fixture === 'REJECT_OR_EXPIRE' && value.booking.status === 'PENDING') {
      await once(code + '/reject', () => api(ownerPath + '/reject', owner, { expectedToken: value.booking.token, reason }),
        async () => (await get()).booking.status === 'REJECTED');
    }
    if (['AWAIT_PAYMENT', 'CONFIRMED', 'CANCEL_REQUEST', 'CANCELLED', 'DATE_CHANGE', 'REFUND_MOCK'].includes(row.fixture)) {
      if (value.allowedActions?.includes('confirm')) {
        await once(code + '/confirm', () => api(ownerPath + '/confirm', owner, { expectedToken: value.booking.token, reason }),
          async () => (await get()).payment?.intents?.length > 0);
      }
      value = await get();
      const cancelled = value.booking.status === 'CANCELLED' || value.booking.pendingCancellation;
      if (row.fixture !== 'AWAIT_PAYMENT' && !cancelled) await clearPayment(code, adminPath, guest, bookingId);
      if (['CANCEL_REQUEST', 'CANCELLED', 'REFUND_MOCK'].includes(row.fixture)) {
        let visible = await api(guestPath, guest);
        if (visible.booking.status !== 'CANCELLED' && !visible.booking.pendingCancellation) {
          await once(code + '/ask-cancel', () => api(guestPath + '/cancellation-requests', guest,
            { expectedToken: visible.booking.token, reason, idempotencyKey: key(code, 'ask-cancel') }),
          async () => (await get()).booking.pendingCancellation);
        }
        visible = await get();
        if (row.fixture !== 'CANCEL_REQUEST' && visible.booking.pendingCancellation) {
          await once(code + '/approve-cancel', () => api(ownerPath + '/cancellation-requests/' + visible.booking.pendingCancellation.id + '/confirm', owner,
            { expectedToken: visible.booking.token, reason, idempotencyKey: key(code, 'approve-cancel') }),
          async () => (await get()).booking.status === 'CANCELLED');
        }
      }
    }
    if (row.fixture === 'DATE_CHANGE') await changeDate(row, owner, guest, guestPath, adminPath, bookingId);
    if (row.fixture === 'REFUND_MOCK') await refund(row, guest, guestPath, adminPath, bookingId);
    if (offline && ['BKD051', 'BKD052', 'BKD055'].includes(code)) {
      value = await get();
      const totalVnd = value.booking.totalVnd;
      const amountVnd = code === 'BKD051' ? Math.floor(totalVnd / 2) : totalVnd;
      if (amountVnd > 0) {
        await once(code + '/offline-receipt', () => api(ownerPath + '/financial-entries', owner, {
          expectedToken: value.booking.token, idempotencyKey: key(code, 'offline-receipt'), type: 'RECEIPT',
          amountVnd, receiptPurpose: code === 'BKD051' ? 'DEPOSIT' : 'BALANCE', paymentMethod: 'CASH',
          occurredAt: new Date().toISOString(), note: reason,
        }), async () => (await get()).entries.some(entry => entry.type === 'RECEIPT' && entry.amountVnd === amountVnd));
        if (code === 'BKD055') {
          const receiptView = await get();
          const refundAmount = Math.floor(receiptView.booking.summary.receivedVnd / 4);
          assert.ok(refundAmount > 0, 'Không có khoản đã thu để lập thỏa thuận hoàn');
          const entryPath = ownerPath + '/financial-entries';
          const refundPayload = { amountVnd: refundAmount, occurredAt: new Date().toISOString(), note: reason };
          await once(code + '/offline-refund-agreement', () => api(entryPath, owner, { ...refundPayload,
            expectedToken: receiptView.booking.token, idempotencyKey: key(code, 'offline-refund-agreement'), type: 'REFUND_AGREEMENT',
          }), async () => (await get()).entries.some(entry => entry.type === 'REFUND_AGREEMENT' && entry.amountVnd === refundAmount));
          const agreed = await get();
          const agreement = agreed.entries.find(entry => entry.type === 'REFUND_AGREEMENT' && entry.amountVnd === refundAmount);
          assert.ok(agreement?.id);
          await once(code + '/offline-refund', () => api(entryPath, owner, { ...refundPayload, agreementId: agreement.id,
            expectedToken: agreed.booking.token, idempotencyKey: key(code, 'offline-refund'), type: 'REFUND', paymentMethod: 'CASH',
          }), async () => (await get()).entries.some(entry => entry.type === 'REFUND' && entry.agreementId === agreement.id));
          assert.equal((await get()).booking.summary.refundedVnd, refundAmount);
        }
      }
    }
    value = await get();
    const observed = [value, await api(adminPath, admin), ...(!offline ? [await api(guestPath, guest)] : [])];
    for (const other of observed) {
      assert.equal(other.booking.referenceCode, value.booking.referenceCode);
      assert.equal(other.booking.status, value.booking.status);
      assert.equal(other.booking.totalVnd, value.booking.totalVnd);
    }
    const expected = { HOLD_PENDING: 'PENDING', AWAIT_PAYMENT: 'PENDING', CONFIRMED: 'CONFIRMED',
      CANCEL_REQUEST: 'CONFIRMED', CANCELLED: 'CANCELLED', OFFLINE: 'CONFIRMED', REJECT_OR_EXPIRE: 'REJECTED',
      REFUND_MOCK: 'CANCELLED', DATE_CHANGE: 'CONFIRMED' }[row.fixture];
    assert.equal(value.booking.status, expected);
    if (row.fixture === 'AWAIT_PAYMENT') assert.ok(value.payment.intents.length && value.payment.outstandingVnd > 0);
    if (row.fixture === 'CANCEL_REQUEST') assert.ok(value.booking.pendingCancellation);
    if (row.fixture === 'HOLD_PENDING') assert.ok(Date.parse(value.booking.holdExpiresAt) > Date.now());
    if (code === 'BKD001') await availability(row, 'held');
    audit[code] = { status: 'PASS', bookingId, source: row.source, reference: value.booking.referenceCode,
      state: value.booking.status, totalVnd: value.booking.totalVnd, checkThrough: offline ? ['host', 'admin'] : ['customer', 'host', 'admin'],
      paymentStage: value.booking.paymentStage, itemCount: value.items.length,
      ...(offline && { receivedVnd: value.booking.summary?.receivedVnd, refundedVnd: value.booking.summary?.refundedVnd }) };
    await map(code, 'booking', bookingId, id(row.household), { ...audit[code] });
  }

  for (const row of data.cases) await record('booking', row, () => one(row));
  for (const code of ['BKD036', 'BKD038', 'BKD039', 'BKD040', 'BKD057', 'BKD058']) {
    if (!audit[code]) continue;
    const row = data.cases.find(item => item.code === code);
    await record('availability', row, async () => {
      if (row.items[0].kind === 'ROOM') {
        await availability(row, code === 'BKD036' ? 'held' : 'release');
      } else {
        const response = await api('/bookings/quote', guests(row.customer), { householdId: id(row.household), items: row.items.map(draft) });
        assert.equal(response.quote.blockers?.length ?? 0, 0);
        result.checks[code + '/release'] = { status: 'PASS', quote: true };
      }
    });
  }
  for (const [slotCode, party, allowed] of [['H05-S03-T03', 1, false], ['H07-S04-T03', 1, true],
    ['H07-S04-T03', 2, false], ['H05-S05-T03', 4, true], ['H05-S05-T03', 5, false]]) {
    const slot = data.slots.find(item => item.code === slotCode);
    await record('capacity', { code: slotCode + '/' + party }, async () => {
      const items = [draft({ kind: 'SERVICE', slot: slot.code, offer: slot.offers[0], participants: party })];
      let failure;
      try { await api('/bookings/quote', guests('G15'), { householdId: id(slot.household), items }); }
      catch (error) { if (error.status >= 400 && error.status < 500) failure = error; else throw error; }
      result.checks[slotCode + '/party-' + party] = { expectedAllowed: allowed, allowed: !failure, failure: failure?.code };
      assert.equal(!failure, allowed);
      if (failure) assert.equal(failure.code, 'AVAILABILITY_CONFLICT');
    });
  }
  for (const [code, calendarCase] of [['H10', 'H10-S01-T03'], ['H12', 'H12-S01-T03']]) {
    if (!state.entities[calendarCase]) continue;
    const slot = data.slots.find(x => x.code === calendarCase);
    await record('eligibility', { code }, async () => {
      let failure;
      try { await api('/bookings/quote', guests('G15'), {
        householdId: id(code), items: [draft({ kind: 'SERVICE', slot: slot.code, offer: slot.offers[0], participants: 2 })],
      }); } catch (error) { failure = error; }
      assert.equal(failure?.code, 'COOPERATION_INACTIVE');
      result.checks[code + '/new-booking-blocked'] = { status: 'PASS', rejection: failure.code };
    });
  }
  await record('availability', { code: 'BL01' }, async () => {
    const room = { checkInDate: day(2), checkOutDate: day(3), participants: 2 };
    const value = await api('/public/rooms/' + id('H06-R01') + '/availability?' + roomQuery(room));
    assert.deepEqual([value.available, value.reason], [false, 'BLOCKED']);
    result.checks['BL01/overlap'] = { status: 'PASS', reason: value.reason };
  });
  await record('availability', { code: 'BL02-PROBE' }, async () => {
    const row = data.blocks.find(item => item.code === 'BL02');
    const probe = row.negativeProbe;
    const route = '/households/me/calendar/blocks';
    const token = host(row.household);
    const startsAt = local(probe.offsetDay, probe.fromLocal);
    const endsAt = local(probe.offsetDay, probe.toLocal);
    const reason = 'Thử xung đột thời gian thu dọn BL02-PROBE.';
    const { outcome } = await once(probe.code + '/attempt', async () => {
      let created;
      try {
        created = await api(route, token, { resourceId: id(row.resource), quantity: probe.quantity, startsAt, endsAt, reason });
      } catch (error) {
        if (error.code === probe.expectedError) return { outcome: error.code };
        throw error;
      }
      await api(route + '/' + created.block.id, token,
        { expectedToken: created.block.token, reason: 'Gỡ lịch chặn kiểm tra vừa tạo.' }, 'DELETE');
      return { outcome: 'UNEXPECTED_ACCEPTANCE_RELEASED' };
    }, null, value => value);
    assert.equal(outcome, probe.expectedError);
    result.checks['BL02-PROBE'] = { status: 'PASS', outcome };
  });
  if (audit.BKD014 && audit.BKD015) await record('journey', { code: 'J04' }, async () => {
    const left = id('BKD014'), right = id('BKD015');
    assert.notEqual(left, right);
    const customer = guests('G14');
    const readable = await Promise.all([api('/bookings/' + left, customer), api('/bookings/' + right, customer)]);
    assert.deepEqual(readable.map(x => String(x.booking.householdId)), [id('H03'), id('H08')]);
    try {
      await api(scope + '/' + right, host('H03'));
      assert.fail('H03 có thể đọc đơn của H08');
    } catch (error) {
      assert.ok([403, 404].includes(error.status));
      result.checks['J04/owner-isolation'] = { status: 'PASS', bookingIds: [left, right], rejectedAs: error.code };
    }
  });
  const report = await api('/admin/finance/report?source=DEMO&from=' + day(-60) + '&to=' + day(31), admin)
    .catch(error => ({ error: error.message }));
  result.checks.financeReport = report;
}
