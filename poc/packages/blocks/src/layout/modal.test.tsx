// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Text } from '../primitives/text';
import { Modal } from './modal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const inner = <Text id="t" text="Join us" />;
const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Modal id="m" {...props}>{inner}</Modal>);

describe('Modal on the server', () => {
  it('draws a native dialog named for screen readers, with its content and a built-in close button', () => {
    const out = html({ label: 'Subscribe' });
    expect(out).toMatch(/<dialog id="m"[^>]*aria-label="Subscribe"/);
    expect(out).toContain('Join us');
    expect(out).toMatch(/<form[^>]*method="dialog"[^>]*><button(?=[^>]*type="submit")(?=[^>]*aria-label="Close")/);
  });

  it('names the dialog "Popup" without a label', () => {
    expect(html()).toMatch(/<dialog id="m"[^>]*aria-label="Popup"/);
  });

  it('stays shut unless it opens when the page loads', () => {
    expect(html()).not.toMatch(/<dialog[^>]* open/);
    expect(html({ openAtStart: false })).not.toMatch(/<dialog[^>]* open/);
  });

  it('is already open in the markup when it opens at the start, so the content is there without JS', () => {
    expect(html({ openAtStart: true })).toMatch(/<dialog[^>]* open/);
  });

  it('looks different for each size', () => {
    const classes = ['sm', 'md', 'lg'].map((size) => html({ size }).match(/<dialog[^>]*class="([^"]*)"/)![1]);
    expect(new Set(classes).size).toBe(3);
  });

  it('shows markup in the label as text', () => {
    const out = html({ label: '"><script>alert(1)</script>' });
    expect(out).not.toContain('<script>');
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
  const dialog = () => host.querySelector('dialog') as HTMLDialogElement;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const mount = (props: Record<string, unknown> = {}) =>
    act(async () =>
      root.render(
        <Modal id="m" {...props}>
          {inner}
        </Modal>,
      ),
    );

  it('opens as a modal window when it opens at the start', async () => {
    let modal = 0;
    const original = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () {
      modal++;
      this.setAttribute('open', '');
    };
    try {
      await mount({ openAtStart: true });
      expect(modal).toBe(1);
      expect(dialog().open).toBe(true);
    } finally {
      HTMLDialogElement.prototype.showModal = original;
    }
  });

  it('closes on a click on the backdrop, and not on a click inside', async () => {
    await mount({ closeOnBackdrop: true });
    dialog().setAttribute('open', '');
    await act(async () => host.querySelector('#t')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(dialog().open).toBe(true);
    await act(async () => dialog().dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(dialog().open).toBe(false);
  });

  it('ignores a click on the backdrop when it is switched off', async () => {
    await mount({ closeOnBackdrop: false });
    dialog().setAttribute('open', '');
    await act(async () => dialog().dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(dialog().open).toBe(true);
  });
});
