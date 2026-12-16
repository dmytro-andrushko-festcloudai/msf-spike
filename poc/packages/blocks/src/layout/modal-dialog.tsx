'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { registerDialog, takeOpener } from '../actions/controls';
import { usePortalContainer } from '../popup/portal-host';
import styles from './modal.module.css';

export interface ModalDialogProps {
  id: string;
  name: string;
  size: 'sm' | 'md' | 'lg';
  closeOnBackdrop: boolean;
  openAtStart: boolean;
  children: ReactNode;
}

/** The popup window of a Modal: a modal Base UI dialog in the page's popup host, opened by `invoke` through the registry. */
export function ModalDialog({ id, name, size, closeOnBackdrop, openAtStart, children }: ModalDialogProps) {
  const container = usePortalContainer();
  const [handle] = useState(() => Dialog.createHandle());
  useEffect(() => registerDialog(id, handle), [id, handle]);

  return (
    <Dialog.Root modal handle={handle} defaultOpen={openAtStart} disablePointerDismissal={!closeOnBackdrop}>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className={styles.backdrop} data-msf-modal-backdrop="" />
        <Dialog.Popup aria-modal="true" className={`${styles.dialog} ${styles[size]}`} finalFocus={() => {
          const opener = takeOpener(id);
          return opener instanceof HTMLElement ? opener : true;
        }}>
          <Dialog.Title className={styles.title}>{name}</Dialog.Title>
          <Dialog.Close className={styles.close} aria-label="Close">
            ×
          </Dialog.Close>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
