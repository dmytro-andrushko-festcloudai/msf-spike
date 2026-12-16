import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const canvas = strip(readFileSync(new URL('./canvas.css', import.meta.url), 'utf8'));
const puck = strip(readFileSync(createRequire(import.meta.url).resolve('@puckeditor/core/puck.css'), 'utf8'));

const rules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body! }));

// The element that gets the fill is the last class of a selector: on hover the overlay inside the block, in a drop zone the zone itself.
const STATE = /(hover|focus|selected|isArea|hoveringOverArea|isOver|active)/i;
const fills = rules(puck)
  .filter(({ selector, body }) => /(DraggableComponent|DropZone)/.test(selector) && STATE.test(selector) && /(^|[;\s])background(-color)?\s*:/.test(body))
  .flatMap(({ selector, body }) =>
    selector.split(',').map((part) => {
      const classes = [...part.replace(/:not\([^)]*\)/g, '').matchAll(/\._([A-Za-z-]+)_[a-z0-9]+_\d+/g)].map((m) => m[1]!);
      return { name: classes.at(-1)!, viaVariable: /background\s*:\s*var\(--puck-slot-color-bg/.test(body) };
    }),
  );

describe('the hover and focus states of a block in the editor canvas', () => {
  it('has a list of the classes of Puck that fill a block, found in its own stylesheet', () => {
    expect(fills.length).toBeGreaterThan(0);
    const names = fills.map((f) => f.name);
    expect(names).toContain('DraggableComponent-overlay');
    expect(names).toContain('DropZone--isAreaSelected');
    expect(names).toContain('DropZone--hoveringOverArea');
  });

  it('takes away every fill that Puck paints on hover, focus and selection, and keeps the outline', () => {
    for (const { name, viaVariable } of new Map(fills.map((f) => [f.name, f])).values()) {
      const reset = rules(canvas).find(({ selector, body }) => selector.includes(`[class*='${name}`) && (viaVariable ? /--puck-slot-color-bg\s*:\s*transparent/ : /background\s*:\s*transparent\s*!important/).test(body));
      expect(reset, `${name} keeps a fill`).toBeDefined();
      expect(reset!.body, `${name} loses its outline`).not.toMatch(/outline\s*:\s*(none|0)/);
    }
  });

  it('clears a container fill through the colour Puck reads, so the fill of the container itself is never painted over', () => {
    const container = rules(canvas).filter(({ selector }) => /DropZone--(isAreaSelected|hoveringOverArea)/.test(selector));
    expect(container.length).toBeGreaterThan(0);
    for (const { body } of container) expect(body).not.toMatch(/(^|[;\s])background(-color)?\s*:/);
  });
});
