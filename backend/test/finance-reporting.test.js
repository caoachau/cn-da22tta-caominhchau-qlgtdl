import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportCsv, summarizeFinance, vietnamWindow } from '../src/finance/reporting.js';
import { resolveBookingDispute } from '../src/finance/fulfillment-money.js';

test('Phase 07 financial example separates accrued fees, cash, operating cost and reserves', t => {
  const day='2026-12-14';
  const facts={
    bookingRows:[{day,booking_vnd:'400000000',booking_count:50,cancelled_count:0,disputed_count:0}],
    bookingKinds:[],orderTasks:[],
    charges:[{day,recognized_vnd:String(50*100000)}],
    paidFees:[{day,paid_vnd:'6000000'}],
    service:[{day,service_vnd:'400000000'}],
    expenseFacts:[{day,category:'INFRASTRUCTURE',kind:'RECOGNIZED',amount_vnd:'10000000'}],
    ledger:[
      {day,from_account:'FUNDING_INPUT',to_account:'PENDING_SERVICE',amount_vnd:'400000000'},
      {day,from_account:'PENDING_SERVICE',to_account:'PLATFORM_FEE',amount_vnd:String(400000000*3/100)},
      {day,from_account:'PENDING_SERVICE',to_account:'HOUSEHOLD_DUE',amount_vnd:'388000000'},
      {day,from_account:'HOUSEHOLD_DUE',to_account:'PAYOUT_RESERVED',amount_vnd:'250000000'},
      {day,from_account:'PAYOUT_RESERVED',to_account:'PAYOUT_SENT',amount_vnd:'100000000'},
    ],
    balances:[
      {from_account:'PENDING_SERVICE',to_account:'HOUSEHOLD_DUE',amount_vnd:'388000000'},
      {from_account:'HOUSEHOLD_DUE',to_account:'PAYOUT_RESERVED',amount_vnd:'250000000'},
      {from_account:'PAYOUT_RESERVED',to_account:'PAYOUT_SENT',amount_vnd:'100000000'},
    ],
  };
  const report=summarizeFinance(facts);
  const expected={periodicRevenueVnd:'5000000',periodicPaidVnd:'6000000',transactionRevenueVnd:'12000000',
    netRevenueVnd:'17000000',expenseVnd:'10000000',profitVnd:'7000000',customerPaidVnd:'400000000',payoutSentVnd:'100000000'};
  for(const [key,amount] of Object.entries(expected))assert.equal(report.period[key],amount,key);
  assert.equal(report.balances.HOUSEHOLD_DUE,'138000000');
  assert.equal(report.balances.PAYOUT_RESERVED,'150000000');
  const receipts=[{day,received:'406000000',unmatched:'0'}];
  const cashWindow={opening:'800000',outbound:'100000000',closing:'306800000'};
  const matched=summarizeFinance({...facts,bankIn:receipts,cashWindow});
  assert.equal(matched.reconciliation.differenceVnd,'0');
  assert.equal(matched.reconciliation.inboundVnd,'406000000');
  assert.equal(matched.reconciliation.closingVnd,'306800000');
  const missing=summarizeFinance({...facts,bankIn:receipts,cashWindow:{...cashWindow,outbound:0,closing:'406800000'}});
  assert.equal(missing.reconciliation.differenceVnd,'100000000');
  const [header,row]=reportCsv({...report,source:'DEMO',asOf:`${day}T08:00:00Z`}).trim().split('\r\n');
  const values=Object.fromEntries(header.split(',').map((column,index)=>[JSON.parse(column),JSON.parse(row.split(',')[index])]));
  for(const [key,amount] of Object.entries(expected))assert.equal(values[key],amount,key);
  const nextDay='2026-12-15';
  facts.ledger.push({day:nextDay,from_account:'PLATFORM_FEE',to_account:'REFUND_DUE',amount_vnd:'100000'});
  const updated=summarizeFinance(facts);
  assert.equal(updated.series[0].profitVnd,'7000000');
  assert.equal(updated.series[1].profitVnd,'-100000');
  assert.equal(updated.period.refundSentVnd,'0');
  t.diagnostic(`PHASE07_ACCOUNTING_EXAMPLE ${JSON.stringify({source:'UNIT_TEST_FACTS',period:report.period,
    afterAdjustment:{on:nextDay,revenueReductionVnd:updated.series[1].revenueReductionVnd,refundSentVnd:updated.period.refundSentVnd}})}`);
});

test('report boundaries use Vietnam dates and exclude the next day', () => {
  const date='2026-12-14';
  const window=vietnamWindow({from:date,to:date},new Date('2026-12-16T12:00:00.000Z'));
  assert.equal(window.from.toISOString(),'2026-12-13T17:00:00.000Z');
  assert.equal(window.until.toISOString(),'2026-12-14T17:00:00.000Z');
});

test('a settled production dispute cannot post a refund without an approved source of funds', async () => {
  const row={id:'5',terms_snapshot:{contract:{providerPaymentPolicy:{source:'PLATFORM_VERIFIED'}}}};
  const dispute={complaint_id:'12',book_id:'7',locked_funds:{}};
  const tx={
    bookForBooking:async()=>({id:'7',source:'PLATFORM_VERIFIED'}),
    journal:async()=>[],
    financeReservations:async()=>[],
    settlements:async()=>[{service_vnd:'400000'}],
    decideDispute:async()=>assert.fail('The dispute must remain open'),
    addObligationDecision:async()=>assert.fail('An unfunded refund must not be posted'),
  };
  await assert.rejects(resolveBookingDispute(tx,{row,actor:{id:'1'},at:new Date()},dispute,{
    decision:'FULL_REFUND',responsibility:'HOUSEHOLD',reason:'Khoản hoàn sau giải ngân',
  }),{code:'REFUND_POLICY_REQUIRED'});
});
