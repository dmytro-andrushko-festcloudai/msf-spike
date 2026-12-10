import { describe, expect, it } from 'vitest';
import { fitScale, stepZoom, ZOOM_STEPS } from './canvas-zoom';

describe('fitScale', () => {
  it('shrinks a device wider than the panel to the panel', () => {
    expect(fitScale(640, 1280)).toBe(0.5);
  });
  it('never enlarges a narrower device', () => {
    expect(fitScale(1000, 390)).toBe(1);
  });
  it('rounds down so the scaled width never exceeds the panel', () => {
    expect(fitScale(944, 1280)).toBeLessThanOrEqual(944 / 1280);
    expect(fitScale(944, 1280)).toBeGreaterThan(0.73);
  });
  it('is 1 for a fluid device or an unmeasured panel', () => {
    expect(fitScale(944, undefined)).toBe(1);
    expect(fitScale(0, 1280)).toBe(1);
  });
});

describe('stepZoom', () => {
  it('moves to the next step down and up from a step value', () => {
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(0.5, 1)).toBe(0.67);
  });
  it('moves from an in-between (auto) scale to the nearest step in that direction', () => {
    expect(stepZoom(0.56, -1)).toBe(0.5);
    expect(stepZoom(0.56, 1)).toBe(0.67);
  });
  it('stops at the ends', () => {
    expect(stepZoom(ZOOM_STEPS[0]!, -1)).toBe(ZOOM_STEPS[0]);
    expect(stepZoom(ZOOM_STEPS.at(-1)!, 1)).toBe(ZOOM_STEPS.at(-1));
  });
});
