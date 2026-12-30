import { createHmac } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { stateDir } from './runtime.mjs';

export async function createRuntime({ load, pool, instance, clockNow, origin, useProofCalendarClock = false,
  media = new URL('media/', stateDir), operator = { email: 'task2-admin@example.invalid', name: 'Admin Nếp. Task 2' },
  allowedOrigins = [origin, 'http://127.0.0.1:5173', 'http://127.0.0.1:5177', 'http://127.0.0.1:5005'] }) {
  const modules = new Map();
  const src = async (path, name) => {
    if (!modules.has(path)) modules.set(path, load('backend/src/' + path));
    return (await modules.get(path))[name];
  };
  const derive = name => createHmac('sha256', instance.localKey).update(name).digest();
  const feed = (await src('shared/realtime.js', 'createChangeFeed'))();
  const access = (await src('database.js', 'databaseAccess'))(pool, feed.publish);
  const authRepository = (await src('auth/repository.js', 'createAuthRepository'))(access);
  const {email, name} = operator;
  const hash = await src('auth/passwords.js', 'hashPassword');
  // Same test-only bootstrap as the existing UI harness. Catalog writes use HTTP.
  const admin = await authRepository.transaction(async tx => (
    (await tx.findUserByEmail(email)) ?? tx.createUser({
      email, displayName: name, passwordHash: await hash(instance.password), role: 'ADMIN',
    })
  ));
  const authService = (await src('auth/service.js', 'createAuthService'))({
    repository: authRepository,
    options: (await src('config/auth.js', 'authOptions'))({ JWT_SECRET: instance.jwtSecret }),
  });
  const logger = (await src('shared/logger.js', 'createLogger'))({ env: { LOG_LEVEL: 'silent' } });
  await mkdir(media, { recursive: true });
  const storage = (await src('content/storage.js', 'createImageStorage'))({
    NODE_ENV: 'test', MEDIA_STORAGE_DIR: fileURLToPath(media),
  });
  const baseBookingRepository = (await src('bookings/repository.js', 'createBookingRepository'))(access);
  const bookingRepository = {
    transaction: work => baseBookingRepository.transaction(tx => {
      const fixed = clockNow();
      return work(fixed ? { ...tx, databaseNow: async () => ({ now_at: fixed }) } : tx);
    }),
  };
  const provider = (await src('finance/payment-providers.js', 'createMockProvider'))();
  const cooperation = (await src('finance/cooperation.js', 'createCooperation'))({
    repository: bookingRepository, provider, key: derive('cooperation'),
    cutoff: new Date(0),
  });
  const policy = (await load('backend/src/finance/demo-policy.json', { with: { type: 'json' } })).default;
  const appendPolicy = await src('finance/policy.js', 'appendFinancePolicy');
  const demoCooperationTerms = await src('finance/cooperation.js', 'demoCooperationTerms');
  const demoFulfillmentPolicy = await src('finance/fulfillment-policy.js', 'demoFulfillmentPolicy');
  await bookingRepository.transaction(async tx => {
    const epoch = new Date(0);
    if (!await tx.activeFinancePolicy('DEMO', epoch)) await appendPolicy(tx, 'DEMO', policy, epoch);
    if (!await tx.currentCooperationTerms('DEMO', epoch)) {
      await tx.addCooperationTerms({ source: 'DEMO', effective_at: epoch, body: demoCooperationTerms });
    }
    if (!(await tx.financeFulfillmentPolicyHistory()).length) {
      await tx.addFulfillmentPolicy({ effective_at: epoch, terms: JSON.stringify(demoFulfillmentPolicy) });
    }
  });
  const bookingService = (await src('bookings/service.js', 'createBookingService'))({
    repository: bookingRepository, financeLedgerEnabled: true, paymentProvider: provider, cooperation,
    fulfillmentSecret: derive('fulfillment'), fulfillmentStorage: storage,
    outboundOptions: { key: derive('outbound'), permit: id => String(id) === String(admin.id) },
  });
  const build = async (domain, type, extra = {}) => {
    const service = await src(domain + '/service.js', 'create' + type + 'Service');
    const repository = await src(domain + '/repository.js', 'create' + type + 'Repository');
    return service({ repository: repository(access), ...extra });
  };
  const serviceService = await build('services', 'Service');
  const roomService = await build('rooms', 'Room');
  const catalogService = await build('catalog', 'Catalog');
  const app = (await src('app.js', 'createApp'))({
    authService, changeFeed: feed, logger, allowedOrigins,
    workspace: { database: access, storage }, bookingService,
    apiRouter: (await src('finance/router.js', 'createFinanceRouter'))(bookingService, authService, cooperation),
    serviceService, roomService, catalogService, householdService: await build('households', 'Household'),
    contentService: await build('content', 'Content', { storage }),
    calendarService: await build('calendar', 'Calendar', { serviceService, roomService,
      ...(useProofCalendarClock ? { now: () => clockNow() ?? new Date() } : {}) }),
    customerService: await build('customers', 'Customer', { serviceService, roomService, catalogService }),
    customerRequestService: (await src('customers/requests.js', 'createCustomerRequestService'))({
      database: access, serviceService, cooperation, fulfillmentEnabled: true,
    }),
  });
  const stop = (await src('bookings/service.js', 'startBookingExpiry'))(bookingService, logger);
  return { app, stop: async () => { await stop(); feed.close(); }, authService, authRepository };
}
