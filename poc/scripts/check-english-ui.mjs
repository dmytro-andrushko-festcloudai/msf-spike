import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { basename, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CYRILLIC = /[Ѐ-ӿ]/;
const MARKER = '// uk-input';
const SKIP_DIRS = new Set(['node_modules', '.next', '.data', 'test-results', 'dist']);
const EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.js', '.mjs', '.json', '.txt', '.css', '.html']);

// seed.ts and mock-catalogs.ts hold Ukrainian demo data on purpose (decision 2 of the English-only plan)
export const ALLOWLIST_FILES = new Set(['slug.ts', 'slug.spec.ts', 'seed.ts', 'mock-catalogs.ts', 'check-english-ui.test.mjs']);

export const DEFAULT_ROOTS = [
  'apps/storefront/src',
  'apps/storefront/e2e',
  'packages/*/src',
];

function expand(base, pattern) {
  const parts = pattern.split('/');
  let paths = [base];
  for (const part of parts) {
    const next = [];
    for (const p of paths) {
      if (part === '*') {
        if (!existsSync(p)) continue;
        for (const e of readdirSync(p)) next.push(join(p, e));
      } else {
        next.push(join(p, part));
      }
    }
    paths = next;
  }
  return paths.filter((p) => existsSync(p));
}

function* walk(path) {
  const stat = statSync(path);
  if (stat.isFile()) {
    yield path;
    return;
  }
  for (const entry of readdirSync(path)) {
    if (SKIP_DIRS.has(entry)) continue;
    yield* walk(join(path, entry));
  }
}

export function findCyrillic(base, roots = DEFAULT_ROOTS) {
  const hits = [];
  for (const root of roots) {
    for (const dir of expand(base, root)) {
      for (const file of walk(dir)) {
        const name = basename(file);
        if (ALLOWLIST_FILES.has(name)) continue;
        const dot = name.lastIndexOf('.');
        if (dot < 0 || !EXTENSIONS.has(name.slice(dot))) continue;
        const lines = readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, i) => {
          if (CYRILLIC.test(line) && !line.includes(MARKER)) {
            hits.push({ file, line: i + 1, text: line.trim() });
          }
        });
      }
    }
  }
  return hits;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const base = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const roots = process.argv.length > 3 ? process.argv.slice(3) : DEFAULT_ROOTS;
  const hits = findCyrillic(base, roots);
  for (const h of hits) console.log(`${h.file}:${h.line}: ${h.text}`);
  const files = new Set(hits.map((h) => h.file)).size;
  console.log(`${hits.length} non-English lines in ${files} files`);
  process.exit(hits.length ? 1 : 0);
}
