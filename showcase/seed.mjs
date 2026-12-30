import assert from 'node:assert/strict';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {households, categories, services, rooms, guests, products, articles} from './catalog.mjs';
import {dateInVietnam, digest, operator, origin, readJson, saveJson, stateDirectory} from './runtime.mjs';

const day = process.argv[2] ?? dateInVietnam();
const directory = stateDirectory(day);
const instance = await readJson(new URL('instance.json',directory));
const localHeaders = {'x-nep-showcase-key':instance.localKey,'content-type':'application/json'};
const call = async (path, {method='GET', token, body, local=false, type}={}) => {
  const response = await fetch(origin + (local ? '' : '/api/v1') + path, {
    method, redirect:'error', signal:AbortSignal.timeout(30000),
    headers:local ? localHeaders : {...(token && {authorization:'Bearer '+token}),
      ...(body !== undefined && {'content-type':type??'application/json'})},
    body:Buffer.isBuffer(body)?body:body===undefined?undefined:JSON.stringify(body),
  });
  const result=await response.json();
  if (!response.ok) {
    const fields = Array.isArray(result.error?.details)
      ? result.error.details.map(detail=>detail.path??detail.field).filter(Boolean).join(', ') : '';
    const error = new Error(method+' '+path.split('?')[0]+': '+response.status+' '+(result.error?.code??result.code??'UNKNOWN')+' '+fields);
    error.status=response.status;
    throw error;
  }
  return local ? result : result.data;
};
const setup=(action,body)=>call('/__showcase/'+action,{local:true,method:'POST',body});
const identity=await call('/__showcase/identity',{local:true});
for (const key of ['schema','day','markerHash','migrationHash','driver']) assert.equal(identity[key],instance[key]);
assert.match(identity.schema,/^ctp_test_\d+_[0-9a-f]{16}$/);
assert.equal(identity.driver,'MOCK');
const seedVersion=digest(await readFile(new URL('catalog.mjs',import.meta.url)));
const checkpoint=new URL('checkpoint.json',directory);
const state=await readJson(checkpoint).catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return {identity,seedVersion,steps:{},media:{}};
});
assert.deepEqual(state.identity,identity);
assert.equal(state.seedVersion,seedVersion,'Catalog was revised. Choose a new date or reconcile this instance before retrying');
const key = (...values) => digest([identity.schema,...values].join(':')).slice(0,32);
async function once(name, action, {retrySafe=false}={}) {
  const previous=state.steps[name];
  if(previous?.done) return previous.value;
  assert.ok(!previous||retrySafe, 'Previous write needs reconciliation: '+name);
  state.steps[name]={pending:true};
  await saveJson(checkpoint,state);
  try {
    const value=await action();
    state.steps[name]={done:true,value};
    await saveJson(checkpoint,state);
    return value;
  }catch(error){
    if(error.status>=400&&error.status<500){delete state.steps[name];await saveJson(checkpoint,state);}
    throw error;
  }
}
const get=(path,token)=>call(path,{token});
const post=(path,token,body)=>call(path,{method:'POST',token,body});
const put=(path,token,body)=>call(path,{method:'PUT',token,body});
const patch=(path,token,body)=>call(path,{method:'PATCH',token,body});
const email = slug => slug+'@nep.example.invalid';
const login = async (slug,name) => (await setup('session',{email:email(slug),name})).accessToken;
const admin = await login('quantri',operator.name);
assert.equal((await get('/admin/finance/receipts',admin)).source,'DEMO');
const localDay = offset => new Date(Date.parse(day+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
const localTime = (offset, time) => localDay(offset)+'T'+time+':00+07:00';
const clock = now => setup('clock',{now});
const ownerRoot='/households/me';
const phone='0000000000';
const tokenOf=new Map(), homeId=new Map(), placeId=new Map(), ownerOf=new Map(), offerOf=new Map();
const assetRoot = new URL('../.cache/tra-vinh-diverse-photos/',import.meta.url);
const assetManifest = await readJson(new URL('photo-sources.json',import.meta.url));
const mediaDirectory = new URL('attributed-assets/',directory);
await mkdir(mediaDirectory,{recursive:true});
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const sharp = require('sharp');
const blocks = [];

async function photo(number) {
  const item=assetManifest[number];
  assert.ok(item?.author&&item?.license&&item?.url,'Missing photo attribution: '+number);
  const source=new URL(number+'.jpg',assetRoot);
  const preserved=new URL(number+'.jpg',mediaDirectory);
  const original=await readFile(preserved).catch(async missing=>{
    if(missing.code!=='ENOENT')throw missing;
    try {await copyFile(source,preserved);}
    catch(error) {
      if(error.code!=='ENOENT')throw error;
      const download=async url=>fetch(url,{signal:AbortSignal.timeout(25000),
        headers:{'user-agent':'NepShowcase/1.0 (community-tourism image attribution)'}}).catch(()=>null);
      let response=await download(item.download);
      if(!response?.ok && item.thumbnail)response=await download(item.thumbnail);
      if(!response?.ok)throw Object.assign(new Error('Cannot download photo '+number),{code:'PHOTO_SOURCE_UNAVAILABLE'});
      await writeFile(preserved,Buffer.from(await response.arrayBuffer()));
    }
    return readFile(preserved);
  });
  const input=await sharp(original).rotate().resize(1250,1000,{fit:'inside',withoutEnlargement:true}).webp({quality:80}).toBuffer();
  state.media[number]={subject:item.title,author:item.author,license:item.license,licenseUrl:item.licenseUrl,
    source:item.url,sourceCopy:preserved.pathname.split('/').at(-1),sha256:digest(original),
    usage:'Ảnh minh họa hoặc ảnh địa danh trong bài viết. Không xác nhận ảnh là cơ sở của hộ hư cấu.',
    alterations:'Giảm kích thước và chuyển WebP. Giữ nguyên tỷ lệ.'};
  return input;
}
async function gallery(name,path,token,numbers,{avatar=false}={}) {
  if (!numbers.length) return [];
  const images=await once(name+'/images',async()=>{
    const current=await get(path+'/images',token);
    if (current.images.length) return current.images;
    const bytes=await Promise.all(numbers.map(photo));
    const q=new URLSearchParams({revisionId:current.revisionId,version:current.version,
      expectedToken:current.mediaToken,sizes:bytes.map(x=>x.length).join(','),cover:'1',
      ...(avatar&&{avatar:'true'}),batchKey:key(name,'images')});
    return (await call(path+'/images/batch?'+q,{method:'POST',token,body:Buffer.concat(bytes),
      type:'application/octet-stream'})).images;
  },{retrySafe:true});
  return images;
}
const profiles={place:['places','place-submissions'],room:['rooms','room-submissions'],
  service:['services','service-submissions'],product:['products','product-submissions']};
async function approve(name,path, token, review) {
  return once(name+'/approve',async()=>{
    let current=await get(path,token);
    let profile=current.profile;
    if(profile.status==='APPROVED')return {id:profile.revisionId};
    if(profile.status!=='PENDING'){
      await post(path+'/submissions',token,{revisionId:profile.revisionId,version:profile.version,
        ...(current.offersToken&&{offersToken:current.offersToken}),
        ...(current.room?.pricingToken&&{pricingToken:current.room.pricingToken})});
      current=await get(path,token);
      profile=current.profile;
    }
    if(profile.status!=='APPROVED')await post('/admin/'+review+'/'+profile.revisionId+'/review',admin,
      {version:profile.version,decision:'APPROVED'});
    return {id:profile.revisionId};
  });
}
async function create(kind,name,owner,payload,pictures,prepare) {
  const [plural,review]=profiles[kind], root=ownerRoot+'/'+plural, token=tokenOf.get(owner);
  const id=await once(name+'/create',async()=>{
    const prior=(await get(root+'?pageSize=100',token)).items.find(row=>(row.profile?.title??row.title)===payload.title);
    const value=prior??await post(root,token,payload);
    return String(value[kind]?.id??value.id);
  });
  const path=root+'/'+id;
  const images=await gallery(name,path,token,pictures);
  if(prepare)await prepare(path,token,images);
  await approve(name,path,token,review);
  return id;
}
async function cooperation(household) {
  const token=tokenOf.get(household.key), path=ownerRoot+'/cooperation';
  await once(household.key+'/cooperation',async()=>{
    let value=await get(path,token);
    if(!value.agreement)await post(path+'/agreement',token,{termsId:value.terms.id});
    if(!value.payout?.verifiedAt){
      const accountNumber='00000000'+String(households.indexOf(household)+1).padStart(2,'0');
      value=await put(path+'/payout-account',token,{bank:'Ngân hàng minh họa',holder:household.name,accountNumber});
      await post('/admin/cooperation/'+homeId.get(household.key)+'/verify-payout',admin,
        {version:value.payout.version,last4:accountNumber.slice(-4)});
    }
    value=await get(path,token);
    if(!value.paidThrough){
      const invoice=value.invoices.find(item=>item.status==='OPEN')??await post(path+'/invoices',token,
        {months:1,idempotencyKey:key(household.key,'agreement-fee')});
      await post('/admin/finance/demo-fees/'+invoice.intentId,admin,
        {amountVnd:invoice.amountVnd,idempotencyKey:key(household.key,'settle-fee')});
    }
    return true;
  });
}

try {
  const categoriesByCode=new Map();
  for(const [kind,code,name] of categories){
    categoriesByCode.set(code,await once('category-id/'+code,async()=>{
      const current=(await get('/admin/categories?kind='+kind+'&pageSize=100',admin)).items.find(row=>row.code===code);
      if(current)return current.id;
      return (await post('/admin/categories',admin,{kind,code,name,isActive:true,reason:'Phân nhóm hoạt động và sản vật địa phương'})).category.id;
    }));
  }
  for(const household of households){
    const [point]=household.places;
    let token=await login(household.key,household.name);
    const id=await once(household.key+'/open',async()=>{
      const existing=await get(ownerRoot,token).catch(error=>{if(error.status!==404)throw error;});
      const result=existing??await post('/households',token,{title:household.name,body:household.story,
        details:{address:point[1],locality:household.area,contactPhone:phone,initialPlaceName:point[1],
          introductionSections:[{heading:'Giờ đón khách',text:'08:00–17:30 theo lịch đã hẹn. Khách lưu trú làm thủ tục từ 14:00.'},
            {heading:'Trước khi đến',text:'Nhắn hộ về giờ đến, số trẻ nhỏ và các thực phẩm cần tránh.'}]}});
      return result.household.id;
    });
    homeId.set(household.key,id);
    await gallery(household.key,ownerRoot,token,household.photos,{avatar:true});
    await approve(household.key,ownerRoot,token,'household-applications');
    token=await login(household.key,household.name);
    tokenOf.set(household.key,token);
    for(const [code,title,image,description] of household.places){
      ownerOf.set(code,household.key);
      placeId.set(code,await create('place','place/'+code,household.key,
        {title,body:description,details:{address:title,locality:household.area,directions:'Nhắn hộ qua Nếp. để thống nhất điểm gặp trước khi đi.',contactPhone:phone}},[image]));
    }
    await clock(localTime(-14,'08:00'));
    await cooperation(household);
    await clock(null);
    console.log('Hộ và điểm phục vụ: '+household.name);
  }
  for(const service of services){
    const owner=ownerOf.get(service.place);
    const menu=service.menu?.map(([name,unitPriceVnd,,description],index)=>({
      key:'mon-'+(index+1),name,unitPriceVnd,description,unit:'phần',isActive:true,resourceFree:true,maxQuantity:18,
    }));
    const configuration={name:menu?'Gọi món theo thực đơn':service.unit?'Thuê theo giờ':'Tham gia theo người',
      pricingType:service.unit?'PER_UNIT':'PER_PERSON',participationMode:'SHARED',unitPriceVnd:service.price,
      minParticipants:1,maxParticipants:service.capacity,
      ...(service.unit&&{unitLabel:service.unit,maxUnits:service.capacity,participantsPerUnit:1,rentalPeriod:'HOUR'}),
      ...(service.category==='CUISINE'&&{mealMode:menu?'MENU':'HOST_CHOICE'}),
      terms:{scopeDescription:service.body,includedItems:service.unit?['Bộ dụng cụ hoặc xe đã chọn']:['Phần phục vụ đã chọn'],
        excludedItems:['Chi phí di chuyển đến nơi hẹn']},addons:menu??[]};
    const pictures=[...new Set([service.photo,...(service.menu?.map(dish=>dish[2])??[])])];
    const id=await create('service','service/'+service.key,owner,
      {title:service.title,body:service.body,categoryId:categoriesByCode.get(service.category),
        defaultPlaceId:placeId.get(service.place),defaultDurationMinutes:service.minutes,
        details:{sessionCapacity:service.capacity,preparationNotes:['Đến đúng giờ và báo trước nhu cầu hỗ trợ.']},initialOffer:configuration},
      pictures,menu?async(path,token,images)=>{
        await once('service/'+service.key+'/dish-photos',async()=>{
          const current=(await get(path,token)).offers[0];
          const addons=menu.map((dish,index)=>({...dish,photoKey:(images[pictures.indexOf(service.menu[index][2])]?.url??'').split('/').at(-1)}));
          if(addons.some(x=>!x.photoKey)) {blocks.push('Ảnh món '+service.title);return false;}
          await put(path+'/offers/'+current.id,token,{configuration:{...configuration,addons},expectedToken:current.token,reason:'Gắn ảnh từng món trong thực đơn'});
          return true;
        });
      }:null);
    const offer=(await get(ownerRoot+'/services/'+id,tokenOf.get(owner))).offers[0];
    offerOf.set(service.key,{id:offer.id,serviceId:id,owner});
  }
  const roomId=new Map();
  for(const [code,place,title,photoId,nightlyPriceVnd,maxGuests,body] of rooms){
    roomId.set(code,await create('room','room/'+code,ownerOf.get(place),
      {title,body,nightlyPriceVnd,maxGuests,placeId:placeId.get(place),checkInTime:'14:00',checkOutTime:'12:00',
        terms:{includedItems:['Khăn tắm','Nước uống'],excludedItems:['Bữa tối']},
        details:{amenities:['Phòng tắm','Wi-Fi','Chỗ để hành lý'],houseRules:['Giữ yên lặng sau 22:00.']}},[photoId]));
  }
  const currentInformation=[
    ...Array.from(homeId,([owner,id])=>['HOUSEHOLD',id,owner]),
    ...Array.from(offerOf.values(),row=>['SERVICE',row.serviceId,row.owner]),
    ...rooms.map(([code,place])=>['ROOM',roomId.get(code),ownerOf.get(place)]),
  ];
  for(const [kind,id,owner] of currentInformation){
    await once('public-information/'+kind+'/'+id,async()=>{
      const path='/information/'+kind+'/'+id;
      const {information}=await get('/public'+path);
      if(!information.confirmedAt){
        await post(ownerRoot+path+'/confirm',tokenOf.get(owner),{expectedToken:information.token});
      }
      return true;
    });
  }
  for(const [code,place,category,title,photoId,price,unit,body] of products){
    const name='product/'+code, owner=ownerOf.get(place);
    const supplement={'mit-phuc':901,'dua-lanh':902,'mat-sau':903}[code];
    const payload={title,body,details:{
      categoryId:categoriesByCode.get(category),
      pricingMode:price?'REFERENCE':'CONTACT',...(price&&{referencePriceVnd:price,priceUnit:unit}),
      availability:'ASK',pickup:'Hẹn nhận tại '+households.flatMap(row=>row.places).find(point=>point[0]===place)[1],
    }};
    const id=await create('product',name,owner,payload,photoId===null?[]:[photoId]);
    if(supplement){
      const token=tokenOf.get(owner),path=ownerRoot+'/products/'+id;
      await once(name+'/photo-revision',async()=>{
        const {profile}=await get(path,token);
        if(profile.status==='APPROVED' && !(await get(path+'/images',token)).images.length){
          await put(path+'/profile',token,{...payload,revisionId:profile.revisionId,version:profile.version});
        }
        return true;
      });
      try {
        await gallery(name+'/additional',path,token,[supplement]);
        await approve(name+'/additional',path,token,profiles.product[1]);
      } catch(error) {
        if(error.code!=='PHOTO_SOURCE_UNAVAILABLE')throw error;
        blocks.push('Nguồn ảnh tạm thời không tải được cho '+title);
      }
    }
  }
  for(const [code,owner,title,photoId,body] of articles){
    await photo(photoId);
    blocks.push('Ảnh bài '+title+' được lưu trong bộ ảnh. API bài viết hiện chưa có trường ảnh.');
    await once('article/'+code,async()=>{
      const token=tokenOf.get(owner),root=ownerRoot+'/articles';
      let value=(await get(root+'?pageSize=100',token)).items.find(row=>row.title===title);
      value??=(await post(root,token,{kind:'PLACE_STORY',title,body})).article;
      if(value.status==='DRAFT')value=(await post(root+'/'+value.id+'/submit',token,{expectedToken:value.token})).article;
      if(value.status==='PENDING')await post('/admin/article-submissions/'+value.revisionId+'/review',admin,{decision:'APPROVED'});
      return value.id;
    });
  }
  const context={get,post,put,patch,once,key,admin,clock,login,email,phone,identity,localDay,localTime,
    tokenOf,homeId,placeId,ownerOf,offerOf,roomId};
  const operations=await import('./operations.mjs');
  await operations.seedOperations(context);
  for (const [index,number,title,body] of [[1,2,'Một ngày ở miền sông nước','Đặt bữa cơm và một buổi dạo vườn cùng người địa phương.'],
    [2,156,'Cuối tuần ở vùng Trà Vinh','Tìm phòng nghỉ và chọn chuyến đi phù hợp với gia đình.']]){
    await photo(number);
    await once('banner/'+index,()=>post('/admin/home-banners',admin,{title,body,imageUrl:assetManifest[number].thumbnail,
      target:index===1?'services':'rooms',order:index,active:true,startsAt:null,endsAt:null}));
  }
  const publicCounts={};
  for(const group of ['households','places','rooms','services','products','articles','home-banners']){
    const result=await get('/public/'+group+'?pageSize=100');
    publicCounts[group]=result.total??result.items?.length??null;
  }
  await saveJson(new URL('verification.json',directory),{identity,publicCounts,blocks,completed:true});
  await saveJson(new URL('accounts.json',directory),{admin:operator.email,
    households:households.map(row=>({name:row.name,email:email(row.key)})),
    customers:guests.map(([slug,name])=>({name,email:email(slug)})),password:instance.password});
  console.log(JSON.stringify({publicCounts,blocks}));
} finally {
  await clock(null);
  await saveJson(new URL('media-sources.json',directory),state.media);
}
