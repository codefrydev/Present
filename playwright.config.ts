import { defineConfig, devices } from '@playwright/test';

const base = '/present';
const port = 4173;

/** Runs against the real static export, under a sub-path like the one GitHub Pages uses. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 6,
  timeout: 25_000,
  expect: { timeout: 5_000 },
  reporter: 'line',
  use: { actionTimeout: 8_000, navigationTimeout: 10_000, baseURL: `http://localhost:${port}${base}/`, trace: 'retain-on-failure' },
  webServer: {
    command: 'node scripts/serve-out.mjs',
    url: `http://localhost:${port}${base}/`,
    env: { NEXT_PUBLIC_BASE_PATH: base, PORT: String(port) },
    reuseExistingServer: true,
  },
  projects: [
    { name: 'desktop', testIgnore: /touch/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', testMatch: /touch/, use: { ...devices['Pixel 7'] } },
  ],
});
