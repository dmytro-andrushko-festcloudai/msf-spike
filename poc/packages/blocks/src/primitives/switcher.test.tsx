import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Switcher } from './switcher';

const OPTIONS = ['S', 'M', 'L'];
const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Switcher id="sw" name="size" options={OPTIONS} {...props} />);
const radios = (out: string) => [...out.matchAll(/<input [^>]*type="radio"[^>]*>/g)].map((m) => m[0]);

describe('Switcher', () => {
  it('draws a group with a legend and one native radio button per option, all with the same name', () => {
    const out = html({ label: 'Size' });
    expect(out).toMatch(/<fieldset id="sw" class="[^"]*"><legend[^>]*>Size<\/legend>/);
    const inputs = radios(out);
    expect(inputs).toHaveLength(3);
    for (const input of inputs) expect(input).toContain('name="size"');
    expect(inputs.map((i) => i.match(/value="([^"]*)"/)![1])).toEqual(OPTIONS);
    expect([...out.matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((m) => m[1])).toEqual(OPTIONS);
  });

  it('draws no legend without a label', () => {
    expect(html()).not.toContain('<legend');
  });

  it('starts on nothing, on the chosen option, or on the first option when it is required', () => {
    expect(radios(html()).some((i) => i.includes('checked'))).toBe(false);
    expect(radios(html({ defaultValue: 'M' })).map((i) => i.includes('checked'))).toEqual([false, true, false]);
    expect(radios(html({ required: true })).map((i) => i.includes('checked'))).toEqual([true, false, false]);
    expect(radios(html({ required: true, defaultValue: 'L' })).map((i) => i.includes('checked'))).toEqual([false, false, true]);
  });

  it('ignores a stored start option that is not among the options', () => {
    expect(radios(html({ defaultValue: 'XL' })).some((i) => i.includes('checked'))).toBe(false);
  });

  it('is required only when asked to be', () => {
    expect(radios(html({ required: true }))[0]).toContain('required');
    expect(html()).not.toContain('required');
  });

  it('looks different as buttons and as radio buttons', () => {
    const buttons = html({ appearance: 'buttons' });
    const radio = html({ appearance: 'radio' });
    expect(buttons).not.toBe(radio);
    expect(html()).toBe(buttons);
  });

  it('carries a direction for every device, so a later one can override an earlier one', () => {
    const plain = html();
    const mobile = html({ direction: 'row', adaptive: { mobile: { direction: 'column' } } });
    expect(mobile).not.toBe(plain);
    const group = (out: string) => out.match(/<div class="([^"]*)"/)![1]!.split(' ').length;
    expect(group(plain)).toBe(group(mobile));
  });

  it('shows markup in the texts as text', () => {
    const out = html({ label: '<img src=x onerror=alert(1)>', options: ['<script>alert(1)</script>', 'b'] });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<img');
  });

  it('tolerates a missing option list', () => {
    expect(radios(html({ options: undefined }))).toEqual([]);
  });
});
