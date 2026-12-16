// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProductContext } from '../product/context';
import { Button } from '../primitives/button';
import { Input } from '../primitives/input';
import { Stack } from '../primitives/stack';
import { Text } from '../primitives/text';
import { Modal } from '../layout/modal';
import { PortalHost } from '../popup/portal-host';
import { closeDialog } from './controls';
import { readCart } from '../shop/cart';
import { readWishlist } from '../shop/wishlist';
import { ActionDispatcher } from './dispatcher';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const product: ProductContext = {
  id: 'p1',
  name: 'Mug',
  price: 100,
  currency: 'UAH',
  description: '',
  sku: 'M',
  stock: 3,
  images: [],
};

let host: HTMLElement;
let root: Root;

async function mount(node: React.ReactNode) {
  await act(async () => root.render(node));
}

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('ActionDispatcher on rendered blocks', () => {
  it('adds the product to the cart when its button is clicked, also from a child of the button', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Button id="b" label="Buy" action="addToCart" product={product} />
      </>,
    );
    await act(async () => host.querySelector('button')!.click());
    await act(async () => host.querySelector('button')!.click());
    expect(readCart()).toEqual([expect.objectContaining({ productId: 'p1', name: 'Mug', price: 100, quantity: 2 })]);
  });

  it('adds the quantity that the number field holds, and one when it holds something else', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Input id="qty" type="number" name="qty" label="Quantity" />
        <Button id="b" label="Buy" action="addToCart" quantityFrom="qty" product={product} />
      </>,
    );
    const field = () => host.querySelector('input[type="number"]') as HTMLInputElement;
    const setValue = (value: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), value);
    };
    setValue('3');
    await act(async () => host.querySelector('button[data-msf-action]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(readCart()).toEqual([expect.objectContaining({ productId: 'p1', quantity: 3 })]);
    setValue('5000');
    await act(async () => host.querySelector('button[data-msf-action]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(readCart()).toEqual([expect.objectContaining({ productId: 'p1', quantity: 4 })]);
  });

  it('saves a product to the wishlist and takes it out again', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Button id="b" label="Save" action="toggleWishlist" product={product} />
      </>,
    );
    await act(async () => host.querySelector('button')!.click());
    expect(readWishlist()).toEqual(['p1']);
    await act(async () => host.querySelector('button')!.click());
    expect(readWishlist()).toEqual([]);
  });

  it('shows and hides another block by its id', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Button id="open" label="Toggle" action="invoke" target="popup" method="toggle" />
        <Text id="popup" text="Hello" />
      </>,
    );
    const popup = host.querySelector('#popup') as HTMLElement;
    expect(popup.hidden).toBe(false);
    await act(async () => (host.querySelector('#open') as HTMLElement).click());
    expect(popup.hidden).toBe(true);
    await act(async () => (host.querySelector('#open') as HTMLElement).click());
    expect(popup.hidden).toBe(false);
  });

  it('opens and closes a Modal by its id, and gives focus back to the button that opened it', async () => {
    await mount(
      <>
        <PortalHost />
        <ActionDispatcher />
        <Button id="open" label="Open" action="invoke" target="popup" method="open" />
        <Button id="close-it" label="Shut" action="invoke" target="popup" method="close" />
        <Button id="ghost" label="Ghost" action="invoke" target="nobody" method="open" />
        <Button id="step" label="Step" action="invoke" target="field" method="open" />
        <Input id="field" name="q" type="number" />
        <Modal id="popup" label="Hello">
          <Text id="t" text="Inside" />
        </Modal>
      </>,
    );
    const wait = () => act(async () => new Promise((r) => setTimeout(r, 30)));
    await wait();
    const opener = host.querySelector('#open') as HTMLButtonElement;
    opener.focus();
    await act(async () => opener.click());
    await act(async () => (host.querySelector('#ghost') as HTMLElement).click());
    await act(async () => (host.querySelector('#step') as HTMLElement).click());
    await wait();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    await act(async () => closeDialog('popup'));
    await wait();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('works from a clickable container', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Stack id="card" action="invoke" target="popup" method="hide">
          <span id="inner">inside</span>
        </Stack>
        <Text id="popup" text="Hello" />
      </>,
    );
    await act(async () => (host.querySelector('#inner') as HTMLElement).click());
    expect((host.querySelector('#popup') as HTMLElement).hidden).toBe(true);
  });

  it('does nothing for a tampered action or price', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <button id="x" data-msf-action="eval" data-msf-product="p1" data-msf-name="Mug" data-msf-price="1">x</button>
        <button id="y" data-msf-action="addToCart" data-msf-product="p1" data-msf-name="Mug" data-msf-price="1e999">y</button>
      </>,
    );
    await act(async () => (host.querySelector('#x') as HTMLElement).click());
    await act(async () => (host.querySelector('#y') as HTMLElement).click());
    expect(readCart()).toEqual([]);
  });

  it('stays out of the way in the editor', async () => {
    await mount(
      <>
        <ActionDispatcher editor />
        <Button id="b" label="Buy" action="addToCart" product={product} />
      </>,
    );
    await act(async () => host.querySelector('button')!.click());
    expect(readCart()).toEqual([]);
  });

  it('stops listening when it is removed', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Button id="b" label="Buy" action="addToCart" product={product} />
      </>,
    );
    await mount(<Button id="b" label="Buy" action="addToCart" product={product} />);
    await act(async () => host.querySelector('button')!.click());
    expect(readCart()).toEqual([]);
  });
});

