import assert from 'node:assert/strict';
import test from 'node:test';
import { outboundMethods } from '../src/finance/outbound-orders.js';

test('an administrator without execute permission cannot request SePay debit verification', async () => {
  const admin = { id: '101', role: 'ADMIN', status: 'ACTIVE' };
  const repository = {
    transaction: work => work({
      findAuthentication: async () => ({...admin, session_live: 1}),
    }),
  };
  let bankReads = 0;
  const service = outboundMethods({
    repository,
    provider: {
      source: 'PLATFORM_VERIFIED',
      verifyOutbound: async () => { bankReads++; },
    },
    options: {
      key: Buffer.alloc(32),
      permit: (userId, ability) => userId === admin.id && ability === 'read',
    },
  });
  await assert.rejects(service.outboundAdmin({user: admin, sessionId: '202'}, {
    orderId: '303',
    action: 'record',
    body: {transactionId: 'cb462589-19b3-43c5-9c3d-e8fe7dd0dd69', confirmedRecipient: true},
  }), {code: 'FORBIDDEN'});
  assert.equal(bankReads, 0);
});
