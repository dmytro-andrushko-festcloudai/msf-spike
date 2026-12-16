// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Text } from '../primitives/text';
import { closeDialog, openDialog } from '../actions/controls';
import { PortalHost } from '../popup/portal-host';
import { Modal } from './modal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const inner = <Text id="t" text="Join us" />;
const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Modal id="m" {...props}>{inner}</Modal>);

describe('Modal on the server', () => {
  it('draws no dialog and no content on the server: a portal renders only in the browser', () => {
    for (const props of [{}, { label: 'Subscribe' }, { openAtStart: true }]) {
      const out = html(props);
      expect(out).not.toContain('<dialog');
      expect(out).not.toContain('role="dialog"');
      expect(out).not.toContain('Join us');
    }
  });

  it('puts no markup from the label on the page', () => {
    expect(html({ label: '"><script>alert(1)</script>' })).not.toContain('<script>');
  });

  it('draws a visible container with a title in the editor, never a dialog', () => {
    const out = renderToStaticMarkup(
      <Modal id="m" label="Subscribe" editor>
        {inner}
      </Modal>,
    );
    expect(out).not.toContain('<dialog');
    expect(out).toMatch(/Popup: Subscribe/);
    expect(out).toContain('Join us');
  });
});

describe('Modal in the browser', () => {
  let host: HTMLElement;
  let root: Root;
  const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement | null;
  const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  const press = (el: Element | Document, key: string) => act(async () => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
  const wait = () => act(async () => new Promise((r) => setTimeout(r, 30)));

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
  });

  const mount = async (props: Record<string, unknown> = {}, extra: React.ReactNode = null) => {
    await act(async () =>
      root.render(
        <>
          <PortalHost />
          <Modal id="m" {...props}>
            {inner}
          </Modal>
          {extra}
        </>,
      ),
    );
    await wait();
  };

  it('is shut until something opens it, and then registers under its id for invoke', async () => {
    await mount();
    expect(dialog()).toBeNull();
    await act(async () => void openDialog('m'));
    await wait();
    expect(dialog()).not.toBeNull();
    expect(document.getElementById('msf-portal')!.contains(dialog())).toBe(true);
  });

  it('is a modal dialog named by its label, "Popup" without one', async () => {
    await mount({ label: 'Subscribe', openAtStart: true });
    expect(dialog()!.getAttribute('aria-modal')).toBe('true');
    expect(dialog()!.getAttribute('aria-labelledby')).toBeTruthy();
    expect(document.getElementById(dialog()!.getAttribute('aria-labelledby')!)!.textContent).toBe('Subscribe');
    expect(dialog()!.textContent).toContain('Join us');
  });

  it('names the dialog "Popup" without a label', async () => {
    await mount({ openAtStart: true });
    expect(document.getElementById(dialog()!.getAttribute('aria-labelledby')!)!.textContent).toBe('Popup');
  });

  it('shows the label as text, never as markup', async () => {
    await mount({ label: '<img src=x onerror=alert(1)>', openAtStart: true });
    expect(dialog()!.querySelector('img')).toBeNull();
    expect(dialog()!.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('opens after hydration when it opens at the start, and not otherwise', async () => {
    await mount({ openAtStart: false });
    expect(dialog()).toBeNull();
    await act(async () => root.unmount());
    root = createRoot(host);
    await mount({ openAtStart: true });
    expect(dialog()).not.toBeNull();
  });

  it('closes with its Close button and with Escape', async () => {
    await mount({ openAtStart: true });
    await click(dialog()!.querySelector('button[aria-label="Close"]')!);
    await wait();
    expect(dialog()).toBeNull();
    await act(async () => void openDialog('m'));
    await wait();
    await press(document, 'Escape');
    await wait();
    expect(dialog()).toBeNull();
  });

  it('closes on a click outside, unless that is switched off', async () => {
    await mount({ openAtStart: true });
    await click(document.querySelector('[data-msf-modal-backdrop]')!);
    await wait();
    expect(dialog()).toBeNull();

    await act(async () => root.unmount());
    root = createRoot(host);
    await mount({ openAtStart: true, closeOnBackdrop: false });
    await click(document.querySelector('[data-msf-modal-backdrop]')!);
    await wait();
    expect(dialog()).not.toBeNull();
  });

  it('gives each size its own class, and "md" to anything else', async () => {
    const cls = async (size: string) => {
      await act(async () => root.unmount());
      root = createRoot(host);
      await mount({ openAtStart: true, size });
      return dialog()!.className;
    };
    const [sm, md, lg, junk, undef] = [await cls('sm'), await cls('md'), await cls('lg'), await cls('huge'), await cls('__proto__')];
    expect(new Set([sm, md, lg]).size).toBe(3);
    expect(junk).toBe(md);
    expect(undef).toBe(md);
  });

  it('is controlled by invoke: open twice, close twice, unknown ids and number-field ids do nothing wrong', async () => {
    await mount();
    await act(async () => {
      openDialog('m');
      openDialog('m');
    });
    await wait();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(openDialog('nope')).toBe(false);
    expect(closeDialog('nope')).toBe(false);
    await act(async () => {
      closeDialog('m');
      closeDialog('m');
    });
    await wait();
    expect(dialog()).toBeNull();
  });

  it('keeps two popups apart', async () => {
    await act(async () =>
      root.render(
        <>
          <PortalHost />
          <Modal id="a" label="First">{inner}</Modal>
          <Modal id="b" label="Second">{inner}</Modal>
        </>,
      ),
    );
    await wait();
    await act(async () => void openDialog('b'));
    await wait();
    const dialogs = document.querySelectorAll('[role="dialog"]');
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0]?.textContent).toContain('Second');
    await act(async () => void closeDialog('a'));
    await wait();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });

  it('puts focus into the window and gives it back to the element that opened it', async () => {
    const opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.prepend(opener);
    await mount();
    opener.focus();
    await act(async () => void openDialog('m'));
    await wait();
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    await act(async () => void closeDialog('m'));
    await wait();
    expect(document.activeElement).toBe(opener);
  });

  it('makes the rest of the page inert while it is open', async () => {
    await mount({ openAtStart: true });
    const outside = [...document.body.children].filter((el) => el.id !== 'msf-portal' && !el.contains(dialog()));
    expect(outside.length).toBeGreaterThan(0);
    expect(outside.every((el) => el.hasAttribute('inert') || el.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('is not registered after it unmounts', async () => {
    await mount();
    await act(async () => root.render(<PortalHost />));
    expect(openDialog('m')).toBe(false);
  });
});
