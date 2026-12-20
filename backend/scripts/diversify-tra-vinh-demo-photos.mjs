import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {createDatabase} from '../src/database.js';
import {createAuthRepository} from '../src/auth/repository.js';
import {createTokenCodec,hashRefreshToken} from '../src/auth/tokens.js';
import {authOptions} from '../src/config/auth.js';
import {profileSchema} from '../src/households/schemas.js';
import {roomProfileSchema} from '../src/rooms/schemas.js';
import {serviceProfileSchema} from '../src/services/schemas.js';
import {placeProfileSchema} from '../src/catalog/schemas.js';
import {productProfile} from '../src/content/products.js';

if(!process.argv.includes('--apply-primary'))throw Error('Use --apply-primary to replace only seeded demo photographs');
const manifest=JSON.parse(await fs.readFile(new URL('../../.cache/tra-vinh-diverse-photos/manifest.json',import.meta.url),'utf8'));
const marker='Bộ ảnh minh họa riêng – Trà Vinh 2026 (v2).';
const plans=[
 {email:'con-chim',household:[2,3,4,93],place:[3,4,93],rooms:[[38,164],[174,169]],services:[[157,93,4],[155,129,54],[147,65,59]],products:[[68,74],[69,75]]},
 {email:'long-tri',household:[6,25,96,44],place:[17,25,96],rooms:[[165,44],[166,164]],services:[[25,96,100],[129,54,147],[65,139,151]],products:[[70,76],[71,73]]},
 {email:'van-hoa-khmer',household:[10,11,8,103],place:[11,8,9],rooms:[[114,169],[183,164]],services:[[103,108,100],[54,147,129],[148,64,59]],products:[[74,68],[75,69]]},
 {email:'bien-ba-dong',household:[156,158,159,94],place:[159,156,158],rooms:[[128,182],[127,169]],services:[[94,97,156],[139,55,129],[151,66,147]],products:[[76,70],[73,71]]},
];
const activePlans=plans.filter(p=>!process.env.NEP_DEMO_HOUSEHOLD_KEY||process.env.NEP_DEMO_HOUSEHOLD_KEY===p.email);
for(const plan of activePlans)for(const index of [...plan.household,...plan.place,...plan.rooms.flat(),...plan.services.flat(),...plan.products.flat()])if(!manifest[index])throw Error('Photograph not downloaded '+index);
const covers=plans.flatMap(p=>[p.household[0],p.place[0],...p.rooms.map(x=>x[0]),...p.services.map(x=>x[0]),...p.products.map(x=>x[0])]);
if(new Set(covers).size!==covers.length)throw Error('Duplicate cover photograph in plan');
const db=createDatabase(),sessions=[];
const repository=createAuthRepository(db),codec=createTokenCodec(authOptions());
const base='http://127.0.0.1:5000/api/v1';
const backups=[],published=[];
let writes=Promise.resolve();
const saveJson=(file,data)=>{const contents=JSON.stringify(data,null,2);writes=writes.then(()=>fs.writeFile(file,contents));return writes;};
try{published.push(...JSON.parse(await fs.readFile(new URL('../../.cache/tra-vinh-diverse-photos/published.json',import.meta.url),'utf8')));}catch{}
const backupFile=new URL('../../.cache/tra-vinh-diverse-photos/before-'+Date.now()+'.json',import.meta.url);
async function token(email){
 const user=await repository.read(tx=>tx.findUserByEmail(email));
 if(!user||user.status!=='ACTIVE')throw Error('Active demo owner not found '+email);
 const session=await repository.transaction(tx=>tx.createSession(user.id,hashRefreshToken(randomBytes(32).toString('hex')),new Date(Date.now()+3600000)));
 sessions.push(session.id);
 return (await codec.sign(user,session)).accessToken;
}
async function api(path,access,body,method=body?'POST':'GET'){
 const response=await fetch(base+path,{method,headers:{Authorization:'Bearer '+access,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const json=await response.json();if(!response.ok)throw Error(method+' '+path+' '+response.status+' '+json.error?.code+' '+JSON.stringify(json.error?.details??[]));
 return json.data;
}
function credits(indices){return marker+' Ảnh chụp thật dùng tham khảo cho dữ liệu demo, không phải ảnh xác minh của hộ. '+[...new Set(indices)].map(n=>{
 const p=manifest[n];return p.title+' — '+p.author+' — '+p.license+' — '+p.url+' — '+p.licenseUrl;
}).join('\n')+'\nẢnh được thu nhỏ và chuyển định dạng để hiển thị.';}
const ref=p=>({revisionId:p.revisionId,version:p.version});
async function replace(route,kind,access,admin,indices){
 let data=await api(route,access);
 if(data.profile.body.includes(marker)&&data.profile.status==='APPROVED'){console.log('Already updated',kind,data.profile.title);return;}
 const original=await api(route+'/images',access);
 backups.push({route,data,media:original});await saveJson(backupFile,backups);
 const schema={households:profileSchema,places:placeProfileSchema,rooms:roomProfileSchema,services:serviceProfileSchema,products:productProfile}[kind];
 const fields=Object.fromEntries(Object.keys(schema.shape).map(key=>[key,data.profile[key]]));
 fields.body=fields.body.split('Nguồn ảnh chụp thật')[0].split(marker)[0].trim()+'\n\n'+credits(indices);
 const input=schema.parse(fields);
 data=await api(route+'/profile',access,{...input,...ref(data.profile)},'PUT');
 let media=await api(route+'/images',access);
 for(const image of [...media.images,...(media.avatar?[media.avatar]:[])]){
  media=await api(route+'/images/'+image.id,access,{...ref(media),expectedToken:media.mediaToken},'DELETE');
 }
 const buffers=await Promise.all((kind==='households'?[indices[0],...indices]:indices).map(n=>fs.readFile(new URL('../../'+manifest[n].file,import.meta.url))));
 const query=new URLSearchParams({revisionId:media.revisionId,version:String(media.version),expectedToken:media.mediaToken,sizes:buffers.map(b=>b.length).join(','),cover:'1',batchKey:randomBytes(16).toString('hex'),...(kind==='households'?{avatar:'true'}:{})});
 const response=await fetch(base+route+'/images/batch?'+query,{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/octet-stream'},body:Buffer.concat(buffers)});
 const uploaded=await response.json();if(!response.ok)throw Error('Photograph batch '+route+' '+uploaded.error?.code);
 const submission={...ref(data.profile),...(kind==='rooms'?{pricingToken:data.room.pricingToken}:{}),...(kind==='services'?{offersToken:data.offersToken}:{})};
 await api(route+'/submissions',access,submission);
 const reviewRoute=kind==='households'?'/admin/household-applications/':kind==='places'?'/admin/place-submissions/':kind==='rooms'?'/admin/room-submissions/':kind==='services'?'/admin/service-submissions/':'/admin/product-submissions/';
 await api(reviewRoute+data.profile.revisionId+'/review',admin,{version:data.profile.version,decision:'APPROVED'});
 const entry={route,kind,title:data.profile.title,revisionId:data.profile.revisionId,images:indices.map(index=>({index,title:manifest[index].title,url:manifest[index].url})),cover:indices[0]};
 const prior=published.findIndex(row=>row.title===entry.title&&row.kind===entry.kind);
 if(prior>=0)published[prior]=entry;else published.push(entry);
 await saveJson(new URL('../../.cache/tra-vinh-diverse-photos/published.json',import.meta.url),published);
 console.log('Published',kind,data.profile.title,'gallery',indices.length,'cover',indices[0]);
}
try{
 const adminEmail=await db.withConnection(async c=>(await c.execute("SELECT email FROM users WHERE role='ADMIN' AND status='ACTIVE' AND disabled_at IS NULL ORDER BY id LIMIT 1"))[0][0]?.email);
 if(!adminEmail)throw Error('No administrator');
 async function updatePlan(plan){
  const admin=await token(adminEmail),access=await token(plan.email+'.travinh@example.invalid');
  await replace('/households/me','households',access,admin,plan.household);
  for(const [kind,selections] of [['places',[plan.place]],['rooms',plan.rooms],['services',plan.services],['products',plan.products]]){
   const rows=(await api('/households/me/'+kind+'?pageSize=100',access)).items;
   const singular={places:'place',rooms:'room',services:'service',products:'product'}[kind];
   if(rows.length!==selections.length)throw Error('Unexpected demo record count '+plan.email+' '+kind);
   rows.sort((a,b)=>Number(a[singular]?.id??a.id)-Number(b[singular]?.id??b.id));
   for(const [index,row] of rows.entries())await replace('/households/me/'+kind+'/'+(row[singular]?.id??row.id),kind,access,admin,selections[index]);
  }
 }
 const queue=[...activePlans];
 const workers=await Promise.allSettled(Array.from({length:Math.min(2,queue.length)},async()=>{
  while(queue.length)await updatePlan(queue.shift());
 }));
 const failed=workers.find(result=>result.status==='rejected');
 if(failed)throw failed.reason;
 console.log('Finished:',published.length,'published records with individual cover photographs; original revisions retained.');
}finally{
 for(const id of sessions)await db.withConnection(c=>c.execute('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE id=?',[id]));
 await db.close();
}
