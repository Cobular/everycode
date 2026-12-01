import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    // A loopback subdomain is secure in Chromium and exercises production registration;
    // public/index.html deliberately skips the worker on bare localhost (Expo development).
    baseURL: process.env.PWA_BASE_URL ?? 'http://everycode.localhost:8080',
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
  },
});
