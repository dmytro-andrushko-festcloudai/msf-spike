'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** False on the server and in the first frame of hydration, true afterwards: what a field draws natively first and swaps for a widget once the page is live. */
export function useLive(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
