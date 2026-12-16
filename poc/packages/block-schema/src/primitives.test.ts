import { describe, expect, it } from 'vitest';
import { ITEM_TEXT_SOURCES, PRIMITIVE_TYPES, PRODUCT_TEXT_SOURCES, SITE_TEXT_SOURCES, primitiveDefinitions } from './primitives';
import { adaptiveKeysOf } from './props';
import type { z } from 'zod';
import { BLOCK_TYPES, blockDefinitions } from './blocks';

const parse = (type: (typeof PRIMITIVE_TYPES)[number], props: unknown) => primitiveDefinitions[type].schema.safeParse(props);
const valid = (type: (typeof PRIMITIVE_TYPES)[number], props: unknown) => parse(type, props).success;

const PH = '/block-assets/placeholder-square.svg';
const MIN = {
  Stack: { children: [] },
  Grid: { children: [] },
  Text: { text: 'Hello' },
  Button: { label: 'Buy' },
  Input: { name: 'email' },
  Image: { src: '/block-assets/placeholder-square.svg', alt: 'Photo' },
  Divider: {},
  Badge: { text: 'New' },
  Link: { text: 'More' },
  Icon: { icon: 'cart' },
  Breadcrumbs: { items: [{ label: 'Home' }] },
  Iframe: { url: 'https://player.vimeo.com/video/1', title: 'Video' },
  LanguageSwitcher: {},
  Form: { displayName: 'Contact', children: [] },
  Select: { name: 'size', options: ['Small', 'Large'] },
  Checkbox: { name: 'agree', label: 'I agree' },
  Switcher: { name: 'size', options: ['S', 'M'] },
  Accordion: { items: [{ question: 'Q?', answer: 'A.' }] },
  Modal: { children: [] },
  Carousel: { children: [] },
  List: { children: [] },
  ProductList: {},
  Cart: { view: 'cart' },
  SiteHeader: {},
  SiteFooter: {},
} as const;

it('PRIMITIVE_TYPES lists the twenty-five blocks', () => {
  expect(PRIMITIVE_TYPES).toEqual(['Stack', 'Grid', 'Text', 'Button', 'Input', 'Image', 'Divider', 'Badge', 'Link', 'Icon', 'Breadcrumbs', 'Iframe', 'LanguageSwitcher', 'Form', 'Select', 'Checkbox', 'Switcher', 'Accordion', 'Modal', 'Carousel', 'List', 'ProductList', 'Cart', 'SiteHeader', 'SiteFooter']);
  expect(Object.keys(primitiveDefinitions)).toEqual([...PRIMITIVE_TYPES]);
});

it('primitives are registered in blockDefinitions but not in the flat BLOCK_TYPES', () => {
  for (const t of PRIMITIVE_TYPES) {
    expect(blockDefinitions[t]).toBe(primitiveDefinitions[t]);
    expect((BLOCK_TYPES as readonly string[]).includes(t)).toBe(false);
  }
});

describe.each(PRIMITIVE_TYPES)('%s', (type) => {
  it('accepts minimal props', () => {
    expect(valid(type, MIN[type])).toBe(true);
  });
  it('rejects unknown props', () => {
    expect(valid(type, { ...MIN[type], nope: 1 })).toBe(false);
  });
  it('accepts layout, visual and adaptive fields', () => {
    expect(
      valid(type, {
        ...MIN[type],
        widthMode: 'fixed',
        width: '200px',
        padding: '8px 16px',
        hidden: false,
        displayName: 'Banner',
        customCss: '&:hover { opacity: .9 }',
        bgColor: '#fff',
        borderColor: 'var(--color-primary-light-muted)',
        borderRadius: '4px',
        adaptive: { mobile: { padding: '4px' } },
      }),
    ).toBe(true);
  });
  it('rejects bad layout values and non-adaptive adaptive keys', () => {
    expect(valid(type, { ...MIN[type], padding: '8' })).toBe(false);
    expect(valid(type, { ...MIN[type], bgColor: 'red' })).toBe(false);
    expect(valid(type, { ...MIN[type], adaptive: { mobile: { bgColor: '#fff' } } })).toBe(false);
    expect(valid(type, { ...MIN[type], adaptive: { mobile: { customCss: 'x' } } })).toBe(false);
  });
  it('defaults and examples satisfy the schema', () => {
    const def = primitiveDefinitions[type];
    expect(def.schema.safeParse(def.defaults).success).toBe(true);
    expect(def.examples.length).toBeGreaterThan(0);
    for (const ex of def.examples) expect(def.schema.safeParse(ex).success).toBe(true);
  });
});

