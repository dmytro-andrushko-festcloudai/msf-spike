import { z } from 'zod';
import type { ReactNode } from 'react';
import type { Config, Field, Fields } from '@puckeditor/core';
import { ALL_BLOCK_TYPES, BLOCK_TYPES, CART_BLOCK, layoutPartOf, PRIMITIVE_TYPES, PRODUCT_ELEMENT_TYPES, SECTION_TYPES, SITE_PART_TYPES, blockDefinitions, type BlockType } from '@msf/block-schema';
import type { ProductCardData } from './product-list/product-card';
import { DEMO_CARDS } from './product-list/demo';
import { blockComponents, primitiveComponents } from './components';
import type { LanguageLink } from './layout/language-switcher';
import type { MediaFacts } from './primitives/image';
import type { MediaApi } from './editor/media-picker';
import type { CartView } from './cart/cart-block';
import { DEMO_PRODUCT, type ProductContext } from './product/context';
import { sectionTree, stripIds } from './sections';
import { AdaptiveGroup } from './editor/adaptive-field';
import { nameForField } from './editor/field-name';
import { BLOCK_FIELD_LABELS, FIELD_LABELS, styleGroupsOf } from './editor/style-fields';

export interface SiteContacts {
  email?: string;
  phone?: string;
}

export interface BlockContext {
  /**
   * The products a grid shows, in the host's order. `collectionId` is what the page stored; a host that knows its
   * site ignores it.
   */
  products: (collectionId: string) => ProductCardData[];
  /** A site with a catalog: product cards link to their page and can be added to the cart. */
  shop?: boolean;
  /** The working part of a system shop page; only the public site has one to give. */
  shopContent?: (view: CartView) => ReactNode;
  /** The product the page is about. The editor shows a demo one without it. */
  product?: ProductContext;
  /** The editor's way to the site's image library; without it the panel says the library is not available. */
  mediaApi?: MediaApi;
  /** The site's theme; the panel offers its colours first. Anything that is not a theme counts as the default one. */
  theme?: unknown;
  /** Origin of the storefront, for an editor on another origin that cannot reach `/media/...` itself. */
  mediaBase?: string;
  /** What the page's library images are, by `mediaId`; an image without an entry shows without a size. */
  media?: Record<string, MediaFacts>;
  /** The contacts of the site's published settings, for the Text blocks that show them. Plain strings only. */
  site?: SiteContacts;
  /** The language of the visitor-facing texts and of prices; the site's default one. */
  locale: string;
  /** Goes before the address of a page of the site in this language (`/en`); empty in the default language. */
  pathPrefix?: string;
  /** The page shown is the home page of the site, for what the header does only there. */
  home?: boolean;
  /** The published languages with this page's address in each, for the Language Switcher; the editor has none and shows an example. */
  languages?: LanguageLink[];
  /** The name of the site, for the header's logo link when the logo is not a picture. */
  siteName?: string;
  /** Offers the Shop Elements in the editor's Blocks tab. */
  productPage?: boolean;
  // Canvas rendering: hands Puck's dragRef to the primitives and lets the custom CSS follow edits.
  // Left false for RSC and the public site, where no function may cross the boundary.
  editor: boolean;
}

interface JsonSchemaNode {
  type?: string;
  const?: string | number;
  enum?: (string | number)[];
  anyOf?: JsonSchemaNode[];
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
  maxLength?: number;
  additionalProperties?: unknown;
}

const LONG_TEXT_KEYS = new Set(['body', 'answer', 'text', 'customCss']);
const RADIO_KEYS = new Set(['widthMode', 'heightMode']);
const YES_NO = [
  { label: 'Yes', value: true },
  { label: 'No', value: false },
];

const HEADER_SCROLL_LABELS: Record<string, string> = {
  static: 'Scrolls away with the page',
  sticky: 'Stays at the top',
  autoHide: 'Hides when scrolling down, shows when scrolling up',
};

