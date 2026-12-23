import { defineConfig, devices } from '@playwright/test';

// Tests for the GCSE paper tracker. The page is served as plain files, so with no Claude
// runtime around it runs in its "saved on this device" mode: everything but the Claude features.
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8765',
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'python3 -m http.server 8765 --directory gcse-tracker',
    url: 'http://localhost:8765/index.html',
    reuseExistingServer: true,
  },
});
