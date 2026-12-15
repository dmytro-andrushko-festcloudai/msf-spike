// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DefaultOptionField } from './default-option-field';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(next: string | undefined) => void>>;

const render = (value: string | undefined, options: string[]) =>
  act(async () => root.render(<DefaultOptionField value={value} options={options} onChange={onChange} />));
const select = () => host.querySelector('select') as HTMLSelectElement;

beforeEach(() => {
  onChange = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('DefaultOptionField', () => {
  it('offers nothing picked, then each option', async () => {
    await render(undefined, ['S', 'M']);
    expect([...select().options].map((o) => o.textContent)).toEqual(['Nothing picked', 'S', 'M']);
    expect(select().value).toBe('');
  });

  it('shows the picked option', async () => {
    await render('M', ['S', 'M']);
    expect(select().value).toBe('M');
  });

  it('writes the picked option, and undefined for nothing', async () => {
    await render(undefined, ['S', 'M']);
    await act(async () => {
      select().value = 'S';
      select().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith('S');
    await act(async () => {
      select().value = '';
      select().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
