import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const here = fileURLToPath(new URL('.', import.meta.url));
const port = process.env.PORT ?? '3114';

process.env.EDITOR_HARNESS_URL = `http://127.0.0.1:${port}/`;

export default defineConfig({
  testDir: '..',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 60000,
  reporter: 'list',
  use: { headless: true },
  webServer: {
    command: `${here}../../../../node_modules/.bin/vite --config ${here}vite.config.mjs`,
    cwd: here,
    port: Number(port),
    reuseExistingServer: false,
    stdout: 'ignore',
    env: { PORT: port, PUCK: process.env.PUCK ?? '023' },
  },
});
