const maxOrderVnd=999999999999999;

export const payoutTotal=rows=>rows.reduce((sum,row)=>sum+BigInt(row.amountVnd),0n);
export function summarizePayout(rows){
  const sum=field=>rows.reduce((result,row)=>result+BigInt(row[field]),0n);
  const service=sum('serviceVnd'),fee=sum('feeVnd'),compensation=sum('compensationVnd'),offset=sum('offsetVnd');
  const amount=payoutTotal(rows);
  return {service,fee,compensation,offset,amount,other:amount-service+fee-compensation+offset};
}

// The order limits also apply when a household has many small settlements.
export function preparePayouts(groups){
  const orders=[];
  for(const group of groups){
    let item;
    for(const row of group.eligible){
      if(!item||item.rows.length===20||item.body.expectedAmountVnd+row.amountVnd>maxOrderVnd){
        item={householdId:group.householdId,name:group.name,bank:group.bank,last4:group.last4,rows:[],body:{
          kind:'PAYOUT',bookingIds:[],expectedLines:[],expectedAmountVnd:0,recipientVersion:group.recipientVersion,
          idempotencyKey:crypto.randomUUID(),
        }};
        orders.push(item);
      }
      item.rows.push(row);
      item.body.bookingIds.push(row.id);
      item.body.expectedLines.push({bookingId:row.id,settlementId:row.settlementId,amountVnd:row.amountVnd});
      item.body.expectedAmountVnd+=row.amountVnd;
    }
  }
  return orders;
}

export function mergePayoutResults(previous,current){
  return [...new Map([...previous,...current].map(row=>[row.id,row])).values()];
}
