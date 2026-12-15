import { describe, expect, it } from 'vitest';
import { validateTree } from './tree-rules';
import { validatePage, type PageNode } from './validate';

type Props = Record<string, unknown>;
const stack = (id: string, props: Props = {}, children: PageNode[] = []): PageNode =>
  ({ type: 'Stack', props: { id, as: 'div', direction: 'column', ...props, children } }) as PageNode;
const button = (id: string, props: Props = {}): PageNode => ({ type: 'Button', props: { id, label: 'Go', ...props } }) as PageNode;
const image = (id: string, props: Props = {}): PageNode => ({ type: 'Image', props: { id, src: '/a.png', alt: 'A', ...props } }) as PageNode;
const input = (id: string): PageNode => ({ type: 'Input', props: { id, name: 'email' } }) as PageNode;
const text = (id: string): PageNode => ({ type: 'Text', props: { id, text: 'Hi' } }) as PageNode;

const issues = (content: PageNode[], repeating?: ReadonlySet<string>) => validateTree(content, repeating ? { repeating } : undefined);

describe('a correct tree', () => {
  it('has no issues', () => {
    const tree = [
      stack('hero', {}, [text('t'), button('b', { href: '#footer' })]),
      stack('popup', { hidden: true }, [button('close', { action: 'invoke', target: 'popup', method: 'hide' })]),
      stack('footer', { as: 'form' }, [input('i'), button('send', { action: 'submit' })]),
    ];
    expect(issues(tree)).toEqual([]);
  });

  it('is empty for an empty page', () => {
    expect(issues([])).toEqual([]);
  });
});

describe('invoke', () => {
  it('needs a target that is on the page', () => {
    const tree = [stack('a', {}, [button('b', { action: 'invoke', target: 'missing', method: 'toggle' })])];
    expect(issues(tree)).toEqual([
      { path: 'content.0.props.children.0.props.target', message: 'The block to control is not on this page' },
    ]);
  });

  it('can point at a block anywhere on the page, also inside another container', () => {
    const tree = [button('b', { action: 'invoke', target: 'deep', method: 'show' }), stack('a', {}, [stack('c', {}, [text('deep')])])];
    expect(issues(tree)).toEqual([]);
  });

  it('accepts only the general methods while no block has methods of its own', () => {
    const tree = [text('t'), button('b', { action: 'invoke', target: 't', method: 'open' })];
    expect(issues(tree)).toEqual([{ path: 'content.1.props.method', message: 'This block cannot do that' }]);
    for (const method of ['show', 'hide', 'toggle']) {
      expect(issues([text('t'), button('b', { action: 'invoke', target: 't', method })]), method).toEqual([]);
    }
  });

  it('cannot sit inside a block that repeats for each item', () => {
    const tree = [text('t'), stack('list', {}, [button('b', { action: 'invoke', target: 't', method: 'toggle' })])];
    expect(issues(tree, new Set(['Stack']))).toEqual([
      { path: 'content.1.props.children.0.props.action', message: 'A control inside a repeated block cannot control another block' },
    ]);
    expect(issues(tree)).toEqual([]);
  });
});

describe('links to a block on the page', () => {
  it('needs the block to exist', () => {
    expect(issues([button('b', { href: '#hero' })])).toEqual([
      { path: 'content.0.props.href', message: 'The block to scroll to is not on this page' },
    ]);
    expect(issues([button('b', { href: '#hero' }), text('hero')])).toEqual([]);
  });

  it('does not look at ordinary links', () => {
    expect(issues([button('b', { href: '/catalog' }), button('c', { href: 'https://example.com' })])).toEqual([]);
  });
});

describe('a link together with an action', () => {
  it('is reported next to the action, with the message from the action rules', () => {
    expect(issues([button('b', { href: '/a', action: 'addToCart' })])).toEqual([
      { path: 'content.0.props.action', message: 'Choose either a link or an action' },
    ]);
  });

  it('is reported for an invoke without a target', () => {
    expect(issues([button('b', { action: 'invoke', method: 'toggle' })])).toEqual([
      { path: 'content.0.props.target', message: 'Choose which block to control' },
    ]);
  });
});

