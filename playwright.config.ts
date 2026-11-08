import { defineConfig } from '@playwright/test'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-user.json')
const startupAuthFile = path.resolve('playwright/.auth/qa-startup-user.json')
const baseURL = process.env.PLAYWRIGHT_BASE_URL
  || 'https://docs-v0-4-architecture-found.alaxee-start.pages.dev'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  outputDir: 'test-results',
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'zh-CN',
    timezoneId: 'Asia/Seoul',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'authenticated-startup-setup',
      testMatch: 'authenticated-startup.setup.ts',
      use: { trace: 'off', screenshot: 'off', video: 'off' },
    },
    {
      name: 'authenticated-startup-diagnostic',
      testMatch: 'authenticated-startup-performance.spec.ts',
      dependencies: ['authenticated-startup-setup'],
      use: {
        storageState: startupAuthFile,
        viewport: { width: 1440, height: 900 },
        trace: 'off',
        screenshot: 'off',
        video: 'off',
      },
    },
    {
      name: 'qa-auth-setup',
      testMatch: 'auth.setup.ts',
      use: { trace: 'off', screenshot: 'off', video: 'off' },
    },
    {
      name: 'qa-unauthenticated',
      testMatch: 'auth-guard.spec.ts',
      dependencies: ['qa-auth-setup'],
      use: { storageState: { cookies: [], origins: [] } },
    },
    {
      name: 'chromium-virtual-qa',
      testMatch: 'visual-qa.spec.ts',
      dependencies: ['qa-auth-setup'],
      use: {
        storageState: authFile,
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
})