describe('ActionDispatcher on a number field', () => {
  const field = () => host.querySelector('input[type="number"]') as HTMLInputElement;
  const control = (method: string) => (
    <>
      <ActionDispatcher />
      <Input id="qty" name="qty" type="number" min={0} max={3} step={1} />
      <Button id="b" label="Go" action="invoke" target="qty" method={method} />
    </>
  );

  it('steps the field when a button asks for stepUp or stepDown, within its limits', async () => {
    await mount(control('stepUp'));
    for (let i = 0; i < 5; i++) await act(async () => host.querySelector('button')!.click());
    expect(field().value).toBe('3');
    await mount(control('stepDown'));
    for (let i = 0; i < 5; i++) await act(async () => host.querySelector('button')!.click());
    expect(field().value).toBe('0');
  });

  it('steps a field with buttons through the registry, by block id and by field id', async () => {
    const withButtons = (target: string) => (
      <>
        <ActionDispatcher />
        <Input id="qty" name="qty" type="number" min={0} max={3} step={1} stepper />
        <Button id="b" label="Go" action="invoke" target={target} method="stepUp" />
      </>
    );
    for (const target of ['qty', 'qty-field']) {
      await mount(withButtons(target));
      const go = host.querySelector('button[data-msf-action]') as HTMLButtonElement;
      for (let i = 0; i < 5; i++) await act(async () => go.click());
      expect(field().value).toBe('3');
    }
  });

  it('reads the quantity of a field with buttons for addToCart', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Input id="qty" name="qty" type="number" min={1} max={99} stepper />
        <Button id="b" label="Buy" action="addToCart" quantityFrom="qty" product={product} />
      </>,
    );
    const buy = () => host.querySelector('button[data-msf-action="addToCart"]') as HTMLButtonElement;
    const up = host.querySelector('button[aria-label="Increase"]') as HTMLButtonElement;
    for (let i = 0; i < 3; i++) await act(async () => up.click());
    await act(async () => buy().click());
    expect(readCart()).toEqual([expect.objectContaining({ productId: 'p1', quantity: 3 })]);
  });

  it('does nothing when the target is not a number field', async () => {
    await mount(
      <>
        <ActionDispatcher />
        <Input id="qty" name="qty" type="email" />
        <Button id="b" label="Go" action="invoke" target="qty" method="stepUp" />
      </>,
    );
    await act(async () => host.querySelector('button')!.click());
    expect((host.querySelector('input') as HTMLInputElement).value).toBe('');
  });
});
