'use client';

import { useEffect, useRef, useState } from 'react';
import { SELECT_MAX_OPTIONS, optionList } from '@msf/block-schema';
import styles from './style-fields.module.css';

export interface OptionListFieldProps {
  value: string[];
  onChange(next: string[]): void;
  max?: number;
}

/** The list of choices of a Select: one text row each, in the order visitors see them. */
export function OptionListField({ value, onChange, max = SELECT_MAX_OPTIONS }: OptionListFieldProps) {
  const [rows, setRows] = useState<string[]>(value);
  const [error, setError] = useState('');
  const emitted = useRef(JSON.stringify(value));

  // A change that did not come from here (undo, another panel) replaces what the rows show.
  useEffect(() => {
    const json = JSON.stringify(value);
    if (json === emitted.current) return;
    emitted.current = json;
    setRows(value);
    setError('');
  }, [value]);

  // Only a valid list is stored; a refused one stays as a draft in the rows with its reason beside it.
  const update = (next: string[]) => {
    setRows(next);
    const filled = next.filter((row) => row.trim() !== '');
    const result = optionList(max).safeParse(filled);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? '');
      return;
    }
    setError('');
    emitted.current = JSON.stringify(filled);
    onChange(filled);
  };

  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    update(next);
  };

  return (
    <div className={styles.click} data-option-list>
      {rows.map((row, index) => (
        <div key={index} className={styles.optionRow}>
          <input
            type="text"
            aria-label={`Option ${index + 1}`}
            value={row}
            maxLength={80}
            onChange={(e) => update(rows.map((r, i) => (i === index ? e.target.value : r)))}
          />
          <button type="button" aria-label="Move option up" disabled={index === 0} onClick={() => move(index, -1)}>
            ↑
          </button>
          <button type="button" aria-label="Move option down" disabled={index === rows.length - 1} onClick={() => move(index, 1)}>
            ↓
          </button>
          <button type="button" aria-label="Remove option" onClick={() => update(rows.filter((_, i) => i !== index))}>
            ×
          </button>
        </div>
      ))}
      {rows.length < max && (
        <button type="button" aria-label="Add option" onClick={() => setRows([...rows, ''])}>
          Add option
        </button>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
