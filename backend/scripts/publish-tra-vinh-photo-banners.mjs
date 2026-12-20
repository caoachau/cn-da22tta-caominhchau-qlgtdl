import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {createDatabase} from '../src/database.js';
import {createAuthRepository} from '../src/auth/repository.js';
import {createTokenCodec,hashRefreshToken} from '../src/auth/tokens.js';
import {authOptions} from '../src/config/auth.js';

if(!process.argv.includes('--apply-primary'))throw Error('Use --apply-primary');
const metadata=JSON.parse(await fs.readFile(new URL('../../.cache/tra-vinh-real-photos/commons.json',import.meta.url),'utf8'));
const attribution=JSON.parse(await fs.readFile(new URL('../../.cache/tra-vinh-real-photos/manifest.json',import.meta.url),'utf8'));
const db=createDatabase();
let session;
try{
  const repository=createAuthRepository(db);
  const user=await db.withConnection(async connection=>{
    const [rows]=await connection.execute("SELECT id,role FROM users WHERE role='ADMIN' AND status='ACTIVE' AND disabled_at IS NULL ORDER BY id LIMIT 1");
    if(!rows.length)throw Error('No active administrator');
    return rows[0];
  });
  session=await repository.transaction(tx=>tx.createSession(user.id,hashRefreshToken(randomBytes(32).toString('hex')),new Date(Date.now()+900000)));
  const {accessToken}=await createTokenCodec(authOptions()).sign(user,session);
  const api=async(route,body)=>{
    const response=await fetch('http://127.0.0.1:5000/api/v1'+route,{
      method:body?'POST':'GET',
      headers:{Authorization:'Bearer '+accessToken,...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,
    });
    const result=await response.json();
    if(!response.ok)throw Error(result.error?.code??'Banner request failed');
    return result.data;
  };
  const existing=(await api('/admin/home-banners')).items;
  for(const [key,title,target,order] of [
    ['sea','Về miền biển Ba Động','services',0],
    ['eco','Khám phá những góc Trà Vinh','households',1],
  ]){
    if(existing.some(banner=>banner.title===title))continue;
    const source=attribution[key];
    const image=Object.values(metadata.query.pages).find(page=>page.title===source.title).imageinfo[0];
    await api('/admin/home-banners',{
      title,body:'Ảnh '+source.author+' · '+source.license+' · Wikimedia Commons.',
      imageUrl:image.thumburl??image.url,target,order,active:true,startsAt:null,endsAt:null,
    });
  }
  console.log('Published two real-photo Tra Vinh banners');
}finally{
  if(session)await db.withConnection(connection=>connection.execute('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE id=?',[session.id]));
  await db.close();
}
