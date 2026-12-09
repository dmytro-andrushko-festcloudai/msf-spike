import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLOCK_PREVIEWS, hasPreview, previewUrl } from './block-previews';

describe('block previews', () => {
  it('lists exactly the PNG files in public/block-previews (Task 10 updates both)', () => {
    const dir = new URL('../../public/block-previews/', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => f.replace(/\.png$/, ''));
    expect([...BLOCK_PREVIEWS].sort()).toEqual(files.sort());
  });

  it('knows which blocks have a preview', () => {
    expect(hasPreview('Banner')).toBe(true);
    expect(hasPreview('HeroSection')).toBe(false);
    expect(previewUrl('Banner')).toBe('/block-previews/Banner.png');
  });
});
