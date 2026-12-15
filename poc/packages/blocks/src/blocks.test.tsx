import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BLOCK_TYPES, blockDefinitions } from '@msf/block-schema';
import { ProductGrid, type ProductCardData } from './product-grid/product-grid';
import { Render } from '@puckeditor/core/rsc';
import { ALL_BLOCK_TYPES, PRIMITIVE_TYPES, PRODUCT_ELEMENT_TYPES, SECTION_TYPES } from '@msf/block-schema';
import { Button, Grid, Image, Input, Stack, Text, blockComponents, buildPuckConfig, primitiveComponents } from './index';
import { Link } from './link';
import layout from './style/layout.module.css';

const render = (type: (typeof BLOCK_TYPES)[number], props: object) => {
  const C = blockComponents[type];
  return renderToStaticMarkup(<C {...props} />);
};

const products = (n: number): ProductCardData[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    name: `Product ${i}`,
    price: 100 + i,
    imageUrl: 'https://example.com/p.jpg',
  }));

describe('blocks', () => {
  it.each(BLOCK_TYPES)('%s renders its first example without throwing', (type) => {
    const props = blockDefinitions[type].examples[0] as object;
    const extra = type === 'ProductGrid' ? { products: products(3) } : {};
    expect(() => render(type, { ...props, ...extra })).not.toThrow();
  });

  it('Banner renders title and CTA as an anchor with the href', () => {
    const html = render('Banner', { title: 'Hello', ctaLabel: 'Catalog', ctaHref: '/catalog' });
    expect(html).toContain('Hello');
    expect(html).toMatch(/<a [^>]*href="\/catalog"[^>]*>Catalog<\/a>/);
  });

  it('RichText splits body on blank lines into <p> elements and escapes "<script>"', () => {
    const html = render('RichText', { body: 'First\n\nSecond <script>alert(1)</script>' });
    expect(html.match(/<p[ >]/g)).toHaveLength(2);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('names the data a block can show in words, never by the stored key', () => {
    const options = (type: 'Text' | 'Image') => (buildPuckConfig().components[type]!.fields as Record<string, { options: { label: string; value: string }[] }>).source!.options;
    const labels = Object.fromEntries(options('Text').map((o) => [o.value, o.label]));
    expect(labels['item.title']).toBe('Item title');
    expect(labels['item.text']).toBe('Item text');
    expect(labels['product.name']).toBe('Product name');
    expect(Object.fromEntries(options('Image').map((o) => [o.value, o.label]))['item.image']).toBe('Item picture');
    for (const o of [...options('Text'), ...options('Image')]) expect(o.label, o.value).not.toMatch(/\./);
  });

  it('ProductGrid renders at most props.limit products with names', () => {
    const html = render('ProductGrid', { collectionId: 'featured', limit: 2, columns: 3, products: products(5) });
    expect(html).toContain('Product 0');
    expect(html).toContain('Product 1');
    expect(html).not.toContain('Product 2');
  });

  it('ProductGrid renders a product without an image', () => {
    const html = render('ProductGrid', { collectionId: 'x', limit: 1, columns: 2, shop: true, products: [{ id: 'own-1', name: 'Mug', price: 5, imageUrl: '' }] });
    expect(html).toContain('href="/products/own-1"');
    expect(html).not.toContain('<img');
  });
});

describe('Link safety', () => {
  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', '//evil.com', '/\\evil.com', 'data:text/html,x', 'http://x.com', ''])(
    'renders %j inert',
    (href) => {
      const html = renderToStaticMarkup(<Link href={href}>x</Link>);
      expect(html).not.toMatch(/href=/i);
      expect(html).not.toContain('javascript:');
    },
  );

  it.each(['/catalog', 'https://example.com/a'])('keeps %s', (href) => {
    expect(renderToStaticMarkup(<Link href={href}>x</Link>)).toContain(`href="${href}"`);
  });

  it('never emits a javascript: href from any block and escapes text', () => {
    const evil = 'javascript:alert(1)';
    const html =
      render('Header', { logoText: '<script>x</script>', links: [{ label: '<b>l</b>', href: evil }] }) +
      render('Footer', { copyright: '<script>', links: [{ label: 'f', href: '//evil.com' }] }) +
      render('Banner', { title: 't', ctaLabel: 'c', ctaHref: evil, imageUrl: evil });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('//evil.com');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>l</b>');
  });
});

describe('buildPuckConfig', () => {
  it('has a component for every BLOCK_TYPES entry with fields', () => {
    const config = buildPuckConfig();
    for (const type of BLOCK_TYPES) {
      const c = config.components[type];
      expect(c, type).toBeDefined();
      if (type !== 'ShopContent') expect(Object.keys(c!.fields ?? {}).length).toBeGreaterThan(0);
      expect(c!.defaultProps).toEqual(blockDefinitions[type].defaults);
    }
  });

  it('derives field types from the schemas', () => {
    const f = buildPuckConfig().components.ProductGrid!.fields as Record<string, { type: string }>;
    expect(f.limit!.type).toBe('number');
    expect(f.columns!.type).toBe('select');
    expect(f.collectionId).toBeUndefined();
    expect((buildPuckConfig().components.Accordion!.fields as Record<string, { type: string }>).items!.type).toBe('array');
  });

  it('ProductGrid on a shop site links each card and enables add to cart', () => {
    const config = buildPuckConfig({ products: () => products(2), shop: true });
    const render = config.components.ProductGrid!.render as (p: object) => React.ReactElement;
    const html = renderToStaticMarkup(render({ id: 'x', collectionId: '', limit: 3, columns: 3 }));
    expect(html).toContain('href="/products/p0"');
    expect(html).not.toMatch(/<button[^>]*disabled/);
  });

  it('ProductGrid off a shop site has no product link and a disabled add to cart', () => {
    const config = buildPuckConfig({ products: () => products(2) });
    const render = config.components.ProductGrid!.render as (p: object) => React.ReactElement;
    const html = renderToStaticMarkup(render({ id: 'x', collectionId: '', limit: 3, columns: 3 }));
    expect(html).not.toContain('href="/p/');
    expect(html).toMatch(/<button[^>]*disabled/);
  });

  it('ProductGrid hands the stored collectionId to the host, which may ignore it', () => {
    const asked: string[] = [];
    const config = buildPuckConfig({ products: (id) => (asked.push(id), []) });
    const render = config.components.ProductGrid!.render as (p: object) => React.ReactElement;
    renderToStaticMarkup(render({ id: 'x', collectionId: 'col-demo', limit: 3, columns: 3 }));
    expect(asked).toEqual(['col-demo']);
  });

  it('resolves products through the context', () => {
    const config = buildPuckConfig({ products: () => products(4) });
    const render = config.components.ProductGrid!.render as (p: object) => React.ReactElement;
    const html = renderToStaticMarkup(render({ id: 'x', collectionId: 'featured', limit: 3, columns: 3 }));
    expect(html).toContain('Product 2');
    expect(html).not.toContain('Product 3');
  });
});

const noStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<link rel="preload"[^>]*>/g, '');
const cls = (html: string) => (html.match(/class="([^"]*)"/)?.[1] ?? '').split(' ');

