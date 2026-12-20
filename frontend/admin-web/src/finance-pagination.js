export async function collectFinancePages(fetchPage){
  const rows=[],seen=new Set();
  let before;
  do{
    const {items,nextBefore}=await fetchPage(before);
    rows.push(...items);
    if(!nextBefore)break;
    if(seen.has(nextBefore))throw Error('Máy chủ trả lại trang đã tải.');
    seen.add(nextBefore);
    before=nextBefore;
  }while(before);
  return rows;
}

export function profitBar(value,max){
  const magnitude=value<0n?-value:value;
  const percent=Number(magnitude*5000n/max)/100;
  return {left:value<0n?50-percent:50,width:percent,negative:value<0n};
}
