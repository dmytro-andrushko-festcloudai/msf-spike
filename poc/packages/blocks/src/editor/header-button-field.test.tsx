// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderButtonField } from './header-button-field';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('HeaderButtonField', () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const mount = async (value: { label: string; href: string; newTab?: boolean } | undefined) => {
    const onChange = vi.fn();
    await act(async () => root.render(<HeaderButtonField value={value} onChange={onChange} />));
    return onChange;
  };
  const input = (label: string) => host.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
  const type = async (el: HTMLInputElement, text: string) => {
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const alerts = () => [...host.querySelectorAll('[role="alert"]')].map((e) => e.textContent);

  it('shows the label, the page or address and the new tab choice in plain words', async () => {
    await mount({ label: 'Order now', href: '/catalog', newTab: true });
    expect(input('Label').value).toBe('Order now');
    expect(input('Page or address').value).toBe('/catalog');
    expect((host.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBe(true);
    expect(host.textContent).toContain('Open in a new tab');
    expect(host.textContent).not.toMatch(/href|newTab|undefined|JSON/);
  });

  it('stops the label at the length the page accepts', async () => {
    await mount(undefined);
    expect(input('Label').maxLength).toBe(30);
  });

  it('stores the button once both fields are filled in', async () => {
    const onChange = await mount(undefined);
    await type(input('Label'), 'Order now');
    expect(onChange).not.toHaveBeenCalled();
    await type(input('Page or address'), '/catalog');
    expect(onChange).toHaveBeenLastCalledWith({ label: 'Order now', href: '/catalog' });
  });

  it('asks for the missing part beside the field and stores nothing yet', async () => {
    const onChange = await mount(undefined);
    await type(input('Label'), 'Order now');
    expect(alerts().join(' ')).toContain('Choose a page or an address');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('refuses an unsafe address with the reason and the way out, and does not store it', async () => {
    const onChange = await mount({ label: 'Order now', href: '/catalog' });
    await type(input('Page or address'), 'javascript:alert(1)');
    expect(alerts().join(' ')).toContain('This address cannot be used. Use a page of your site or a web address starting with https://');
    expect(onChange).not.toHaveBeenCalledWith(expect.objectContaining({ href: 'javascript:alert(1)' }));
  });

  it('refuses a label that is too long, and one that is only spaces', async () => {
    const onChange = await mount({ label: 'Order now', href: '/catalog' });
    await type(input('Label'), 'x'.repeat(31));
    expect(alerts().join(' ')).toContain('Use up to 30 characters');
    await type(input('Label'), '   ');
    expect(alerts().join(' ')).toContain('Write the text');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('takes the button away when both fields are emptied, and keeps the new tab choice out of the stored value unless set', async () => {
    const onChange = await mount({ label: 'Order now', href: '/catalog' });
    await type(input('Label'), '');
    await type(input('Page or address'), '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('stores the new tab choice with the button', async () => {
    const onChange = await mount({ label: 'Order now', href: 'https://example.com' });
    await act(async () => (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    expect(onChange).toHaveBeenLastCalledWith({ label: 'Order now', href: 'https://example.com', newTab: true });
  });

  it('shows what changed from outside, such as an undo', async () => {
    await mount({ label: 'One', href: '/a' });
    await act(async () => root.render(<HeaderButtonField value={{ label: 'Two', href: '/b' }} onChange={() => {}} />));
    expect(input('Label').value).toBe('Two');
  });
});
