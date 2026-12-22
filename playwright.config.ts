import { defineConfig } from '@playwright/test';

// Browser tests run against the built, single-file app served by `vite preview`,
// i.e. the same artefact that is shipped as the offline build.
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: process.env.PW_CHANNEL ?? 'chrome',
    // --expose-gc lets the memory test force a collection before measuring the heap.
    launchOptions: { args: ['--no-sandbox', '--js-flags=--expose-gc'] },
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
