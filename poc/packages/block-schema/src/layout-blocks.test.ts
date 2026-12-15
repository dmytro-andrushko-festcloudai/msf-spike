import { describe, expect, it } from 'vitest';
import { LAYOUT_TYPES, layoutDefinitions } from './layout-blocks';
import { blockDefinitions } from './blocks';
import { validateTree } from './tree-rules';
import { validatePage, type PageNode } from './validate';

type LayoutType = (typeof LAYOUT_TYPES)[number];
const parse = (type: LayoutType, props: unknown) => layoutDefinitions[type].schema.safeParse(props);
const valid = (type: LayoutType, props: unknown) => parse(type, props).success;
const messages = (type: LayoutType, props: unknown) => {
  const result = parse(type, props);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe('LAYOUT_TYPES', () => {
  it('lists the containers that come after Stack and Grid, each a registered block of the layout category', () => {
    expect(LAYOUT_TYPES).toEqual(['Accordion', 'Modal', 'Carousel', 'List']);
    for (const type of LAYOUT_TYPES) expect(blockDefinitions[type].category, type).toBe('layout');
    expect(Object.keys(layoutDefinitions)).toEqual([...LAYOUT_TYPES]);
  });
});

describe('Accordion', () => {
  const ITEM = { question: 'How do I order?', answer: 'Add a product to the cart.' };
  const MIN = { items: [ITEM] };
  const issues = (props: Record<string, unknown>) =>
    validateTree([{ type: 'Accordion', props: { id: 'acc', ...props } } as PageNode]).map((i) => i.message);

  it('takes questions with answers, one open at a time unless asked otherwise', () => {
    expect(parse('Accordion', MIN).data).toMatchObject({ ...MIN, allowMultiple: false });
  });

  it('takes from 1 to 30 questions', () => {
    expect(valid('Accordion', { items: [] })).toBe(false);
    expect(messages('Accordion', { items: [] })).toContain('Add at least one question');
    expect(valid('Accordion', { items: Array.from({ length: 30 }, () => ITEM) })).toBe(true);
    expect(valid('Accordion', { items: Array.from({ length: 31 }, () => ITEM) })).toBe(false);
  });

  it('limits the question to 200 and the answer to 2000 characters, and wants both', () => {
    expect(valid('Accordion', { items: [{ question: 'q'.repeat(200), answer: 'a'.repeat(2000) }] })).toBe(true);
    expect(valid('Accordion', { items: [{ question: 'q'.repeat(201), answer: 'a' }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: 'q', answer: 'a'.repeat(2001) }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: '', answer: 'a' }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: 'q', answer: '' }] })).toBe(false);
    expect(valid('Accordion', { items: [{ question: 'q', answer: 'a', extra: 1 }] })).toBe(false);
  });

  it('shows script text as plain text', () => {
    expect(valid('Accordion', { items: [{ question: '<script>alert(1)</script>', answer: '<img src=x onerror=alert(1)>' }] })).toBe(true);
  });

  it('takes the open question as a number from 1 to 30', () => {
    for (const openItem of [1, 30]) expect(valid('Accordion', { ...MIN, openItem }), String(openItem)).toBe(true);
    for (const openItem of [0, 31, 1.5, '1']) expect(valid('Accordion', { ...MIN, openItem }), String(openItem)).toBe(false);
  });

  it('wants the question open at the start to be one of the questions', () => {
    expect(issues({ ...MIN, openItem: 1 })).toEqual([]);
    expect(issues({ ...MIN, openItem: 2 })).toContain('Choose one of the questions');
    expect(issues(MIN)).toEqual([]);
  });

  it('refuses unknown fields and keeps the shared layout and look props', () => {
    expect(valid('Accordion', { ...MIN, onClick: 'x' })).toBe(false);
    expect(valid('Accordion', { ...MIN, widthMode: 'fill', padding: '8px', bgColor: '#ffffff', customCss: '' })).toBe(true);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.Accordion;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'Accordion', props: { id: 'acc', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });

  it('cannot sit inside a clickable container', () => {
    const tree = [
      { type: 'Stack', props: { id: 's', href: '/a', children: [{ type: 'Accordion', props: { id: 'acc', ...MIN } }] } },
    ] as PageNode[];
    expect(validateTree(tree).map((i) => i.message)).toEqual(['A clickable container cannot hold buttons, links or inputs']);
  });
});

