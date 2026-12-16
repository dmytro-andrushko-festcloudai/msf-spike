import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BLOCK_ICONS, hasIcon } from '../block-previews';
import { BLOCK_ICON_SVG } from '../block-icons-data';
import { BlockIconItem, iconDataUrl } from './block-icon-item';

describe('the icon of a block in the Add panel', () => {
  it('is inlined for every block with an icon, and matches the file the storefront serves', () => {
    expect(Object.keys(BLOCK_ICON_SVG).sort()).toEqual([...BLOCK_ICONS].sort());
    for (const type of BLOCK_ICONS) {
      const file = readFileSync(new URL(`../../../../apps/storefront/public/block-icons/${type}.svg`, import.meta.url), 'utf8');
      expect(file.replace(/\s*\n\s*/g, ' ').replace(/ id="[^"]*"/, '').trim(), type).toBe(BLOCK_ICON_SVG[type]);
    }
  });

  it('stands above the name of the block in its tile', () => {
    const html = renderToStaticMarkup(<BlockIconItem name="Iframe">card</BlockIconItem>);
    expect(html).toContain('data:image/svg+xml,');
    expect(html).toContain('Embed');
    expect(html).not.toContain('card');
    expect(html).toContain('alt=""');
  });

  it('wraps the card of a section in a marked wrapper', () => {
    expect(hasIcon('HeroSection')).toBe(false);
    expect(iconDataUrl('HeroSection')).toBeUndefined();
    expect(renderToStaticMarkup(<BlockIconItem name="HeroSection">card</BlockIconItem>)).toContain('data-msf-section');
  });

  it('carries no script', () => {
    for (const svg of Object.values(BLOCK_ICON_SVG)) expect(svg).not.toMatch(/<script|<foreignObject|\son\w+\s*=|href\s*=/i);
  });
});