describe('primitives', () => {
  it('exports a component per primitive type', () => {
    expect(Object.keys(primitiveComponents).sort()).toEqual([...PRIMITIVE_TYPES].sort());
  });

  it('Stack renders its tag with flex classes and its children as direct children, no wrapper', () => {
    const html = noStyle(
      renderToStaticMarkup(
        <Stack id="s1" as="section" direction="row">
          <p>a</p>
          <p>b</p>
        </Stack>,
      ),
    );
    expect(html).toMatch(/^<section id="[^"]*" class="[^"]*"><p>a<\/p><p>b<\/p><\/section>$/);
    expect(cls(html)).toContain(layout.row);
  });

  it('Stack puts atoms on the node and hoists their rules, none in the markup', () => {
    const html = renderToStaticMarkup(<Stack id="s1" padding="8px" bgColor="#fff" />);
    expect(html).toContain('padding-top:8px');
    expect(noStyle(html)).toMatch(/^<div id="[^"]*" class="[^"]*a-[a-z0-9]+/);
  });

  it('Stack as a slot: the slot element is the root and carries the classes and dragRef', () => {
    const calls: Record<string, unknown>[] = [];
    const Slot = (props: Record<string, unknown>) => {
      calls.push(props);
      return <section className={String(props.className)} />;
    };
    const dragRef = () => {};
    renderToStaticMarkup(<Stack id="s1" as="section" direction="row" editor dragRef={dragRef}>{Slot as never}</Stack>);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ as: 'section', minEmptyHeight: 48, ref: dragRef });
    expect(String(calls[0]!.className)).toContain(layout.row);
  });

  it('Stack outside the editor never forwards a ref', () => {
    let seen: Record<string, unknown> | undefined;
    const Slot = (props: Record<string, unknown>) => {
      seen = props;
      return <div />;
    };
    renderToStaticMarkup(<Stack id="s1" dragRef={() => {}}>{Slot as never}</Stack>);
    expect(seen).not.toHaveProperty('ref', expect.any(Function));
  });

  it('Grid renders a grid with its children as direct children, one template per device and no wrapper', () => {
    const html = renderToStaticMarkup(
      <Grid id="g1" columns={3} adaptive={{ tablet: { columns: 2 }, mobile: { columns: 1 } }}>
        <p>a</p>
        <p>b</p>
      </Grid>,
    );
    expect(noStyle(html)).toMatch(/^<div id="g1" class="[^"]*"><p>a<\/p><p>b<\/p><\/div>$/);
    expect(html.match(/grid-template-columns:repeat\(\d+, minmax\(0, 1fr\)\)/g)).toHaveLength(3);
  });

  it('Grid as a slot: the slot element is the root and carries the classes and dragRef', () => {
    const calls: Record<string, unknown>[] = [];
    const Slot = (props: Record<string, unknown>) => {
      calls.push(props);
      return <div />;
    };
    const dragRef = () => {};
    renderToStaticMarkup(<Grid id="g1" columns={2} editor dragRef={dragRef}>{Slot as never}</Grid>);
    expect(calls[0]).toMatchObject({ as: 'div', minEmptyHeight: 48, ref: dragRef });
  });

  it.each([
    ['h1', 'h1'],
    ['h2', 'h2'],
    ['h3', 'h3'],
    ['body', 'p'],
    ['small', 'small'],
  ])('Text variant %s renders <%s>', (variant, tag) => {
    const html = noStyle(renderToStaticMarkup(<Text id="t" text="Hello" variant={variant as never} />));
    expect(html).toMatch(new RegExp(`^<${tag} id="t" class="[^"]*">Hello</${tag}>$`));
  });

  it('Text escapes its content and takes colour as an atom', () => {
    const html = renderToStaticMarkup(<Text id="t" text="<b>x</b>" color="#ff0000" />);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('color:#ff0000');
  });

  it('Button link renders an anchor through Link', () => {
    const html = noStyle(renderToStaticMarkup(<Button id="b" label="Catalog" href="/catalog" />));
    expect(html).toMatch(/^<a id="b" class="[^"]*" href="\/catalog">Catalog<\/a>$/);
  });

  it('Button link with an unsafe href renders an inert span', () => {
    for (const href of ['javascript:alert(1)', '//evil.com']) {
      const html = noStyle(renderToStaticMarkup(<Button id="b" label="x" href={href} />));
      expect(html).toMatch(/^<span id="b" class="[^"]*">x<\/span>$/);
      expect(html).not.toMatch(/href=/);
    }
  });

  it('Button without a link or an action renders <button type="button">', () => {
    const html = noStyle(renderToStaticMarkup(<Button id="b" label="x" />));
    expect(html).toMatch(/^<button id="b" class="[^"]*" type="button">x<\/button>$/);
  });

  it('Button submit renders <button type="submit">', () => {
    const html = noStyle(renderToStaticMarkup(<Button id="b" label="Send" action="submit" />));
    expect(html).toMatch(/^<button id="b" class="[^"]*" data-msf-action="submit" type="submit">Send<\/button>$/);
  });

  it('Input renders a label around an input with name, required and placeholder', () => {
    const html = noStyle(
      renderToStaticMarkup(<Input id="i" name="email" label="Email" type="email" required placeholder="a@b.c" />),
    );
    expect(html).toMatch(/^<label id="[^"]*" class="[^"]*"><span class="[^"]*">Email<\/span><input [^>]*\/?><\/label>$/);
    expect(html).toContain('name="email"');
    expect(html).toContain('type="email"');
    expect(html).toContain('placeholder="a@b.c"');
    expect(html).toMatch(/<input [^>]*required/);
  });

  it('Input multiline renders a <textarea> with its rows and a missing label renders no label text', () => {
    const html = noStyle(renderToStaticMarkup(<Input id="i" name="msg" multiline />));
    expect(html).toMatch(/^<label id="[^"]*" class="[^"]*"><textarea [^>]*name="msg"[^>]*><\/textarea><\/label>$/);
    expect(html).toContain('rows="4"');
    expect(renderToStaticMarkup(<Input id="i" name="msg" multiline rows={9} />)).toContain('rows="9"');
  });

  it('Input number renders a number field with its limits and no buttons before the page is live', () => {
    const html = renderToStaticMarkup(<Input id="i" name="qty" type="number" min={1} max={9} step={2} stepper />);
    expect(html).toMatch(/<input [^>]*type="number"/);
    for (const attribute of ['min="1"', 'max="9"', 'step="2"']) expect(html).toContain(attribute);
    expect(html).not.toContain('<button');
  });

  it('Input leaves the number limits out of any other field and falls back to text for an unknown type', () => {
    const html = renderToStaticMarkup(<Input id="i" name="n" type="email" min={1} max={9} step={2} />);
    expect(html).not.toMatch(/\b(min|max|step)=/);
    expect(renderToStaticMarkup(<Input id="i" name="n" type="password" />)).toContain('type="text"');
  });

  it('Input puts bgColor, borderColor and borderRadius on the field and keeps the layout on the label', () => {
    const html = renderToStaticMarkup(
      <Input id="i" name="n" label="L" padding="4px" widthMode="fill" bgColor="#ff0000" borderColor="#00ff00" borderRadius="6px" />,
    );
    const label = html.match(/<label id="[^"]*" class="([^"]*)"/)![1]!.split(' ');
    const control = html.match(/<input class="([^"]*)"/)![1]!.split(' ');
    const rule = (prop: string) => html.match(new RegExp(`\\.(a-[a-z0-9]+)\\.\\1\\{${prop}:`))![1]!;
    for (const prop of ['background-color', 'border-top-color', 'border-top-left-radius']) {
      expect(control).toContain(rule(prop));
      expect(label).not.toContain(rule(prop));
    }
    expect(label).toContain(rule('padding-top'));
    expect(control).not.toContain(rule('padding-top'));
    expect(label).toContain(layout.wFill);
    expect(control).not.toContain(layout.wFill);
    expect(control.some((c) => c.includes('bordered'))).toBe(true);
    expect(label.some((c) => c.includes('bordered'))).toBe(false);
  });

  it('Input without visual props adds no atom classes to the field, and a textarea gets them too', () => {
    const plain = renderToStaticMarkup(<Input id="i" name="n" />);
    expect(plain.match(/<input class="([^"]*)"/)![1]).not.toMatch(/\ba-/);
    const area = renderToStaticMarkup(<Input id="i" name="n" multiline bgColor="#fff" />);
    expect(area.match(/<textarea class="([^"]*)"/)![1]).toMatch(/\ba-/);
  });

  it('Image renders src and alt with object-fit and aspect-ratio atoms', () => {
    const html = renderToStaticMarkup(<Image id="m" src="/media/t/library/p1.png" alt="Photo" fit="contain" aspectRatio="16/9" />);
    expect(noStyle(html)).toMatch(/^<img id="[^"]*" class="[^"]*" src="\/media\/t\/library\/p1.png" alt="Photo"\/>$/);
    expect(html).toContain('object-fit:contain');
    expect(html).toContain('aspect-ratio:16/9');
  });

  it('Image with an unsafe src renders nothing', () => {
    expect(noStyle(renderToStaticMarkup(<Image id="m" src="javascript:alert(1)" alt="x" />))).toBe('');
  });

  it('every primitive renders its first example without throwing', () => {
    for (const type of PRIMITIVE_TYPES) {
      const C = primitiveComponents[type];
      // A slot holds nodes in the stored page and is turned into a component by Puck, so the bare component gets none.
      const { children: _slot, ...example } = blockDefinitions[type].examples[0] as Record<string, unknown>;
      const props = { ...example, id: `${type}-0` };
      expect(() => renderToStaticMarkup(<C {...props} />), type).not.toThrow();
    }
  });
});

