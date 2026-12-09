import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { NodeStyles } from './node-styles';
import { styleOf } from './style-of';

function Card({ id }: { id: string }) {
  const { className, atoms, custom } = styleOf('Stack', {
    id,
    children: [],
    padding: '24px 16px',
    bgColor: '#fff',
    borderRadius: '8px',
    adaptive: { mobile: { padding: '8px' } },
    customCss: '&:hover { opacity: .9 }',
  });
  return (
    <div className={className}>
      <NodeStyles atoms={atoms} custom={custom} />
    </div>
  );
}

const distinct = () => {
  const { atoms } = styleOf('Stack', {
    id: 'c0',
    children: [],
    padding: '24px 16px',
    bgColor: '#fff',
    borderRadius: '8px',
    adaptive: { mobile: { padding: '8px' } },
  });
  return atoms;
};

const count = (html: string, needle: string) => html.split(needle).length - 1;

function Document() {
  return (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>
        {Array.from({ length: 100 }, (_, i) => (
          <Card key={i} id={`c${i}`} />
        ))}
      </body>
    </html>
  );
}

describe('NodeStyles', () => {
  it('renders one style element per atom with href and precedence', () => {
    const atoms = [{ href: 'a-x', css: '.a-x{color:red}' }];
    const html = renderToStaticMarkup(
      <html>
        <head />
        <body>
          <NodeStyles atoms={atoms} custom={{ href: 'b-n', css: '.b-n{color:red}' }} />
        </body>
      </html>,
    );
    expect(html).toContain('data-precedence="msf"');
    expect(html).toContain('data-href="a-x b-n"');
    expect(html).toContain('.a-x{color:red}.b-n{color:red}');
  });

  it('editor mode renders the custom rule as a plain style without href, atoms still hoisted', () => {
    const atoms = [{ href: 'a-x', css: '.a-x{color:red}' }];
    const custom = { href: 'b-n-1', css: '.b-n{color:blue}' };
    const html = renderToStaticMarkup(
      <html>
        <head />
        <body>
          <NodeStyles atoms={atoms} custom={custom} editor />
        </body>
      </html>,
    );
    expect(html).toContain('<head><style data-precedence="msf" data-href="a-x">.a-x{color:red}</style></head>');
    expect(html).toContain('<style>.b-n{color:blue}</style>');
    expect(html).not.toContain('b-n-1');
    const site = renderToStaticMarkup(
      <html>
        <head />
        <body>
          <NodeStyles atoms={atoms} custom={custom} />
        </body>
      </html>,
    );
    expect(site).toContain('data-href="a-x b-n-1"');
  });

  it('renders nothing for no atoms', () => {
    expect(renderToStaticMarkup(<NodeStyles atoms={[]} />)).toBe('');
  });

  it('100 identical cards give one rule per distinct atom (full document, renderToString, hoisted into <head>)', () => {
    const html = renderToString(<Document />);
    for (const atom of distinct()) {
      expect(count(html, atom.css)).toBe(1);
    }
    expect(count(html, '<style')).toBe(1);
    expect(html.slice(html.indexOf('<style'), html.indexOf('</style>'))).toContain(`data-href="${distinct()[0]!.href} `);
    expect(html.indexOf('<style')).toBeLessThan(html.indexOf('</head>'));
    expect(html).not.toContain('<script');
  });

  it('100 identical cards give one rule per distinct atom (full document, renderToStaticMarkup)', () => {
    const html = renderToStaticMarkup(<Document />);
    for (const atom of distinct()) {
      expect(count(html, atom.css)).toBe(1);
    }
    expect(html).not.toContain('<script');
  });

  it.each([
    ['renderToStaticMarkup', renderToStaticMarkup],
    ['renderToString', renderToString],
  ])('a bare fragment (%s) is hoisted too: one leading <style>, one rule per atom', (_name, render) => {
    const html = render(
      <>
        {Array.from({ length: 100 }, (_, i) => (
          <Card key={i} id={`c${i}`} />
        ))}
      </>,
    );
    expect(html.startsWith('<style data-precedence="msf" data-href="')).toBe(true);
    expect(count(html, '<style')).toBe(1);
    for (const atom of distinct()) expect(count(html, atom.css)).toBe(1);
    expect(html).not.toContain('<script');
  });
});
