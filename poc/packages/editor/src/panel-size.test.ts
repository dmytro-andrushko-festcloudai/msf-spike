import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LEFT_PANEL,
  MIN_CANVAS_WIDTH,
  RIGHT_PANEL,
  clampWidth,
  maxPanelWidth,
  readWidth,
  widthAfterDrag,
  widthAfterKey,
  writeWidth,
} from './panel-size';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('clampWidth', () => {
  it('keeps a width inside the limits', () => {
    expect(clampWidth(100, LEFT_PANEL)).toBe(220);
    expect(clampWidth(900, LEFT_PANEL)).toBe(480);
    expect(clampWidth(300.4, LEFT_PANEL)).toBe(300);
  });
  it('respects a ceiling but never goes below the minimum', () => {
    expect(clampWidth(400, LEFT_PANEL, 300)).toBe(300);
    expect(clampWidth(400, LEFT_PANEL, 100)).toBe(220);
  });
  it('falls back to the default for NaN', () => {
    expect(clampWidth(NaN, RIGHT_PANEL)).toBe(280);
  });
});

describe('maxPanelWidth', () => {
  it('leaves the canvas its minimum width', () => {
    const max = maxPanelWidth(LEFT_PANEL, 1000, 300);
    expect(1000 - 48 - 300 - max).toBeGreaterThanOrEqual(MIN_CANVAS_WIDTH);
  });
  it('is the panel maximum in a wide window and its minimum in a tiny one', () => {
    expect(maxPanelWidth(LEFT_PANEL, 3000, 300)).toBe(480);
    expect(maxPanelWidth(LEFT_PANEL, 500, 300)).toBe(220);
  });
  it('ignores an unmeasured body', () => {
    expect(maxPanelWidth(RIGHT_PANEL, 0, 300)).toBe(560);
  });
});

describe('stored width', () => {
  it('returns the default when nothing is stored', () => {
    expect(readWidth('left', LEFT_PANEL)).toBe(260);
  });
  it('round-trips and clamps', () => {
    writeWidth('left', 400);
    expect(readWidth('left', LEFT_PANEL)).toBe(400);
    writeWidth('right', 9999);
    expect(readWidth('right', RIGHT_PANEL)).toBe(560);
    writeWidth('right', 5);
    expect(readWidth('right', RIGHT_PANEL)).toBe(280);
  });
  it.each(['abc', '', '-300', '3e2', '300px', 'NaN', 'Infinity', '123456'])('ignores garbage %j', (raw) => {
    vi.stubGlobal('localStorage', fakeStorage({ 'msf-editor:left-width': raw }));
    expect(readWidth('left', LEFT_PANEL)).toBe(260);
  });
  it('never throws when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    vi.stubGlobal('localStorage', broken);
    expect(readWidth('left', LEFT_PANEL)).toBe(260);
    expect(() => writeWidth('left', 300)).not.toThrow();
    vi.stubGlobal('localStorage', undefined);
    expect(readWidth('left', LEFT_PANEL)).toBe(260);
    expect(() => writeWidth('left', 300)).not.toThrow();
  });
});

describe('widthAfterKey', () => {
  it('widens the left panel with ArrowRight and the right panel with ArrowLeft', () => {
    expect(widthAfterKey('ArrowRight', false, 'left', 300, LEFT_PANEL)).toBe(316);
    expect(widthAfterKey('ArrowLeft', false, 'left', 300, LEFT_PANEL)).toBe(284);
    expect(widthAfterKey('ArrowLeft', false, 'right', 300, RIGHT_PANEL)).toBe(316);
    expect(widthAfterKey('ArrowRight', false, 'right', 300, RIGHT_PANEL)).toBe(284);
  });
  it('takes a bigger step with Shift', () => {
    expect(widthAfterKey('ArrowRight', true, 'left', 300, LEFT_PANEL)).toBe(364);
  });
  it('jumps to the limits with Home and End and clamps the steps', () => {
    expect(widthAfterKey('Home', false, 'right', 400, RIGHT_PANEL)).toBe(280);
    expect(widthAfterKey('End', false, 'right', 400, RIGHT_PANEL)).toBe(560);
    expect(widthAfterKey('ArrowLeft', true, 'left', 230, LEFT_PANEL)).toBe(220);
    expect(widthAfterKey('ArrowRight', true, 'left', 470, LEFT_PANEL)).toBe(480);
  });
  it('End stops at the ceiling', () => {
    expect(widthAfterKey('End', false, 'left', 300, LEFT_PANEL, 350)).toBe(350);
  });
  it('ignores other keys', () => {
    expect(widthAfterKey('a', false, 'left', 300, LEFT_PANEL)).toBeNull();
    expect(widthAfterKey('ArrowUp', false, 'left', 300, LEFT_PANEL)).toBeNull();
  });
});

describe('widthAfterDrag', () => {
  it('follows the pointer with the direction of the side', () => {
    expect(widthAfterDrag(300, 50, 'left', LEFT_PANEL)).toBe(350);
    expect(widthAfterDrag(400, 50, 'right', RIGHT_PANEL)).toBe(350);
    expect(widthAfterDrag(300, -50, 'right', RIGHT_PANEL)).toBe(350);
  });
  it('clamps', () => {
    expect(widthAfterDrag(300, 1000, 'left', LEFT_PANEL)).toBe(480);
    expect(widthAfterDrag(300, -1000, 'left', LEFT_PANEL)).toBe(220);
  });
});