describe('buildPuckConfig with primitives', () => {
  const config = () => buildPuckConfig({ products: () => products(4) });
  const comp = (name: string) => config().components[name] as unknown as {
    inline?: boolean;
    fields: Record<string, { type: string; allow?: string[]; options?: { value: unknown }[] }>;
    defaultProps: unknown;
    render: (p: object) => React.ReactElement;
  };

  it('registers the primitives inline next to the flat seven', () => {
    const c = config();
    for (const type of ALL_BLOCK_TYPES) expect(c.components[type], type).toBeDefined();
    for (const type of PRIMITIVE_TYPES) expect(comp(type).inline, type).toBe(true);
    for (const type of BLOCK_TYPES) expect(comp(type).inline, type).toBeUndefined();
    expect(Object.keys(c.components)).toHaveLength(ALL_BLOCK_TYPES.length);
  });

  it('derives the Stack slot from the schema: allow is every block type', () => {
    const f = comp('Stack').fields;
    expect(f.children!.type).toBe('slot');
    expect(f.children!.allow).toEqual([...ALL_BLOCK_TYPES]);
    expect(comp('Text').fields.children).toBeUndefined();
  });

  it('maps enums to select, modes and booleans to radio, sizes to text', () => {
    const f = comp('Stack').fields;
    expect(f.direction!.type).toBe('select');
    expect(f.widthMode!.type).toBe('radio');
    expect(f.heightMode!.type).toBe('radio');
    expect(f.wrap!.type).toBe('radio');
    expect(f.hidden!.type).toBe('radio');
    expect(f.padding!.type).toBe('text');
    expect(f.width!.type).toBe('text');
    expect(comp('Input').fields.required!.type).toBe('radio');
  });

  it('editor mode groups the style fields into custom fields, one per section, first key as the Puck prop', () => {
    const fields = (type: string) => (buildPuckConfig({ editor: true }).components[type] as unknown as { fields: Record<string, { type: string; label?: string }> }).fields;
    const stack = fields('Stack');
    expect(Object.keys(stack)).toEqual(['as', 'widthMode', 'horizontalAlign', 'padding', 'bgColor', 'customCss', 'children']);
    expect(stack.children!.type).toBe('slot');
    expect(['as', 'widthMode', 'horizontalAlign', 'padding', 'bgColor', 'customCss'].map((k) => [stack[k]!.type, stack[k]!.label])).toEqual([
      ['custom', 'General'],
      ['custom', 'Size'],
      ['custom', 'Alignment'],
      ['custom', 'Spacing'],
      ['custom', 'Look'],
      ['custom', 'Advanced'],
    ]);
    expect(Object.keys(fields('Text'))).toEqual(['text', 'widthMode', 'padding', 'bgColor', 'customCss']);
    expect(Object.keys(fields('HeroSection'))).toEqual(Object.keys(stack));
  });

  it('outside the editor the fields stay the plain per-key list', () => {
    const f = (buildPuckConfig().components.Stack as unknown as { fields: Record<string, { type: string }> }).fields;
    expect(f.padding!.type).toBe('text');
    expect(f.direction!.type).toBe('select');
    expect(Object.values(f).some((x) => x.type === 'custom')).toBe(false);
  });

  it('gives a library image the size of its file from the page context, by mediaId', () => {
    const render = (ctx: object, props: object) => {
      const image = buildPuckConfig(ctx).components.Image as unknown as { render: (p: object) => React.ReactElement };
      return renderToStaticMarkup(image.render({ id: 'i', src: '/media/t/library/a1.png', alt: 'A', ...props }));
    };
    const media = { m1: { width: 640, height: 480 } };
    expect(render({ media }, { mediaId: 'm1' })).toContain('width="640"');
    expect(render({ media }, { mediaId: 'other' })).not.toContain('width=');
    expect(render({}, { mediaId: 'm1' })).not.toContain('width=');
    expect(render({ editor: true, media }, { mediaId: 'm1' })).toContain('height="480"');
  });

  it('hands the address of the storefront to the blocks that draw pictures', () => {
    const html = (type: string, props: object) => {
      const block = buildPuckConfig({ editor: true, mediaBase: 'https://shop.example.com' }).components[type] as unknown as { render: (p: object) => React.ReactElement };
      return renderToStaticMarkup(block.render({ id: 'x', children: () => null, ...props }));
    };
    const lib = '/media/t/library/a1.png';
    expect(html('Image', { src: lib, alt: 'A' })).toContain(`src="https://shop.example.com${lib}"`);
    expect(html('Stack', { backgroundImage: lib })).toContain(`url(&quot;https://shop.example.com${lib}&quot;)`.replace('&quot;', '"').replace('&quot;', '"'));
    expect(html('Grid', { backgroundImage: lib })).toContain(`https://shop.example.com${lib}`);
  });

  it('editor mode still hands every prop, including adaptive ones, to the component', () => {
    const text = buildPuckConfig({ editor: true }).components.Text as unknown as { render: (p: object) => React.ReactElement };
    const html = renderToStaticMarkup(text.render({ id: 't', text: 'x', padding: '3px', adaptive: { mobile: { padding: '9px' } } }));
    expect(html).toContain('padding-top:3px');
    expect(html).toContain('padding-top:9px');
  });

  it('the editor path strips top-level display, position and transform from customCss; the site keeps them', () => {
    const css = 'display: none; position: absolute; transform: scale(2); color: red; &:hover { display: block; transform: scale(3) }';
    const render = (editor: boolean) => {
      const text = buildPuckConfig({ editor }).components.Text as unknown as { render: (p: object) => React.ReactElement };
      return renderToStaticMarkup(text.render({ id: 'c', text: 'x', customCss: css }));
    };
    const canvas = render(true);
    expect(canvas).toContain('color:red');
    for (const prop of ['display:none', 'position:absolute', 'transform:scale(2)']) expect(canvas).not.toContain(prop);
    // Nested selectors keep them: only the node's own display, position and transform carry Puck's overlays.
    expect(canvas).toContain('display:block');
    expect(canvas).toContain('transform:scale(3)');

    const site = render(false);
    for (const prop of ['display:none', 'position:absolute', 'transform:scale(2)', 'color:red']) expect(site).toContain(prop);
  });

  it('renders a ProductGrid nested in a Stack through the RSC Render with the right products', () => {
    const data = {
      content: [
        {
          type: 'Stack',
          props: {
            id: 'root-stack',
            direction: 'row',
            children: [{ type: 'ProductGrid', props: { id: 'g1', collectionId: 'featured', limit: 2, columns: 2 } }],
          },
        },
      ],
      root: { props: {} },
    };
    const html = renderToStaticMarkup(<Render config={buildPuckConfig({ products: () => products(5) })} data={data as never} />);
    expect(html).toContain('Product 0');
    expect(html).toContain('Product 1');
    expect(html).not.toContain('Product 2');
    expect(noStyle(html)).toMatch(/^<div id="[^"]*" class="[^"]*"><section/);
  });

  it('RSC render never receives or forwards functions', () => {
    const data = { content: [{ type: 'Stack', props: { id: 's', children: [{ type: 'Text', props: { id: 't', text: 'x' } }] } }], root: { props: {} } };
    const html = renderToStaticMarkup(<Render config={buildPuckConfig()} data={data as never} />);
    expect(noStyle(html)).toMatch(/^<div id="[^"]*" class="[^"]*"><p id="[^"]*" class="[^"]*">x<\/p><\/div>$/);
  });

  it('forwards puck.dragRef and the editor flag only in editor mode', () => {
    const dragRef = () => {};
    const seen: Record<string, unknown>[] = [];
    const Slot = (props: Record<string, unknown>) => {
      seen.push(props);
      return <div />;
    };
    const props = { id: 's', direction: 'row', customCss: '& > * { display: block }', children: Slot, puck: { dragRef } };
    const editor = buildPuckConfig({ editor: true }).components.Stack as unknown as { render: (p: object) => React.ReactElement };
    const html = renderToStaticMarkup(editor.render(props));
    expect(seen[0]).toMatchObject({ ref: dragRef });
    expect(html).toContain('<style>');
    expect(html).not.toContain('data-href="b-s-');

    seen.length = 0;
    const site = buildPuckConfig().components.Stack as unknown as { render: (p: object) => React.ReactElement };
    const siteHtml = renderToStaticMarkup(site.render(props));
    expect(seen[0]).not.toHaveProperty('ref', expect.any(Function));
    expect(siteHtml).toContain('data-href="b-s-');
  });

  it('strips the puck object before it reaches the component', () => {
    const text = buildPuckConfig().components.Text as unknown as { render: (p: object) => React.ReactElement };
    const el = text.render({ id: 't', text: 'x', puck: { dragRef: () => {}, metadata: {} } });
    expect(JSON.stringify(Object.keys(el.props as object))).not.toContain('puck');
  });
});

