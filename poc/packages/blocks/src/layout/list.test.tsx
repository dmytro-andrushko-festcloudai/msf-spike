// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useItem } from './item-context';
import { List } from './list';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Title() {
  return <p>{useItem()?.title ?? 'no item'}</p>;
}

const items = [1, 2, 3, 4, 5].map((n) => ({ title: `Item ${n}` }));
const html = (props: Record<string, unknown> = {}, editor = false) =>
  renderToStaticMarkup(
    <List id="l" items={items} editor={editor} {...props}>
      <Title />
    </List>,
  );

describe('List on the server', () => {
  it('draws the template once for every item, each with its own item', () => {
    const out = html();
    for (const n of [1, 2, 3, 4, 5]) expect(out).toContain(`Item ${n}`);
    expect(out.match(/data-list-item/g)).toHaveLength(5);
  });

  it('shows every item without script, whatever the page size is', () => {
    expect(html({ pageSize: 2, pagination: true })).not.toMatch(/ hidden/);
  });

  it('draws the text of an empty list, and nothing when there is none', () => {
    expect(html({ items: [], emptyText: 'Nothing here yet' })).toContain('Nothing here yet');
    expect(html({ items: [] })).not.toContain('<p');
  });

  it('shows markup in an item or in the empty text as text', () => {
    const out = html({ items: [{ title: '<script>alert(1)</script>' }], emptyText: '<img src=x>' });
    expect(out).not.toContain('<script>');
    expect(html({ items: [], emptyText: '<img src=x onerror=1>' })).not.toContain('<img');
  });

  it('draws the template once, with a label, in the editor', () => {
    const out = html({}, true);
    expect(out).not.toMatch(/data-list-item/);
    expect(out.match(/Item 1/g)).toHaveLength(1);
    expect(out).not.toContain('Item 2');
    expect(out).toContain('Template');
  });

  it('keeps the styles of the template when copies share an id', () => {
    const out = renderToStaticMarkup(
      <List id="l" items={items}>
        <p id="same">x</p>
      </List>,
    );
    expect(out.match(/id="same"/g)).toHaveLength(5);
  });
});

describe('List in the browser', () => {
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

  const mount = (props: Record<string, unknown> = {}) =>
    act(async () =>
      root.render(
        <List id="l" items={items} pageSize={2} pagination {...props}>
          <Title />
        </List>,
      ),
    );
  const shown = () => [...host.querySelectorAll<HTMLElement>('[data-list-item]')].filter((el) => !el.hidden).map((el) => el.textContent);
  const click = (label: string) => act(async () => host.querySelector(`button[aria-label="${label}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true })));

  it('shows the first page and the number of pages once it is live', async () => {
    await mount();
    expect(shown()).toEqual(['Item 1', 'Item 2']);
    expect(host.textContent).toContain('Page 1 of 3');
  });

  it('turns the pages with the buttons and stops at both ends', async () => {
    await mount();
    expect((host.querySelector('button[aria-label="Previous page"]') as HTMLButtonElement).disabled).toBe(true);
    await click('Next page');
    expect(shown()).toEqual(['Item 3', 'Item 4']);
    await click('Next page');
    expect(shown()).toEqual(['Item 5']);
    expect((host.querySelector('button[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(true);
    await click('Previous page');
    expect(shown()).toEqual(['Item 3', 'Item 4']);
  });

  it('names both page buttons, announces the page politely and disables the one that cannot move', async () => {
    await mount();
    const previous = host.querySelector<HTMLButtonElement>('button[aria-label="Previous page"]')!;
    const next = host.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!;
    expect([previous.type, next.type]).toEqual(['button', 'button']);
    expect([previous.disabled, next.disabled]).toEqual([true, false]);
    expect(host.querySelector('[aria-live="polite"]')!.textContent).toBe('Page 1 of 3');
    await click('Next page');
    expect(host.querySelector('[aria-live="polite"]')!.textContent).toBe('Page 2 of 3');
  });

  it('has no buttons without pagination, and then shows every item', async () => {
    await mount({ pagination: false });
    expect(host.querySelector('button')).toBeNull();
    expect(shown()).toHaveLength(5);
  });

  it('has no buttons when everything fits on one page', async () => {
    await mount({ pageSize: 10 });
    expect(host.querySelector('button')).toBeNull();
  });

  it('goes to the page it is told to, and ignores a page that does not exist', async () => {
    await mount();
    const list = host.querySelector('#l')!;
    await act(async () => list.dispatchEvent(new CustomEvent('msf:setpage', { detail: 3 })));
    expect(shown()).toEqual(['Item 5']);
    await act(async () => list.dispatchEvent(new CustomEvent('msf:setpage', { detail: 9 })));
    expect(shown()).toEqual(['Item 5']);
    await act(async () => list.dispatchEvent(new CustomEvent('msf:setpage', { detail: 'x' })));
    expect(shown()).toEqual(['Item 5']);
  });

  it('returns to a page that exists when the items get fewer', async () => {
    await mount();
    await click('Next page');
    await click('Next page');
    await mount({ items: items.slice(0, 2) });
    expect(host.querySelector('button')).toBeNull();
    expect(shown()).toEqual(['Item 1', 'Item 2']);
  });
});
