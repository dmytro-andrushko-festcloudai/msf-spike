'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Button } from '@base-ui/react/button';
import styles from './icon-button.module.css';
import './tokens.css';

export interface IconButtonProps extends Omit<ComponentProps<typeof Button>, 'className' | 'children' | 'aria-label'> {
  /** What the button does, in words: it is the only name a screen reader has. */
  label: string;
  children: ReactNode;
}

export function IconButton({ label, children, type = 'button', ...rest }: IconButtonProps) {
  return (
    <Button className={styles.button} type={type} aria-label={label} title={label} {...rest}>
      {children}
    </Button>
  );
}
