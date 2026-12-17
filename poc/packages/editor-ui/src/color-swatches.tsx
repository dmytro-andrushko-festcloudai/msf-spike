'use client';

import { useState, type ReactNode } from 'react';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import styles from './color-swatches.module.css';
import './tokens.css';

export interface Swatch {
  label: string;
  value: string;
  /** The colour as it is drawn in the chip. */
  color: string;
}

export interface ColorSwatchesProps {
  label: string;
  swatches: readonly Swatch[];
  /** The stored value; one that is no swatch counts as custom. */
  value: string | undefined;
  onValueChange(value: string): void;
  /** The control that types a colour by hand, shown under Custom. */
  custom: ReactNode;
}

const CUSTOM = '\u0000custom';

/** A row of ready colours and a Custom choice that opens the field for a colour of one's own. */
export function ColorSwatches({ label, swatches, value, onValueChange, custom }: ColorSwatchesProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const known = swatches.find((swatch) => swatch.value === value);
  const isCustom = customOpen || (!known && value !== undefined && value !== '');
  return (
    <div className={styles.field}>
      <RadioGroup
        className={styles.row}
        aria-label={label}
        value={isCustom ? CUSTOM : (known?.value ?? '')}
        onValueChange={(next) => {
          if (next === CUSTOM) {
            setCustomOpen(true);
            return;
          }
          setCustomOpen(false);
          onValueChange(String(next));
        }}
      >
        {swatches.map((swatch) => (
          <Radio.Root key={swatch.value} value={swatch.value} aria-label={swatch.label} title={swatch.label} className={styles.swatch}>
            <span data-swatch style={{ background: swatch.color }} className={styles.chip} />
          </Radio.Root>
        ))}
        <Radio.Root value={CUSTOM} aria-label="Custom" className={styles.custom}>
          Custom
        </Radio.Root>
      </RadioGroup>
      {isCustom && custom}
    </div>
  );
}

