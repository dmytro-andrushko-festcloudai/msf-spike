import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Form } from './form';

const html = (props: Record<string, unknown> = {}, editor = false) =>
  renderToStaticMarkup(
    <Form id="contact" displayName="Contact form" successMessage="Thanks!" errorMessage="Oops" editor={editor} {...props}>
      <input name="email" />
    </Form>,
  );

describe('the Form on the site', () => {
  it('posts to the fixed route of the site, with no script needed', () => {
    const tag = /<form [^>]*>/.exec(html())![0];
    expect(tag).toContain('method="post"');
    expect(tag).toContain('action="/api/forms/contact"');
    expect(tag).toContain('id="contact"');
  });

  it('carries both messages, shown only when the page address points at them', () => {
    const out = html();
    expect(out).toMatch(/<p id="contact-sent" data-site-only="" role="status"[^>]*>Thanks!<\/p>/);
    expect(out).toMatch(/<p id="contact-error" data-site-only="" role="alert"[^>]*>Oops<\/p>/);
  });

  it('has a trap field that a person never sees or reaches', () => {
    const out = html();
    const trap = /<input [^>]*name="_gotcha"[^>]*>/.exec(out)![0];
    expect(trap).toContain('tabindex="-1"');
    expect(trap).toContain('autoComplete="off"');
    expect(out).toContain('aria-hidden="true"');
  });

  it('says the language of its page, so a post without a script is answered in that language', () => {
    const field = /<input [^>]*name="_locale"[^>]*>/.exec(html({ locale: 'en' }))![0];
    expect(field).toContain('type="hidden"');
    expect(field).toContain('value="en"');
    expect(html()).not.toContain('_locale');
    expect(html({ locale: 'en' }, true)).not.toContain('_locale');
  });

  it('escapes the messages', () => {
    expect(html({ successMessage: '<script>x</script>' })).not.toContain('<script>x');
  });

  it('ignores any action a page tries to give it', () => {
    expect(html({ action: 'https://evil.test/steal' })).not.toContain('evil.test');
  });
});

describe('the Form in the editor', () => {
  it('is an ordinary box that sends nothing', () => {
    const out = html({}, true);
    expect(out).not.toContain('<form');
    expect(out).not.toContain('_gotcha');
    expect(out).not.toContain('Thanks!');
  });
});

describe('the Form as Puck renders it on the site', () => {
  it('keeps its messages, trap and fields when the fields arrive as a slot', () => {
    const Slot = ({ as: As, className }: { as: (p: Record<string, unknown>) => unknown; className: string }) => (As as unknown as (p: Record<string, unknown>) => React.ReactElement)({ className, children: <input name="email" /> });
    const out = renderToStaticMarkup(<Form id="contact" displayName="C" successMessage="Thanks!" errorMessage="Oops" children={Slot as never} />);
    expect(out).toContain('action="/api/forms/contact"');
    expect(out).toContain('id="contact-sent"');
    expect(out).toContain('name="_gotcha"');
    expect(out).toContain('<input name="email"/>');
  });
});
