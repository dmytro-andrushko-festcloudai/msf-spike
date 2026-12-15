import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_BLOCK_TYPES, SECTION_TYPES } from '@msf/block-schema';
import { BLOCK_ICONS, BLOCK_PREVIEWS, hasIcon, hasPreview, iconUrl, previewUrl } from '@msf/blocks';

const names = (dir: URL, ext: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => f.slice(0, -ext.length))
    .sort();

describe('block previews and icons', () => {
  it('has a screenshot for each section and for nothing else', () => {
    expect(names(new URL('../../public/block-previews/', import.meta.url), '.png')).toEqual([...SECTION_TYPES].sort());
    expect([...BLOCK_PREVIEWS].sort()).toEqual([...SECTION_TYPES].sort());
  });

  it('has an icon for every block that is not a section, and for nothing else', () => {
    const files = names(new URL('../../public/block-icons/', import.meta.url), '.svg');
    expect(files).toEqual([...BLOCK_ICONS].sort());
    expect(files).toEqual(ALL_BLOCK_TYPES.filter((t) => !(SECTION_TYPES as readonly string[]).includes(t)).sort());
  });

  it('serves icons that carry no script and no outside reference', () => {
    for (const type of BLOCK_ICONS) {
      const svg = readFileSync(new URL(`../../public/block-icons/${type}.svg`, import.meta.url), 'utf8');
      expect(svg, type).toMatch(/^\s*<svg[\s>]/);
      expect(svg, type).not.toMatch(/<script|<foreignObject|\son\w+\s*=|href\s*=|url\(\s*['"]?https?:/i);
    }
  });

  it('knows which blocks have a preview and which an icon', () => {
    expect(hasPreview('HeroSection')).toBe(true);
    expect(hasPreview('Divider')).toBe(false);
    expect(hasIcon('Divider')).toBe(true);
    expect(hasIcon('HeroSection')).toBe(false);
    expect(hasPreview('NoSuchBlock') || hasIcon('NoSuchBlock')).toBe(false);
    expect(previewUrl('HeroSection')).toBe('/block-previews/HeroSection.png');
    expect(iconUrl('Divider')).toBe('/block-icons/Divider.svg');
  });
});
