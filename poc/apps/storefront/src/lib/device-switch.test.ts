import { describe, expect, it } from 'vitest';
import { DEVICES, DEVICE_WIDTHS } from '@poc/blocks';
import { DeviceSwitch, viewportOf } from './device-switch';

describe('viewportOf', () => {
  it('gives Puck the canvas width of each device and an auto height', () => {
    expect(DEVICES.map((d) => viewportOf(d))).toEqual([
      { width: 1280, height: 'auto' },
      { width: 768, height: 'auto' },
      { width: 390, height: 'auto' },
    ]);
    for (const d of DEVICES) expect(viewportOf(d).width).toBe(DEVICE_WIDTHS[d]);
  });
});

describe('DeviceSwitch', () => {
  it('is one module-level component, so the header never remounts it', async () => {
    const again = (await import('./device-switch')).DeviceSwitch;
    expect(again).toBe(DeviceSwitch);
    expect(typeof DeviceSwitch).toBe('function');
  });
});
