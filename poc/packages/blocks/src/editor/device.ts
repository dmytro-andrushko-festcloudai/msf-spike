import type { Viewports } from '@puckeditor/core';

export type Device = 'desktop' | 'tablet' | 'mobile';

export const DEVICES: readonly Device[] = ['desktop', 'tablet', 'mobile'];

export const DEVICE_LABELS: Record<Device, string> = { desktop: 'Десктоп', tablet: 'Планшет', mobile: 'Телефон' };

// Tablet sits below the 1024px breakpoint and mobile below 640px, so each viewport really triggers its media queries.
export const DEVICE_WIDTHS: Record<Device, number> = { desktop: 1280, tablet: 768, mobile: 390 };

export const VIEWPORTS: Viewports = [
  { width: DEVICE_WIDTHS.desktop, height: 'auto', label: DEVICE_LABELS.desktop, icon: 'Monitor' },
  { width: DEVICE_WIDTHS.tablet, height: 'auto', label: DEVICE_LABELS.tablet, icon: 'Tablet' },
  { width: DEVICE_WIDTHS.mobile, height: 'auto', label: DEVICE_LABELS.mobile, icon: 'Smartphone' },
];

/** The device whose `adaptive` layer a canvas of this width shows; the breakpoints are the CSS ones. */
export function deviceOfWidth(width: number | string | undefined): Device {
  if (typeof width !== 'number') return 'desktop';
  if (width <= 640) return 'mobile';
  if (width <= 1024) return 'tablet';
  return 'desktop';
}
