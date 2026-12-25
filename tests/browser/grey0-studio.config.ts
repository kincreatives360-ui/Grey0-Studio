import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'grey0-studio.spec.ts',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], channel: 'chrome', baseURL: 'http://127.0.0.1:3102', launchOptions: { args: ['--use-angle=swiftshader'] } },
  webServer: { command: 'npm run dev -- --port 3102 --host 127.0.0.1', url: 'http://127.0.0.1:3102', reuseExistingServer: false, timeout: 120_000 },
});
