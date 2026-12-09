import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('modules that reach the editor canvas in the browser', () => {
  it.each(['theme.ts', 'themed-frame.tsx', 'color.ts', 'device-switch.tsx', 'format-issues.ts', 'block-previews.ts'])('%s does not import the @poc/data barrel (it pulls node:fs into the client bundle)', (file) => {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    expect(source).not.toMatch(/from '@poc\/data'/);
  });
});

describe('the editor client', () => {
  const source = readFileSync(new URL('../app/%255Feditor/[storeId]/[slug]/editor-client.tsx', import.meta.url), 'utf8');

  it('builds the canvas config with editor: true (drag handles on primitives, customCss that follows edits)', () => {
    expect(source).toMatch(/buildPuckConfig\(\{[^}]*editor: true[^}]*\}\)/);
  });

  it('shows a failed Save with the block it belongs to', () => {
    expect(source).toMatch(/errorText\(res, toPage\(data\)\)/);
    expect(source).toMatch(/formatIssues\(body\.issues, page\)/);
  });

  it('gives Puck the plugin list (Blocks, Секції, Outline) and keeps the Blocks drawer card from the shared module', () => {
    expect(source).toMatch(/plugins=\{EDITOR_PLUGINS\}/);
    expect(source).toMatch(/drawerItem: DrawerCard/);
  });

  it('imports @poc/data as types only', () => {
    expect(source).not.toMatch(/^import (?!type\b)[^\n]*from '@poc\/data'/m);
  });
});

describe('the editor style panel', () => {
  const editorDir = new URL('../../../../packages/blocks/src/editor/', import.meta.url);
  const files = readdirSync(editorDir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.test.tsx'));

  it('covers every non-test source file of the blocks editor folder', () => {
    expect(files).toEqual(expect.arrayContaining(['adaptive-field.tsx', 'device.ts', 'style-fields.tsx', 'write-at.ts']));
  });

  it.each(files)('%s does not value-import @poc/data (the editor runs in the browser)', (file) => {
    const source = readFileSync(new URL(file, editorDir), 'utf8');
    expect(source).not.toMatch(/^import (?!type\b)[^\n]*from '@poc\/data'/m);
  });

  it('keeps the Puck-connected field a client module, so the server config never loads Puck\'s editor bundle', () => {
    expect(readFileSync(new URL('adaptive-field.tsx', editorDir), 'utf8').startsWith("'use client'")).toBe(true);
    for (const file of ['device.ts', 'style-fields.tsx', 'write-at.ts']) {
      expect(readFileSync(new URL(file, editorDir), 'utf8')).not.toMatch(/import (?!type\b)[^\n]*from '@puckeditor\/core'/);
    }
  });

  const editor = readFileSync(new URL('../app/%255Feditor/[storeId]/[slug]/editor-client.tsx', import.meta.url), 'utf8');

  it('shows the device switch next to Save and Publish and gives Puck the three viewports', () => {
    expect(editor).toMatch(/<DeviceSwitch \/>[\s\S]*Зберегти/);
    expect(editor).toMatch(/viewports=\{VIEWPORTS\}/);
    expect(editor).toMatch(/ui=\{EDITOR_UI\}/);
  });
});

describe('the sections tab', () => {
  const source = readFileSync(new URL('../app/%255Feditor/[storeId]/[slug]/sections-plugin.tsx', import.meta.url), 'utf8');

  it('does not value-import @poc/data (it runs in the browser)', () => {
    expect(source).not.toMatch(/^import (?!type\b)[^\n]*from '@poc\/data'/m);
  });
});
