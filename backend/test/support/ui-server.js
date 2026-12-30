// Dedicated UI acceptance server. It can only use the owned test harness database.
// Never load backend/.env or createDatabase(): neither migrations nor fixtures run on Aiven.
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import mysql from 'mysql2/promise';
import {createTestDatabase} from './mysql.js';
import {testDatabaseOptions,HarnessError} from './config.js';
import {apiPort,apiOrigin,adminPort,adminOrigin,hostOrigin,customerOrigin} from './ui-addresses.js';
import {databaseAccess} from '../../src/database.js';
import {createChangeFeed} from '../../src/shared/realtime.js';
import {createApp} from '../../src/app.js';
import {createAuthRepository} from '../../src/auth/repository.js';
import {createAuthService} from '../../src/auth/service.js';
import {authOptions} from '../../src/config/auth.js';
import {hashPassword} from '../../src/auth/passwords.js';
import {createHouseholdRepository} from '../../src/households/repository.js';
import {createHouseholdService} from '../../src/households/service.js';
import {createCatalogRepository} from '../../src/catalog/repository.js';
import {createCatalogService} from '../../src/catalog/service.js';
import {createServiceRepository} from '../../src/services/repository.js';
import {createServiceService} from '../../src/services/service.js';
import {createRoomRepository} from '../../src/rooms/repository.js';
import {createRoomService} from '../../src/rooms/service.js';
import {createContentRepository} from '../../src/content/repository.js';
import {createContentService} from '../../src/content/service.js';
import {createImageStorage} from '../../src/content/storage.js';
import {createCalendarRepository} from '../../src/calendar/repository.js';
import {createCalendarService} from '../../src/calendar/service.js';
import {createBookingRepository} from '../../src/bookings/repository.js';
import {createBookingService,startBookingExpiry} from '../../src/bookings/service.js';
import {demoPaymentOptions} from '../../src/bookings/demo-payment.js';
import {appendFinancePolicy} from '../../src/finance/policy.js';
import demoFinanceTerms from '../../src/finance/demo-policy.json' with {type:'json'};
import {recordDemoCapital} from '../../src/finance/ledger.js';
import {createMockProvider,createSePaySandboxProvider} from '../../src/finance/payment-providers.js';
import {createCooperation,demoCooperationTerms} from '../../src/finance/cooperation.js';
import {createFinanceRouter} from '../../src/finance/router.js';
import {demoFulfillmentPolicy} from '../../src/finance/fulfillment-policy.js';
import {createCustomerRepository} from '../../src/customers/repository.js';
import {createCustomerService} from '../../src/customers/service.js';
import {createCustomerRequestService} from '../../src/customers/requests.js';
import {createLogger} from '../../src/shared/logger.js';

import {createSePayPollingProvider,createSePayPoller,createSePayPollStore,sePayPollingConfig} from '../../src/finance/sepay-polling.js';
import {openSePayTestDatabase} from './sepay-sandbox-state.js';

