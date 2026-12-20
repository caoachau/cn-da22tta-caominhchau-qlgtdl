import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const output=join(process.argv[2],'evidence'), base='http://127.0.0.1:5097/api/v1';
const get=async path=>{
 const response=await fetch(base+path,{signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('GET '+path+' '+response.status);
 return (await response.json()).data;
};
const catalog={};
for(const kind of ['households','places','rooms','services','products']){
 const result=await get('/public/'+kind+'?pageSize=50');
 const safeTitle=row=>row.title?.includes('(demo)');
 catalog[kind]=result.items.filter(safeTitle).sort((a,b)=>Number(a.id)-Number(b.id));
}
const {households,places,rooms,services,products}=catalog;
const home=households[0],site=places.find(row=>row.householdId===home.id);
const hostRooms=rooms.filter(row=>row.householdId===home.id);
const hostSvc=services.filter(row=>row.householdId===home.id);
const product=products.find(row=>row.householdId===home.id);
const room=hostRooms[0],service=hostSvc.find(s=>s.offers.some(o=>o.mealMode==='HOST_CHOICE'));
const sampleName=val=>val?.title;
const menu=services.find(s=>s.offers.some(o=>o.mealMode==='MENU'));
const packageSvc=hostSvc.find(s=>s.offers.some(o=>o.pricingType==='FIXED_PACKAGE'));
const slots=await get('/public/services/'+service.id+'/slots?'+new URLSearchParams({
 from:new Date(Math.floor(Date.now()/1000)*1000).toISOString().split('.')[0]+'Z',
 to:new Date(Math.floor(Date.now()/1000)*1000+7*86400000).toISOString().split('.')[0]+'Z'
}));
const offerSchema=o=>({name:o.name,pricingType:o.pricingType,participationMode:o.participationMode,
 unitPriceVnd:o.unitPriceVnd,unitLabel:o.unitLabel,mealMode:o.mealMode??null,
 addons:(o.addons??[]).map(x=>({name:x.name,unitPriceVnd:x.unitPriceVnd,maxQuantity:x.maxQuantity}))});
const shell=row=>({title:sampleName(row),description:row.body,displayLocality:row.details?.locality??row.locality??null});
const projectSvc=x=>({...shell(x),durationMinutes:x.defaultDurationMinutes,offers:x.offers.map(offerSchema)});
const allBanners=await get('/public/home-banners');
const allArticles=await get('/public/articles');
const totalReviews=(await Promise.all(households.map(row=>get('/public/households/'+row.id+'/reviews')))).reduce((sum,x)=>sum+x.total,0);
const sanitized={
 synthetic:true,source:'Public catalogue and slots from existing 5097 loopback demo. No real records and no raw IDs.',
 household:{sampleAlias:'DEMO-HOME-A',...shell(home)},
 venue:{sampleAlias:'DEMO-VENUE-A',...shell(site),hasMapUrl:Boolean(site.details?.mapUrl),hasCoordinates:Boolean(site.details?.coordinates)},
 room:{sampleAlias:'DEMO-ROOM-A',...shell(room),nightlyPriceVnd:room.nightlyPriceVnd,maxGuests:room.maxGuests,checkInTime:room.checkInTime,checkOutTime:room.checkOutTime},
 services:[service,menu,packageSvc].map(projectSvc),
 firstMealSlot:slots.items[0]?{startsAt:slots.items[0].startsAt,endsAt:slots.items[0].endsAt,remainingCapacity:slots.items[0].remainingCapacity}:null,
 product:{...shell(product),referencePriceVnd:product.referencePriceVnd??product.details?.referencePriceVnd,priceUnit:product.priceUnit??product.details?.priceUnit,bookingRole:'INTRODUCTION_ONLY'},
 measured:{articleTotal:allArticles.total,visibleBanners:allBanners.items?.length??(Array.isArray(allBanners)?allBanners.length:null),approvedReviewsAcrossNepQualityHouseholds:totalReviews}
};
if(!sanitized.firstMealSlot||!room.nightlyPriceVnd||!sanitized.services[1].offers.some(x=>x.mealMode==='MENU'&&x.addons.length))throw Error('Sample has missing scope');
await writeFile(join(output,'public-record-examples.json'),JSON.stringify(sanitized,null,2)+'\n');
console.log(JSON.stringify({types:catalog&&Object.keys(catalog),measured:sanitized.measured,menu:sanitized.services[1].offers[0].addons.length}));
