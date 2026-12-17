'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Field as BaseField } from '@base-ui/react/field';
import styles from './field.module.css';
import './tokens.css';

export interface FieldProps extends Omit<ComponentProps<typeof BaseField.Root>, 'children' | 'className'> {
  label: ReactNode;
  /** Small things beside the label, such as the device badge or a reset button. */
  aside?: ReactNode;
  hint?: ReactNode;
  /** The message shown under the control, in plain words. */
  error?: ReactNode;
  /** The row holds a group of controls, each named by itself: the label is plain text, so it does not rename the controls inside. */
  group?: boolean;
  children: ReactNode;
}

/** A label above a control, with an optional hint and an error under it. */
export function Field({ label, aside, hint, error, group = false, children, ...rest }: FieldProps) {
  return (
    <BaseField.Root className={styles.field} invalid={error ? true : undefined} {...rest}>
      <div className={styles.head}>
        {group ? <span className={styles.label}>{label}</span> : <BaseField.Label className={styles.label}>{label}</BaseField.Label>}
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