if(process.env.NODE_ENV!=='test')throw new Error('UI acceptance server requires NODE_ENV=test');
let database,pool,server,mediaDirectory,stopExpiry,recognitionTimer,stopPolling,temporaryMedia;
try {
  const polling=sePayPollingConfig(process.env);
  if(polling?.production)throw new Error('SEPAY_PRODUCTION_FORBIDDEN_IN_TEST_SERVER');
  if(process.argv.includes('--sepay-polling')&&!polling)throw new Error('INVALID_SEPAY_MODE');
  if(polling&&(process.env.NEP_TEST_PAYMENT_PROVIDER||process.env.BOOKING_FINANCE_LEDGER||
    process.env.BOOKING_PAYMENT_MODE||process.env.NEP_TEST_OUTBOUND==='1'))throw new Error('SEPAY_MIXED_MODE');
  database=polling?await openSePayTestDatabase(polling.accountId):await createTestDatabase(process.env,{schema:'survey'});
  pool=mysql.createPool({...testDatabaseOptions(),database:database.name,connectionLimit:8});
  const changeFeed=createChangeFeed(),access=databaseAccess(pool,changeFeed.publish),authRepository=createAuthRepository(access);
  const passwordHash=await hashPassword('Isolated UI test administrator password');
  const uiAdmin=database.reused?null:await authRepository.transaction(tx=>tx.createUser({email:'ui-admin@example.invalid',displayName:'Admin kiểm thử',passwordHash,role:'ADMIN'}));
  const authService=createAuthService({repository:authRepository,options:authOptions({JWT_SECRET:randomBytes(48).toString('base64url')})});
  temporaryMedia=!polling;
  mediaDirectory=temporaryMedia ? await fs.mkdtemp(path.join(os.tmpdir(),'ctp-ui-media-'))
    : fileURLToPath(new URL('../../../.cache/sepay-sandbox/media-'+polling.accountId+'/',import.meta.url));
  if(polling)await fs.mkdir(mediaDirectory,{recursive:true});
  const serviceService=createServiceService({repository:createServiceRepository(access)}),roomService=createRoomService({repository:createRoomRepository(access)});
  const catalogService=createCatalogService({repository:createCatalogRepository(access)});
  const storage=createImageStorage({NODE_ENV:'test',MEDIA_STORAGE_DIR:mediaDirectory});
  const log=createLogger({env:{LOG_LEVEL:'silent'}});
  const demoPaymentPolicy=demoPaymentOptions(process.env);
  const bookingRepository=createBookingRepository(access);
  const providerName=process.env.NEP_TEST_PAYMENT_PROVIDER;
  if(providerName&&!['mock','sepay-sandbox'].includes(providerName))throw new Error('Unknown payment provider');
  const paymentProvider=polling?createSePayPollingProvider(polling):providerName==='mock'?createMockProvider():providerName==='sepay-sandbox'?createSePaySandboxProvider(process.env):null;
  const financeLedgerEnabled=Boolean(paymentProvider)||process.env.BOOKING_FINANCE_LEDGER==='demo';
  const cooperation=paymentProvider&&process.env.NEP_TEST_COOPERATION==='1'?createCooperation({
    repository:bookingRepository,provider:paymentProvider,key:randomBytes(32),
    cutoff:new Date(process.env.NEP_COOPERATION_ENFORCE_FROM??Date.now()),
  }):null;
  const fulfillmentSecret=paymentProvider&&process.env.NEP_TEST_FULFILLMENT==='1'?randomBytes(32):null;
  const outboundOptions=process.env.NEP_TEST_OUTBOUND==='1'?{key:randomBytes(32),permit:id=>String(id)===String(uiAdmin.id),
    ...(process.env.NEP_TEST_DAILY_PAYOUT==='1'?{schedulerActorId:String(uiAdmin.id)}:{})}:null;
  const bookingService=createBookingService({repository:bookingRepository,demoPaymentPolicy,financeLedgerEnabled,paymentProvider,cooperation,
    fulfillmentSecret,fulfillmentStorage:storage,outboundOptions,
    directPublicBooking:process.env.NEP_TEST_DIRECT_CHECKOUT==='1'});
  if(financeLedgerEnabled&&!database.reused){
    const {advancePercent,paymentMinutes}=demoPaymentPolicy??demoFinanceTerms;
    await bookingRepository.transaction(async tx=>{
      const source=paymentProvider?.source??'DEMO';
      await appendFinancePolicy(tx,source,{...demoFinanceTerms,advancePercent,paymentMinutes},new Date(0));
      if(cooperation)await tx.addCooperationTerms({source,effective_at:new Date(0),body:demoCooperationTerms});
      if(fulfillmentSecret)await tx.addFulfillmentPolicy({effective_at:new Date(0),terms:JSON.stringify(demoFulfillmentPolicy)});
      if(process.env.NEP_TEST_PLATFORM_RESERVE_VND){
        const amountVnd=Number(process.env.NEP_TEST_PLATFORM_RESERVE_VND);
        if(!outboundOptions||source!=='DEMO'||!Number.isSafeInteger(amountVnd)||amountVnd<1||amountVnd>999999999999999){
          throw new Error('Invalid isolated Mock reserve');
        }
        await recordDemoCapital(tx,{amountVnd,eventKey:'UI:MOCK_RESERVE',reference:'UI:MOCK_RESERVE',
          reason:'Vốn riêng mô phỏng của môi trường kiểm thử',actorId:uiAdmin.id});
      }
    });
  }
  const app=createApp({authService,changeFeed,workspace:{database:access,storage},logger:log,allowedOrigins:[adminOrigin,`http://localhost:${adminPort}`,apiOrigin,hostOrigin,...(polling?[customerOrigin]:[])],
    contentService:createContentService({repository:createContentRepository(access),storage}),
    householdService:createHouseholdService({repository:createHouseholdRepository(access)}),catalogService,
    customerService:createCustomerService({repository:createCustomerRepository(access),serviceService,roomService,catalogService}),
    customerRequestService:createCustomerRequestService({database:access,serviceService,cooperation,fulfillmentEnabled:Boolean(fulfillmentSecret)}),
    apiRouter:paymentProvider?createFinanceRouter(bookingService,authService,cooperation):undefined,
    bookingService,
    calendarService:createCalendarService({repository:createCalendarRepository(access),serviceService,roomService}),serviceService,roomService});
  const root=path.resolve(process.env.UI_TEST_MOBILE_ROOT??fileURLToPath(new URL('../../../.cache/ui-e2e/mobile/',import.meta.url)));
  const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.ttf':'font/ttf','.otf':'font/otf','.png':'image/png','.jpg':'image/jpeg','.css':'text/css'};
  server=createServer(async(req,res)=>{
    if(req.url==='/__test/shutdown'&&req.method==='POST'){res.end('stopping');setImmediate(()=>stop());return;}
    if(!req.url.startsWith('/mobile/'))return app(req,res);
    try {
      const url=new URL(req.url,'http://localhost'),file=path.resolve(root,`.${decodeURIComponent(url.pathname.slice('/mobile'.length))}`);
      if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
      const target=(await fs.stat(file)).isDirectory()?path.join(file,'index.html'):file;
      res.setHeader('Content-Type',mime[path.extname(target)]??'application/octet-stream');res.end(await fs.readFile(target));
    }catch{res.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(apiPort,'127.0.0.1',resolve);});
  if(polling){
    const connection=await pool.getConnection();
    const store=createSePayPollStore(connection,polling.accountId);
    const pollingAbort = new AbortController();
    let stopped=false,timer,active=Promise.resolve(),owned=false,idleUntil=0;
    const poller=createSePayPoller({config:polling,provider:paymentProvider,store,
      ingest:event=>bookingService.ingestPolledPayment(event),signal:pollingAbort.signal,
      report:code=>console.warn(code)});
    const cycle=async()=>{
      let delay=polling.idleMs;
      try{
        if(!owned)owned=await store.acquire();
        if(owned){
          const remaining=idleUntil-Date.now();
          if(remaining>0&&!await store.pending()){
            delay=Math.min(remaining,polling.pollMs);
          }else{
            idleUntil=0;
            delay=await poller.tick();
            if(delay===polling.idleMs&&paymentProvider.sync.status==='HEALTHY'){
              idleUntil=Date.now()+delay;
              delay=polling.pollMs;
            }
          }
        }
      }catch{console.warn('SEPAY_SYNC_FAILED');}
      if(!stopped)timer=setTimeout(()=>{active=cycle();},Math.min(delay,2_147_483_647));
    };
    stopPolling=async()=>{
      stopped=true;clearTimeout(timer);pollingAbort.abort();await active;
      if(owned)await store.release().catch(()=>{});
      connection.release();
    };
    active=cycle();
  }
  if(demoPaymentPolicy||paymentProvider)stopExpiry=startBookingExpiry(bookingService,log);
  if(cooperation)recognitionTimer=setInterval(()=>cooperation.recognize().catch(()=>console.error('Demo revenue recognition failed')),60000);
  console.log(`Isolated UI test API ready at ${apiOrigin}`);
}catch(error){console.error('UI test server failed to start:',error instanceof HarnessError?error.code:error.code==='EADDRINUSE'?'TEST_PORT_IN_USE':/^(?:INVALID_SEPAY_[A-Z_]+|SEPAY_[A-Z_]+)$/.test(error.message)?error.message:'TEST_SERVER_START_FAILED');await stopPolling?.();await pool?.end();await database?.dispose();process.exitCode=1;}
let stopping=false;
async function stop(){if(stopping)return;stopping=true;clearInterval(recognitionTimer);await stopPolling?.();await stopExpiry?.();await new Promise(resolve=>server?server.close(resolve):resolve());await pool?.end();await database?.dispose();if(mediaDirectory&&temporaryMedia)await fs.rm(mediaDirectory,{recursive:true,force:true});process.exit();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
