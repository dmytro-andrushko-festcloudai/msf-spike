import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Checkbox } from './checkbox';

const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Checkbox id="c" name="agree" label="I agree" {...props} />);

describe('Checkbox', () => {
  it('draws a native checkbox named for the form inside its label', () => {
    expect(html()).toMatch(/^<div id="c" class="[^"]*"><label[^>]*><input [^>]*type="checkbox"[^>]*name="agree"[^>]*\/?><span>I agree<\/span><\/label><\/div>$/);
  });

  it('is required and ticked only when asked to be', () => {
    expect(html({ required: true })).toMatch(/<input [^>]*required/);
    expect(html({ defaultChecked: true })).toMatch(/<input [^>]*checked/);
    expect(html()).not.toMatch(/required|checked/);
  });

  it('puts the link beside the text, outside the label so a click on it does not tick the box', () => {
    const out = html({ linkLabel: 'Terms', href: '/terms' });
    expect(out).toMatch(/^<div [^>]*id="c"[^>]*><label[^>]*><input [^>]*type="checkbox"[^>]*>.*I agree<\/span><\/label> <a href="\/terms"[^>]*>Terms<\/a><\/div>$/);
  });

  it('opens a new tab safely when asked to', () => {
    const out = html({ linkLabel: 'Terms', href: 'https://example.com/t', newTab: true });
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it('does not draw a link for an unsafe address that was already stored', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.com']) {
      const out = html({ linkLabel: 'Terms', href });
      expect(out, href).not.toContain('<a ');
      expect(out, href).not.toContain(href);
    }
  });

  it('shows markup in the texts as text', () => {
    const out = html({ label: '<script>alert(1)</script>', linkLabel: '<img src=x onerror=alert(1)>', href: '/t' });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<img');
  });

  it('puts the layout classes on the outer block', () => {
    const plain = html().match(/<div id="c" class="([^"]*)"/)![1]!;
    const sized = html({ padding: '4px', widthMode: 'fill' }).match(/<div id="c" class="([^"]*)"/)![1]!;
    expect(sized.length).toBeGreaterThan(plain.length);
  });
});
