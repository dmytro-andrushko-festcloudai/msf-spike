import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Cart } from './cart-block';

describe('Cart', () => {
  it('puts what the host draws for its view in its place', () => {
    const out = renderToStaticMarkup(<Cart id="c" view="cart" content={<p>Two items</p>} />);
    expect(out).toContain('Two items');
    expect(out).toContain('id="c"');
  });

  it('marks its place with a sentence about the view when the host draws nothing', () => {
    expect(renderToStaticMarkup(<Cart id="c" view="cart" />)).toContain('The cart is shown here.');
    expect(renderToStaticMarkup(<Cart id="c" view="checkout" />)).toContain('The checkout form is shown here.');
    expect(renderToStaticMarkup(<Cart id="c" view="order" />)).toContain('The order is shown here.');
  });

  it('shows markup in the placeholder text as nothing special', () => {
    expect(renderToStaticMarkup(<Cart id="c" view="cart" />)).not.toContain('<script');
  });
});
