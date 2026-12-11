import { defineConfig, devices } from '@playwright/test';

const webBaseUrl = process.env.WEB_BASE_URL || 'http://127.0.0.1:8000';
const appBaseUrl = process.env.APP_BASE_URL || 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests/E2E',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'web-desktop',
      testMatch: ['web/**/*.spec.ts', 'api/**/*.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: webBaseUrl,
      },
    },
    {
      name: 'app-mobile',
      testMatch: ['app/**/*.spec.ts'],
      use: {
        ...devices['Pixel 7'],
        baseURL: appBaseUrl,
        serviceWorkers: 'allow',
      },
    },
  ],
});
