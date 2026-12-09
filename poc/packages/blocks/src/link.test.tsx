import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Href } from '@poc/block-schema';
import { Button, Image } from './index';
import { Link, isSafeHref } from './link';

const TABLE = [
  '/', '/catalog', '/a?b=1#c', '/%09/x', 'https://example.com', 'https://evil.com@good.com',
  '/\t/evil.com/x.png', '/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '/ /x', '/ /x',
  '/\\x', '//x', '/​/x', '/‌/x', '/‍/x', '/﻿/x', '/ /x', '/ /x',
  '/a\u0000', '/a\u007f', 'https://a b', 'https://x/\t', 'https://', 'https:///p', 'https://u@',
  'javascript:alert(1)', 'http://x', 'data:text/html,x', 'catalog', '', ' /x', '/x ', '\t/x',
  '/' + 'a'.repeat(1999), '/' + 'a'.repeat(2000), 'HTTPS://example.com', 'https://é.com', '/ü',
];

describe('link.tsx and the Href schema agree', () => {
  it('table has 40 inputs', () => expect(TABLE).toHaveLength(40));
  it.each(TABLE.map((v) => [v.length > 40 ? v.slice(0, 20) + '...' : v, v]))('%j', (_label, v) => {
    expect(isSafeHref(v)).toBe(Href.safeParse(v).success);
  });
});

describe('unsafe forms never reach the DOM', () => {
  const evil = ['/\t/evil.example', '/\n/evil.example', '/ /evil.example', 'https://a b'];

  it.each(evil)('Link renders a span for %j', (href) => {
    expect(renderToStaticMarkup(<Link href={href}>x</Link>)).toBe('<span>x</span>');
  });

  it.each(evil)('Button renders a span, not an anchor, for %j', (href) => {
    const html = renderToStaticMarkup(<Button id="b" label="Йти" href={href} />);
    expect(html).not.toContain('<a');
    expect(html).not.toContain('href=');
    expect(html).toContain('<span');
  });

  it.each(evil)('Image renders nothing for %j', (src) => {
    expect(renderToStaticMarkup(<Image id="i" src={src} />)).toBe('');
  });
});
