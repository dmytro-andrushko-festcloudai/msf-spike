import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const HARNESS_ORIGIN = 'http://127.0.0.1:3101';

const stateDir = process.env.POC_E2E_DIR ?? mkdtempSync(join(tmpdir(), 'poc-e2e-'));
process.env.POC_E2E_DIR = stateDir;
process.env.DATA_STATE_PATH = join(stateDir, 'state.json');
// Specs mint session tokens with this secret: /api/dev-token is disabled under `next start`.
process.env.POC_JWT_SECRET = 'test-secret';
process.env.MEDIA_DIR = join(stateDir, 'media');
process.env.MEDIA_SIGNING_SECRET = 'e2e-media-signing-secret';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: { baseURL: 'http://localhost:3100' },
  webServer: [
    {
      command: 'next build && next start -p 3100',
      port: 3100,
      reuseExistingServer: false,
      timeout: 240_000,
      env: { PUBLIC_STOREFRONT_PORT: '3100', DATA_STATE_PATH: process.env.DATA_STATE_PATH, POC_JWT_SECRET: process.env.POC_JWT_SECRET, MEDIA_DIR: process.env.MEDIA_DIR, MEDIA_SIGNING_SECRET: process.env.MEDIA_SIGNING_SECRET, META4_ORIGIN: HARNESS_ORIGIN, POC_ALLOW_FAIL_AT: '1', ANTHROPIC_API_KEY: '' },
    },
    {
      command: 'next start -p 3103',
      port: 3103,
      reuseExistingServer: false,
      env: { POC_BENCH: '1' },
    },
    {
      command: 'node e2e/harness/server.mjs 3101 3102',
      url: `${HARNESS_ORIGIN}/`,
      reuseExistingServer: false,
    },
  ],
});
