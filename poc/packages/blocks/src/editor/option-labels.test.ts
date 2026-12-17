import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ALL_BLOCK_TYPES, blockDefinitions } from '@msf/block-schema';
import { buildPuckConfig } from '../config';
import { OPTION_LABELS, humanize, optionLabel } from './option-labels';

interface Node {
  const?: unknown;
  enum?: unknown[];
  anyOf?: Node[];
  properties?: Record<string, Node>;
  items?: Node;
}

// Every select-like field of every block, found in the JSON Schema of the page the way the editor finds it.
function enumFields(): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const walk = (node: Node | undefined, key: string) => {
    if (!node || typeof node !== 'object') return;
    const values = node.const !== undefined ? [node.const] : (node.enum ?? node.anyOf?.map((n) => n.const));
    if (values && !values.some((v) => v === undefined)) {
      const set = found.get(key) ?? new Set<string>();
      for (const v of values) set.add(String(v));
      found.set(key, set);
    }
    for (const [k, child] of Object.entries(node.properties ?? {})) walk(child, k);
    if (node.items) walk(node.items, key);
    for (const child of node.anyOf ?? []) walk(child, key);
  };
  for (const type of ALL_BLOCK_TYPES) walk(z.toJSONSchema(blockDefinitions[type].schema) as Node, '');
  return found;
}

const TECHNICAL = /\b(href|id|json|css|px)\b|--/;

describe('option labels', () => {
  const fields = enumFields();

  it('finds the select fields of the schema', () => {
    expect([...fields.keys()]).toEqual(expect.arrayContaining(['layout', 'headerScroll', 'horizontalAlign', 'source', 'icon', 'as']));
  });

  it('gives every option of every select field a label that is not the stored value', () => {
    for (const [field, values] of fields) {
      for (const value of values) {
        const label = optionLabel(field, value);
        expect(label, `${field}=${value}`).not.toBe(value);
        expect(label, `${field}=${value}`).toMatch(/^[A-Z0-9]/);
      }
    }
  });

  it('has an explicit entry for every option of the schema and none for a value that is gone', () => {
    for (const [field, values] of fields) {
      expect(Object.keys(OPTION_LABELS[field] ?? {}).sort(), field).toEqual([...values].sort());
    }
    for (const field of Object.keys(OPTION_LABELS)) expect(fields.has(field), field).toBe(true);
  });

  it('turns a value nobody labelled into words, never the raw value', () => {
    expect(humanize('autoHide')).toBe('Auto hide');
    expect(humanize('space-between')).toBe('Space between');
    expect(humanize('some_new.value')).toBe('Some new value');
    expect(optionLabel('layout', 'brandNewLayout')).toBe('Brand new layout');
  });

  it('uses no technical words and stays English', () => {
    for (const labels of Object.values(OPTION_LABELS)) {
      for (const label of Object.values(labels)) {
        expect(label).not.toMatch(TECHNICAL);
        expect(label).toMatch(/^[\x20-\x7E]+$/);
      }
    }
  });

  it('shows labels in the editor fields and keeps the stored value', () => {
    const { components } = buildPuckConfig({ editor: false });
    const layout = (components.SiteHeader as { fields: Record<string, { options: { label: string; value: unknown }[] }> }).fields.layout!;
    expect(layout.options.map((o) => o.value)).toEqual(['classic', 'centered', 'split', 'minimal']);
    expect(layout.options.map((o) => o.label)).toEqual([
      'Logo on the left, menu next to it',
      'Logo in the middle, menu underneath',
      'Logo in the middle, menu on both sides',
      'Logo and a menu button only',
    ]);
    const footer = (components.SiteFooter as { fields: Record<string, { options: { label: string; value: unknown }[] }> }).fields.layout!;
    expect(footer.options.map((o) => o.value)).toEqual(['columns', 'simple', 'wide']);
    expect(footer.options.map((o) => o.label)).toEqual(['Several columns', 'One simple column', 'Logo, links and contacts in one row']);
    const scroll = (components.Stack as { fields: Record<string, { options: { label: string; value: unknown }[] }> }).fields.headerScroll!;
    expect(scroll.options).toEqual([
      { label: 'Scrolls away', value: 'static' },
      { label: 'Stays at the top', value: 'sticky' },
      { label: 'Hides on scroll down', value: 'autoHide' },
    ]);
  });

  it('labels every select field the editor builds, for every block', () => {
    const { components } = buildPuckConfig({ editor: false });
    const check = (fields: Record<string, { type: string; options?: { label: string; value: unknown }[]; arrayFields?: Record<string, never> }>, where: string) => {
      for (const [key, field] of Object.entries(fields)) {
        if (field.type === 'array' && field.arrayFields) check(field.arrayFields, `${where}.${key}`);
        if (field.type !== 'select' && field.type !== 'radio') continue;
        for (const o of field.options ?? []) {
          if (typeof o.value === 'boolean') continue;
          expect(o.label, `${where}.${key}=${String(o.value)}`).not.toBe(String(o.value));
        }
      }
    };
    for (const [type, def] of Object.entries(components)) check((def as unknown as { fields: never }).fields, type);
  });
});
