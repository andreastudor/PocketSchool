import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5174'
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'local.spec.ts',
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: { command: 'npm run dev:local', url: baseURL },
})
