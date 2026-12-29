import { defineConfig } from '@playwright/test'

// Needs a local Supabase (npm run db:start) and a build (npm run build).
export default defineConfig({
  testDir: 'tests/e2e', workers: 1, timeout: 45_000, reporter: 'list',
  // PLAYWRIGHT_CHROMIUM points at an installed browser when Playwright's own isn't there.
  use: { baseURL: 'http://localhost:3000', launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM } },
  webServer: [
    { command: 'node tests/fake-google.mjs', url: 'http://localhost:4010/_state', reuseExistingServer: false },
    { command: 'npm start', url: 'http://localhost:3000', reuseExistingServer: false },
  ],
})