describe('Modal', () => {
  const modal = (id: string, props: Record<string, unknown> = {}, children: PageNode[] = []): PageNode =>
    ({ type: 'Modal', props: { id, children, ...props } }) as PageNode;
  const button = (id: string, props: Record<string, unknown> = {}): PageNode => ({ type: 'Button', props: { id, label: 'Open', ...props } }) as PageNode;
  const issues = (tree: PageNode[]) => validateTree(tree).map((i) => i.message);

  it('needs only its content, and defaults to a medium window that closes on a click outside and stays shut', () => {
    expect(parse('Modal', { children: [] }).data).toMatchObject({ size: 'md', closeOnBackdrop: true, openAtStart: false });
  });

  it('takes a name for screen readers up to 120 characters, three sizes and the two switches', () => {
    expect(valid('Modal', { children: [], label: 'Subscribe', size: 'lg', closeOnBackdrop: false, openAtStart: true })).toBe(true);
    expect(valid('Modal', { children: [], label: 'x'.repeat(121) })).toBe(false);
    expect(valid('Modal', { children: [], size: 'huge' })).toBe(false);
    expect(valid('Modal', { children: [], extra: 1 })).toBe(false);
    expect(valid('Modal', { children: [], label: '<script>alert(1)</script>' })).toBe(true);
  });

  it('can be opened and closed by a click on another block', () => {
    const open = [button('b', { action: 'invoke', target: 'm', method: 'open' }), modal('m')];
    const close = [button('b', { action: 'invoke', target: 'm', method: 'close' }), modal('m')];
    expect(issues(open)).toEqual([]);
    expect(issues(close)).toEqual([]);
  });

  it('is not opened by a block that is not a popup', () => {
    const tree = [button('b', { action: 'invoke', target: 's', method: 'open' }), { type: 'Stack', props: { id: 's', children: [] } } as PageNode];
    expect(issues(tree)).toEqual(['This block cannot do that']);
  });

  it('cannot be placed inside another popup', () => {
    expect(issues([modal('outer', {}, [modal('inner')])])).toEqual(['A popup cannot be placed inside another popup']);
    expect(issues([modal('outer', {}, [{ type: 'Stack', props: { id: 's', children: [modal('deep')] } } as PageNode])])).toEqual([
      'A popup cannot be placed inside another popup',
    ]);
  });

  it('cannot sit inside a clickable container', () => {
    const tree = [{ type: 'Stack', props: { id: 's', href: '/a', children: [modal('m')] } } as PageNode];
    expect(issues(tree)).toEqual(['A clickable container cannot hold buttons, links or inputs']);
  });

  it('lets only one popup open when the page loads', () => {
    expect(issues([modal('a', { openAtStart: true }), modal('b')])).toEqual([]);
    expect(issues([modal('a', { openAtStart: true }), modal('b', { openAtStart: true })])).toEqual(['Only one popup can open when the page loads']);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.Modal;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'Modal', props: { id: 'm', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });
});

describe('Carousel', () => {
  const carousel = (id: string, props: Record<string, unknown> = {}, children: PageNode[] = []): PageNode =>
    ({ type: 'Carousel', props: { id, children, ...props } }) as PageNode;
  const button = (id: string, props: Record<string, unknown> = {}): PageNode => ({ type: 'Button', props: { id, label: 'Next', ...props } }) as PageNode;
  const issues = (tree: PageNode[]) => validateTree(tree).map((i) => i.message);

  it('needs only its slides, and shows three at a time with arrows and dots by default', () => {
    expect(parse('Carousel', { children: [] }).data).toMatchObject({ slidesPerView: 3, arrows: true, dots: true });
  });

  it('shows from 1 to 6 slides at a time, for every device', () => {
    for (const slidesPerView of [1, 6]) expect(valid('Carousel', { children: [], slidesPerView }), String(slidesPerView)).toBe(true);
    for (const slidesPerView of [0, 7, 1.5, '2']) expect(valid('Carousel', { children: [], slidesPerView }), String(slidesPerView)).toBe(false);
    expect(valid('Carousel', { children: [], adaptive: { tablet: { slidesPerView: 2 }, mobile: { slidesPerView: 1 } } })).toBe(true);
    expect(valid('Carousel', { children: [], adaptive: { mobile: { slidesPerView: 9 } } })).toBe(false);
  });

  it('takes a gap, the two switches and the shared layout and look props, and nothing else', () => {
    expect(valid('Carousel', { children: [], gap: '16px', arrows: false, dots: false, padding: '8px', bgColor: '#ffffff' })).toBe(true);
    expect(valid('Carousel', { children: [], gap: 'calc(1px)' })).toBe(false);
    expect(valid('Carousel', { children: [], extra: 1 })).toBe(false);
  });

  it('is moved by a click on another block, and only a carousel can be', () => {
    expect(issues([button('b', { action: 'invoke', target: 'c', method: 'next' }), carousel('c')])).toEqual([]);
    expect(issues([button('b', { action: 'invoke', target: 'c', method: 'previous' }), carousel('c')])).toEqual([]);
    const tree = [button('b', { action: 'invoke', target: 's', method: 'next' }), { type: 'Stack', props: { id: 's', children: [] } } as PageNode];
    expect(issues(tree)).toEqual(['This block cannot do that']);
  });

  it('cannot be placed inside another carousel', () => {
    expect(issues([carousel('outer', {}, [carousel('inner')])])).toEqual(['A carousel cannot be placed inside another carousel']);
  });

  it('cannot sit inside a clickable container', () => {
    const tree = [{ type: 'Stack', props: { id: 's', href: '/a', children: [carousel('c')] } } as PageNode];
    expect(issues(tree)).toEqual(['A clickable container cannot hold buttons, links or inputs']);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.Carousel;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'Carousel', props: { id: 'c', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });
});

describe('List', () => {
  const ITEM = { title: 'Mug', text: 'A blue mug', image: '/media/tenant-a/library/a1.png', href: '/products/mug' };
  const list = (id: string, props: Record<string, unknown> = {}, children: PageNode[] = []): PageNode =>
    ({ type: 'List', props: { id, children, items: [{ title: 'One' }], ...props } }) as PageNode;
  const button = (id: string, props: Record<string, unknown> = {}): PageNode => ({ type: 'Button', props: { id, label: 'Go', ...props } }) as PageNode;
  const issues = (tree: PageNode[]) => validateTree(tree).map((i) => i.message);

  it('needs only its template, and shows six items without page buttons by default', () => {
    expect(parse('List', { children: [] }).data).toMatchObject({ pageSize: 6, pagination: false });
  });

  it('takes from 0 to 100 items, each with a title and optional text, picture and link', () => {
    expect(valid('List', { children: [], items: [] })).toBe(true);
    expect(valid('List', { children: [], items: [ITEM] })).toBe(true);
    expect(valid('List', { children: [], items: [{ title: 'Only a title' }] })).toBe(true);
    expect(valid('List', { children: [], items: Array.from({ length: 100 }, () => ITEM) })).toBe(true);
    expect(valid('List', { children: [], items: Array.from({ length: 101 }, () => ITEM) })).toBe(false);
    expect(valid('List', { children: [], items: [{ title: '' }] })).toBe(false);
    expect(valid('List', { children: [], items: [{ title: 'x'.repeat(121) }] })).toBe(false);
    expect(valid('List', { children: [], items: [{ title: 'x', text: 'y'.repeat(501) }] })).toBe(false);
    expect(valid('List', { children: [], items: [{ title: 'x', extra: 1 }] })).toBe(false);
  });

  it('takes only a picture of the media library and only a safe link', () => {
    expect(valid('List', { children: [], items: [{ title: 'x', image: 'https://example.com/a.png' }] })).toBe(false);
    expect(valid('List', { children: [], items: [{ title: 'x', image: '/media/tenant-a/library/a1.svg' }] })).toBe(false);
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', '/a b']) {
      expect(valid('List', { children: [], items: [{ title: 'x', href }] }), href).toBe(false);
    }
    expect(valid('List', { children: [], items: [{ title: 'x', href: 'https://example.com/a' }] })).toBe(true);
  });

  it('shows script text as plain text', () => {
    expect(valid('List', { children: [], items: [{ title: '<script>alert(1)</script>', text: '<img src=x onerror=alert(1)>' }] })).toBe(true);
  });

  it('takes from 1 to 50 items per page, the page buttons switch and a text for an empty list', () => {
    for (const pageSize of [1, 50]) expect(valid('List', { children: [], pageSize }), String(pageSize)).toBe(true);
    for (const pageSize of [0, 51, 2.5, '3']) expect(valid('List', { children: [], pageSize }), String(pageSize)).toBe(false);
    expect(valid('List', { children: [], pagination: true, emptyText: 'Nothing here yet' })).toBe(true);
    expect(valid('List', { children: [], emptyText: 'x'.repeat(121) })).toBe(false);
    expect(valid('List', { children: [], extra: 1 })).toBe(false);
  });

  it('can be set to a page by a click on another block, and only a list can be', () => {
    expect(issues([button('b', { action: 'invoke', target: 'l', method: 'setPage', arg: '2' }), list('l')])).toEqual([]);
    const tree = [button('b', { action: 'invoke', target: 's', method: 'setPage', arg: '2' }), { type: 'Stack', props: { id: 's', children: [] } } as PageNode];
    expect(issues(tree)).toEqual(['This block cannot do that']);
  });

  it('cannot be placed inside another list', () => {
    expect(issues([list('outer', {}, [list('inner')])])).toEqual(['A list cannot be placed inside another list']);
  });

  it('cannot sit inside a clickable container', () => {
    const tree = [{ type: 'Stack', props: { id: 's', href: '/a', children: [list('l')] } } as PageNode];
    expect(issues(tree)).toEqual(['A clickable container cannot hold buttons, links or inputs']);
  });

  it('does not let a block of its template control another block, because it is drawn once for every item', () => {
    const tree = [button('target-b'), list('l', {}, [button('inner', { action: 'invoke', target: 'target-b', method: 'toggle' })])];
    expect(issues(tree)).toEqual(['A control inside a repeated block cannot control another block']);
  });

  it('has valid defaults and examples, and passes page validation', () => {
    const d = blockDefinitions.List;
    expect(d.schema.safeParse(d.defaults).success).toBe(true);
    for (const e of d.examples) {
      expect(d.schema.safeParse(e).success).toBe(true);
      const page = [{ type: 'List', props: { id: 'l', ...(e as object) } }] as PageNode[];
      expect(validatePage({ content: page, root: { props: {} } }).ok).toBe(true);
      expect(validateTree(page)).toEqual([]);
    }
  });
});

describe('data of a list item', () => {
  const text = (source: string): PageNode => ({ type: 'Text', props: { id: 'tx', text: 'x', source } }) as PageNode;
  const image = (source: string): PageNode => ({ type: 'Image', props: { id: 'im', alt: '', source } }) as PageNode;
  const inList = (child: PageNode): PageNode[] => [{ type: 'List', props: { id: 'l', children: [{ type: 'Stack', props: { id: 's', children: [child] } }] } } as PageNode];
  const messagesOf = (nodes: PageNode[]) => validateTree(nodes).map((i) => i.message);

  it('can be shown by Text and Image inside a list, at any depth of its template', () => {
    expect(messagesOf(inList(text('item.title')))).toEqual([]);
    expect(messagesOf(inList(text('item.text')))).toEqual([]);
    expect(messagesOf(inList(image('item.image')))).toEqual([]);
  });

  it('is refused outside a list, with the way out', () => {
    for (const node of [text('item.title'), image('item.image')]) expect(messagesOf([node])).toEqual(['Item data can only be used inside a list']);
    expect(messagesOf([{ type: 'Stack', props: { id: 's', children: [text('item.text')] } } as PageNode])).toEqual(['Item data can only be used inside a list']);
  });

  it('lets a page show the site contacts anywhere, and refuses other site data', () => {
    expect(messagesOf([text('site.email')])).toEqual([]);
    expect(messagesOf([{ type: 'Stack', props: { id: 's', children: [text('site.phone')] } } as PageNode])).toEqual([]);
    expect(validatePage({ content: [text('site.email')], root: { props: {} } }).ok).toBe(true);
    expect(validatePage({ content: [text('site.password')], root: { props: {} } }).ok).toBe(false);
  });

  it('leaves the product data as it was', () => {
    expect(messagesOf([text('product.name')])).toEqual([]);
  });
});
