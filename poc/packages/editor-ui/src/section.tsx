'use client';

import { useState, type ComponentProps, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import styles from './section.module.css';
import './tokens.css';

export interface SectionProps extends Omit<ComponentProps<'div'>, 'title' | 'className'> {
  title: ReactNode;
  /** A small note beside the title, such as "2 set". */
  badge?: ReactNode;
  defaultOpen?: boolean;
  /** Keeps the section open whatever the person did, so a message inside is not missed. */
  forceOpen?: boolean;
  /** A lighter heading for a section inside a section. */
  nested?: boolean;
  children: ReactNode;
}

const Chevron = () => (
  <svg className={styles.chevron} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m4 6 4 4 4-4" />
  </svg>
);

/** A titled part of a panel; the title is a button with a chevron on the right that folds the part away. The content stays in the page while folded, only hidden. */
export function Section({ title, badge, defaultOpen = true, forceOpen = false, nested = false, children, ...rest }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible.Root className={nested ? styles.nested : styles.section} open={open || forceOpen} onOpenChange={setOpen} {...(rest as object)}>
      <Collapsible.Trigger className={styles.trigger}>
        <span className={styles.title}>{title}</span>
        {badge && <span className={styles.badge}>{badge}</span>}
        <Chevron />
      </Collapsible.Trigger>
      <Collapsible.Panel keepMounted className={styles.panel}>{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}
