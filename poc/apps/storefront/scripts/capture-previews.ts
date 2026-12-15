// Regenerates public/block-previews/<type>.png, one per section (blocks have icons in public/block-icons), from a running production server.
// Prerequisites: `npm run build`, then `next start -p 3100` running with the same POC_JWT_SECRET and
// DATA_STATE_PATH as this script's environment; network access (ProductList shows sample photos from picsum.photos).
// Run from poc/apps/storefront: POC_JWT_SECRET=... npm run capture-previews   (STOREFRONT_URL overrides the server URL, ONLY=HeroSection,CtaSection draws just those)
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { SECTION_TYPES } from '@msf/block-schema';
import { signToken } from '../src/lib/auth';

const BASE = process.env.STOREFRONT_URL ?? 'http://localhost:3100';
const OUT = fileURLToPath(new URL('../public/block-previews/', import.meta.url));
// Wider than the 1024px tablet breakpoint, so the previews show the desktop layout.
const WIDTH = 1200;
const MAX_HEIGHT = 700;
const ONLY = process.env.ONLY?.split(',');

async function blocksToken(): Promise<string> {
  const session = await signToken({ sub: 'capture', tenantId: 'platform', role: 'platform' });
  const res = await fetch(`${BASE}/api/preview-links`, {
    method: 'POST',
    headers: { authorization: `Bearer ${session}`, 'content-type': 'application/json' },
    body: JSON.stringify({ scope: 'blocks' }),
  });
  if (!res.ok) throw new Error(`preview-links answered ${res.status}`);
  const { url } = (await res.json()) as { url: string };
  const pt = new URL(url, BASE).searchParams.get('pt');
  if (!pt) throw new Error('No pt in preview link');
  return pt;
}

const pt = await blocksToken();
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: MAX_HEIGHT }, deviceScaleFactor: 1 });
  for (const type of SECTION_TYPES.filter((t) => !ONLY || ONLY.includes(t))) {
    await page.goto(`${BASE}/_blocks/${type}?variant=0&pt=${encodeURIComponent(pt)}`, { waitUntil: 'load' });
    // main fills the viewport; the section inside is what the tile should show.
    const box = await page.locator('main > *').last().boundingBox();
    if (!box || box.height < 8) {
      console.warn(`skipped ${type}: nothing rendered`);
      continue;
    }
    await page.screenshot({
      path: `${OUT}${type}.png`,
      clip: { x: 0, y: 0, width: WIDTH, height: Math.min(Math.ceil(box.y + box.height) + 16, MAX_HEIGHT) },
    });
    console.log(`captured ${type}`);
  }
} finally {
  await browser.close();
}
