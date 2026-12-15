import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Select } from './select';

const OPTIONS = ['Small', 'Medium', 'Large'];
const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Select id="s" name="size" options={OPTIONS} {...props} />);

describe('Select', () => {
  it('draws a label around a drop-down list named for the form, with one option per choice', () => {
    const out = html({ label: 'Size' });
    expect(out).toMatch(/^<label id="s" class="[^"]*"><span class="[^"]*">Size<\/span><select [^>]*name="size"[^>]*>.*<\/select><\/label>$/);
    expect([...out.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]])).toEqual([['Small', 'Small'], ['Medium', 'Medium'], ['Large', 'Large']]);
  });

  it('draws no label text when there is no label', () => {
    expect(html()).toMatch(/^<label id="s" class="[^"]*"><select /);
  });

  it('starts on a hint that cannot be sent when there is a placeholder, and on the first option when there is not', () => {
    const hinted = html({ placeholder: 'Choose a size' });
    expect(hinted).toMatch(/<option value=""[^>]*disabled[^>]*>Choose a size<\/option>/);
    expect(hinted).toMatch(/<option value=""[^>]*selected/);
    expect(html()).not.toContain('value=""');
  });

  it('is required only when asked to be', () => {
    expect(html({ required: true })).toMatch(/<select [^>]*required/);
    expect(html()).not.toMatch(/<select [^>]*required/);
    expect(html({ required: false })).not.toMatch(/<select [^>]*required/);
  });

  it('shows markup in an option as text', () => {
    const out = html({ options: ['<script>alert(1)</script>', '"><img src=x onerror=alert(1)>'] });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('puts background, border and corners on the list and keeps the layout on the label', () => {
    const out = html({ label: 'L', padding: '4px', widthMode: 'fill', bgColor: '#ff0000', borderColor: '#00ff00', borderRadius: '6px' });
    const label = out.match(/<label id="s" class="([^"]*)"/)![1]!.split(' ');
    const control = out.match(/<select class="([^"]*)"/)![1]!.split(' ');
    const rule = (prop: string) => out.match(new RegExp(`\\.(a-[a-z0-9]+)\\.\\1\\{${prop}:`))![1]!;
    for (const prop of ['background-color', 'border-top-color', 'border-top-left-radius']) {
      expect(control).toContain(rule(prop));
      expect(label).not.toContain(rule(prop));
    }
    expect(label).toContain(rule('padding-top'));
    expect(control).not.toContain(rule('padding-top'));
  });

  it('adds no look classes to the list when it has no look of its own', () => {
    expect(html().match(/<select class="([^"]*)"/)![1]).not.toMatch(/\ba-/);
  });

  it('does not break on a stored block with no options, and draws only what it is given', () => {
    const out = renderToStaticMarkup(<Select id="s" name="size" />);
    expect(out).toContain('<select');
    expect(out).not.toContain('<option');
    expect(renderToStaticMarkup(<Select id="s" name="size" options={[1, null, 'Fine'] as unknown as string[]} />)).toMatch(/<option value="Fine"[^>]*>Fine<\/option>$|<option value="Fine"[^>]*>Fine<\/option><\/select>/);
  });
});
