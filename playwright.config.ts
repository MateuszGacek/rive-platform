import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 45000,
  expect: { timeout: 6000 },
  use: { channel: 'chrome', locale: 'pl-PL', timezoneId: 'Europe/Warsaw', trace: 'off', screenshot: 'off' },
  reporter: 'list',
  outputDir: '.local/playwright',
})
