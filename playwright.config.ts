import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3001';
export default defineConfig({
  testDir: './apps/e2e',
  use: { baseURL, channel: existsSync(chrome) ? 'chrome' : undefined, trace: 'retain-on-failure' },
  workers: 2,
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : { command: 'pnpm dev:prototype', url: baseURL, reuseExistingServer: true },
});
