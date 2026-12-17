'use client';

import type { ReactNode } from 'react';
import { Select as BaseSelect } from '@base-ui/react/select';
import styles from './select.module.css';
import './tokens.css';

export interface SelectOption<V extends string | number | boolean> {
  value: V;
  label: string;
  disabled?: boolean;
  /** Why the choice is not available, shown as a tooltip. */
  hint?: string;
}

export interface SelectProps<V extends string | number | boolean> {
  value: V | undefined;
  options: readonly SelectOption<V>[];
  onValueChange(value: V): void;
  placeholder?: ReactNode;
  disabled?: boolean;
  'aria-label'?: string;
  'data-testid'?: string;
}

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m4 6 4 4 4-4" />
  </svg>
);

/** A closed list of choices in a popup. The label is what people see; the value is what is stored. */
export function Select<V extends string | number | boolean>({ value, options, onValueChange, placeholder, disabled, ...rest }: SelectProps<V>) {
  return (
    <BaseSelect.Root<V> value={value ?? null} items={options.map(({ value: v, label }) => ({ value: v, label }))} disabled={disabled} onValueChange={(next) => next !== null && onValueChange(next)}>
      <BaseSelect.Trigger className={styles.trigger} {...rest}>
        <BaseSelect.Value className={styles.value}>{(shown: V | null) => options.find((o) => o.value === shown)?.label ?? placeholder ?? ''}</BaseSelect.Value>
        <BaseSelect.Icon className={styles.icon}>
          <Chevron />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner className={styles.positioner} sideOffset={4} alignItemWithTrigger={false}>
          <BaseSelect.Popup className={styles.popup}>
            <BaseSelect.List className={styles.list}>
              {options.map((option) => (
                <BaseSelect.Item key={String(option.value)} value={option.value} disabled={option.disabled} title={option.hint} className={styles.item}>
                  <BaseSelect.ItemText>{option.label}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
