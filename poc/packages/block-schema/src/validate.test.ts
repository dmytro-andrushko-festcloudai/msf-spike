import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, MAX_PAGE_BYTES, blockDefinitions, validatePage, walkNodes, type PageNode } from './index';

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

describe('trees of blocks', () => {
  const text = (id: string, extra: object = {}) => ({ type: 'Text', props: { id, text: 'hi', ...extra } });
  const stack = (id: string, children: unknown[], extra: object = {}) => ({ type: 'Stack', props: { id, children, ...extra } });
  const page = (...content: unknown[]) => ({ content, root });
  const paths = (input: unknown) => {
    const r = validatePage(input);
    return r.ok ? null : r.issues.map((i) => i.path);
  };
  const chain = (depth: number): unknown => {
    let node: unknown = text('leaf');
    for (let i = depth - 1; i >= 1; i--) node = stack(`s${i}`, [node]);
    return node;
  };

  it('accepts a Stack with children of every primitive', () => {
    const result = validatePage(
      page(
        stack('s', [
          text('t'),
          { type: 'Button', props: { id: 'b', label: 'Go', href: '/x' } },
          { type: 'Input', props: { id: 'i', name: 'email' } },
          { type: 'Image', props: { id: 'im', src: '/block-assets/placeholder-square.svg', alt: 'a' } },
          stack('inner', [text('deep')]),
        ]),
      ),
    );
    expect(result.ok).toBe(true);
  });

  it('puts a nested error at the full dotted path', () => {
    expect(paths(page(text('a'), text('b'), stack('s', [stack('s2', []), text('t', { padding: 'bad' })])))).toContain(
      'content.2.props.children.1.props.padding',
    );
  });

  it('rejects a duplicate id in a grandchild at its path', () => {
    const result = validatePage(page(text('a'), stack('s', [stack('s2', [text('a')])])));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues).toEqual([{ path: 'content.1.props.children.0.props.children.0.props.id', message: 'Duplicate id "a"' }]);
  });

  it('rejects an unknown type inside children with its path', () => {
    expect(paths(page(stack('s', [{ type: 'Nope', props: { id: 'x' } }])))).toContain('content.0.props.children.0.type');
  });

  it('rejects children on a Text (strict)', () => {
    expect(validatePage(page(text('t', { children: [] }))).ok).toBe(false);
  });

  it('requires children on a Stack to be an array of nodes', () => {
    expect(validatePage(page(stack('s', 'x' as unknown as unknown[]))).ok).toBe(false);
    expect(validatePage(page(stack('s', [42]))).ok).toBe(false);
  });

  it('allows depth 12 and rejects depth 13', () => {
    expect(validatePage(page(chain(12))).ok).toBe(true);
    const r = validatePage(page(chain(13)));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues).toEqual([{ path: '', message: 'Tree deeper than 12 levels' }]);
  });

  it('allows 600 nodes and rejects 601', () => {
    const leaves = (n: number) => Array.from({ length: n }, (_, i) => text(`t${i}`));
    expect(validatePage(page(stack('s', leaves(599)))).ok).toBe(true);
    const r = validatePage(page(stack('s', leaves(600))));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]!.message).toBe('Tree larger than 600 nodes');
  });

  it('rejects a depth-5000 chain quickly without overflowing the stack', () => {
    let node: unknown = text('leaf');
    for (let i = 0; i < 5000; i++) node = stack(`s${i}`, [node]);
    const start = performance.now();
    const r = validatePage(page(node));
    expect(performance.now() - start).toBeLessThan(200);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]!.message).toBe('Tree deeper than 12 levels');
  });

  it('keeps the serialisation message for a cycle', () => {
    const s = stack('s', []) as { props: { children: unknown[] } };
    s.props.children.push(s);
    const r = validatePage(page(s));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues).toEqual([{ path: '', message: 'The page cannot be serialised' }]);
  });

  it('refuses an oversized tree before recursing', () => {
    const r = validatePage(page(stack('s', [text('t', { text: 'x'.repeat(MAX_PAGE_BYTES) })])));
    expect(r.ok).toBe(false);
  });

  describe('customCss', () => {
    const css = (customCss: string) => page(text('a'), stack('s', [text('t', { customCss })]));

    it('accepts valid customCss', () => {
      expect(validatePage(css('color:red')).ok).toBe(true);
    });

    it('reports one issue per rejected construct at the customCss path', () => {
      const r = validatePage(css('width:url(x);position:fixed'));
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.issues.length).toBeGreaterThanOrEqual(2);
        for (const i of r.issues) expect(i.path).toBe('content.1.props.children.0.props.customCss');
      }
    });

    it('rejects a partial parse: valid siblings do not save the page', () => {
      const r = validatePage(css('color:red;&:hover{width:url(x)};height:1px'));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.issues.every((i) => i.path.endsWith('props.customCss'))).toBe(true);
    });

    it('rejects a structural failure', () => {
      expect(validatePage(css('color:red;}')).ok).toBe(false);
    });
  });

  describe('cleared optional fields in nested nodes', () => {
    it('treats "" as absent inside children and does not mutate the input', () => {
      const input = page(stack('s', [stack('s2', [{ type: 'Button', props: { id: 'b', label: 'Go', href: '' } }, text('t', { color: '' })])]));
      const copy = structuredClone(input);
      const result = validatePage(input);
      expect(input).toEqual(copy);
      expect(result.ok).toBe(true);
      if (result.ok) {
        const inner = (result.data.content[0]!.props.children as PageNode[])[0]!.props.children as PageNode[];
        expect('href' in inner[0]!.props).toBe(false);
        expect('color' in inner[1]!.props).toBe(false);
      }
    });

    it('still rejects "" for a required field in a nested node', () => {
      expect(validatePage(page(stack('s', [{ type: 'Button', props: { id: 'b', label: '' } }]))).ok).toBe(false);
    });
  });

  describe('walkNodes', () => {
    it('visits nodes depth-first with their parent and path', () => {
      const content = page(text('a'), stack('s', [text('b'), stack('s2', [text('c')])])).content as PageNode[];
      const seen: string[] = [];
      walkNodes(content, (node, info) => {
        seen.push(`${info.path}:${node.props.id}:${info.depth}:${info.parent?.props.id ?? '-'}`);
      });
      expect(seen).toEqual([
        'content.0:a:1:-',
        'content.1:s:1:-',
        'content.1.props.children.0:b:2:s',
        'content.1.props.children.1:s2:2:s',
        'content.1.props.children.1.props.children.0:c:3:s2',
      ]);
    });

    it('does not recurse into a non-array children and survives depth 5000', () => {
      let node: unknown = text('leaf');
      for (let i = 0; i < 5000; i++) node = stack(`s${i}`, [node]);
      let count = 0;
      walkNodes([node as PageNode], () => void count++);
      expect(count).toBe(5001);
    });
  });
});
