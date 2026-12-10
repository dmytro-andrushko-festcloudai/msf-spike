import { createElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SECTION_TYPES, blockDefinitions } from '@poc/block-schema';
import { buildPuckConfig } from '@poc/blocks';
import { Drawer } from '@puckeditor/core';
import { DrawerCard, EDITOR_PLUGINS, sectionsPlugin } from '../app/%5Feditor/[storeId]/[slug]/sections-plugin';
import { hasPreview } from './block-previews';

type ItemProps = { name: string; label: string; children: (p: { name: string; children?: ReactNode }) => ReactElement };

function items() {
  const drawer = (sectionsPlugin().render!().props as { children: ReactElement<{ children: ReactElement[] }> }).children;
  expect(drawer.type).toBe(Drawer);
  const children = (Array.isArray(drawer.props.children) ? drawer.props.children : [drawer.props.children]) as ReactElement<ItemProps>[];
  expect(children.every((c) => c.type === Drawer.Item)).toBe(true);
  return children.map((c) => c.props);
}

describe('sectionsPlugin', () => {
  it('is a named rail tab with a Ukrainian label and an icon', () => {
    const plugin = sectionsPlugin();
    expect(plugin.name).toBe('sections');
    expect(plugin.label).toBe('Sections');
    expect(plugin.icon).toBeTruthy();
  });

  it('lists exactly the section types in order, under the names of the registered Puck components', () => {
    const registered = Object.keys(buildPuckConfig({ editor: true }).components);
    expect(items().map((i) => i.name)).toEqual([...SECTION_TYPES]);
    for (const { name, label } of items()) {
      expect(registered).toContain(name);
      expect(label).toBe(blockDefinitions[name as (typeof SECTION_TYPES)[number]].label);
    }
  });

  it('puts the tabs in the order Blocks, Sections, Outline', () => {
    expect(EDITOR_PLUGINS.map((p) => p.name)).toEqual(['blocks', 'sections', 'outline']);
  });

  it('is one module-level plugin list, so the Puck props stay referentially stable', async () => {
    expect((await import('../app/%5Feditor/[storeId]/[slug]/sections-plugin')).EDITOR_PLUGINS).toBe(EDITOR_PLUGINS);
  });
});

describe('DrawerCard', () => {
  const card = (name: string) => renderToStaticMarkup(createElement(DrawerCard, { name, children: createElement('b', null, 'Caption') }));

  it('shows the preview with an alt when the file exists', () => {
    expect(hasPreview('Banner')).toBe(true);
    const html = card('Banner');
    expect(html).toContain('src="/block-previews/Banner.png"');
    expect(html).toMatch(/alt="[^"]+"/);
    expect(html).toContain('Caption');
  });

  it('renders no image at all while the preview does not exist yet', () => {
    expect(hasPreview('HeroSection')).toBe(false);
    const html = card('HeroSection');
    expect(html).not.toContain('<img');
    expect(html).toContain('Caption');
  });
});
