import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDatabase} from '../src/database.js';
import {createAuthRepository} from '../src/auth/repository.js';
import {createTokenCodec,hashRefreshToken} from '../src/auth/tokens.js';
import {authOptions} from '../src/config/auth.js';
import {createAuthService} from '../src/auth/service.js';

if(!process.argv.includes('--apply-primary'))throw Error('Use --apply-primary to add demo data to the configured database');
const directory=path.dirname(fileURLToPath(import.meta.url));
const workspace=path.resolve(directory,'../..');
const database=createDatabase();
let session;
const demoSessions=[];
try{
  await database.check();
  const repository=createAuthRepository(database);
  const user=await database.withConnection(async connection=>{
    const [rows]=await connection.execute("SELECT id,role FROM users WHERE role='ADMIN' AND status='ACTIVE' AND disabled_at IS NULL ORDER BY id LIMIT 1");
    if(!rows.length)throw Error('No active administrator');
    return rows[0];
  });
  session=await repository.transaction(tx=>tx.createSession(user.id,hashRefreshToken(randomBytes(32).toString('hex')),new Date(Date.now()+15*60000)));
  const {accessToken}=await createTokenCodec(authOptions()).sign(user,session);
  const auth=createAuthService({repository,options:authOptions()});
  const accounts={};
  const emails=[
    ...['khach1','khach2','khach3','con-chim','long-tri','van-hoa-khmer','bien-ba-dong','nhom1','nhom2','nhom3','nhom4','cho-duyet','can-bo-sung'],
  ];
  for(const name of emails){
    const email=name+'.travinh@example.invalid';
    const input={email,password:'NepDemo2026!TraVinh'};
    const exists=await repository.read(tx=>tx.findUserByEmail(email));
    const credentials=exists?await auth.login(input):await auth.register({...input,displayName:name+' (demo)'});
    const identity=await auth.authenticate(credentials.accessToken);
    demoSessions.push(identity.sessionId);
    accounts[email]=credentials;
  }
  const env={
    ...process.env,
    NEP_DEMO_API_BASE:'http://127.0.0.1:5000/api/v1',
    NEP_DEMO_ADMIN_TOKEN:accessToken,
    NEP_DEMO_SESSIONS:JSON.stringify(accounts),
    NEP_DEMO_PHOTO_DIRECTORY:path.join(workspace,'.cache/tra-vinh-real-photos'),
  };
  async function run(script,extra={}){
    const code=await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,[path.join(directory,script)],{cwd:workspace,env:{...env,...extra},stdio:'inherit'});
      child.once('error',reject);
      child.once('exit',resolve);
    });
    if(code!==0)throw Error('Demo import stopped at '+script);
  }
  for(const key of ['con-chim','long-tri','van-hoa-khmer','bien-ba-dong']){
    await run('seed-tra-vinh-demo.cjs',{NEP_DEMO_HOUSEHOLD_KEY:key});
  }
  await run('complete-tra-vinh-demo.cjs');
  console.log('Primary Tra Vinh demo import completed');
}finally{
  if(session)await database.withConnection(connection=>connection.execute('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE id=?',[session.id]));
  for(const id of demoSessions)await database.withConnection(connection=>connection.execute('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE id=?',[id]));
  await database.close();
}
