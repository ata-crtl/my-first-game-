import { defineConfig, devices } from '@playwright/test';

// Tests for the GCSE paper tracker.
//  - "tracker": the page itself (gcse-tracker/), served as plain files. Tests load a stand-in for the
//    claude.ai runtime (tests/fixtures/claude-mock.js) unless they ask for "saved on this device" mode.
//  - "self-hosted": the version with accounts (gcse-tracker/server), started fresh for each run with
//    stand-ins for Claude Code and Anthropic's API, so no real Claude usage or credit is spent.
// Run them all with:  npm run test:e2e
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: { trace: 'off' },
  projects: [
    { name: 'tracker', testIgnore: /selfhost\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:8765' } },
    { name: 'self-hosted', testMatch: /selfhost\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:8790' } },
  ],
  webServer: [
    { command: 'python3 -m http.server 8765 --directory gcse-tracker', url: 'http://localhost:8765/index.html', reuseExistingServer: true },
    { command: 'node tests/fixtures/selfhost-server.js', url: 'http://127.0.0.1:8790/api/health', reuseExistingServer: false, stdout: 'ignore' },
  ],
});