describe('which block may do what', () => {
  it('lets only buttons and images add to the cart or save to the wishlist', () => {
    for (const action of ['addToCart', 'toggleWishlist']) {
      expect(issues([image('i', { action })]), action).toEqual([]);
      expect(issues([stack('s', { action })]), action).toEqual([
        { path: 'content.0.props.action', message: 'Only a button or an image can do this' },
      ]);
    }
  });

  it('lets only a button submit', () => {
    const tree = [stack('f', { as: 'form' }, [image('i', { action: 'submit' })])];
    expect(issues(tree)).toEqual([
      { path: 'content.0.props.children.0.props.action', message: 'Only a button can submit a form' },
    ]);
  });
});

describe('a clickable container', () => {
  const message = 'A clickable container cannot hold buttons, links or inputs';

  it('cannot hold a button, a clickable image, a clickable container or an input', () => {
    for (const child of [button('c'), image('c', { href: '/x' }), stack('c', { href: '/y' }), input('c')]) {
      expect(issues([stack('s', { href: '/a' }, [child])]), child.type).toEqual([{ path: 'content.0.props.href', message }]);
    }
  });

  it('cannot hold a switcher either', () => {
    const sw = { type: 'Switcher', props: { id: 'c', name: 'a', options: ['A', 'B'] } } as PageNode;
    expect(issues([stack('s', { href: '/a' }, [sw])])).toEqual([{ path: 'content.0.props.href', message }]);
  });

  it('cannot hold a select or a checkbox either', () => {
    const select = { type: 'Select', props: { id: 'c', name: 'a', options: ['A', 'B'] } } as PageNode;
    const checkbox = { type: 'Checkbox', props: { id: 'c', name: 'a', label: 'A' } } as PageNode;
    for (const child of [select, checkbox]) {
      expect(issues([stack('s', { href: '/a' }, [child])]), child.type).toEqual([{ path: 'content.0.props.href', message }]);
    }
  });

  it('is reported next to the action when the container has one', () => {
    expect(issues([stack('s', { action: 'invoke', target: 's', method: 'toggle' }, [button('c')])])).toEqual([
      { path: 'content.0.props.action', message },
    ]);
  });

  it('is reported once however many children it holds, and also when they are deeper', () => {
    const tree = [stack('s', { href: '/a' }, [stack('mid', {}, [button('b1'), button('b2'), input('i')])])];
    expect(issues(tree)).toEqual([{ path: 'content.0.props.href', message }]);
  });

  it('may hold text and plain images', () => {
    expect(issues([stack('s', { href: '/a' }, [text('t'), image('i')])])).toEqual([]);
  });

  it('does not make its siblings unclickable', () => {
    expect(issues([stack('s', { href: '/a' }, [text('t')]), button('b')])).toEqual([]);
  });
});

describe('submit', () => {
  it('belongs inside a form, at any depth', () => {
    expect(issues([stack('f', { as: 'form' }, [stack('m', {}, [button('b', { action: 'submit' })])])])).toEqual([]);
  });

  it('is refused outside a form', () => {
    expect(issues([stack('s', {}, [button('b', { action: 'submit' })])])).toEqual([
      { path: 'content.0.props.children.0.props.action', message: 'A submit button must be inside a form' },
    ]);
  });

  it('is refused in a form that was closed before it', () => {
    expect(issues([stack('f', { as: 'form' }, [input('i')]), button('b', { action: 'submit' })])).toEqual([
      { path: 'content.1.props.action', message: 'A submit button must be inside a form' },
    ]);
  });
});

describe('a button without text', () => {
  it('needs an accessible label', () => {
    expect(issues([button('b', { label: '  ' })])).toEqual([
      { path: 'content.0.props.ariaLabel', message: 'Add a label so screen readers can describe this button' },
    ]);
    expect(issues([button('b', { label: '  ', ariaLabel: 'Close' })])).toEqual([]);
    expect(issues([button('b', { label: 'Go' })])).toEqual([]);
  });
});

describe('validatePage', () => {
  const page = (content: PageNode[]) => ({ content, root: { props: {} } });

  it('adds the tree issues after the schema passes', () => {
    const result = validatePage(page([button('b', { href: '#hero' })]));
    expect(result).toEqual({
      ok: false,
      issues: [{ path: 'content.0.props.href', message: 'The block to scroll to is not on this page' }],
    });
  });

  it('accepts a correct tree', () => {
    expect(validatePage(page([stack('hero', {}, [button('b', { href: '#hero' })])])).ok).toBe(true);
  });

  it('keeps the order of the issues stable: duplicate ids, then custom CSS, then the tree', () => {
    const result = validatePage(page([button('b', { href: '#none' }), button('b')]));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((i) => i.path)).toEqual(['content.1.props.id', 'content.0.props.href']);
    }
  });

  it('checks a page of 600 nodes without recursion', () => {
    const content = Array.from({ length: 600 }, (_, i) => text(`t${i}`));
    expect(validatePage(page(content)).ok).toBe(true);
    const deep = Array.from({ length: 300 }, (_, i) => button(`b${i}`, { action: 'invoke', target: 't0', method: 'toggle' }));
    const result = validatePage(page([text('t0'), ...deep]));
    expect(result.ok).toBe(true);
  });
});