const OVERLAY_LABELS: Record<string, string> = { off: 'Off', home: 'Home page only', all: 'All pages' };
const AFTER_SCROLL_LABELS: Record<string, string> = { solid: 'Becomes solid', transparent: 'Stays transparent' };
const TEXT_COLOR_LABELS: Record<string, string> = { light: 'Light', dark: 'Dark' };

const SOURCE_LABELS: Record<string, string> = {
  'product.name': 'Product name',
  'product.price': 'Price',
  'product.compareAtPrice': 'Old price',
  'product.description': 'Product description',
  'product.sku': 'Product code',
  'product.stockStatus': 'Availability',
  'product.image': 'Product photo',
  'product.discount': 'Discount',
  'product.trail': 'Path to the product',
  'site.email': 'Site e-mail',
  'site.phone': 'Site phone',
  'item.title': 'Item title',
  'item.text': 'Item text',
  'item.image': 'Item picture',
};

function optionsOf(node: JsonSchemaNode) {
  if (node.const !== undefined) return [{ label: String(node.const), value: node.const }];
  const values = node.enum ?? node.anyOf?.map((n) => n.const);
  if (!values || values.some((v) => v === undefined)) return null;
  return (values as (string | number)[]).map((v) => ({ label: String(v), value: v }));
}

// An array of unconstrained items can only hold nested blocks (Stack.children); arrays of records stay `array` fields.
function isFreeFormList(node: JsonSchemaNode): boolean {
  return node.type === 'array' && !node.items?.properties && !node.items?.type;
}

function fieldFor(key: string, node: JsonSchemaNode, labels?: Record<string, string>): Field {
  const options = optionsOf(node);
  if (options) return { type: RADIO_KEYS.has(key) ? 'radio' : 'select', label: key, options: key === 'source' ? options.map((o) => ({ ...o, label: SOURCE_LABELS[o.label] ?? o.label })) : key === 'headerScroll' ? options.map((o) => ({ ...o, label: HEADER_SCROLL_LABELS[o.label] ?? o.label })) : key === 'overlay' ? options.map((o) => ({ ...o, label: OVERLAY_LABELS[o.label] ?? o.label })) : key === 'textColor' ? options.map((o) => ({ ...o, label: TEXT_COLOR_LABELS[o.label] ?? o.label })) : key === 'afterScroll' ? options.map((o) => ({ ...o, label: AFTER_SCROLL_LABELS[o.label] ?? o.label })) : options };
  if (node.type === 'boolean') return { type: 'radio', label: key, options: YES_NO };
  if (node.type === 'number' || node.type === 'integer') return { type: 'number', label: key };
  if (node.type === 'array' && node.items?.properties) {
    return {
      type: 'array',
      label: key,
      arrayFields: fieldsFor(node.items.properties, true, labels) as never,
    };
  }
  return { type: LONG_TEXT_KEYS.has(key) ? 'textarea' : 'text', label: key };
}

const FIELD_TYPES: ReadonlySet<string> = new Set(['Input', 'Select', 'Checkbox', 'Switcher']);
const isProductType = (type: string) => (PRODUCT_ELEMENT_TYPES as readonly string[]).includes(type);

function fieldsFor(properties: Record<string, JsonSchemaNode>, labelled = false, labels?: Record<string, string>): Fields {
  const fields: Record<string, Field> = {};
  for (const [key, node] of Object.entries(properties)) {
    if (key === 'adaptive') continue; // per-breakpoint overrides get their own editor UI
    const field = isFreeFormList(node) ? { type: 'slot', allow: [...ALL_BLOCK_TYPES] } : fieldFor(key, node, labels);
    fields[key] = (labelled && 'label' in field ? { ...field, label: labels?.[key] ?? FIELD_LABELS[key] ?? key } : field) as Field;
  }
  return fields as Fields;
}

function fieldsOfBlock(type: BlockType): Fields {
  const json = z.toJSONSchema(blockDefinitions[type].schema) as JsonSchemaNode;
  const fields = fieldsFor(json.properties ?? {}, false, BLOCK_FIELD_LABELS[type]) as Record<string, Field>;
  // Each system page keeps the view it was made with.
  if (type === CART_BLOCK) delete fields.view;
  return fields as Fields;
}

