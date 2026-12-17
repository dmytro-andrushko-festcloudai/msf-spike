import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const css = (name: string) => readFileSync(join(here, name), 'utf8');

describe('control height', () => {
  it('is one 30px token', () => {
    expect(css('tokens.css')).toMatch(/--ed-control-height:\s*30px;/);
  });

  it.each(['control.module.css', 'select.module.css', 'icon-button.module.css', 'segmented.module.css'])('%s takes its height from the token', (name) => {
    expect(css(name)).toContain('var(--ed-control-height)');
  });

  it('keeps pixel heights out of the control styles', () => {
    for (const name of ['control.module.css', 'select.module.css', 'icon-button.module.css', 'segmented.module.css']) {
      expect(css(name), name).not.toMatch(/(?<!-)(?:min-)?height:\s*(?:3[0-9]|4[0-9])px/);
    }
    expect(readdirSync(here).length).toBeGreaterThan(0);
  });

  it('gives the chips of the spacing picker the same height', () => {
    const chips = readFileSync(join(here, '../../blocks/src/editor/preset-field.module.css'), 'utf8');
    expect(chips).toMatch(/\.step\s*\{[^}]*height:\s*var\(--ed-control-height\)/);
  });
});