describe('adaptive keys', () => {
  const layout = ['widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'padding', 'margin', 'hidden'];
  const align = ['horizontalAlign', 'verticalAlign'];
  const expected = {
    Stack: [...layout, ...align, 'direction', 'gap', 'wrap'],
    Grid: [...layout, 'columns', 'gap'],
    Text: [...layout, 'variant', 'align'],
    Button: [...layout, 'variant', 'size'],
    Input: layout,
    Image: layout,
    Divider: layout,
    Badge: layout,
    Link: layout,
    Icon: [...layout, 'iconSize'],
    Breadcrumbs: layout,
    Iframe: layout,
    LanguageSwitcher: layout,
    Form: [...layout, ...align, 'direction', 'gap'],
    Select: layout,
    Checkbox: layout,
    Switcher: [...layout, 'direction'],
    Accordion: layout,
    Modal: layout,
    List: layout,
    ProductList: [...layout, 'columns', 'gap'],
    Cart: layout,
    SiteHeader: layout,
    SiteFooter: layout,
    Carousel: [...layout, 'slidesPerView', 'gap'],
  };
  it.each(PRIMITIVE_TYPES)('%s', (type) => {
    const schema = primitiveDefinitions[type].schema as unknown as z.ZodObject;
    expect(adaptiveKeysOf(schema).sort()).toEqual([...expected[type]].sort());
  });
});

it('only a container has alignment props', () => {
  for (const type of PRIMITIVE_TYPES) {
    expect(valid(type, { ...MIN[type], horizontalAlign: 'center' }), type).toBe(type === 'Stack' || type === 'Form');
  }
});

it.each(PRIMITIVE_TYPES)('%s takes a displayName without line breaks', (type) => {
  expect(valid(type, { ...MIN[type], displayName: 'Homepage banner' })).toBe(true);
  expect(valid(type, { ...MIN[type], displayName: 'a\nb' })).toBe(false);
});

describe('Stack', () => {
  it('applies defaults', () => {
    expect(parse('Stack', { children: [] }).data).toMatchObject({ as: 'div', direction: 'column' });
  });
  it('refuses as=form: a form is its own block', () => {
    expect(valid('Stack', { ...MIN.Stack, as: 'form' })).toBe(false);
  });

  it.each(['div', 'section', 'header', 'footer', 'nav'])('accepts as=%s', (as) => {
    expect(valid('Stack', { ...MIN.Stack, as })).toBe(true);
  });
  it('rejects other tags and directions', () => {
    expect(valid('Stack', { ...MIN.Stack, as: 'script' })).toBe(false);
    expect(valid('Stack', { ...MIN.Stack, direction: 'diagonal' })).toBe(false);
  });
  it('validates gap, wrap and children', () => {
    expect(valid('Stack', { ...MIN.Stack, gap: '16px', wrap: true })).toBe(true);
    expect(valid('Stack', { ...MIN.Stack, gap: '16' })).toBe(false);
    expect(valid('Stack', { ...MIN.Stack, wrap: 'yes' })).toBe(false);
    expect(valid('Stack', { ...MIN.Stack, children: 'x' })).toBe(false);
    expect(valid('Stack', {})).toBe(false);
  });
  it('allows own adaptive keys', () => {
    expect(valid('Stack', { ...MIN.Stack, adaptive: { mobile: { direction: 'row', gap: '4px', wrap: true } } })).toBe(true);
    expect(valid('Stack', { ...MIN.Stack, adaptive: { mobile: { as: 'nav' } } })).toBe(false);
  });
});

describe('Grid', () => {
  it('applies the defaults of the block', () => {
    expect(primitiveDefinitions.Grid.defaults).toMatchObject({ columns: 3, adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } } });
  });
  it.each([1, 3, 12])('accepts %s columns', (columns) => {
    expect(valid('Grid', { ...MIN.Grid, columns })).toBe(true);
  });
  it.each([0, 13, 2.5, -1, '3', 1000, null])('rejects columns %s with a plain message', (columns) => {
    const r = parse('Grid', { ...MIN.Grid, columns });
    expect(r.success).toBe(false);
    if (!r.success && typeof columns === 'number') expect(r.error.issues[0]!.message).toBe('Columns: a whole number from 1 to 12');
  });
  it('allows columns and gap per device, nothing else of its own', () => {
    expect(valid('Grid', { ...MIN.Grid, adaptive: { mobile: { columns: 1, gap: '8px' } } })).toBe(true);
    expect(valid('Grid', { ...MIN.Grid, adaptive: { mobile: { children: [] } } })).toBe(false);
    expect(valid('Grid', { ...MIN.Grid, adaptive: { mobile: { columns: 13 } } })).toBe(false);
  });
  it('is not clickable and has no tag choice', () => {
    expect(valid('Grid', { ...MIN.Grid, href: '/x' })).toBe(false);
    expect(valid('Grid', { ...MIN.Grid, as: 'section' })).toBe(false);
  });
  it('validates gap and children', () => {
    expect(valid('Grid', { ...MIN.Grid, gap: '16px' })).toBe(true);
    expect(valid('Grid', { ...MIN.Grid, gap: '16' })).toBe(false);
    expect(valid('Grid', {})).toBe(false);
  });
});

