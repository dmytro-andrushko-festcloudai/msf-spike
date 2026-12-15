'use client';

import { useEffect } from 'react';

export interface ModalRuntimeProps {
  id: string;
  closeOnBackdrop: boolean;
  openAtStart: boolean;
}

/** The two things a native dialog cannot do from markup: close on a click outside, and open as a modal window when the page loads. */
export function ModalRuntime({ id, closeOnBackdrop, openAtStart }: ModalRuntimeProps): null {
  useEffect(() => {
    const dialog = document.getElementById(id);
    if (!(dialog instanceof HTMLDialogElement)) return;
    // The server wrote it open so the content is there without JS; as a modal it must be opened again.
    if (openAtStart) {
      if (dialog.open) dialog.close();
      dialog.showModal();
    }
    if (!closeOnBackdrop) return;
    const onClick = (event: MouseEvent) => {
      if (event.target === dialog) dialog.close();
    };
    dialog.addEventListener('click', onClick);
    return () => dialog.removeEventListener('click', onClick);
  }, [id, closeOnBackdrop, openAtStart]);
  return null;
}
