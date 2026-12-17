// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PresetField } from './preset-field';
import { presetsFor } from './presets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(value: unknown) => void>>;

const custom = <input aria-label="Own value" />;
const render = (fieldKey: string, value: unknown, theme?: unknown) =>
  act(async () => root.render(<PresetField fieldKey={fieldKey} label="Padding" presets={presetsFor(fieldKey, theme)} value={value} onChange={onChange} custom={custom} />));
const radios = () => [...host.querySelectorAll('[role="radio"]')] as HTMLElement[];
const radio = (name: string) => radios().find((r) => r.getAttribute('aria-label') === name)!;
const checked = () => radios().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.getAttribute('aria-label'));
const click = (el: Element) => act(async () => (el as HTMLElement).click());

beforeEach(() => {
  onChange = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('PresetField', () => {
  it('offers the ready choices as one group, with Custom last', async () => {
    await render('padding', undefined);
    expect(host.querySelector('[role="radiogroup"]')!.getAttribute('aria-label')).toBe('Padding');
    expect(radios().map((r) => r.getAttribute('aria-label'))).toEqual(['None', 'S', 'M', 'L', 'Custom']);
  });

  it('writes the choice and marks the one the value stands for', async () => {
    await render('padding', 'var(--space-3)');
    expect(checked()).toEqual(['M']);
    await click(radio('L'));
    expect(onChange).toHaveBeenCalledWith('var(--space-4)');
  });

  it('keeps a stored XL visible and selected as an extra choice, with Custom still last', async () => {
    await render('gap', 'var(--space-5)');
    expect(radios().map((r) => r.getAttribute('aria-label'))).toEqual(['None', 'S', 'M', 'L', 'XL', 'Custom']);
    expect(checked()).toEqual(['XL']);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps XS and XXL visible too, and shows nothing extra for an offered value', async () => {
    await render('padding', 'var(--space-1)');
    expect(checked()).toEqual(['XS']);
    await render('padding', 'var(--space-6)');
    expect(checked()).toEqual(['XXL']);
    await render('padding', 'var(--space-3)');
    expect(radios().map((r) => r.getAttribute('aria-label'))).toEqual(['None', 'S', 'M', 'L', 'Custom']);
  });

  it('replaces the stored XL when an offered choice is picked, writing the unchanged token format', async () => {
    await render('gap', 'var(--space-5)');
    await click(radio('M'));
    expect(onChange).toHaveBeenCalledWith('var(--space-3)');
  });

  it('shows no input while a ready choice is in use', async () => {
    await render('padding', 'var(--space-3)');
    expect(host.querySelector('[aria-label="Own value"]')).toBeNull();
  });

  it('reads the default size as the step of the same size', async () => {
    await render('gap', '16px');
    expect(checked()).toEqual(['M']);
  });

  it('shows Custom with its own input for a value that is no choice', async () => {
    await render('padding', '12px 24px');
    expect(checked()).toEqual(['Custom']);
    expect(host.querySelector('[aria-label="Own value"]')).not.toBeNull();
  });

  it('opens the own input on Custom without writing anything', async () => {
    await render('padding', 'var(--space-3)');
    await click(radio('Custom'));
    expect(onChange).not.toHaveBeenCalled();
    expect(checked()).toEqual(['Custom']);
    expect(host.querySelector('[aria-label="Own value"]')).not.toBeNull();
  });

  it('goes back from Custom to a ready choice', async () => {
    await render('padding', '12px');
    await click(radio('S'));
    expect(onChange).toHaveBeenCalledWith('var(--space-2)');
  });

  it('marks nothing and shows no input when the field is empty', async () => {
    await render('padding', undefined);
    expect(checked()).toEqual([]);
    expect(host.querySelector('[aria-label="Own value"]')).toBeNull();
  });

  it('draws colours as swatches that are named for people', async () => {
    await render('bgColor', 'var(--color-primary-default)');
    expect(checked()).toEqual(['Primary']);
    const swatch = radio('Primary');
    expect((swatch.querySelector('[data-swatch]') as HTMLElement).style.background).not.toBe('');
    expect(radios().map((r) => r.getAttribute('aria-label'))).toContain('Surface');
  });

  it('puts the site theme colours first', async () => {
    await render('bgColor', undefined, { colors: { primary: { source: '#112233', label: 'Navy' }, secondary: { source: '#445566' }, accent: { source: '#778899' } }, neutrals: { bg: '#ffffff', surface: '#eeeeee', text: '#111111' }, fonts: { heading: 'system-ui', body: 'system-ui' } });
    expect(radios()[0]!.getAttribute('aria-label')).toBe('Navy (very light)');
  });

  it('shows no technical words', async () => {
    await render('bgColor', 'var(--color-primary-default)');
    expect(host.textContent).not.toMatch(/var\(|--color|--space/);
    for (const r of radios()) expect(r.getAttribute('aria-label')).not.toMatch(/var\(|--/);
  });
});

describe('PresetField: all sides or each side', () => {
  const renderSides = (value: unknown) =>
    act(async () => root.render(<PresetField fieldKey="padding" label="Padding" presets={presetsFor('padding')} value={value} onChange={onChange} custom={custom} sides />));
  const mode = (name: string) => host.querySelector(`[role="radiogroup"][aria-label="Sides"] [role="radio"][aria-label="${name}"]`) as HTMLElement;
  const side = (name: string) => host.querySelector(`select[aria-label="${name}"]`) as HTMLSelectElement;
  const choose = (select: HTMLSelectElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

  it('starts on All sides for one size, with the ready choices', async () => {
    await renderSides('var(--space-3)');
    expect(mode('All sides').getAttribute('aria-checked')).toBe('true');
    expect(mode('Each side').getAttribute('aria-checked')).toBe('false');
    expect(checked()).toEqual(['All sides', 'M']);
    expect(host.querySelector('select')).toBeNull();
  });

  it('starts on Each side for different sizes, one list per side in the order top, right, bottom, left', async () => {
    await renderSides('var(--space-1) var(--space-3)');
    expect(mode('Each side').getAttribute('aria-checked')).toBe('true');
    expect([...host.querySelectorAll('select')].map((s) => s.getAttribute('aria-label'))).toEqual(['Top', 'Right', 'Bottom', 'Left']);
    expect([...host.querySelectorAll('select')].map((s) => s.value)).toEqual(['var(--space-1)', 'var(--space-3)', 'var(--space-1)', 'var(--space-3)']);
    expect(host.querySelector('[role="radiogroup"][aria-label="Padding"]')).toBeNull();
  });

  it('opens Each side without changing the value', async () => {
    await renderSides('var(--space-3)');
    await click(mode('Each side'));
    expect(onChange).not.toHaveBeenCalled();
    expect([...host.querySelectorAll('select')].map((s) => s.value)).toEqual(Array(4).fill('var(--space-3)'));
  });

  it('writes one side and keeps the others', async () => {
    await renderSides('var(--space-3)');
    await click(mode('Each side'));
    await choose(side('Top'), 'var(--space-4)');
    expect(onChange).toHaveBeenLastCalledWith('var(--space-4) var(--space-3) var(--space-3)');
  });

  it('offers the ready steps by name and shows a side that is no step as it was typed', async () => {
    await renderSides('12px 0');
    expect([...side('Top').options].map((o) => o.textContent)).toEqual(['None', 'S', 'M', 'L', '12px']);
    expect(side('Top').value).toBe('12px');
    expect(side('Right').value).toBe('0');
  });

  it('keeps a side that holds XL visible by its name', async () => {
    await renderSides('var(--space-5) var(--space-3)');
    expect([...side('Top').options].map((o) => o.textContent)).toEqual(['None', 'S', 'M', 'L', 'XL']);
    expect(side('Top').value).toBe('var(--space-5)');
    expect([...side('Right').options].map((o) => o.textContent)).toEqual(['None', 'S', 'M', 'L']);
  });

  it('goes back to All sides with the top size', async () => {
    await renderSides('var(--space-1) var(--space-3)');
    await click(mode('All sides'));
    expect(onChange).toHaveBeenCalledWith('var(--space-1)');
  });

  it('has no switch for a field with a single size', async () => {
    await render('gap', 'var(--space-3)');
    expect(host.querySelector('[aria-label="Sides"]')).toBeNull();
  });
});
