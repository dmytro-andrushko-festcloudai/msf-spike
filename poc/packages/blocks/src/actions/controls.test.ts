// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeDialog, openDialog, openerOf, registerDialog, registerNumber, stepControl, takeOpener } from './controls';

type Handle = Parameters<typeof registerDialog>[1];
const handle = () => ({ open: vi.fn(), close: vi.fn() }) as unknown as Handle & { open: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };

const undo: (() => void)[] = [];
afterEach(() => {
  while (undo.length) undo.pop()!();
  document.body.innerHTML = '';
});

describe('dialog registry', () => {
  it('opens and closes a registered dialog by id', () => {
    const h = handle();
    undo.push(registerDialog('a', h));
    expect(openDialog('a')).toBe(true);
    expect(h.open).toHaveBeenCalledWith(null);
    expect(closeDialog('a')).toBe(true);
    expect(h.close).toHaveBeenCalled();
  });

  it('answers false for an unknown id', () => {
    expect(openDialog('nope')).toBe(false);
    expect(closeDialog('nope')).toBe(false);
  });

  it('does not open anything for names on the object prototype', () => {
    const h = handle();
    undo.push(registerDialog('a', h));
    for (const id of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      expect(openDialog(id)).toBe(false);
      expect(closeDialog(id)).toBe(false);
      expect(stepControl(id, 1)).toBe(false);
    }
    expect(h.open).not.toHaveBeenCalled();
  });

  it('registers __proto__ and constructor as ordinary ids without touching Object.prototype', () => {
    const a = handle();
    const b = handle();
    undo.push(registerDialog('__proto__', a), registerDialog('constructor', b));
    expect(openDialog('__proto__')).toBe(true);
    expect(openDialog('constructor')).toBe(true);
    expect(a.open).toHaveBeenCalledTimes(1);
    expect(b.open).toHaveBeenCalledTimes(1);
    expect(openDialog('toString')).toBe(false);
    expect(({} as Record<string, unknown>).open).toBeUndefined();
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });

  it('records no opener for body or a detached element, and forgets the opener once taken', () => {
    undo.push(registerDialog('a', handle()));
    openDialog('a');
    expect(openerOf('a')).toBeNull();
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    openDialog('a');
    expect(takeOpener('a')).toBe(button);
    expect(takeOpener('a')).toBeNull();
    button.focus();
    openDialog('a');
    button.remove();
    openDialog('a');
    expect(openerOf('a')).toBeNull();
  });

  it('lets a second registration of the same id replace the first, and the first cleanup then leaves the second alone', () => {
    const first = handle();
    const second = handle();
    const undoFirst = registerDialog('dup', first);
    undo.push(registerDialog('dup', second));
    openDialog('dup');
    expect(second.open).toHaveBeenCalledTimes(1);
    expect(first.open).not.toHaveBeenCalled();
    undoFirst();
    expect(openDialog('dup')).toBe(true);
    expect(second.open).toHaveBeenCalledTimes(2);
  });

  it('refuses an id the invoke action could not name', () => {
    const h = handle();
    undo.push(registerDialog('a b', h), registerDialog('', h), registerDialog('x'.repeat(65), h));
    expect(openDialog('a b')).toBe(false);
    expect(openDialog('')).toBe(false);
    expect(openDialog('x'.repeat(65))).toBe(false);
  });

  it('replaces an earlier registration of the same id, and the old unregister does not remove the new one', () => {
    const first = handle();
    const second = handle();
    const offFirst = registerDialog('a', first);
    undo.push(registerDialog('a', second));
    openDialog('a');
    expect(first.open).not.toHaveBeenCalled();
    expect(second.open).toHaveBeenCalled();
    offFirst();
    expect(openDialog('a')).toBe(true);
  });

  it('forgets a dialog when it unregisters', () => {
    const h = handle();
    registerDialog('a', h)();
    expect(openDialog('a')).toBe(false);
  });

  it('remembers the focused element at open time for the focus return', () => {
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    undo.push(registerDialog('a', handle()));
    openDialog('a');
    expect(openerOf('a')).toBe(button);
    expect(openerOf('nope')).toBeNull();
  });
});

describe('number registry', () => {
  it('steps a registered field and reports false for others', () => {
    const step = vi.fn();
    undo.push(registerNumber('q', step));
    expect(stepControl('q', -1)).toBe(true);
    expect(step).toHaveBeenCalledWith(-1);
    expect(stepControl('other', 1)).toBe(false);
  });

  it('keeps dialogs and numbers apart: a dialog id does not step and a number id does not open', () => {
    const h = handle();
    const step = vi.fn();
    undo.push(registerDialog('d', h), registerNumber('n', step));
    expect(stepControl('d', 1)).toBe(false);
    expect(openDialog('n')).toBe(false);
    expect(step).not.toHaveBeenCalled();
    expect(h.open).not.toHaveBeenCalled();
  });

  it('forgets a field when it unregisters', () => {
    registerNumber('q', vi.fn())();
    expect(stepControl('q', 1)).toBe(false);
  });
});
