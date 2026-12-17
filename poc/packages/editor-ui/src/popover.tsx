'use client';

import type { ReactElement, ReactNode } from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import styles from './popover.module.css';
import './tokens.css';

export interface PopoverProps {
  /** The element that opens the popup; it must be a button. */
  trigger: ReactElement<Record<string, unknown>>;
  /** Names the popup for screen readers. */
  label: string;
  children: ReactNode;
  open?: boolean;
  onOpenChange?(open: boolean): void;
}

/** A small floating panel that opens from a button and closes with Escape or a click outside. */
export function Popover({ trigger, label, children, open, onOpenChange }: PopoverProps) {
  return (
    <BasePopover.Root {...(open !== undefined ? { open } : {})} {...(onOpenChange ? { onOpenChange: (next: boolean) => onOpenChange(next) } : {})}>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner className={styles.positioner} sideOffset={6}>
          <BasePopover.Popup className={styles.popup} aria-label={label}>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
