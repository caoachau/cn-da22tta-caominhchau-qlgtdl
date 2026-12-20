import assert from 'node:assert/strict';
import { atomicJson, digest, readJson, runtimeFile, start } from './runtime.mjs';
import { httpApi, localDay, output } from './final-api.mjs';

const standard = await readJson(runtimeFile);
const data = await readJson(output('data-prepared.json'));
const evidence = { mode: 'Temporary owned MySQL schema', cases: {}, schemaDisposed: false };
try {
  const previous = await readJson(output('validation-final-proof.json'));
  const failures = Object.fromEntries(Object.entries(previous.cases).filter(([, row]) => row.status === 'FAIL'));
  evidence.earlierFailures = [...(previous.earlierFailures ?? []),
    ...(Object.keys(failures).length ? [{ run: previous.identity?.run, cases: failures }] : [])];
} catch (error) { if (error.code !== 'ENOENT') throw error; }
const note = 'Đối chiếu nghiệm thu Task 2 trên môi trường Mock.';
const local = (offset, minute) => new Date(localDay(standard.day, offset) + 'T' + minute + ':00+07:00');

try {
  await start({ day: standard.day, proof: async ({ identity, apiOrigin, password, setClock }) => {
    evidence.identity = identity;
    assert.notEqual(identity.schema, standard.schema);
    const api = httpApi(apiOrigin);
    const admin = (await api('/auth/login', null, { email: 'task2-admin@example.invalid', password })).accessToken;
    assert.equal((await api('/admin/finance/receipts', admin)).source, 'DEMO');
    const key = label => digest(identity.run + ':' + label).slice(0, 32);
    const owners = new Map(), guests = new Map(), catalog = new Map(), categories = new Map();
    const register = async code => {
      const row = data.accounts.find(x => x.code === code);
      return api('/auth/register', null, { email: row.loginAlias, password, displayName: row.displayName, phone: '0000000000' });
    };
    const getGuest = async code => {
      if (!guests.has(code)) guests.set(code, (await register(code)).accessToken);
      return guests.get(code);
    };
    async function approve(path, resource, owner, adminRoute) {
      let value = await api(path, owner);
      const { revisionId, version } = value.profile;
      await api(path + '/submissions', owner, { revisionId, version, ...(value.offersToken && { offersToken: value.offersToken }),
        ...(value.room?.pricingToken && { pricingToken: value.room.pricingToken }) });
      await api('/admin/' + adminRoute + '/' + revisionId + '/review', admin, { version, decision: 'APPROVED' });
      value = await api(path, owner);
      assert.equal(value.profile.status, 'APPROVED');
      assert.ok(value[resource].id);
      return value;
    }
    async function enroll(code) {
      if (owners.has(code)) return owners.get(code);
      const row = data.households.find(x => x.code === code);
      const account = await register(row.accountCode);
      const input = structuredClone(row.payloadDraft);
      input.details.contactPhone = '0000000000';
      await api('/households', account.accessToken, input);
      const value = await approve('/households/me', 'household', account.accessToken, 'household-applications');
      const member = await api('/auth/login', null, { email: account.user.email, password });
      assert.equal(member.user.role, 'HOUSEHOLD');
      const token = member.accessToken;
      const firstPlace = (await api('/households/me/places', token)).items[0];
      const places = new Map([[code + '-P01', firstPlace.place?.id ?? firstPlace.id]]);
      for (const p of data.places.filter(p => p.household === code && p.code !== code + '-P01')) {
        const { place } = await api('/households/me/places', token, p.payloadDraft);
        await approve('/households/me/places/' + place.id, 'place', token, 'place-submissions');
        places.set(p.code, place.id);
      }
      setClock(local(-10, '08:00'));
      const agreement = '/households/me/cooperation';
      const terms = await api(agreement, token);
      await api(agreement + '/agreement', token, { termsId: terms.terms.id });
      const accountNumber = '10000000' + code.slice(1);
      const saved = await api(agreement + '/payout-account', token,
        { bank: 'Ngân hàng Mock', holder: 'Hộ mô phỏng ' + code, accountNumber }, 'PUT');
      await api('/admin/cooperation/' + value.household.id + '/verify-payout', admin,
        { version: saved.payout.version, last4: accountNumber.slice(-4) });
      const invoice = await api(agreement + '/invoices', token, { months: 1, idempotencyKey: key(code + ' invoice') });
      await api('/admin/finance/demo-fees/' + invoice.intentId, admin,
        { amountVnd: invoice.amountVnd, idempotencyKey: key(code + ' fee') });
      assert.equal((await api(agreement, token)).status, 'ACTIVE');
      setClock(null);
      const household = { id: value.household.id, token, places };
      owners.set(code, household);
      return household;
    }
    async function setupSlot(item, schedule) {
      const designSlot = data.slots.find(x => x.code === item.slot);
      const row = data.services.find(x => x.code === item.service);
      const house = await enroll(row.household);
      if (!categories.has(row.categoryCode)) {
        const { category } = await api('/admin/categories', admin, data.categories.find(x => x.code === row.categoryCode).payloadDraft);
        categories.set(row.categoryCode, category.id);
      }
      if (!catalog.has(row.code)) {
        const [first, ...more] = data.offers.filter(x => x.service === row.code);
        const { service } = await api('/households/me/services', house.token, {
          ...row.payloadDraft, defaultPlaceId: house.places.get(row.place), categoryId: categories.get(row.categoryCode),
          initialOffer: first.payloadDraft, extraOffers: more.map(x => x.payloadDraft),
        });
        const saved = await approve('/households/me/services/' + service.id, 'service', house.token, 'service-submissions');
        catalog.set(row.code, saved);
      }
      const entity = catalog.get(row.code);
      const offerDraft = data.offers.find(x => x.code === item.offer);
      const offer = entity.offers.find(x => x.name === offerDraft.payloadDraft.name && x.unitPriceVnd === offerDraft.payloadDraft.unitPriceVnd);
      assert.ok(offer, item.offer);
      const startsAt = schedule?.[0] ?? local(designSlot.offsetDay, designSlot.startLocal);
      const endsAt = schedule?.[1] ?? local(designSlot.offsetDay, designSlot.endLocal);
      setClock(new Date(+startsAt - 8 * 3600000));
      const { slot } = await api('/households/me/calendar/slots', house.token, {
        ...designSlot.payloadDraft, serviceId: entity.service.id, placeId: house.places.get(designSlot.place),
        startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), offers: [{ offerId: offer.id }],
      });
      setClock(null);
      return { startsAt, endsAt, item: { kind: 'SERVICE', slotId: slot.id, offerId: offer.id, participants: item.participants,
        addons: item.addons.map(p => ({ key: data.menu.find(x => x.code === p.item).payloadDraft.key, quantity: p.quantity })) } };
    }
    const take = async (row, house, guest, selected, items = [selected.item]) => {
      const cart = { householdId: house.id, items };
      setClock(new Date(+selected.startsAt - 6 * 3600000));
      const { quote } = await api('/bookings/quote', guest, cart);
      const { booking } = await api('/bookings', guest, { ...cart, expectedQuoteToken: quote.token, idempotencyKey: key(row.code + ' hold'),
        contact: { name: row.code + ' mô phỏng', phone: '0000000000' } });
      const guestPath = '/bookings/' + booking.id, hostPath = '/households/me/bookings/' + booking.id, adminPath = '/admin/bookings/' + booking.id;
      const confirmed = await api(hostPath + '/confirm', house.token, { expectedToken: booking.token, reason: note });
      const intent = confirmed.payment.intents.find(x => x.canApply);
      const paid = await api(adminPath + '/demo-payments/' + intent.id, admin,
        { amountVnd: confirmed.payment.outstandingVnd, idempotencyKey: key(row.code + ' paid') });
      assert.equal(paid.booking.status, 'CONFIRMED');
      assert.equal(paid.payment.outstandingVnd, 0);
      return { guestPath, hostPath, adminPath, paid, bookingId: booking.id };
    };
    async function checkIn(path, guest, house) {
      const { code } = await api(path.guestPath + '/fulfillment/issue-code', guest, {});
      const view = await api(path.hostPath + '/fulfillment/check-in', house.token, { code });
      assert.equal(view.fulfillment.stage, 'IN_SERVICE');
      return view;
    }
    const find = code => data.cases.find(x => x.code === code);
    const test = async (code, run) => {
      try { evidence.cases[code] = { status: 'PASS theo nhánh', ...await run(find(code)) }; }
      catch (error) { evidence.cases[code] = { status: 'FAIL', error: error.message }; }
      finally { setClock(null); }
    };
    await test('BKD045', async row => {
      const guest = await getGuest(row.customer), house = await enroll(row.household), selected = await setupSlot(row.items[0]);
      const path = await take(row, house, guest, selected);
      setClock(selected.startsAt);
      await checkIn(path, guest, house);
      const returned = await api(path.guestPath + '/fulfillment/dispute', guest, {
        kind: 'SERVICE', itemId: path.paid.items[0].id, subject: 'Cần xác minh điều kiện phục vụ',
        description: note, requestedResolution: 'Cần đối chiếu phần đã cam kết.', idempotencyKey: key('BKD045 dispute'),
      });
      assert.ok(returned.complaintId);
      await api(path.hostPath + '/fulfillment/dispute-reply', house.token,
        { complaintId: returned.complaintId, note, idempotencyKey: key('BKD045 reply') });
      const end = await api(path.adminPath + '/fulfillment/dispute-resolve', admin,
        { complaintId: returned.complaintId, decision: 'RESTORE', reason: note });
      assert.ok(end.fulfillment.events.some(x => x.type === 'DISPUTE_RESOLVED'));
      return { reference: end.booking.referenceCode, start: selected.startsAt, decision: 'RESTORE', complaintId: returned.complaintId };
    });
    await test('BKD050', async row => {
      const guest = await getGuest(row.customer), house = await enroll(row.household), selected = await setupSlot(row.items[0]);
      const path = await take(row, house, guest, selected);
      setClock(selected.startsAt);
      await checkIn(path, guest, house);
      setClock(selected.endsAt);
      await api(path.hostPath + '/fulfillment/outcomes', house.token, { items: path.paid.items.map(x => ({ id: x.id, outcome: 'SERVED' })) });
      await api(path.hostPath + '/fulfillment/confirm', house.token, {});
      const completed = await api(path.guestPath + '/fulfillment/confirm', guest, {});
      assert.equal(completed.booking.status, 'COMPLETED');
      const { settlement } = await api(path.adminPath + '/settlement', admin, { idempotencyKey: key('BKD050 settlement'), reason: note });
      const due = (await api(path.adminPath, admin)).outbound.payoutDueVnd;
      assert.ok(due > 0);
      const root = '/admin/finance/outbound-orders';
      const { order } = await api(root, admin, { kind: 'PAYOUT', bookingIds: [path.bookingId], idempotencyKey: key('BKD050 payout') });
      const route = root + '/' + order.id;
      await api(route + '/start', admin, {});
      await api(route + '/record', admin, { reference: 'TASK2-' + key('BKD050 Mock provider'), outcome: 'MATCH' });
      const { order: finished } = await api(route + '/reconcile', admin, {});
      assert.equal(finished.status, 'COMPLETED');
      assert.equal((await api(path.adminPath, admin)).outbound.payoutSentVnd, due);
      const statements = await Promise.all([[path.guestPath, guest], [path.hostPath, house.token], [path.adminPath, admin]]
        .map(([base, token]) => api(base + '/finance-statement.csv', token)));
      assert.ok(statements.every(csv => typeof csv === 'string' && csv.includes(completed.booking.referenceCode)));
      return { reference: completed.booking.referenceCode, start: selected.startsAt, payoutVnd: due,
        serviceVnd: settlement.serviceVnd, feeVnd: settlement.feeVnd, statementFingerprints: statements.map(digest) };
    });
    const now = Math.ceil((Date.now() + 12 * 60000) / 60000) * 60000;
    const start = new Date(now), end = new Date(now + 150 * 60000);
    const addonStart = new Date(now + 45 * 60000), addonEnd = new Date(now + 105 * 60000);
    for (const code of ['BKD031', 'BKD032', 'BKD033']) await test(code, async row => {
      const guest = await getGuest(row.customer), house = await enroll(row.household);
      // BKD031 consumes an exclusive addon. BKD032 needs a different
      // unreserved slot to exercise rejection instead of a conflict.
      const timeShift = code === 'BKD032' ? 5 * 60000 : 0;
      const selected = await setupSlot(row.items[0], [new Date(+start + timeShift), new Date(+end + timeShift)]);
      const proposed = await setupSlot(row.proposedSupplement, [new Date(+addonStart + timeShift), new Date(+addonEnd + timeShift)]);
      const dietaryNotes = 'Khách mô phỏng báo dị ứng đậu phộng; đề nghị hộ xác nhận thành phần trước khi phục vụ.';
      if (code === 'BKD031') selected.item.dietaryNotes = dietaryNotes;
      const path = await take(row, house, guest, selected);
      setClock(null);
      const entered = await checkIn(path, guest, house);
      if (code === 'BKD031') {
        const views = await Promise.all([api(path.guestPath, guest), api(path.hostPath, house.token), api(path.adminPath, admin)]);
        assert.ok(views.every(v => v.items[0].snapshot.meal.dietaryNotes === dietaryNotes && v.items[0].addons.length === 1));
      }
      const { request } = await api(path.hostPath + '/change-requests', house.token, { expectedToken: entered.booking.token,
        scope: 'IN_SERVICE_SUPPLEMENT', idempotencyKey: key(code + ' request'), message: note });
      const proposals = '/households/me/schedule-requests/' + request.id + '/proposals';
      const outline = { expectedRequestToken: request.token, items: [proposed.item], terms: note };
      const { quote } = await api(proposals + '/quote', house.token, outline);
      const { proposal } = await api(proposals, house.token, { ...outline,
        expectedQuoteToken: quote.token, idempotencyKey: key(code + ' proposal') });
      const { items } = await api('/schedule-requests/' + request.id + '/proposals', guest);
      const view = items.find(x => x.id === proposal.id);
      assert.equal(view.status, 'SENT');
      if (code !== 'BKD033') {
        const decision = code === 'BKD031' ? 'accept' : 'reject';
        await api('/booking-proposals/' + view.id + '/' + decision, guest,
          { expectedToken: view.token, idempotencyKey: key(code + ' decision') });
        const before = await api(path.guestPath, guest);
        assert.equal(before.items.length, entered.items.length);
        if (decision === 'accept') {
          const detail = await api(path.adminPath, admin);
          const intent = detail.payment.intents.find(x => x.purpose === 'BOOKING_ADJUSTMENT' && x.canApply);
          assert.ok(intent);
          assert.equal(intent.requiredVnd, quote.additionalVnd);
          await api(path.adminPath + '/demo-payments/' + intent.id, admin, {
            amountVnd: intent.requiredVnd, idempotencyKey: key(code + ' pay supplement'),
          });
          const after = await api(path.guestPath, guest);
          assert.equal(after.items.length, entered.items.length + 1);
          assert.equal(after.booking.totalVnd, entered.booking.totalVnd + intent.requiredVnd);
          assert.equal(after.items[0].snapshot.meal.dietaryNotes, dietaryNotes);
        } else {
          const { items: proposalsAfter } = await api('/schedule-requests/' + request.id + '/proposals', guest);
          assert.equal(proposalsAfter.find(x => x.id === proposal.id).status, 'REJECTED');
          assert.equal(before.booking.totalVnd, entered.booking.totalVnd);
          const { quote: released } = await api('/bookings/quote', guest, { householdId: house.id, items: [proposed.item] });
          assert.equal(released.items.length, 1);
        }
      }
      return { reference: entered.booking.referenceCode, supplementVnd: quote.additionalVnd, decision: {
        BKD031: 'ACCEPTED_AND_PAID', BKD032: 'REJECTED', BKD033: 'SENT',
      }[code], dietaryNotesChecked: code === 'BKD031', scheduleMode: 'Relocated to an active clock window in the proof schema',
      startsAt: selected.startsAt, addonStartsAt: proposed.startsAt };
    });
  } });
  evidence.schemaDisposed = true;
} catch (error) {
  evidence.bootstrapError = error.message;
  process.exitCode = 1;
} finally {
  await atomicJson(output('validation-final-proof.json'), evidence);
}
console.log(JSON.stringify(evidence));
process.exitCode ||= Number(Object.values(evidence.cases).some(x => x.status === 'FAIL'));