// Each right-panel section is one custom field registered under its first prop: the field renders every key of
// the section itself (routed to the canvas device) and Puck only needs one entry per section. The slot stays a plain field.
function groupedFields(type: BlockType, plain: Fields, productPage: boolean, mediaApi?: MediaApi, theme?: unknown): Fields {
  const fields: Record<string, Field> = {};
  for (const group of styleGroupsOf(type)) {
    fields[group.keys[0]!] = {
      type: 'custom',
      label: group.title,
      render: () => <AdaptiveGroup type={type} groupId={group.id} fields={plain as Record<string, Field>} productPage={productPage} mediaApi={mediaApi} theme={theme} />,
    };
  }
  for (const [key, field] of Object.entries(plain)) if ((field as Field).type === 'slot') fields[key] = field as Field;
  return fields as Fields;
}

const noProducts: BlockContext = { products: () => [], shop: false, locale: 'en', editor: false };

export function buildPuckConfig(ctx: Partial<BlockContext> = {}): Config {
  const { products, shop, shopContent, editor, productPage, locale, pathPrefix, home, languages, siteName, media, mediaApi, mediaBase, theme, site, ...rest } = { ...noProducts, ...ctx };
  const product = rest.product ?? (editor ? DEMO_PRODUCT : undefined);
  const components: Record<string, unknown> = {};

  for (const type of BLOCK_TYPES) {
    const def = blockDefinitions[type];
    const fields = fieldsOfBlock(type);
    const keys = Object.keys(fields);
    const Component = blockComponents[type];

    components[type] = {
      label: def.label,
      fields,
      defaultProps: def.defaults,
      // Puck passes `id` and `puck` (with functions) to render; client components cannot receive those across the RSC boundary.
      render: (props: Record<string, unknown>) => {
        const own = Object.fromEntries(keys.map((k) => [k, props[k]]));
        // A new product starts the gallery and the quantity afresh.
        if (isProductType(type)) return <Component key={product?.id} {...own} product={product} locale={locale} editor={editor} />;
        return <Component {...own} />;
      },
    };
  }

  for (const type of PRIMITIVE_TYPES) {
    const def = blockDefinitions[type];
    const plain = fieldsOfBlock(type);
    const keys = [...Object.keys(plain), 'adaptive', ...(type === CART_BLOCK ? ['view'] : [])];
    const Component = primitiveComponents[type];

    components[type] = {
      label: def.label,
      fields: editor ? groupedFields(type, plain, Boolean(productPage), mediaApi, theme) : plain,
      defaultProps: def.defaults,
      inline: true,
      ...(type === CART_BLOCK ? { permissions: { delete: false, duplicate: false, insert: false } } : {}),
      // The owner never types a field name: it comes from the label, among the fields next to this one.
      ...(editor && FIELD_TYPES.has(type)
        ? {
            resolveData: (data: { props: { id: string; name?: unknown; label?: unknown } }, { parent }: { parent: { props: Record<string, unknown> } | null }) => {
              const slot = parent?.props.children;
              const next = nameForField(data.props, Array.isArray(slot) ? (slot as { props: { id: unknown; name?: unknown } }[]) : []);
              return next ? { props: { name: next.name } } : {};
            },
          }
        : {}),
      // The site's header and footer are Stacks found by their reserved ids; a page hides them instead of removing them.
      ...(type === 'Stack' ? { resolvePermissions: (data: { props: { id: string } }) => (layoutPartOf(data) ? { delete: false, duplicate: false } : {}) } : {}),
      // `puck` and its functions never reach the component, except dragRef in the editor; RSC renders without it.
      render: ({ id, puck, ...props }: Record<string, unknown> & { id: string; puck?: { dragRef?: unknown } }) => {
        const own = Object.fromEntries(keys.filter((k) => k in props).map((k) => [k, props[k]]));
        const mediaOf = type === 'Image' && typeof props.mediaId === 'string' ? media?.[props.mediaId] : undefined;
        const bound = type === 'Image' ? { product: props.product ?? product, locale, media: mediaOf, mediaBase } : type === 'Form' ? { mediaBase, locale } : type === 'Stack' || type === 'Grid' ? { mediaBase } : type === CART_BLOCK ? { content: shopContent?.(props.view as CartView), locale } : type === 'ProductList' ? { products: editor && products('').length === 0 ? DEMO_CARDS : products(''), shop, locale, pathPrefix } : type === 'Text' ? { product: props.product ?? product, locale, site } : type === 'Button' || type === 'Badge' ? { product: props.product ?? product, locale } : type === 'LanguageSwitcher' ? { languages, locale } : type === 'SiteHeader' ? { languages, locale, siteName, mediaBase, pathPrefix, home } : type === 'SiteFooter' ? { languages, locale, siteName, mediaBase, pathPrefix, site } : type === 'Breadcrumbs' ? { product: props.product ?? product, locale, pathPrefix } : {};
        return <Component {...own} {...bound} id={id} editor={editor} dragRef={editor ? (puck?.dragRef ?? null) : null} />;
      },
    };
  }

  for (const type of SECTION_TYPES) {
    const def = blockDefinitions[type];
    const plain = fieldsOfBlock(type);
    const keys = [...Object.keys(plain), 'adaptive'];
    const Component = primitiveComponents.Stack;
    // Puck gives ids to slot items that have none, so the stored tree carries no ids and every insertion gets its own.
    const { id: _id, ...rootProps } = (stripIds(sectionTree(type))[0] as { props: Record<string, unknown> }).props as Record<string, unknown>;

    components[type] = {
      label: def.label,
      fields: editor ? groupedFields(type, plain, Boolean(productPage), mediaApi, theme) : plain,
      defaultProps: rootProps,
      inline: true,
      render: ({ id, puck, ...props }: Record<string, unknown> & { id: string; puck?: { dragRef?: unknown } }) => {
        const own = Object.fromEntries(keys.filter((k) => k in props).map((k) => [k, props[k]]));
        return <Component {...own} id={id} mediaBase={mediaBase} editor={editor} dragRef={editor ? (puck?.dragRef ?? null) : null} />;
      },
    };
  }

  // Every component must be listed: Puck puts the rest into an "other" category.
  const productTypes: string[] = [...PRODUCT_ELEMENT_TYPES];
  // The palette of the plan: a block appears in the category of its kind, and only blocks that exist are listed.
  // The product elements join ShopBlocks on the product page until ProductList and the base blocks replace them.
  const categories: Record<string, { title: string; components: string[]; visible?: boolean }> = {
    basic: { title: 'Basic Elements', components: ['Text', 'Button', 'Image', 'Link', 'Icon', 'Iframe', 'Breadcrumbs', 'Badge', 'Divider'] },
    forms: { title: 'Form Inputs', components: ['Form', 'Input', 'Select', 'Checkbox', 'Switcher'] },
    // The ready header and footer are listed here and shown by the editor only in their own zone (palette-zone.tsx).
    layout: { title: 'Layout', components: ['Stack', 'Grid', 'Carousel', 'List', 'Modal', 'Accordion', 'LanguageSwitcher', ...SITE_PART_TYPES] },
    sections: { title: 'Sections', components: [...SECTION_TYPES] },
    shopBlocks: { title: 'ShopBlocks', components: ['ProductList', ...(productPage ? productTypes : [])] },
    shopElements: { title: 'Shop Elements', components: productPage ? [] : productTypes, visible: false },
    system: { title: 'System', components: [CART_BLOCK], visible: false },
  };

  const shown = (label: string) => ({
    type: 'radio' as const,
    label,
    options: [
      { label: 'Yes', value: false },
      { label: 'No', value: true },
    ],
  });
  const root = editor
    ? {
        fields: {
          title: { type: 'text', label: 'Page Title' },
          hideHeader: shown('Show header'),
          hideFooter: shown('Show footer'),
          seoTitle: { type: 'text', label: 'SEO Title' },
          description: { type: 'textarea', label: 'Meta Description' },
        },
        defaultProps: { hideHeader: false, hideFooter: false },
      }
    : undefined;

  return { components, categories, ...(root ? { root } : {}) } as unknown as Config;
}
