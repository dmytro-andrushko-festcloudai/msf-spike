import type { Dialog } from '@base-ui/react/dialog';

type DialogHandle = Dialog.Handle<unknown>;

// The same shape as TARGET in dispatch.ts: an id the action could not name is never registered.
const ID = /^[A-Za-z0-9_-]{1,64}$/;

// Maps, not objects: `__proto__` or `constructor` as an id finds nothing.
const dialogs = new Map<string, { handle: DialogHandle; opener: Element | null }>();
const numbers = new Map<string, (direction: 1 | -1) => void>();

/** Lets `invoke open/close` reach a popup that has no element of its own in the page. Returns the way to unregister. */
export function registerDialog(id: string, handle: DialogHandle): () => void {
  if (!ID.test(id)) return () => {};
  const entry = { handle, opener: null };
  dialogs.set(id, entry);
  return () => {
    if (dialogs.get(id) === entry) dialogs.delete(id);
  };
}

export function openDialog(id: string): boolean {
  const entry = dialogs.get(id);
  if (!entry) return false;
  const active = document.activeElement;
  entry.opener = active && active !== document.body && active.isConnected ? active : null;
  entry.handle.open(null);
  return true;
}

export function closeDialog(id: string): boolean {
  const entry = dialogs.get(id);
  if (!entry) return false;
  entry.handle.close();
  return true;
}

/** The element that had focus when the dialog was opened by an action, so focus can go back to it. */
export function openerOf(id: string): Element | null {
  return dialogs.get(id)?.opener ?? null;
}

/** Gives the recorded opener once and forgets it, so a later close by Escape or a click does not send focus to a stale element. */
export function takeOpener(id: string): Element | null {
  const entry = dialogs.get(id);
  const opener = entry?.opener ?? null;
  if (entry) entry.opener = null;
  return opener;
}

export function registerNumber(id: string, step: (direction: 1 | -1) => void): () => void {
  if (!ID.test(id)) return () => {};
  numbers.set(id, step);
  return () => {
    if (numbers.get(id) === step) numbers.delete(id);
  };
}

export function stepControl(id: string, direction: 1 | -1): boolean {
  const step = numbers.get(id);
  if (!step) return false;
  step(direction);
  return true;
}