describe('Grid in the tree', () => {
  const page = (content: PageNode[]) => ({ content, root: { props: {} } });
  const grid = (id: string, children: PageNode[] = [], props: Props = {}): PageNode =>
    ({ type: 'Grid', props: { id, columns: 3, ...props, children } }) as PageNode;

  it('holds blocks, sits in a Stack and a Stack sits in it, with anchors reaching into it', () => {
    const tree = [stack('a', {}, [grid('g', [stack('cell', {}, [text('t')]), button('b', { href: '#cell' })])])];
    expect(validatePage(page(tree)).ok).toBe(true);
  });

  it('counts its depth like a Stack: a chain of 13 is refused', () => {
    let node: PageNode = text('leaf');
    for (let i = 0; i < 12; i++) node = i % 2 ? stack(`s${i}`, {}, [node]) : grid(`g${i}`, [node]);
    expect(validatePage(page([node])).ok).toBe(false);
  });

  it('counts its children like a Stack: more than 600 nodes are refused', () => {
    const cells = Array.from({ length: 600 }, (_, i) => text(`t${i}`));
    expect(validatePage(page([grid('g', cells)])).ok).toBe(false);
  });

  it('a button in a Grid inside a form still submits', () => {
    const tree = [stack('f', { as: 'form' }, [grid('g', [input('i'), button('send', { action: 'submit' })])])];
    expect(validatePage(page(tree)).ok).toBe(true);
  });

  it('a button in a Grid inside a clickable container is still refused', () => {
    const tree = [stack('c', { href: '/x' }, [grid('g', [button('b', { href: '/y' })])])];
    expect(validatePage(page(tree)).ok).toBe(false);
  });
});

describe('Link and Icon in the tree', () => {
  const page = (content: PageNode[]) => ({ content, root: { props: {} } });
  const link = (id: string, props: Props = {}): PageNode => ({ type: 'Link', props: { id, text: 'More', ...props } }) as PageNode;
  const icon = (id: string, props: Props = {}): PageNode => ({ type: 'Icon', props: { id, icon: 'cart', ...props } }) as PageNode;

  it('a link scrolls to a block on the page and is refused when the block is missing', () => {
    expect(validatePage(page([stack('hero'), link('l', { href: '#hero' })])).ok).toBe(true);
    expect(validatePage(page([link('l', { href: '#none' })])).ok).toBe(false);
  });
  it('a link or an icon cannot add to the cart or save to the wishlist', () => {
    for (const action of ['addToCart', 'toggleWishlist']) {
      expect(issues([link('l', { action })]).map((i) => i.message)).toContain('Only a button or an image can do this');
      expect(issues([icon('i', { action, ariaLabel: 'x' })]).map((i) => i.message)).toContain('Only a button or an image can do this');
    }
  });
  it('a link or an icon cannot submit a form', () => {
    const tree = [stack('f', { as: 'form' }, [link('l', { action: 'submit' })])];
    expect(issues(tree).map((i) => i.message)).toContain('Only a button can submit a form');
  });
  it('a clickable icon needs a label for screen readers, a plain one does not', () => {
    expect(issues([icon('i', { href: '/cart' })])).toEqual([
      { path: 'content.0.props.ariaLabel', message: 'Add a label so screen readers can describe this icon' },
    ]);
    expect(issues([icon('i', { href: '/cart', ariaLabel: 'Cart' })])).toEqual([]);
    expect(issues([icon('i')])).toEqual([]);
  });
  it('a clickable link or icon cannot sit inside a clickable container', () => {
    expect(issues([stack('c', { href: '/x' }, [link('l', { href: '/y' })])])).toHaveLength(1);
    expect(issues([stack('c', { href: '/x' }, [icon('i', { href: '/y', ariaLabel: 'x' })])])).toHaveLength(1);
    expect(issues([stack('c', { href: '/x' }, [link('l')])])).toEqual([]);
  });
});

