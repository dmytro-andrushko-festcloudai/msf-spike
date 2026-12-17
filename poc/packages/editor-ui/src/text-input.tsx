'use client';

import { useState, type ComponentProps } from 'react';
import { Input } from '@base-ui/react/input';
import styles from './control.module.css';
import './tokens.css';

export type TextInputProps = Omit<ComponentProps<typeof Input>, 'className'>;

export function TextInput(props: TextInputProps) {
  return <Input className={styles.control} {...props} />;
}

export type TextAreaProps = Omit<ComponentProps<'textarea'>, 'className' | 'ref'>;

export function TextArea({ rows = 4, ...rest }: TextAreaProps) {
  return <Input render={<textarea rows={rows} />} className={`${styles.control} ${styles.area}`} {...(rest as object)} />;
}

export interface NumberInputProps extends Omit<TextInputProps, 'value' | 'defaultValue' | 'onChange' | 'onValueChange' | 'type'> {
  value: number | undefined;
  /** A number, or undefined once the field is emptied. */
  onValueChange(value: number | undefined): void;
}

/** A number typed by hand. What is half typed ("1.", "-") stays in the field until it is a number again. */
export function NumberInput({ value, onValueChange, ...rest }: NumberInputProps) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== (text === '' ? undefined : Number(text))) setText(value === undefined ? '' : String(value));
  }
  return (
    <TextInput
      type="number"
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        const parsed = next.trim() === '' ? undefined : Number(next);
        if (parsed === undefined || Number.isFinite(parsed)) {
          setSeen(parsed);
          onValueChange(parsed);
        }
      }}
      {...rest}
    />
  );
}
