import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// These tests use real email codes in the local Supabase mail catcher.
// Keep the origin fixed, run against an already-started gateway, and never
// record auth requests, cookies or verification codes in traces or video.
export default defineConfig({
  testDir: './apps/labs-e2e',
  outputDir: './test-results/labs',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:3000',
    channel: existsSync(chrome) ? 'chrome' : undefined,
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
