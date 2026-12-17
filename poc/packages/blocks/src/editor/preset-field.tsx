'use client';

import { useState, type ReactNode } from 'react';
import { ColorSwatches } from '@msf/editor-ui';
import { offeredPresets, presetMatching, type Preset } from './presets';
import { joinSides, splitSides, type Sides } from './sides';
import styles from './preset-field.module.css';

export interface PresetFieldProps {
  fieldKey: string;
  label: string;
  presets: Preset[];
  value: unknown;
  onChange(value: unknown): void;
  /** The field's own input, shown only under Custom. */
  custom: ReactNode;
  /** Padding and margin: the four sides can differ. */
  sides?: boolean;
}

const SIDE_NAMES = ['Top', 'Right', 'Bottom', 'Left'] as const;

const isEmpty = (value: unknown) => value === undefined || value === null || value === '';

/** Ready choices first and the field's own input last, so a value that is no choice stays editable. */
export function PresetField({ fieldKey, label, presets, value, onChange, custom, sides }: PresetFieldProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [mode, setMode] = useState<'all' | 'each' | undefined>(undefined);
  const each = sides && (mode ?? (typeof value === 'string' && value.includes(' ') ? 'each' : 'all')) === 'each';

  return (
    <div className={styles.field} data-preset-field={fieldKey}>
      {sides && (
        <div role="radiogroup" aria-label="Sides" className={styles.steps}>
          {(['all', 'each'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={id === 'each' ? each : !each}
              aria-label={id === 'all' ? 'All sides' : 'Each side'}
              className={styles.step}
              onClick={() => {
                setMode(id);
                if (id === 'all' && each) onChange(splitSides(value)?.[0]);
              }}
            >
              {id === 'all' ? 'All sides' : 'Each side'}
            </button>
          ))}
        </div>
      )}
      {each ? <SideLists presets={presets} value={value} onChange={onChange} /> : <Choices label={label} presets={presets} value={value} onChange={onChange} custom={custom} customOpen={customOpen} setCustomOpen={setCustomOpen} />}
    </div>
  );
}

function SideLists({ presets, value, onChange }: { presets: Preset[]; value: unknown; onChange(value: unknown): void }) {
  const current: Sides = splitSides(value) ?? ['0', '0', '0', '0'];
  return (
    <div className={styles.sides}>
      {SIDE_NAMES.map((name, index) => {
        const shown = presetMatching(presets, current[index])?.value ?? current[index]!;
        const known = presets.some((p) => p.value === shown);
        return (
          <label key={name} className={styles.side}>
            <span>{name}</span>
            <select
              aria-label={name}
              value={shown}
              onChange={(e) => {
                const next = [...current] as Sides;
                next[index] = e.target.value;
                onChange(joinSides(next));
              }}
            >
              {offeredPresets(presets, shown).map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
              {!known && <option value={shown}>{shown}</option>}
            </select>
          </label>
        );
      })}
    </div>
  );
}

interface ChoicesProps {
  label: string;
  presets: Preset[];
  value: unknown;
  onChange(value: unknown): void;
  custom: ReactNode;
  customOpen: boolean;
  setCustomOpen(open: boolean): void;
}

function Choices({ label, presets, value, onChange, custom, customOpen, setCustomOpen }: ChoicesProps) {
  const colors = presets.some((p) => p.swatch);
  if (colors) {
    const swatches = presets.flatMap((p) => (p.swatch ? [{ label: p.label, value: p.value, color: p.swatch }] : []));
    return <ColorSwatches label={label} swatches={swatches} value={typeof value === 'string' ? value : undefined} onValueChange={onChange} custom={custom} />;
  }
  const match = presetMatching(presets, value);
  const isCustom = customOpen || (!match && !isEmpty(value));

  return (
    <>
      <div role="radiogroup" aria-label={label} className={styles.steps}>
        {offeredPresets(presets, value).map((preset) => (
          <button
            key={preset.value}
            type="button"
            role="radio"
            aria-checked={!isCustom && match === preset}
            aria-label={preset.label}
            title={preset.label}
            className={styles.step}
            onClick={() => {
              setCustomOpen(false);
              onChange(preset.value);
            }}
          >
            {preset.label}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={isCustom} aria-label="Custom" className={styles.step} onClick={() => setCustomOpen(true)}>
          Custom
        </button>
      </div>
      {isCustom && custom}
    </>
  );
}
