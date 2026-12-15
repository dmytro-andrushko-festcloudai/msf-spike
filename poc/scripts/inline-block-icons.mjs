// Run from poc/: node scripts/inline-block-icons.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../apps/storefront/public/block-icons/', import.meta.url);
const rows = readdirSync(dir)
  .filter((f) => f.endsWith('.svg'))
  .sort()
  .map((f) => {
    const svg = readFileSync(new URL(f, dir), 'utf8').replace(/\s*\n\s*/g, ' ').replace(/ id="[^"]*"/, '').trim();
    return `  ${f.slice(0, -4)}: ${JSON.stringify(svg)},`;
  });

writeFileSync(
  new URL('../packages/blocks/src/block-icons-data.ts', import.meta.url),
  `// Generated from apps/storefront/public/block-icons by scripts/inline-block-icons.mjs. The editor is a remote loaded by another app, so it cannot rely on the storefront serving these files.\nexport const BLOCK_ICON_SVG: Readonly<Record<string, string>> = {\n${rows.join('\n')}\n};\n`,
);
