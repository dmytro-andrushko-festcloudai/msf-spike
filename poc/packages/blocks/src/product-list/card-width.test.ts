import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRODUCT_CARD_MAX_WIDTH } from '@msf/block-schema';

describe('product card width cap', () => {
  const css = readFileSync(new URL('./product-list.module.css', import.meta.url), 'utf8');
  const tokens = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
  const grid = css.match(/\.grid \{[^}]*\}/)![0];

  it('declares the card width once as a token that matches the schema constant', () => {
    expect(tokens).toContain(`--product-card-max-width: ${PRODUCT_CARD_MAX_WIDTH}px;`);
    expect(css).not.toMatch(/\b280px\b/);
  });

  it('caps each grid column at the token, keeps the column count adaptive, and centres the grid', () => {
    expect(grid).toContain('repeat(var(--msf-slides, 4), minmax(0, var(--product-card-max-width)))');
    expect(grid).toContain('justify-content: center');
  });
});