describe('buildPuckConfig categories', () => {
  type Cats = Record<string, { title?: string; components?: string[]; visible?: boolean }>;
  const cats = (editor: boolean) => (buildPuckConfig({ editor }).categories ?? {}) as Cats;

  it.each([false, true])('every component is in exactly one category, so nothing lands in "other" (editor: %s)', (editor) => {
    const config = buildPuckConfig({ editor });
    const listed = Object.values(cats(editor)).flatMap((c) => c.components ?? []);
    expect([...listed].sort()).toEqual(Object.keys(config.components).sort());
    expect(new Set(listed).size).toBe(listed.length);
  });

  it('lists the five categories of the palette in order, then hides the layout and replaced blocks', () => {
    const c = cats(true);
    expect(Object.keys(c)).toEqual(['basic', 'forms', 'layout', 'sections', 'shopBlocks', 'shopElements', 'system', 'hidden']);
    expect(Object.entries(c).filter(([, v]) => v.visible !== false).map(([k]) => k)).toEqual(['basic', 'forms', 'layout', 'sections', 'shopBlocks']);
  });

  it('puts every block that exists into the category of the palette table', () => {
    const c = cats(true);
    expect(c.basic).toMatchObject({ title: 'Basic Elements', components: ['Text', 'Button', 'Image', 'Link', 'Icon', 'Iframe', 'Breadcrumbs', 'Badge', 'Divider'] });
    expect(c.forms).toMatchObject({ title: 'Form Inputs', components: ['Input', 'Select', 'Checkbox', 'Switcher'] });
    expect(c.layout).toMatchObject({ title: 'Layout', components: ['Stack', 'Grid', 'Carousel', 'List', 'Modal', 'Accordion'] });
    expect(c.sections).toMatchObject({ title: 'Sections', components: [...SECTION_TYPES] });
    expect(c.shopBlocks).toMatchObject({ title: 'ShopBlocks', components: ['ProductGrid'] });
  });

  it('keeps the product elements out of sight except on the product page, where they join ShopBlocks', () => {
    const elements = ['ProductSection', ...PRODUCT_ELEMENT_TYPES];
    expect(cats(true).shopElements).toMatchObject({ visible: false, components: elements });
    const onProductPage = cats(true);
    const withProduct = (buildPuckConfig({ editor: true, productPage: true }).categories ?? {}) as Cats;
    expect(withProduct.shopBlocks!.components).toEqual(['ProductGrid', ...elements]);
    expect(withProduct.shopElements?.components ?? []).toEqual([]);
    expect(onProductPage.shopBlocks!.components).not.toContain('ProductTitle');
  });

  it('hides the site layout and the blocks that sections replace', () => {
    const c = cats(true);
    expect(c.system).toMatchObject({ visible: false, components: ['ShopContent'] });
    expect(c.hidden).toMatchObject({ visible: false, components: ['Header', 'Footer', 'Banner', 'RichText', 'ContactForm'] });
  });

  it('shows a block in exactly one visible category, and the primitives in none other than theirs', () => {
    const shown = Object.values(cats(true)).filter((c) => c.visible !== false).flatMap((c) => c.components ?? []);
    for (const type of [...PRIMITIVE_TYPES, ...SECTION_TYPES]) expect(shown.filter((x) => x === type), type).toHaveLength(1);
  });
});

describe('ProductGrid old price', () => {
  it('strikes the old price only when it is above the price', () => {
    const html = renderToStaticMarkup(
      <ProductGrid collectionId="c" limit={4} columns={2} products={[{ id: 'a', name: 'A', price: 10, compareAtPrice: 15 }, { id: 'b', name: 'B', price: 10, compareAtPrice: 10 }]} />,
    );
    expect(html).toContain('<s class="');
    expect(html.match(/<s /g)).toHaveLength(1);
    expect(html).toContain('15.00');
  });
});
