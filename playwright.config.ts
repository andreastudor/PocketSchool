import { defineConfig } from '@playwright/test'

const samplesPort = process.env.POCKETSCHOOL_E2E_SAMPLES_PORT ?? '4173'
const baseURL = 'http://127.0.0.1:' + samplesPort
const photoPort = process.env.POCKETSCHOOL_E2E_PHOTO_PORT ?? '4174'
const mockURL = 'http://127.0.0.1:' + photoPort
export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'samples', testMatch: ['samples.spec.ts', 'offline.spec.ts', 'flashcards.spec.ts', 'file.spec.ts', 'qr*.spec.ts', 'future.spec.ts', 'wiki.spec.ts', 'i18n.spec.ts', 'mvp-expanded.spec.ts'] },
    { name: 'photo', testMatch: ['photo.spec.ts', 'storage.spec.ts', 'future-disabled.spec.ts'], use: { baseURL: mockURL } },
  ],
  webServer: [
    {
      command: 'npm run build && vite preview --host 127.0.0.1 --port ' + samplesPort + ' --strictPort --bypass-lock',
      url: baseURL, env: { VITE_DEMO_MODE: 'samples', VITE_GRADBUDDY_ENABLED: 'true', GRADBUDDY_ENABLED: 'false', WIKIPEDIA_ENABLED: 'true', GEMINI_API_KEY: 'test-secret-placeholder' },
    },
    {
      // The test-only preview owns a different output directory and port.
      command: 'vite build --mode e2e --outDir dist-e2e --bypass-lock && vite preview --outDir dist-e2e --host 127.0.0.1 --port ' + photoPort + ' --strictPort --bypass-lock',
      url: mockURL, env: { VITE_DEMO_MODE: 'live', VITE_GRADBUDDY_ENABLED: 'false', GRADBUDDY_ENABLED: 'false', GEMINI_API_KEY: 'test-secret-placeholder' },
    },
  ],
})