describe('Text', () => {
  it('applies defaults', () => {
    expect(parse('Text', MIN.Text).data).toMatchObject({ variant: 'body' });
  });
  it.each(['h1', 'h2', 'h3', 'body', 'small'])('accepts variant %s', (variant) => {
    expect(valid('Text', { ...MIN.Text, variant })).toBe(true);
  });
  it('rejects bad variant, align, colour', () => {
    expect(valid('Text', { ...MIN.Text, variant: 'h4' })).toBe(false);
    expect(valid('Text', { ...MIN.Text, align: 'left' })).toBe(false);
    expect(valid('Text', { ...MIN.Text, color: 'red' })).toBe(false);
    expect(valid('Text', { ...MIN.Text, align: 'center', color: '#333' })).toBe(true);
  });
  it('limits text to 1..5000', () => {
    expect(valid('Text', { text: 'a'.repeat(5000) })).toBe(true);
    expect(valid('Text', { text: 'a'.repeat(5001) })).toBe(false);
    expect(valid('Text', { text: '' })).toBe(false);
  });
  it('allows variant and align in adaptive', () => {
    expect(valid('Text', { ...MIN.Text, adaptive: { mobile: { variant: 'h3', align: 'start' } } })).toBe(true);
  });
});

describe('Button', () => {
  it('applies defaults', () => {
    expect(parse('Button', MIN.Button).data).toMatchObject({ variant: 'primary', size: 'md' });
  });
  it('rejects bad enums', () => {
    expect(valid('Button', { ...MIN.Button, variant: 'ghost' })).toBe(false);
    expect(valid('Button', { ...MIN.Button, size: 'xl' })).toBe(false);
    expect(valid('Button', { ...MIN.Button, type: 'submit' })).toBe(false);
  });
  it('accepts every enum value', () => {
    for (const variant of ['primary', 'secondary', 'outline']) expect(valid('Button', { ...MIN.Button, variant })).toBe(true);
    for (const size of ['sm', 'md', 'lg']) expect(valid('Button', { ...MIN.Button, size })).toBe(true);
    for (const action of ['none', 'addToCart', 'toggleWishlist', 'invoke', 'submit']) expect(valid('Button', { ...MIN.Button, action })).toBe(true);
  });
  it('href uses the Href rule', () => {
    expect(valid('Button', { ...MIN.Button, href: '/x' })).toBe(true);
    expect(valid('Button', { ...MIN.Button, href: 'https://x.y' })).toBe(true);
    for (const href of ['javascript:alert(1)', '//evil.com', '/\\evil.com', 'http://x.y']) {
      expect(valid('Button', { ...MIN.Button, href })).toBe(false);
    }
  });
  it('label is 1..120', () => {
    expect(valid('Button', { label: 'a'.repeat(120) })).toBe(true);
    expect(valid('Button', { label: 'a'.repeat(121) })).toBe(false);
    expect(valid('Button', { label: '' })).toBe(false);
  });
});

