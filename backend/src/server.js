import { createApp } from './app.js';
import { createDatabase } from './database.js';
import { DatabaseConfigError, databaseErrorCode } from './config/database.js';
import { logger } from './shared/logger.js';
import { authOptions, AuthConfigError } from './config/auth.js';
import { createAuthRepository } from './auth/repository.js';
import { createAuthService } from './auth/service.js';
import { createHouseholdRepository } from './households/repository.js';
import { createHouseholdService } from './households/service.js';
import { createCatalogRepository } from './catalog/repository.js';
import { createCatalogService } from './catalog/service.js';
import { createServiceRepository } from './services/repository.js';
import { createServiceService } from './services/service.js';
import { createRoomRepository } from './rooms/repository.js';
import { createRoomService } from './rooms/service.js';
import { createContentRepository } from './content/repository.js';
import { createContentService } from './content/service.js';
import { createImageStorage } from './content/storage.js';
import { createCalendarRepository } from './calendar/repository.js';
import { createCalendarService } from './calendar/service.js';
import { createBookingRepository } from './bookings/repository.js';
import { createBookingService,startBookingExpiry } from './bookings/service.js';
import { createCustomerRepository } from './customers/repository.js';
import { createCustomerService } from './customers/service.js';
import { createCustomerRequestService } from './customers/requests.js';
import { createChangeFeed } from './shared/realtime.js';
import { createSePayPollingProvider,sePayPollingConfig,startSePayPollingWorker } from './finance/sepay-polling.js';
import { createFinanceRouter } from './finance/router.js';
import { createCooperation } from './finance/cooperation.js';
import { hkdfSync } from 'node:crypto';

const port = Number(process.env.PORT ?? '5000');
let database;
let server;
let stopBookingExpiry;
let stopPaymentPolling;
const changeFeed = createChangeFeed();
const startupDeadline = setTimeout(() => {
  logger.error({ event: 'startup_failed', code: 'STARTUP_TIMEOUT' }, 'Startup failed');
  process.exit(1);
}, 40_000);

