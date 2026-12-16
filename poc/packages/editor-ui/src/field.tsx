'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Field as BaseField } from '@base-ui/react/field';
import styles from './field.module.css';

export interface FieldProps extends Omit<ComponentProps<typeof BaseField.Root>, 'children' | 'className'> {
  label: ReactNode;
  /** Small things beside the label, such as the device badge or a reset button. */
  aside?: ReactNode;
  hint?: ReactNode;
  /** The message shown under the control, in plain words. */
  error?: ReactNode;
  /** The control is a group of buttons, not one input, so the label names it and does not point at it. */
  group?: boolean;
  children: ReactNode;
}

/** A label above a control, with an optional hint and an error under it. */
export function Field({ label, aside, hint, error, group = false, children, ...rest }: FieldProps) {
  return (
    <BaseField.Root className={styles.field} invalid={error ? true : undefined} {...rest}>
      <div className={styles.head}>
        <BaseField.Label className={styles.label} {...(group ? { render: <span />, nativeLabel: false } : {})}>
          {label}
        </BaseField.Label>
        {aside}
      </div>
      {children}
      {hint && <BaseField.Description className={styles.hint}>{hint}</BaseField.Description>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </BaseField.Root>
  );
}
