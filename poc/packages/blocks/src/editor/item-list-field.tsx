'use client';

import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { MediaPicker, type MediaApi } from './media-picker';
import styles from './style-fields.module.css';

export interface ItemFieldSpec {
  key: string;
  label: string;
  multiline?: boolean;
  maxLength?: number;
  /** The field holds a picture of the media library, stored as its address. */
  media?: boolean;
  /** Left empty, the field is not stored at all. */
  optional?: boolean;
}

export interface ItemListFieldProps<T extends Record<string, unknown>> {
  value: T[];
  onChange(next: T[]): void;
  fields: ItemFieldSpec[];
  /** The schema of the whole list: only a list it accepts is stored, and its messages explain a refusal. */
  schema: z.ZodType;
  /** Singular, as the person says it: "Question", "Item". */
  itemLabel: string;
  addLabel: string;
  max: number;
  /** The media library, for fields that hold a picture. */
  mediaApi?: MediaApi;
}

/** A list of items with several text fields each, in the order visitors see them. */
export function ItemListField<T extends Record<string, unknown>>({ value, onChange, fields, schema, itemLabel, addLabel, max, mediaApi }: ItemListFieldProps<T>) {
  const [rows, setRows] = useState<T[]>(value);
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
  const update = (next: T[]) => {
    setRows(next);
    const optional = new Set(fields.filter((f) => f.optional).map((f) => f.key));
    const stored = next.map((row) => Object.fromEntries(Object.entries(row).filter(([k, v]) => !(v === '' && optional.has(k))))) as T[];
    const result = schema.safeParse(stored);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? '');
      return;
    }
    setError('');
    emitted.current = JSON.stringify(stored);
    onChange(stored);
  };

  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    update(next);
  };

  const blank = Object.fromEntries(fields.map((f) => [f.key, ''])) as T;
  const noun = itemLabel.toLowerCase();

  return (
    <div className={styles.click} data-item-list>
      {rows.map((row, index) => (
        <fieldset key={index} className={styles.itemRow}>
          <legend>
            {itemLabel} {index + 1}
          </legend>
          {fields.map((field) => {
            if (field.media) {
              const set = (src: string) => update(rows.map((r, i) => (i === index ? { ...r, [field.key]: src } : r)));
              return mediaApi ? (
                <MediaPicker key={field.key} value={row[field.key] ? { src: row[field.key] as string } : undefined} onChange={(next) => set(next?.src ?? '')} api={mediaApi} />
              ) : (
                <p key={field.key}>The media library is not available here</p>
              );
            }
            const common = {
              'aria-label': `${itemLabel} ${index + 1} ${field.label}`,
              placeholder: field.label,
              value: (row[field.key] as string | undefined) ?? '',
              maxLength: field.maxLength,
              onChange: (e: { target: { value: string } }) => update(rows.map((r, i) => (i === index ? { ...r, [field.key]: e.target.value } : r))),
            };
            return field.multiline ? <textarea key={field.key} rows={3} {...common} /> : <input key={field.key} type="text" {...common} />;
          })}
          <div className={styles.itemButtons}>
            <button type="button" aria-label={`Move ${noun} up`} disabled={index === 0} onClick={() => move(index, -1)}>
              ↑
            </button>
            <button type="button" aria-label={`Move ${noun} down`} disabled={index === rows.length - 1} onClick={() => move(index, 1)}>
              ↓
            </button>
            <button type="button" aria-label={`Remove ${noun}`} onClick={() => update(rows.filter((_, i) => i !== index))}>
              ×
            </button>
          </div>
        </fieldset>
      ))}
      {rows.length < max && (
        <button type="button" aria-label={addLabel} onClick={() => setRows([...rows, blank])}>
          {addLabel}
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