try {
  if (process.env.NEP_PAYMENT_MODE === 'SEPAY_SANDBOX') {
    throw new DatabaseConfigError('SEPAY_SANDBOX_USE_ISOLATED_SERVER');
  }
  let polling,fulfillmentSecret;
  if(process.argv.includes('--sepay-production')&&process.env.NEP_PAYMENT_MODE!=='SEPAY_PRODUCTION')throw new DatabaseConfigError('INVALID_SEPAY_MODE');
  if(process.env.NEP_PAYMENT_MODE){
    try{polling=sePayPollingConfig(process.env);}catch(error){throw new DatabaseConfigError(error.message);}
    if(!polling.production||process.env.NODE_ENV==='test')throw new DatabaseConfigError('INVALID_SEPAY_PRODUCTION_ENV');
    if(!/^[a-f0-9]{64}$/i.test(process.env.SEPAY_FULFILLMENT_SECRET??''))throw new DatabaseConfigError('INVALID_SEPAY_FULFILLMENT_SECRET');
    fulfillmentSecret=Buffer.from(process.env.SEPAY_FULFILLMENT_SECRET,'hex');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new DatabaseConfigError('INVALID_PORT');
  const options = authOptions();
  database = createDatabase(process.env, changeFeed.publish);
  const tls = await database.check();
  logger.info({ event: 'database_verified', driver: 'mysql2/promise', ...tls }, 'Database connection verified');
  const authService = createAuthService({ repository: createAuthRepository(database), options });
  const householdService = createHouseholdService({ repository: createHouseholdRepository(database) });
  const catalogService = createCatalogService({ repository: createCatalogRepository(database) });
  const serviceService = createServiceService({ repository: createServiceRepository(database) });
  const roomService = createRoomService({ repository: createRoomRepository(database) });
  const storage = createImageStorage();
  const paymentProvider=polling?createSePayPollingProvider(polling):null;
  if(polling)await database.withConnection(async connection=>{
    for(const table of ['sepay_poll_state','sepay_poll_exceptions','slot_booking_preferences','service_booking_preferences','sepay_webhook_inbox','finance_verified_outbound_transfers']){
      await connection.query(`SELECT 1 FROM ${table} LIMIT 0`);
    }
  });
  const productOrders=await database.withConnection(async connection=>{
    const [[schema]]=await connection.query(`SELECT EXISTS (
      SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='booking_product_items'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='bookings' AND column_name='order_kind'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='product_inventory'
    ) AS supported`);
    return Number(schema.supported) === 1;
  });
  const contentService = createContentService({ repository: createContentRepository(database,{productOrders}), storage });
  const bookingRepository=createBookingRepository(database,{productOrders});
  const payoutKey=polling?Buffer.from(hkdfSync('sha256',fulfillmentSecret,Buffer.alloc(0),'nep-production-payout-v1',32)):null;
  const cooperation=polling?createCooperation({repository:bookingRepository,provider:paymentProvider,key:payoutKey}):null;
  const bookingService=createBookingService({repository:bookingRepository,paymentProvider,cooperation,
    directPublicBooking:true,productOrders,
    outboundOptions:polling?{key:payoutKey,permit:()=>true}:null,
    financeLedgerEnabled:Boolean(paymentProvider),fulfillmentSecret,fulfillmentStorage:storage});
  const calendarService = createCalendarService({repository:createCalendarRepository(database),serviceService,roomService,
    directPublicBooking:true,
    publicBankTransferAvailable:at=>bookingService.publicBankTransferAvailable(at)});
  const customerService = createCustomerService({repository:createCustomerRepository(database),serviceService,roomService,catalogService});
  const customerRequestService = createCustomerRequestService({database,serviceService,fulfillmentEnabled:Boolean(fulfillmentSecret)});
  const app = createApp({ checkDatabase: () => database.check(), logger, authService, householdService, catalogService, serviceService, roomService, contentService, calendarService, bookingService, customerService, customerRequestService, changeFeed, workspace: { database, storage, financeSource: paymentProvider?.source }, trustProxy: options.trustProxy,
    apiRouter:paymentProvider?createFinanceRouter(bookingService,authService,cooperation):undefined });
  server = await new Promise((resolve, reject) => {
    const listener = app.listen(port, process.env.API_BIND_HOST??'0.0.0.0', () => resolve(listener));
    listener.once('error', reject);
  });
  logger.info({ event: 'server_started', port }, 'API listening');
  if(polling)stopPaymentPolling=startSePayPollingWorker({database,config:polling,provider:paymentProvider,
    ingest:event=>bookingService.ingestPolledPayment(event),report:code=>logger[code==='SEPAY_WEBHOOK_VERIFIED'?'info':'warn']({event:'sepay_poll',code},'SePay polling')});
  stopBookingExpiry=startBookingExpiry({expireHolds:async()=>{await bookingService.expireHolds();await customerRequestService.expireHolds();},
    sweepFulfillment:polling?()=>bookingService.sweepFulfillment():undefined,
    sweepOutbound:polling?()=>bookingService.sweepOutbound():undefined,
    sweepRenewals:cooperation?.sweepRenewals,
    sweepPayoutReview:polling?()=>bookingService.sweepPayoutReview():undefined},logger);
} catch (error) {
  logger.error({ event: 'startup_failed', code: error instanceof AuthConfigError ? error.code : databaseErrorCode(error) }, 'Startup failed');
  try {
    changeFeed.close();
    await stopPaymentPolling?.();
    await database?.close();
  } catch {
    logger.error({ event: 'startup_cleanup_failed', code: 'DATABASE_CLOSE_FAILED' }, 'Database cleanup failed');
  }
  process.exitCode = 1;
} finally {
  clearTimeout(startupDeadline);
}

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  logger.info({ event: 'shutdown_started' }, 'Shutting down API');
  const deadline = setTimeout(() => {
    logger.error({ event: 'shutdown_failed', code: 'SHUTDOWN_TIMEOUT' }, 'Shutdown timed out');
    process.exit(1);
  }, 10_000);
  try {
    changeFeed.close();
    await stopPaymentPolling?.();
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await stopBookingExpiry?.();
    await database?.close();
    logger.info({ event: 'shutdown_completed' }, 'API stopped');
  } catch {
    logger.error({ event: 'shutdown_failed', code: 'SHUTDOWN_FAILED' }, 'Shutdown failed');
    process.exitCode = 1;
  } finally {
    clearTimeout(deadline);
  }
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
