import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { IFRAME_SANDBOX } from '@msf/block-schema';
import { Iframe } from './iframe';

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link[^>]*>/g, '');
const render = (props: object = {}) =>
  noStyle(renderToStaticMarkup(<Iframe id="f" url="https://www.youtube.com/embed/abc" title="Intro video" {...props} />));

describe('Iframe', () => {
  it('is a lazy, sandboxed frame with a title and a strict referrer policy', () => {
    const html = render();
    expect(html).toMatch(/^<iframe id="f" /);
    expect(html).toContain('src="https://www.youtube.com/embed/abc"');
    expect(html).toContain('title="Intro video"');
    expect(html).toContain('loading="lazy"');
    expect(html).toMatch(/referrerpolicy="strict-origin-when-cross-origin"/i);
    expect(html).toContain(`sandbox="${IFRAME_SANDBOX}"`);
  });
  it('never carries a permission policy or inline document', () => {
    const html = render();
    expect(html).not.toMatch(/\sallow="|srcdoc|allowfullscreen/i);
  });
  it('keeps the sandbox away from navigating the page, forms and dialogs', () => {
    const sandbox = /sandbox="([^"]*)"/.exec(render())![1]!;
    for (const bad of ['allow-top-navigation', 'allow-forms', 'allow-modals']) expect(sandbox).not.toContain(bad);
  });
  it('renders nothing for an address that got past the schema', () => {
    for (const url of ['https://evil.com/embed/x', 'javascript:alert(1)', 'https://youtube.com.evil.com/embed/x', 'https://www.youtube.com@evil.com/embed/x']) {
      expect(render({ url }), url).toBe('');
    }
  });
  it('escapes the title', () => {
    expect(render({ title: '"><script>x</script>' })).not.toContain('<script>');
  });
});
