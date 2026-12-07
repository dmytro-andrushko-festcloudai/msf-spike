import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, MAX_PAGE_BYTES, blockDefinitions, validatePage } from './index';

const root = { props: {} };

describe('validatePage', () => {
  it("accepts a page built from every block's first example", () => {
    const content = BLOCK_TYPES.map((type, i) => ({
      type,
      props: { id: `b${i}`, ...(blockDefinitions[type].examples[0] as object) },
    }));
    const result = validatePage({ content, root });
    expect(result.ok).toBe(true);
  });

  it('rejects an unknown block type with path content.0.type', () => {
    const result = validatePage({ content: [{ type: 'Nope', props: { id: 'a' } }], root });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.path)).toContain('content.0.type');
  });

  it('rejects extra props on a block (strict)', () => {
    const result = validatePage({
      content: [{ type: 'ContactForm', props: { id: 'a', title: 't', submitLabel: 's', extra: 1 } }],
      root,
    });
    expect(result.ok).toBe(false);
  });

  it('rejects href "javascript:alert(1)" with a path ending in href', () => {
    const result = validatePage({
      content: [
        { type: 'Header', props: { id: 'a', logoText: 'x', links: [{ label: 'l', href: 'javascript:alert(1)' }] } },
      ],
      root,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((i) => i.path.endsWith('href'))).toBe(true);
  });

  it('rejects serialized input over MAX_PAGE_BYTES', () => {
    const result = validatePage({
      content: [{ type: 'RichText', props: { id: 'a', body: 'x'.repeat(MAX_PAGE_BYTES) } }],
      root,
    });
    expect(result.ok).toBe(false);
  });

  it('rejects duplicate block ids', () => {
    const block = { type: 'ContactForm', props: { id: 'a', title: 't', submitLabel: 's' } };
    const result = validatePage({ content: [block, block], root });
    expect(result.ok).toBe(false);
  });

  it('rejects non-object input without throwing', () => {
    for (const input of [null, undefined, 42, 'x', []]) {
      expect(validatePage(input).ok).toBe(false);
    }
  });

  it('accepts a page with an empty content array', () => {
    expect(validatePage({ content: [], root }).ok).toBe(true);
  });

  describe('cleared optional text fields', () => {
    const banner = { title: 'T', imageUrl: '', ctaHref: '', subtitle: '', ctaLabel: '' };

    it('drops "" for optional props so the returned data omits the keys', () => {
      const result = validatePage({ content: [{ type: 'Banner', props: { id: 'a', ...banner } }], root });
      expect(result.ok).toBe(true);
      if (result.ok) {
        const props = result.data.content[0]!.props;
        for (const k of ['imageUrl', 'ctaHref', 'subtitle', 'ctaLabel']) expect(k in props).toBe(false);
      }
    });

    it('still rejects "" for a required href inside an array item', () => {
      const result = validatePage({
        content: [{ type: 'Header', props: { id: 'a', logoText: 'L', links: [{ label: 'x', href: '' }] } }],
        root,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.issues.some((i) => i.path.endsWith('href'))).toBe(true);
    });

    it('still rejects a javascript: optional href', () => {
      const result = validatePage({
        content: [{ type: 'Banner', props: { id: 'a', title: 'T', ctaHref: 'javascript:alert(1)' } }],
        root,
      });
      expect(result.ok).toBe(false);
    });

    it('does not mutate the input', () => {
      const input = { content: [{ type: 'Banner', props: { id: 'a', ...banner } }], root };
      const copy = structuredClone(input);
      validatePage(input);
      expect(input).toEqual(copy);
    });
  });

  describe('prototype-named keys', () => {
    const page = (propsJson: string, type = 'Banner') =>
      JSON.parse(`{"content":[{"type":"${type}","props":${propsJson}}],"root":{"props":{}}}`);

    it('rejects an own "__proto__" key in block props', () => {
      const result = validatePage(page('{"id":"a","title":"T","__proto__":{"subtitle":"sneaky"}}'));
      expect(result.ok).toBe(false);
    });

    it.each(['constructor', 'toString', 'hasOwnProperty'])('rejects unknown key %s without crashing', (key) => {
      const result = validatePage(page(`{"id":"a","title":"T","${key}":""}`));
      expect(result.ok).toBe(false);
    });

    it('does not crash on prototype-named block types', () => {
      expect(validatePage(page('{"id":"a"}', 'constructor')).ok).toBe(false);
      expect(validatePage(page('{"id":"a"}', '__proto__')).ok).toBe(false);
    });
  });
});
