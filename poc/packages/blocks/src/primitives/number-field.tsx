'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { registerNumber } from '../actions/controls';
import { useFormReset } from './use-form-reset';
import { useLive } from '../popup/use-live';
import styles from './input.module.css';

interface NumberFieldControlProps {
  /** The ids a `invoke stepUp/stepDown` may name: the block and its field. */
  ids: string[];
  controlClass: string;
  fieldId: string;
  name: string;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  editor?: boolean;
}

const decimals = (n: number) => (String(n).split('.')[1] ?? '').length;

function seedOf(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** The native number field until the page is live, then a Base UI NumberField with the same name, limits and typed value; the editor never goes live. */
export function NumberFieldControl({ ids, controlClass, fieldId, name, placeholder, required, min, max, step, editor }: NumberFieldControlProps) {
  const live = useLive() && !editor;
  const native = useRef<HTMLInputElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState<number | null | undefined>(undefined);
  // The value typed into the native field before the swap is read once, in the render that replaces it.
  if (live && value === undefined) setValue(seedOf(native.current?.value));

  const stepBy = step ?? 1;
  const move = useRef<(direction: 1 | -1, size?: number) => void>(() => {});
  move.current = (direction, size = stepBy) => {
    const places = Math.max(decimals(size), decimals(stepBy));
    let next = (value ?? 0) + direction * size;
    next = Number(next.toFixed(places));
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    setValue(next);
  };

  const key = ids.join('|');
  useEffect(() => {
    if (!live) return;
    const undo = ids.map((id) => registerNumber(id, (direction) => move.current(direction)));
    return () => undo.forEach((u) => u());
  }, [live, key]);

  useFormReset(group, live, () => setValue(null));

  if (!live) {
    return (
      <span className={styles.stepper}>
        <input ref={native} className={controlClass} type="number" id={fieldId} name={name} placeholder={placeholder} required={required} min={min} max={max} step={step} />
      </span>
    );
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'PageUp' && event.key !== 'PageDown') return;
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    move.current(event.key === 'PageUp' ? 1 : -1, stepBy * 10);
  };

  return (
    <NumberField.Root
      id={fieldId}
      name={name}
      required={required}
      min={min}
      max={max}
      step={step}
      value={value ?? null}
      onValueChange={(next) => setValue(next)}
    >
      <NumberField.Group ref={group} className={styles.stepper}>
        <NumberField.Decrement className={styles.stepButton} aria-label="Decrease">
          −
        </NumberField.Decrement>
        <NumberField.Input className={controlClass} placeholder={placeholder} onKeyDown={onKeyDown} />
        <NumberField.Increment className={styles.stepButton} aria-label="Increase">
          +
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}
