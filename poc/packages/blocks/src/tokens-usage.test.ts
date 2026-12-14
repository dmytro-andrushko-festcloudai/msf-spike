import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, themeStyle } from '@msf/block-schema';

const HERE = new URL('.', import.meta.url).pathname;
const ROOTS = [HERE, join(HERE, '../../editor/src'), join(HERE, '../../../apps/storefront/src')];
const TOKENS = readFileSync(join(HERE, 'tokens.css'), 'utf8');

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === '.next' ? [] : files(path);
    return /\.(css|ts|tsx)$/.test(e.name) && !/\.(test|spec)\./.test(e.name) ? [path] : [];
  });
}

const sources = ROOTS.flatMap(files).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

describe('tokens.css', () => {
  it('declares every variable of the default theme with the same value', () => {
    for (const [name, value] of Object.entries(themeStyle(DEFAULT_THEME))) {
      expect(TOKENS, name).toContain(`${name}: ${value};`);
    }
  });

  it('declares the fixed space and radius tokens', () => {
    for (const name of ['--space-1', '--space-6', '--radius-sm', '--radius-md', '--radius-lg', '--radius-full']) {
      expect(TOKENS, name).toContain(`${name}:`);
    }
  });
});

describe('colour and radius variables in use', () => {
  it('no longer mention the names that existed before the grouped theme', () => {
    const legacy = /var\(--color-(?:primary|secondary)\)|var\(--color-(?:primary|secondary)-(?:pressed|disabled)\)|var\(--radius\)/;
    const offenders = sources.filter((s) => legacy.test(s.text)).map((s) => s.path.replace(HERE, ''));
    expect(offenders).toEqual([]);
  });

  it('only use theme variables that tokens.css declares', () => {
    const declared = new Set([...TOKENS.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));
    const used = new Set<string>();
    for (const s of sources) {
      for (const m of s.text.matchAll(/var\((--(?:color|radius|space)-[a-z0-9-]*[a-z0-9])\)/g)) used.add(m[1]!);
    }
    const unknown = [...used].filter((name) => !declared.has(name));
    expect(unknown).toEqual([]);
  });
});
