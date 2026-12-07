import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BLOCK_TYPES, blockDefinitions } from '@poc/block-schema';
import type { Product } from '@poc/data';
import { blockComponents, buildPuckConfig } from './index';
import { Link } from './link';

const render = (type: (typeof BLOCK_TYPES)[number], props: object) => {
  const C = blockComponents[type];
  return renderToStaticMarkup(<C {...props} />);
};

const products = (n: number): Product[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    collectionId: 'featured',
    name: `Товар ${i}`,
    price: 100 + i,
    imageUrl: 'https://example.com/p.jpg',
  }));

describe('blocks', () => {
  it.each(BLOCK_TYPES)('%s renders its first example without throwing', (type) => {
    const props = blockDefinitions[type].examples[0] as object;
    const extra = type === 'ProductGrid' ? { products: products(3) } : {};
    expect(() => render(type, { ...props, ...extra })).not.toThrow();
  });

  it('Banner renders title and CTA as an anchor with the href', () => {
    const html = render('Banner', { title: 'Привіт', ctaLabel: 'Каталог', ctaHref: '/catalog' });
    expect(html).toContain('Привіт');
    expect(html).toMatch(/<a [^>]*href="\/catalog"[^>]*>Каталог<\/a>/);
  });

  it('RichText splits body on blank lines into <p> elements and escapes "<script>"', () => {
    const html = render('RichText', { body: 'Перший\n\nДругий <script>alert(1)</script>' });
    expect(html.match(/<p[ >]/g)).toHaveLength(2);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('ProductGrid renders at most props.limit products with names', () => {
    const html = render('ProductGrid', { collectionId: 'featured', limit: 2, columns: 3, products: products(5) });
    expect(html).toContain('Товар 0');
    expect(html).toContain('Товар 1');
    expect(html).not.toContain('Товар 2');
  });

  it('Faq renders every question', () => {
    const items = [
      { question: 'Перше?', answer: 'Так' },
      { question: 'Друге?', answer: 'Ні' },
    ];
    const html = render('Faq', { items });
    for (const i of items) expect(html).toContain(i.question);
  });
});

describe('Link safety', () => {
  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', '//evil.com', '/\\evil.com', 'data:text/html,x', 'http://x.com', ''])(
    'renders %j inert',
    (href) => {
      const html = renderToStaticMarkup(<Link href={href}>x</Link>);
      expect(html).not.toMatch(/href=/i);
      expect(html).not.toContain('javascript:');
    },
  );

  it.each(['/catalog', 'https://example.com/a'])('keeps %s', (href) => {
    expect(renderToStaticMarkup(<Link href={href}>x</Link>)).toContain(`href="${href}"`);
  });

  it('never emits a javascript: href from any block and escapes text', () => {
    const evil = 'javascript:alert(1)';
    const html =
      render('Header', { logoText: '<script>x</script>', links: [{ label: '<b>l</b>', href: evil }] }) +
      render('Footer', { copyright: '<script>', links: [{ label: 'f', href: '//evil.com' }] }) +
      render('Banner', { title: 't', ctaLabel: 'c', ctaHref: evil, imageUrl: evil });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('//evil.com');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>l</b>');
  });
});

describe('buildPuckConfig', () => {
  it('has a component for every BLOCK_TYPES entry with fields', () => {
    const config = buildPuckConfig();
    for (const type of BLOCK_TYPES) {
      const c = config.components[type];
      expect(c, type).toBeDefined();
      expect(Object.keys(c!.fields ?? {}).length).toBeGreaterThan(0);
      expect(c!.defaultProps).toEqual(blockDefinitions[type].defaults);
    }
  });

  it('derives field types from the schemas', () => {
    const f = buildPuckConfig().components.ProductGrid!.fields as Record<string, { type: string }>;
    expect(f.limit!.type).toBe('number');
    expect(f.columns!.type).toBe('select');
    expect(f.collectionId!.type).toBe('text');
    expect((buildPuckConfig().components.Faq!.fields as Record<string, { type: string }>).items!.type).toBe('array');
  });

  it('resolves products through the context', () => {
    const config = buildPuckConfig({ products: () => products(4) });
    const render = config.components.ProductGrid!.render as (p: object) => React.ReactElement;
    const html = renderToStaticMarkup(render({ id: 'x', collectionId: 'featured', limit: 3, columns: 3 }));
    expect(html).toContain('Товар 2');
    expect(html).not.toContain('Товар 3');
  });
});
