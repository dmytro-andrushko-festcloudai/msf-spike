import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('modules that reach the editor canvas in the browser', () => {
  it.each(['theme.ts', 'themed-frame.tsx', 'color.ts'])('%s does not import the @poc/data barrel (it pulls node:fs into the client bundle)', (file) => {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    expect(source).not.toMatch(/from '@poc\/data'/);
  });
});

describe('the editor client', () => {
  const source = readFileSync(new URL('../app/%255Feditor/[storeId]/[slug]/editor-client.tsx', import.meta.url), 'utf8');

  it('builds the canvas config with editor: true (drag handles on primitives, customCss that follows edits)', () => {
    expect(source).toMatch(/buildPuckConfig\(\{[^}]*editor: true[^}]*\}\)/);
  });

  it('imports @poc/data as types only', () => {
    expect(source).not.toMatch(/^import (?!type\b)[^\n]*from '@poc\/data'/m);
  });
});
