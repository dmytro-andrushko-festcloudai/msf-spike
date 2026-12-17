import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

// A bundler may skip index.ts (the package is marked side-effect-free apart from CSS), so every component must load the tokens itself.
describe('editor-ui tokens', () => {
  const components = readdirSync(here).filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx') && name !== 'test-support.tsx');

  it('finds the components', () => {
    expect(components.length).toBeGreaterThan(5);
  });

  it.each(components)('%s imports tokens.css', (name) => {
    const source = readFileSync(join(here, name), 'utf8');
    expect(source).toMatch(/^import '\.\/tokens\.css';$/m);
  });
});
