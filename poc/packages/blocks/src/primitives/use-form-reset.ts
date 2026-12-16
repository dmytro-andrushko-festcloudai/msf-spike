'use client';

import { useEffect, useRef, type RefObject } from 'react';

/** Runs `onReset` when the form around the element is reset (a Reset button, or `form.reset()` after a sent form); Base UI controls do not follow a native reset by themselves. */
export function useFormReset(element: RefObject<Element | null>, enabled: boolean, onReset: () => void): void {
  const latest = useRef(onReset);
  latest.current = onReset;
  useEffect(() => {
    const form = enabled ? element.current?.closest('form') : null;
    if (!form) return;
    const handle = () => latest.current();
    form.addEventListener('reset', handle);
    return () => form.removeEventListener('reset', handle);
  }, [element, enabled]);
}
