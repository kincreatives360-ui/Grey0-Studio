import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    actionTimeout: 60_000,
    baseURL: 'http://127.0.0.1:3101',
    channel: process.env.PW_CHANNEL === 'chromium' ? undefined : (process.env.PW_CHANNEL || 'chrome'),
    trace: process.env.PW_TRACE === '1' ? 'retain-on-failure' : 'off',
    screenshot: process.env.PW_TRACE === '1' ? 'only-on-failure' : 'off',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-precise-memory-info'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1045, height: 700 }, deviceScaleFactor: 1 } },
    { name: 'mobile', testMatch: /workflow\.spec\.ts/, use: { ...devices['Pixel 7'], deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: 'npm run dev -- --port 3101 --host 127.0.0.1',
    url: 'http://127.0.0.1:3101',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
