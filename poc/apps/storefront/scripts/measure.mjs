// H4 measurement: Lighthouse (default mobile emulation, simulated throttling) against `next start` of an existing
// production build (`npm run build` first), for /bench/base-ui and /bench/mui. Starts and stops the server itself
// with POC_BENCH=1, runs each page RUNS times and keeps the median of every metric.
//
// Writes docs/poc/measurements.json:
//   {
//     meta: { lighthouse, chrome, date, runs, preset, throttling, node, machine, note },
//     rows: [{ page, jsBytes, lcpMs, tbtMs }],          // medians; jsBytes = transferred script bytes
//     runs: { [page]: [{ jsBytes, jsResourceBytes, lcpMs, tbtMs, performanceScore }] }   // raw per-run values
//   }
// Run: node scripts/measure.mjs   (from poc/apps/storefront)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';

const RUNS = 3;
const PORT = 3104;
const PAGES = ['base-ui', 'mui'];
const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const outFile = resolve(appDir, '../../../docs/poc/measurements.json');

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

async function waitFor(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).status === 200) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not come up at ${url}`);
}

const server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
  cwd: appDir,
  env: { ...process.env, POC_BENCH: '1' },
  stdio: 'ignore',
  detached: true,
});
const stopServer = () => {
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {}
};
process.on('exit', stopServer);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(1));

let chrome;
try {
  await waitFor(`http://localhost:${PORT}/bench/base-ui`);
  chrome = await chromeLauncher.launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ['--headless=new'],
  });

  const runs = {};
  let lhVersion;
  for (const page of PAGES) {
    runs[page] = [];
    for (let i = 0; i < RUNS; i++) {
      const res = await lighthouse(`http://localhost:${PORT}/bench/${page}`, {
        port: chrome.port,
        output: 'json',
        logLevel: 'error',
        onlyCategories: ['performance'],
      });
      const lhr = res.lhr;
      lhVersion = lhr.lighthouseVersion;
      const scripts = lhr.audits['network-requests'].details.items.filter((r) => r.resourceType === 'Script');
      runs[page].push({
        jsBytes: scripts.reduce((n, r) => n + r.transferSize, 0),
        jsResourceBytes: scripts.reduce((n, r) => n + r.resourceSize, 0),
        lcpMs: Math.round(lhr.audits['largest-contentful-paint'].numericValue),
        tbtMs: Math.round(lhr.audits['total-blocking-time'].numericValue),
        performanceScore: lhr.categories.performance.score,
      });
    }
  }

  const rows = PAGES.map((page) => ({
    page,
    jsBytes: median(runs[page].map((r) => r.jsBytes)),
    lcpMs: median(runs[page].map((r) => r.lcpMs)),
    tbtMs: median(runs[page].map((r) => r.tbtMs)),
  }));
  const meta = {
    lighthouse: lhVersion,
    chrome: (await chromium.launch().then(async (b) => {
      const v = b.version();
      await b.close();
      return v;
    })),
    date: new Date().toISOString(),
    runs: RUNS,
    preset: 'lighthouse default (mobile emulation, simulated 4x CPU / slow-4G throttling), performance category only',
    node: process.version,
    machine: `${platform()} ${release()}, ${cpus().length} x ${cpus()[0]?.model}, ${Math.round(totalmem() / 2 ** 30)} GiB`,
    note: 'single machine, production build served by next start on localhost; jsBytes = sum of transferred Script bytes; medians of 3 runs',
  };
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify({ meta, rows, runs }, null, 2)}\n`);
  console.log(JSON.stringify(rows, null, 2));
} finally {
  await chrome?.kill();
  stopServer();
}