describe('Input', () => {
  it('applies defaults', () => {
    expect(parse('Input', MIN.Input).data).toMatchObject({ type: 'text', required: false });
  });
  it.each(['text', 'email', 'tel', 'number'])('accepts type %s', (type) => {
    expect(valid('Input', { ...MIN.Input, type })).toBe(true);
  });
  it('rejects bad type, textarea included: a multi-line field is a setting, not a type', () => {
    for (const type of ['password', 'file', 'hidden', 'textarea']) expect(valid('Input', { ...MIN.Input, type }), type).toBe(false);
  });
  it('multiline is a flag and rows is 2 to 12 whole lines', () => {
    expect(valid('Input', { ...MIN.Input, multiline: true, rows: 2 })).toBe(true);
    expect(valid('Input', { ...MIN.Input, multiline: true, rows: 12 })).toBe(true);
    for (const rows of [0, 1, 13, 2.5, -3, '4']) expect(valid('Input', { ...MIN.Input, multiline: true, rows }), String(rows)).toBe(false);
    expect(valid('Input', { ...MIN.Input, multiline: 'yes' })).toBe(false);
  });
  it('min, max and step are finite numbers within one billion, and step is above zero', () => {
    expect(valid('Input', { ...MIN.Input, type: 'number', min: -1e9, max: 1e9, step: 0.5, stepper: true })).toBe(true);
    for (const patch of [{ min: 1e9 + 1 }, { max: -1e9 - 1 }, { min: 1e309 }, { step: 0 }, { step: -1 }, { step: 1e9 + 1 }, { min: '1' }, { stepper: 'yes' }]) {
      expect(valid('Input', { ...MIN.Input, type: 'number', ...patch }), JSON.stringify(patch)).toBe(false);
    }
  });
  it('name follows ^[A-Za-z][A-Za-z0-9_-]{0,63}$', () => {
    for (const name of ['a', 'A_b-1', 'a'.repeat(64)]) expect(valid('Input', { name })).toBe(true);
    for (const name of ['', '1a', '_a', 'a b', 'a.b', 'a'.repeat(65), 'a"b']) expect(valid('Input', { name })).toBe(false);
  });
  it('label and placeholder are at most 120', () => {
    expect(valid('Input', { ...MIN.Input, label: 'a'.repeat(120), placeholder: 'a'.repeat(120) })).toBe(true);
    expect(valid('Input', { ...MIN.Input, label: 'a'.repeat(121) })).toBe(false);
    expect(valid('Input', { ...MIN.Input, placeholder: 'a'.repeat(121) })).toBe(false);
    expect(valid('Input', { ...MIN.Input, required: 'yes' })).toBe(false);
  });
});

describe('Image', () => {
  it('applies defaults', () => {
    expect(parse('Image', MIN.Image).data).toMatchObject({ fit: 'cover' });
  });
  it('alt is required', () => {
    expect(valid('Image', { src: PH })).toBe(false);
    expect(valid('Image', { src: PH, alt: '' })).toBe(true);
    expect(valid('Image', { src: PH, alt: 'a'.repeat(201) })).toBe(false);
  });
  it('src comes from the media library only, never from an address the tenant types', () => {
    expect(valid('Image', { src: '/media/t/websites/s/a1.png', alt: 'a' })).toBe(true);
    for (const src of ['https://x.y/a.png', 'javascript:alert(1)', '//evil.com/a.png', '/\\evil.com', 'data:image/png;base64,AA', '', '/a.png']) {
      expect(valid('Image', { src, alt: 'a' }), src).toBe(false);
    }
  });
  it('src may be left out only because the image shows the product, which the page checks', () => {
    expect(valid('Image', { alt: 'a' })).toBe(true);
  });
  it('mediaId points at a file of the library and nothing else', () => {
    expect(valid('Image', { ...MIN.Image, mediaId: '8f0a1b2c-1111-4222-8333-944455556666' })).toBe(true);
    for (const mediaId of ['', '../x', 'a b', 'a'.repeat(65), '<b>']) expect(valid('Image', { ...MIN.Image, mediaId }), mediaId).toBe(false);
  });
  it('fit and aspectRatio', () => {
    expect(valid('Image', { ...MIN.Image, fit: 'contain' })).toBe(true);
    expect(valid('Image', { ...MIN.Image, fit: 'fill' })).toBe(false);
    for (const aspectRatio of ['16/9', '1/1', '4/3']) expect(valid('Image', { ...MIN.Image, aspectRatio })).toBe(true);
    for (const aspectRatio of ['16:9', 'auto', '0/1', '16/9;', '1 / 1', '']) expect(valid('Image', { ...MIN.Image, aspectRatio })).toBe(false);
  });
});

