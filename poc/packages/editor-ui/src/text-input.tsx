'use client';

import type { ComponentProps } from 'react';
import { Input } from '@base-ui/react/input';
import styles from './control.module.css';

export type TextInputProps = Omit<ComponentProps<typeof Input>, 'className'>;

export function TextInput(props: TextInputProps) {
  return <Input className={styles.control} {...props} />;
}

export type TextAreaProps = Omit<ComponentProps<'textarea'>, 'className' | 'ref'>;

export function TextArea({ rows = 4, ...rest }: TextAreaProps) {
  return <Input render={<textarea rows={rows} />} className={`${styles.control} ${styles.area}`} {...(rest as object)} />;
}
