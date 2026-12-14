'use client';

import { useState, type ReactNode } from 'react';
import { presetMatching, type Preset } from './presets';
import styles from './preset-field.module.css';

export interface PresetFieldProps {
  fieldKey: string;
  label: string;
  presets: Preset[];
  value: unknown;
  onChange(value: unknown): void;
  /** The field's own input, shown only under Custom. */
  custom: ReactNode;
}

const isEmpty = (value: unknown) => value === undefined || value === null || value === '';

/** Ready choices first and the field's own input last, so a value that is no choice stays editable. */
export function PresetField({ fieldKey, label, presets, value, onChange, custom }: PresetFieldProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const match = presetMatching(presets, value);
  const isCustom = customOpen || (!match && !isEmpty(value));
  const colors = presets.some((p) => p.swatch);

  return (
    <div className={styles.field} data-preset-field={fieldKey}>
      <div role="radiogroup" aria-label={label} className={colors ? styles.swatches : styles.steps}>
        {presets.map((preset) => (
          <button
            key={preset.value}
            type="button"
            role="radio"
            aria-checked={!isCustom && match === preset}
            aria-label={preset.label}
            title={preset.label}
            className={colors ? styles.swatch : styles.step}
            onClick={() => {
              setCustomOpen(false);
              onChange(preset.value);
            }}
          >
            {preset.swatch ? <span data-swatch style={{ background: preset.swatch }} className={styles.chip} /> : preset.label}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={isCustom} aria-label="Custom" className={styles.step} onClick={() => setCustomOpen(true)}>
          Custom
        </button>
      </div>
      {isCustom && custom}
    </div>
  );
}
