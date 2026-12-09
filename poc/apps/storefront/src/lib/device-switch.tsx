'use client';

import { createUsePuck, type UiState } from '@puckeditor/core';
import { DEVICES, DEVICE_LABELS, DEVICE_WIDTHS, useDevice, type Device } from '@poc/blocks';
import styles from './device-switch.module.css';

const usePuck = createUsePuck();

export const viewportOf = (device: Device) => ({ width: DEVICE_WIDTHS[device], height: 'auto' as const });

// Starting on desktop whatever the window is: Puck would otherwise pick the viewport closest to the window width.
export const EDITOR_UI: Partial<UiState> = {
  viewports: { current: viewportOf('desktop'), controlsVisible: true, options: [] },
};

/**
 * Picks the canvas device. It only moves Puck's viewport: the style fields read the device from the same viewport,
 * so nothing here has to be kept in step. Module-level on purpose: an inline component in the header overrides
 * would get a new identity on every render.
 */
export function DeviceSwitch() {
  const device = useDevice();
  const dispatch = usePuck((s) => s.dispatch);

  return (
    <div className={styles.switch} role="group" aria-label="Пристрій">
      {DEVICES.map((d) => (
        <button
          key={d}
          type="button"
          className={styles.button}
          data-testid={`device:${d}`}
          aria-pressed={device === d}
          onClick={() =>
            dispatch({
              type: 'setUi',
              ui: (previous) => ({ viewports: { ...previous.viewports, current: viewportOf(d) } }),
            })
          }
        >
          {DEVICE_LABELS[d]}
        </button>
      ))}
    </div>
  );
}