describe('Breadcrumbs in the tree', () => {
  const crumbs = (href: string): PageNode => ({ type: 'Breadcrumbs', props: { id: 'bc', items: [{ label: 'A', href }, { label: 'B' }] } }) as PageNode;
  it('needs the block of an anchor step to be on the page', () => {
    expect(issues([crumbs('#hero'), stack('hero')])).toEqual([]);
    expect(issues([crumbs('#none')])).toEqual([{ path: 'content.0.props.items.0.href', message: 'The block to scroll to is not on this page' }]);
  });
});

describe('Image in the tree', () => {
  const page = (content: PageNode[]) => ({ content, root: { props: {} } });
  const pic = (props: Props): PageNode => ({ type: 'Image', props: { id: 'img', alt: 'A', ...props } }) as PageNode;

  it('needs a picture unless it shows the product', () => {
    expect(issues([pic({})])).toEqual([{ path: 'content.0.props.src', message: 'Choose an image from the media library' }]);
    expect(issues([pic({ src: '/block-assets/placeholder-square.svg' })])).toEqual([]);
    expect(issues([pic({ source: 'product.image' })])).toEqual([]);
  });
  it('is refused as a whole page when it has none', () => {
    expect(validatePage(page([pic({})])).ok).toBe(false);
  });
});

describe('Input settings', () => {
  const input = (id: string, props: Props = {}): PageNode => ({ type: 'Input', props: { id, name: 'f', ...props } }) as PageNode;
  const messages = (node: PageNode) => issues([node]).map((i) => `${i.path.replace(/^content\.0\.props\./, '')}: ${i.message}`);

  it('accepts a plain field, a multi-line field and a number field with its settings', () => {
    expect(messages(input('a'))).toEqual([]);
    expect(messages(input('a', { multiline: true, rows: 6 }))).toEqual([]);
    expect(messages(input('a', { type: 'number', min: 1, max: 5, step: 1, stepper: true }))).toEqual([]);
  });

  it('asks for the Number type when a number setting is used without it', () => {
    for (const patch of [{ min: 1 }, { max: 9 }, { step: 1 }, { stepper: true }]) {
      expect(messages(input('a', patch)), JSON.stringify(patch)).toEqual([`${Object.keys(patch)[0]}: Number settings need the Number type`]);
    }
    expect(messages(input('a', { type: 'email', min: 1 }))).toEqual(['min: Number settings need the Number type']);
  });

  it('says when the smallest number is larger than the largest', () => {
    expect(messages(input('a', { type: 'number', min: 5, max: 1 }))).toEqual(['min: Smallest must not be larger than Largest']);
    expect(messages(input('a', { type: 'number', min: 3, max: 3 }))).toEqual([]);
  });

  it('keeps rows and a multi-line field to plain text', () => {
    expect(messages(input('a', { rows: 4 }))).toEqual(['rows: Rows apply to a multi-line field']);
    expect(messages(input('a', { multiline: true, type: 'number' }))).toEqual(['multiline: A multi-line field is plain text']);
    expect(messages(input('a', { multiline: true, type: 'email' }))).toEqual(['multiline: A multi-line field is plain text']);
    expect(messages(input('a', { multiline: false, rows: 4 }))).toEqual(['rows: Rows apply to a multi-line field']);
  });
});

describe('invoke on a number field', () => {
  const field = (id: string, type?: string): PageNode => ({ type: 'Input', props: { id, name: 'f', ...(type ? { type } : {}) } }) as PageNode;
  const step = (method: string, target: string) => button('b', { action: 'invoke', target, method });

  it('can step a number field up and down', () => {
    for (const method of ['stepUp', 'stepDown']) expect(issues([field('qty', 'number'), step(method, 'qty')]), method).toEqual([]);
  });

  it('cannot step a field that is not a number, or any other block', () => {
    for (const method of ['stepUp', 'stepDown']) {
      expect(issues([field('qty'), step(method, 'qty')]).map((i) => i.message), method).toEqual(['This block cannot do that']);
      expect(issues([field('qty', 'email'), step(method, 'qty')]).map((i) => i.message), method).toEqual(['This block cannot do that']);
      expect(issues([text('t'), step(method, 't')]).map((i) => i.message), method).toEqual(['This block cannot do that']);
    }
  });
});
