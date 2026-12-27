import {defineConfig} from '@playwright/test';
import {apiOrigin,adminPort,adminOrigin} from '../../backend/test/support/ui-addresses.js';
import {LOCAL_TEST_URL} from '../../backend/test/support/config.js';
export default defineConfig({
  testDir:'./e2e',timeout:180000,workers:1,fullyParallel:false,retries:0,reporter:'list',
  globalTeardown:'./e2e/teardown.js',
  use:{baseURL:adminOrigin,channel:'chrome',headless:true,actionTimeout:15000,screenshot:'only-on-failure',trace:'retain-on-failure'},
  webServer:[
    {command:'node ../../backend/test/support/ui-server.js',url:`${apiOrigin}/api/health`,timeout:180000,reuseExistingServer:false,
      env:{NODE_ENV:'test',TEST_DATABASE_URL:process.env.TEST_DATABASE_URL??LOCAL_TEST_URL}},
    {command:`npm run dev -- --host 127.0.0.1 --port ${adminPort} --strictPort`,url:adminOrigin,timeout:30000,reuseExistingServer:false,env:{DEV_API_TARGET:apiOrigin,VITE_API_BASE_URL:'/api/v1'}},
  ],
});