describe('background image', () => {
  const BG = { backgroundImage: '/media/t/websites/s/a1.png', overlay: 'rgba(0, 0, 0, 0.4)' };
  it.each(['Stack', 'Grid'] as const)('%s takes a library image and an overlay colour', (type) => {
    expect(valid(type, { ...MIN[type], ...BG })).toBe(true);
  });
  it('is only for containers', () => {
    for (const type of ['Text', 'Button', 'Input', 'Image', 'Divider', 'Badge', 'Link', 'Icon', 'Breadcrumbs', 'Iframe'] as const) {
      expect(valid(type, { ...MIN[type], backgroundImage: BG.backgroundImage }), type).toBe(false);
    }
  });
  it.each(['url(x)', '"; background: red; "', 'https://evil.com/a.png', '//evil.com/a.png', 'data:image/png;base64,AA', "/media/t/websites/s/a.png');x:url('"])('refuses the image %j', (backgroundImage) => {
    expect(valid('Stack', { ...MIN.Stack, backgroundImage })).toBe(false);
  });
  it('refuses an overlay that is not a colour', () => {
    expect(valid('Stack', { ...MIN.Stack, overlay: 'red; x: y' })).toBe(false);
    expect(valid('Stack', { ...MIN.Stack, overlay: 'url(x)' })).toBe(false);
  });
  it('cannot change per device', () => {
    expect(valid('Stack', { ...MIN.Stack, adaptive: { mobile: { backgroundImage: BG.backgroundImage } } })).toBe(false);
  });
});

describe('product binding', () => {
  it('accepts the site contact sources on Text only, and rejects other site data', () => {
    for (const source of SITE_TEXT_SOURCES) expect(valid('Text', { ...MIN.Text, source })).toBe(true);
    expect([...SITE_TEXT_SOURCES]).toEqual(['site.email', 'site.phone']);
    for (const source of ['site.password', 'site.analytics', 'site.', 'SITE.EMAIL']) expect(valid('Text', { ...MIN.Text, source }), source).toBe(false);
    expect(valid('Image', { src: PH, alt: '', source: 'site.email' })).toBe(false);
  });

  it('accepts a product source on Text and Image, and rejects others', () => {
    for (const source of PRODUCT_TEXT_SOURCES) expect(valid('Text', { ...MIN.Text, source })).toBe(true);
    expect(valid('Text', { ...MIN.Text, source: 'product.image' })).toBe(false);
    expect(valid('Image', { src: PH, alt: '', source: 'product.image' })).toBe(true);
    expect(valid('Image', { src: PH, alt: '', source: 'product.name' })).toBe(false);
  });

  it('accepts the data of a list item on Text and Image, and nothing else of the other kind', () => {
    expect(ITEM_TEXT_SOURCES).toEqual(['item.title', 'item.text']);
    for (const source of ITEM_TEXT_SOURCES) expect(valid('Text', { ...MIN.Text, source }), source).toBe(true);
    expect(valid('Text', { ...MIN.Text, source: 'item.image' })).toBe(false);
    expect(valid('Image', { src: PH, alt: '', source: 'item.image' })).toBe(true);
    expect(valid('Image', { src: PH, alt: '', source: 'item.title' })).toBe(false);
  });

  it('accepts the addToCart action without href', () => {
    expect(valid('Button', { ...MIN.Button, action: 'addToCart' })).toBe(true);
  });
});
