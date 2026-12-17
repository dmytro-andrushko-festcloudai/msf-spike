'use client';

import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import styles from './segmented.module.css';
import './tokens.css';

export interface SegmentedOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SegmentedProps {
  /** Names the group for screen readers; the visible label sits above it. */
  label: string;
  value: string | undefined;
  options: readonly SegmentedOption[];
  onValueChange(value: string): void;
}

// Base UI ignores a toggle whose value is empty, and "not set" is a choice too, so the values it sees carry a prefix.
const wrap = (value: string) => `v:${value}`;

/** One choice out of a few, as text on a grey track; the chosen one is lifted. A chosen choice cannot be un-chosen. */
export function Segmented({ label, value, options, onValueChange }: SegmentedProps) {
  return (
    <ToggleGroup
      className={styles.track}
      aria-label={label}
      value={value === undefined ? [] : [wrap(value)]}
      onValueChange={(next) => {
        const chosen = next[0];
        if (chosen !== undefined) onValueChange(chosen.slice(2));
      }}
    >
      {options.map((option) => (
        <Toggle key={option.value} value={wrap(option.value)} disabled={option.disabled} data-value={option.value} className={styles.segment}>
          {option.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
