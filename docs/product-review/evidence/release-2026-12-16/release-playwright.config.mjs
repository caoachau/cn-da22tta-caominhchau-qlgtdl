import config from '../frontend/admin-web/playwright.config.js';
import {fileURLToPath} from 'node:url';

const adminDirectory = fileURLToPath(new URL('../frontend/admin-web/', import.meta.url));
export default {
  ...config,
  testDir: fileURLToPath(new URL('../frontend/admin-web/e2e/', import.meta.url)),
  globalTeardown: fileURLToPath(new URL('../frontend/admin-web/e2e/teardown.js', import.meta.url)),
  webServer: config.webServer.map((server, index) => ({
    ...server,
    cwd: adminDirectory,
    timeout: index === 0 ? 600000 : 90000,
  })),
};
