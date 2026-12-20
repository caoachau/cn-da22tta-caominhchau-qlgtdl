import assert from 'node:assert/strict';
import { atomicJson, digest, readJson, runtimeFile, start } from './runtime.mjs';

const original = await readJson(runtimeFile);
const design = await readJson(new URL('data-prepared.json', import.meta.url));
const reviews = await readJson(new URL('../task2-data-design/data/review-scenarios.json', import.meta.url));
const evidenceFile = new URL('validation-proof-branch.json', import.meta.url);
const result = { status: 'FAIL', completed: [], checks: {}, scope: 'Temporary MySQL schema; no records added to the demo snapshot' };
const local = (offset, time) => new Date(Date.parse(original.day + 'T' + time + ':00+07:00') + offset * 86400000).toISOString();
const note = 'Thực hiện trong nhánh kiểm tra Mock của Task 2.';

try {
  await start({ day: original.day, proof: async ({ identity, apiOrigin, password, setClock }) => {
    result.identity = identity;
    assert.notEqual(identity.schema, original.schema);
    assert.notEqual(identity.markerHash, original.markerHash);
    assert.equal(identity.driver, 'MOCK');
    const key = name => digest(identity.run + ':' + name).slice(0, 32);
    async function api(route, token, body, method = body === undefined ? 'GET' : 'POST') {
      const response = await fetch(apiOrigin + '/api/v1' + route, { method, redirect: 'error',
        headers: { ...(token && { authorization: 'Bearer ' + token }), ...(body !== undefined && { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const value = await response.json();
      if (!response.ok) {
        const error = new Error(method + ' ' + route + ' ' + response.status + ' ' + value.error?.code);
        error.status = response.status;
        error.code = value.error?.code;
        throw error;
      }
      return value.data;
    }
    const admin = (await api('/auth/login', null, { email: 'task2-admin@example.invalid', password })).accessToken;
    assert.equal((await api('/admin/finance/receipts', admin)).source, 'DEMO');
    const registration = async code => {
      const row = design.accounts.find(x => x.code === code);
      return api('/auth/register', null, { email: row.loginAlias, password, displayName: row.displayName, phone: '0000000000' });
    };
    const enroll = async code => {
      const row = design.households.find(x => x.code === code);
      const session = await registration(row.accountCode);
      const path = '/households/me';
      const draft = structuredClone(row.payloadDraft);
      draft.details.contactPhone = '0000000000';
      await api('/households', session.accessToken, draft);
      const current = await api(path, session.accessToken);
      const { revisionId, version } = current.profile;
      await api(path + '/submissions', session.accessToken, { revisionId, version });
      const pending = await api(path, session.accessToken);
      assert.equal(pending.profile.status, 'PENDING');
      assert.equal((await api('/public/households?search=' + encodeURIComponent(row.payloadDraft.title)).catch(() =>
        api('/public/households'))).items.some(x => x.id === pending.household.id), false);
      await api('/admin/household-applications/' + revisionId + '/review', admin, { version, decision: 'APPROVED' });
      const signed = await api('/auth/login', null, { email: session.user.email, password });
      assert.equal(signed.user.role, 'HOUSEHOLD');
      const places = await api(path + '/places', signed.accessToken);
      const place = places.items[0];
      return { token: signed.accessToken, id: current.household.id, place: place.place?.id ?? place.id };
    };
    const cooperate = async owner => {
      const p = '/households/me/cooperation';
      const s = await api(p, owner.token);
      await api(p + '/agreement', owner.token, { termsId: s.terms.id });
      const accountNumber = '0000000099';
      const value = await api(p + '/payout-account', owner.token, { bank: 'Ngân hàng Mock',
        holder: 'Hộ kiểm thử Task 2', accountNumber }, 'PUT');
      await api('/admin/cooperation/' + owner.id + '/verify-payout', admin, { version: value.payout.version, last4: '0099' });
      const invoice = await api(p + '/invoices', owner.token, { months: 1, idempotencyKey: key('agreement-' + owner.id) });
      await api('/admin/finance/demo-fees/' + invoice.intentId, admin, {
        amountVnd: invoice.amountVnd, idempotencyKey: key('fee-' + owner.id),
      });
      assert.equal((await api(p, owner.token)).status, 'ACTIVE');
    };
    const submit = async (root, kind, review, owner) => {
      const get = () => api(root, owner.token);
      const value = await get();
      const { revisionId, version } = value.profile;
      await api(root + '/submissions', owner.token, { revisionId, version,
        ...(value.offersToken && { offersToken: value.offersToken }),
        ...(value.room?.pricingToken && { pricingToken: value.room.pricingToken }) });
      await api('/admin/' + review + '/' + revisionId + '/review', admin, { version, decision: 'APPROVED' });
      const published = await get();
      assert.equal(published.profile.status, 'APPROVED');
      assert.equal(published[kind].id, value[kind].id);
      return published;
    };
    const customer = (await registration('G01')).accessToken;
    const h11 = await enroll('H11');
    const categoryDraft = design.categories.find(x => x.code === 'N2_EXPERIENCE_CULTURE').payloadDraft;
    const { category } = await api('/admin/categories', admin, categoryDraft);
    const serviceDraft = design.services.find(x => x.code === 'H12-S02');
    const offer = design.offers.find(x => x.service === serviceDraft.code).payloadDraft;
    const title = 'Góc thực hành với lá (mô phỏng)';
    const { service: created } = await api('/households/me/services', h11.token, { ...serviceDraft.payloadDraft,
      title, defaultPlaceId: h11.place, categoryId: category.id, defaultDurationMinutes: 90,
      initialOffer: { ...offer, pricingType: 'PER_PERSON', participationMode: 'SHARED', minParticipants: 1, maxParticipants: 8 } });
    const svc = await submit('/households/me/services/' + created.id, 'service', 'service-submissions', h11);
    const publicPath = '/public/services/' + created.id + '/slots';
    const range = new URLSearchParams({ from: local(3, '00:00'), to: local(4, '00:00') });
    assert.equal((await api(publicPath + '?' + range)).items.length, 0);
    await cooperate(h11);
    const { slot } = await api('/households/me/calendar/slots', h11.token, {
      serviceId: created.id, placeId: h11.place, startsAt: local(3, '13:00'), endsAt: local(3, '14:30'),
      personCapacity: 8, visibility: 'PUBLIC', salesStatus: 'OPEN', readinessStatus: 'CONFIRMED', offers: [{ offerId: svc.offers[0].id }],
    });
    assert.ok((await api(publicPath + '?' + range)).items.some(item => item.id === slot.id));
    const cart = { householdId: h11.id, items: [{ kind: 'SERVICE', slotId: slot.id, offerId: svc.offers[0].id, participants: 2 }] };
    const { quote } = await api('/bookings/quote', customer, cart);
    assert.ok(quote.canHold);
    result.completed.push('J05-ACTIVATE-H11');
    result.checks.onboarding = { serviceTitle: title, category: category.code, pendingBeforeApproval: true, openedByHost: true, quote: 'PASS' };
    const hold = async (c, token, scope) => {
      const { quote: q } = await api('/bookings/quote', token, c);
      return api('/bookings', token, { ...c, expectedQuoteToken: q.token, idempotencyKey: key(scope),
        contact: { name: 'Khách thử nhánh ' + scope, phone: '0000000000' } });
    };
    const expiring = await hold(cart, customer, 'expiry');
    setClock(new Date(Date.parse(expiring.booking.holdExpiresAt) + 1000));
    const expired = await api('/bookings/' + expiring.booking.id, customer);
    assert.equal(expired.booking.status, 'EXPIRED');
    const { quote: afterExpiry } = await api('/bookings/quote', customer, cart);
    assert.ok(afterExpiry.canHold);
    setClock(null);
    result.completed.push('Hold expiry and quote after release');
    result.checks.expiry = { reference: expired.booking.referenceCode, status: expired.booking.status, canHoldAgain: afterExpiry.canHold };

    // Reproduce the designed historical ROOM booking in a separate schema. The
    // proof never advances time for bookings in the standard demo run.
    const h01 = await enroll('H01');
    setClock(local(-10, '09:00'));
    await cooperate(h01);
    const room = design.rooms.find(x => x.code === 'H01-R05');
    const { room: createdRoom } = await api('/households/me/rooms', h01.token, { ...room.payloadDraft, placeId: h01.place });
    await submit('/households/me/rooms/' + createdRoom.id, 'room', 'room-submissions', h01);
    const rv = reviews.find(x => x.code === 'RV01');
    const reviewer = (await registration(rv.customer)).accessToken;
    const stay = design.cases.find(x => x.code === rv.booking).items[0];
    const localDay = offset => new Date(Date.parse(original.day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
    setClock(local(-3, '09:00'));
    let details = await hold({ householdId: h01.id, items: [{ kind: 'ROOM', roomId: createdRoom.id,
      checkInDate: localDay(stay.checkInDay), checkOutDate: localDay(stay.checkOutDay), participants: stay.participants }] }, reviewer, 'BKD022');
    const id = details.booking.id, hostPath = '/households/me/bookings/' + id, adminPath = '/admin/bookings/' + id, guestPath = '/bookings/' + id;
    details = await api(hostPath + '/confirm', h01.token, { expectedToken: details.booking.token, reason: note });
    const intent = details.payment.intents.find(item => item.canApply);
    details = await api(adminPath + '/demo-payments/' + intent.id, admin, { amountVnd: details.payment.outstandingVnd, idempotencyKey: key('full') });
    assert.equal(details.payment.outstandingVnd, 0);
    setClock(details.items[0].startsAt);
    const { code } = await api(guestPath + '/fulfillment/issue-code', reviewer, {});
    details = await api(hostPath + '/fulfillment/check-in', h01.token, { code });
    assert.equal(details.fulfillment.stage, 'IN_SERVICE');
    result.completed.push('Arrival verification');
    setClock(details.items[0].endsAt);
    details = await api(hostPath + '/fulfillment/outcomes', h01.token, { items: details.items.map(x => ({ id: x.id, outcome: 'SERVED' })) });
    assert.ok(details.items.every(x => x.outcome === 'SERVED'));
    await api(hostPath + '/fulfillment/confirm', h01.token, {});
    details = await api(guestPath + '/fulfillment/confirm', reviewer, {});
    assert.equal(details.booking.status, 'COMPLETED');
    result.completed.push('BKD022 completion');
    const publicReviews = () => api('/public/households/' + h01.id + '/reviews');
    const reviewResult = await api(guestPath + '/review', reviewer, { rating: rv.rating, comment: rv.textSample });
    const review = reviewResult.review;
    assert.equal(review.moderationStatus, 'PENDING');
    assert.equal((await publicReviews()).items.length, 0);
    const mod = (value, target) => api('/admin/reviews/' + review.id, admin,
      { expectedToken: value.token, reason: note, target, decision: 'APPROVED' }, 'PATCH');
    await mod(review, 'REVIEW');
    const published = (await api('/households/me/reviews', h01.token)).items.find(x => x.id === review.id);
    const reply = await api('/households/me/reviews/' + review.id + '/reply', h01.token,
      { expectedToken: published.token, comment: rv.replySample }, 'PUT');
    assert.equal(reply.review.reply.status, 'PENDING');
    assert.equal((await publicReviews()).items[0].reply, null);
    const approvedReply = await mod(reply.review, 'REPLY');
    assert.equal(approvedReply.review.reply.status, 'APPROVED');
    const publicReview = (await publicReviews()).items.find(x => x.id === review.id);
    assert.equal(publicReview.reply.comment, rv.replySample);
    result.completed.push('J07 BKD022 / RV01');
    result.checks.review = { reviewId: review.id, reference: details.booking.referenceCode, customerReviewed: true,
      moderatedReview: 'APPROVED', moderatedReply: 'APPROVED', separatedPublications: true };
    const { settlement } = await api(adminPath + '/settlement', admin, { idempotencyKey: key('settle'), reason: note });
    assert.ok(settlement.serviceVnd > 0);
    const outbound = (await api(adminPath, admin)).outbound;
    result.completed.push('Settlement after completed service');
    result.checks.settlement = { serviceVnd: settlement.serviceVnd, feeVnd: settlement.feeVnd, payoutDueVnd: outbound.payoutDueVnd };
    if (outbound.payoutDueVnd > 0) {
      const path = '/admin/finance/outbound-orders';
      const { order } = await api(path, admin, { kind: 'PAYOUT', bookingIds: [id], idempotencyKey: key('payout') });
      const detailPath = path + '/' + order.id;
      await api(detailPath + '/start', admin, {});
      await api(detailPath + '/record', admin, { reference: 'TASK2-' + key('payout-provider'), outcome: 'MATCH' });
      const finished = (await api(detailPath + '/reconcile', admin, {})).order;
      assert.equal(finished.status, 'COMPLETED');
      const final = (await api(adminPath, admin)).outbound;
      assert.equal(final.payoutSentVnd, outbound.payoutDueVnd);
      result.completed.push('Mock payout and reconciliation');
      result.checks.payout = { status: finished.status, amountVnd: final.payoutSentVnd };
    }
    const ledger = await api(adminPath + '/finance-ledger', admin);
    const book = ledger.ledger ?? ledger;
    assert.equal(book.source, 'DEMO');
    const balances = new Map();
    for (const row of book.postings) {
      assert.ok(Number.isSafeInteger(row.amountVnd) && row.amountVnd > 0 && row.from !== row.to);
      balances.set(row.from, (balances.get(row.from) ?? 0) - row.amountVnd);
      balances.set(row.to, (balances.get(row.to) ?? 0) + row.amountVnd);
    }
    for (const [account, amount] of Object.entries(book.accounts)) assert.equal(amount, balances.get(account) ?? 0);
    assert.equal(book.receivedVnd, -balances.get('FUNDING_INPUT'));
    assert.equal(book.accounts.PAYOUT_SENT, result.checks.payout.amountVnd);
    assert.equal(book.accounts.PLATFORM_FEE, settlement.feeVnd);
    result.checks.ledger = { source: book.source, receivedVnd: book.receivedVnd, postingCount: book.postings.length,
      matchedProjectedAccounts: Object.keys(book.accounts).length };

    // This is an additional observation of partial fulfillment and dispute.
    // It reuses the H11 slot from this proof, independent of the exact BKD019–21 and BKD045–47 designs.
    setClock(null);
    const second = await hold(cart, customer, 'partial');
    const partialGuest = '/bookings/' + second.booking.id;
    const partialHost = '/households/me/bookings/' + second.booking.id;
    const partialAdmin = '/admin/bookings/' + second.booking.id;
    let partial = await api(partialHost + '/confirm', h11.token, { expectedToken: second.booking.token, reason: note });
    const charge = partial.payment.intents.find(item => item.canApply);
    partial = await api(partialAdmin + '/demo-payments/' + charge.id, admin, {
      amountVnd: partial.payment.outstandingVnd, idempotencyKey: key('partial-full'),
    });
    assert.equal(partial.payment.outstandingVnd, 0);
    setClock(partial.items[0].startsAt);
    const { code: checkIn } = await api(partialGuest + '/fulfillment/issue-code', customer, {});
    await api(partialHost + '/fulfillment/check-in', h11.token, { code: checkIn });
    setClock(partial.items[0].endsAt);
    const itemId = partial.items[0].id;
    const afterOutcome = await api(partialHost + '/fulfillment/outcomes', h11.token, { items: [{
      id: itemId, outcome: 'PARTIALLY_SERVED', reason: 'WEATHER',
      detail: { reason: 'Mưa làm gián đoạn buổi thử', served: 'Đã hướng dẫn và phát mẫu', unserved: 'Chưa làm phần thực hành cuối' },
    }] });
    assert.equal(afterOutcome.items[0].outcome, 'PARTIALLY_SERVED');
    result.completed.push('Partial service outcome');
    const dispute = await api(partialGuest + '/fulfillment/dispute', customer, { kind: 'SERVICE', itemId,
      subject: 'Chưa xong phần thực hành', description: 'Khách đã dự phần hướng dẫn và cần làm rõ phần thực hành bị gián đoạn.',
      requestedResolution: 'Đối chiếu phạm vi đã phục vụ', idempotencyKey: key('partial-dispute') });
    const complaintId = dispute.complaintId;
    assert.ok(complaintId);
    await api(partialHost + '/fulfillment/dispute-reply', h11.token, { complaintId, idempotencyKey: key('dispute-reply'), note });
    const decision = await api(partialAdmin + '/fulfillment/dispute-resolve', admin,
      { complaintId, decision: 'RESTORE', reason: note });
    assert.equal(decision.booking.status, 'CONFIRMED');
    assert.ok(decision.fulfillment.events.some(x => x.type === 'DISPUTE_RESOLVED'));
    result.completed.push('Customer dispute, household reply and Admin resolution');
    result.checks.partial = { reference: decision.booking.referenceCode, itemOutcome: 'PARTIALLY_SERVED', complaintId, decision: 'RESTORE' };
    result.status = 'PASS';
  } });
  result.schemaDisposed = true;
} catch (error) {
  result.status = 'FAIL';
  result.error = error.message;
  process.exitCode = 1;
} finally {
  await atomicJson(evidenceFile, result);
  console.log(JSON.stringify(result));
}
