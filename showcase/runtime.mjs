import assert from 'node:assert/strict';
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdir, readFile, readdir, rename, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {parseEnv} from 'node:util';
import {createRuntime} from '../task2-data-implementation/runtime-services.mjs';
import {createTestDatabase} from '../backend/test/support/mysql.js';
import {quoteTestSchema, testDatabaseOptions} from '../backend/test/support/config.js';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const mysql = require('mysql2/promise');
const root = new URL('../', import.meta.url);
export const origin = 'http://127.0.0.1:5091';
export const dateInVietnam = (date = new Date()) => new Intl.DateTimeFormat('sv-SE',
  {timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'}).format(date);
export const dayPattern = /^20\d{2}-\d{2}-\d{2}$/;
export const digest = input => createHash('sha256').update(input).digest('hex');
export const stateDirectory = day => new URL('.cache/nep-showcase/' + day + '/', root);
export const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
export async function saveJson(file, value) {
  const temporary = new URL(file.href + '.tmp');
  await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', {mode: 0o600});
  await rename(temporary, file);
}
export const operator = {email:'quantri@nep.example.invalid',name:'Quản trị Nếp.'};

async function start(day) {
  process.env.NODE_ENV ??= 'test';
  assert.equal(process.env.NODE_ENV, 'test');
  assert.ok(dayPattern.test(day) && dateInVietnam(new Date(day+'T12:00:00+07:00')) === day);
  assert.ok(!Object.keys(process.env).some(key => key.startsWith('SEPAY_') ||
    (key === 'NEP_PAYMENT_MODE' && process.env[key])), 'Remove live payment settings from this shell');
  const primary = parseEnv(await readFile(new URL('backend/.env', root), 'utf8'));
  const env = {NODE_ENV:'test', DATABASE_URL:primary.DATABASE_URL};
  const options = testDatabaseOptions(env);
  assert.equal(options.host, '127.0.0.1');
  assert.equal(options.port, 33307);
  const directory = stateDirectory(day);
  await mkdir(directory, {recursive:true});
  const path = new URL('instance.json', directory);
  const migrations = new URL('backend/migrations/', root);
  const names = (await readdir(migrations)).filter(x => /^\d+_.+\.sql$/.test(x) && !x.startsWith('001')).sort();
  const currentMigrationHash = createHash('sha256');
  for (const name of names) currentMigrationHash.update(name).update(await readFile(new URL(name,migrations)));
  const migrationHash = currentMigrationHash.digest('hex');
  const control = await mysql.createConnection(options);
  let instance;
  try {
    const [[server]] = await control.query('SELECT @@server_uuid uuid, VERSION() version');
    assert.match(server.version, /^8\.4\./);
    try { instance = await readJson(path); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const created = await createTestDatabase(env, {schema:'survey'});
      try {
        const [[marker]] = await control.query('SELECT run_token,migration_hash FROM '+quoteTestSchema(created.name)+'.__test_harness');
        assert.equal(marker.migration_hash,migrationHash);
        instance = {day, schema:created.name, markerHash:digest(marker.run_token), migrationHash, server:server.uuid,
          driver:'MOCK', password:randomBytes(20).toString('base64url'), jwtSecret:randomBytes(48).toString('base64url'),
          localKey:randomBytes(32).toString('hex')};
        await saveJson(path,instance);
        await created.dispose({keep:true});
      } catch (failure) { await created.dispose(); throw failure; }
    }
    const [[marker]] = await control.query('SELECT run_token,migration_hash FROM '+quoteTestSchema(instance.schema)+'.__test_harness');
    assert.equal(digest(marker.run_token),instance.markerHash);
    assert.deepEqual([instance.day,instance.server,instance.migrationHash,marker.migration_hash,instance.driver],
      [day,server.uuid,migrationHash,migrationHash,'MOCK']);
  } finally { await control.end(); }
  const pool = mysql.createPool({...options,database:instance.schema,connectionLimit:8});
  // A single holding connection prevents duplicate runtimes for the same seed.
  const lock = await pool.getConnection();
  const [[owner]] = await lock.execute('SELECT GET_LOCK(?,0) acquired',['nep-showcase:'+instance.schema]);
  if (Number(owner.acquired)!==1) { lock.release(); await pool.end(); throw Error('Showcase already running'); }
  let clock = null;
  const services = await createRuntime({load:(name,opts)=>import(new URL(name,root),opts),pool,instance,operator,
    clockNow:()=>clock,origin,useProofCalendarClock:true,media:new URL('media/',directory),
    allowedOrigins:[origin,'http://127.0.0.1:5191','http://127.0.0.1:5193','http://127.0.0.1:5197']});
  const send = (response,status,data) => response.writeHead(status,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(data));
  const server = createServer(async (req,res) => {
    if (!req.url.startsWith('/__showcase/')) return services.app(req,res);
    const given = Buffer.from(String(req.headers['x-nep-showcase-key']??''));
    const expected = Buffer.from(instance.localKey);
    if (given.length!==expected.length || !timingSafeEqual(given,expected)) return send(res,403,{});
    try {
      if (req.url==='/__showcase/identity' && req.method==='GET') {
        const {schema,day,markerHash,migrationHash,driver} = instance;
        return send(res,200,{schema,day,markerHash,migrationHash,driver});
      }
      if (req.method!=='POST') return send(res,405,{});
      let body='';
      for await (const chunk of req) { body+=chunk; if(body.length>4096)return send(res,413,{}); }
      const data=JSON.parse(body||'{}');
      if (req.url==='/__showcase/clock') {
        assert.ok(data.now===null || !Number.isNaN(Date.parse(data.now)));
        clock=data.now===null?null:new Date(data.now);
        return send(res,200,{changed:true});
      }
      if (req.url==='/__showcase/session') {
        assert.match(data.email,/^[a-z0-9.-]+@nep\.example\.invalid$/);
        const input={email:data.email,password:instance.password};
        const existing=await services.authRepository.read(tx=>tx.findUserByEmail(data.email));
        if (!existing) await services.authService.register({...input,displayName:data.name,phone:'0000000000'});
        return send(res,200,await services.authService.login(input));
      }
      send(res,404,{});
    } catch (error) { send(res,400,{code:error.code??'SHOWCASE_SETUP_FAILED'}); }
  });
  const stop = async () => {
    await services.stop();
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    lock.release();
    await pool.end();
  };
  try {
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(5091,'127.0.0.1',resolve);});
  } catch (error) { await stop(); throw error; }
  process.once('SIGINT',()=>void stop());
  process.once('SIGTERM',()=>void stop());
  console.log(JSON.stringify({origin,day,schema:instance.schema,mode:instance.driver}));
}
if (process.argv[2] === 'serve') await start(process.argv[3] ?? dateInVietnam());
