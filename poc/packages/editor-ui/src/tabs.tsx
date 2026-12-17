'use client';

import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import styles from './tabs.module.css';
import './tokens.css';

export interface TabOption {
  value: string;
  label: string;
}

export interface TabsProps {
  label: string;
  value: string;
  options: readonly TabOption[];
  onValueChange(value: string): void;
}

/** Tab titles over a thin divider; the chosen one is blue and underlined. The content is drawn by the caller. */
export function Tabs({ label, value, options, onValueChange }: TabsProps) {
  return (
    <BaseTabs.Root className={styles.root} value={value} onValueChange={(next) => onValueChange(String(next))}>
      <BaseTabs.List className={styles.list} aria-label={label}>
        {options.map((option) => (
          <BaseTabs.Tab key={option.value} value={option.value} className={styles.tab}>
            {option.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
    </BaseTabs.Root>
  );
}
