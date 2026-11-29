import { defineConfig, devices } from '@playwright/test';

// Browser smoke tests. Uses the Chrome already installed on the machine (no browser download)
// and reuses a dev server that is already running on :3000, otherwise starts one.
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { channel: 'chrome', viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    // Other engines: the core flows and real downloads (run `npx playwright install firefox webkit` once).
    { name: 'firefox', testMatch: /smoke\.spec\.ts/, use: { browserName: 'firefox', viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', testMatch: /smoke\.spec\.ts/, use: { browserName: 'webkit', viewport: { width: 1440, height: 900 } } },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: 'npm run dev', url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
