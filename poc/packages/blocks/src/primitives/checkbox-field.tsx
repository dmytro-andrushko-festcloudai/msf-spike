'use client';

import { useRef, useState } from 'react';
import { Checkbox } from '@base-ui/react/checkbox';
import { useFormReset } from './use-form-reset';
import { useLive } from '../popup/use-live';
import styles from './input.module.css';

interface CheckboxFieldProps {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  defaultChecked?: boolean;
  editor?: boolean;
}

/** The native checkbox until the page is live, then a Base UI Checkbox with the same name, required flag and state; the editor never goes live. */
export function CheckboxField({ id, name, label, required, defaultChecked, editor }: CheckboxFieldProps) {
  const live = useLive() && !editor;
  const native = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLElement>(null);
  const [checked, setChecked] = useState<boolean | undefined>(undefined);
  // The state ticked before the swap is read once, in the render that replaces the native input.
  if (live && checked === undefined) setChecked(native.current?.checked ?? defaultChecked === true);

  useFormReset(box, live, () => setChecked(defaultChecked === true));

  if (!live) {
    return (
      <label className={styles.checkLabel}>
        <input ref={native} key={String(defaultChecked === true)} type="checkbox" className={styles.checkbox} name={name} required={required === true} defaultChecked={defaultChecked === true} />
        <span>{label}</span>
      </label>
    );
  }

  const labelId = `${id}-label`;
  return (
    <label className={styles.checkLabel}>
      <Checkbox.Root ref={box} className={styles.box} name={name} required={required === true} checked={checked ?? false} onCheckedChange={setChecked} aria-labelledby={labelId} />
      <span id={labelId}>{label}</span>
    </label>
  );
}
