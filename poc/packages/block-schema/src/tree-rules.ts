import { GENERAL_METHODS, clickIssues, isAction, methodRegistry, type ClickProps } from './actions';
import { FORM_MAX_FIELDS, PAGE_MAX_FORMS } from './form-blocks';
import { LAYOUT_PARTS, layoutPartOf, type LayoutPart } from './layout-parts';
import { SITE_PART_TYPES, SITE_PART_ZONE } from './site-parts';
import { parseCustomCss } from './custom-css';
import { walkNodes, type PageNode, type ValidationIssue, type WalkInfo } from './validate';

/** Blocks that render their children once per item; a control inside one cannot name a single block to control. */
const REPEATING_TYPES: ReadonlySet<string> = new Set(['List']);

export interface TreeOptions {
  repeating?: ReadonlySet<string>;
}

const CLICKABLE_TYPES: ReadonlySet<string> = new Set(['Button', 'Image', 'Stack', 'Link', 'Icon']);

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

function isClickable(node: PageNode): boolean {
  if (!CLICKABLE_TYPES.has(node.type)) return false;
  const action = text(node.props.action);
  return text(node.props.href) !== undefined || (action !== undefined && action !== 'none');
}

/** Rules that need the whole page: targets, anchors, nesting of clickable blocks, forms. */
export function validateTree(content: PageNode[], options: TreeOptions = {}): ValidationIssue[] {
  const repeating = options.repeating ?? REPEATING_TYPES;
  const typeOfId = new Map<string, string>();
  const propsOfId = new Map<string, PageNode['props']>();
  walkNodes(content, (node) => {
    typeOfId.set(node.props.id, node.type);
    propsOfId.set(node.props.id, node.props);
  });

  // A number field a button can read: not one of the copies a repeated block draws, whose id would be shared.
  const numberFields = new Set<string>();
  const trail: PageNode[] = [];
  walkNodes(content, (node, info) => {
    trail.length = info.depth - 1;
    if (node.type === 'Input' && node.props.type === 'number' && !trail.some((a) => repeating.has(a.type))) numberFields.add(node.props.id);
    trail.push(node);
  });

  const issues: ValidationIssue[] = [];
  const ancestors: { node: PageNode; info: WalkInfo; clickable: boolean }[] = [];
  const reported = new Set<PageNode>();
  let openAtStart = false;
  let forms = 0;
  const readyCount: Record<LayoutPart, number> = { header: 0, footer: 0 };
  const namesOf = new Map<PageNode, Set<string>>();

  walkNodes(content, (node, info) => {
    ancestors.length = info.depth - 1;
    const { props } = node;
    const report = (field: string, message: string) => issues.push({ path: `${info.path}.props.${field}`, message });

    const part = layoutPartOf(node);
    if (part && (info.depth !== 1 || node.type !== 'Stack' || props.as !== LAYOUT_PARTS[part].as)) {
      report('id', `The site ${part} must be a container of type ${part} at the top of the page`);
    }

    if (props.headerScroll !== undefined && part !== 'header') {
      report('headerScroll', 'Scrolling behaviour can only be set on the site header');
    }
    if ((part === 'header' || node.type === 'SiteHeader') && typeof props.customCss === 'string' && clipsOverflow(props.customCss)) {
      report('customCss', 'Hiding or scrolling what overflows the header would cut off the menu and break a header that stays on top; remove the "overflow" lines');
    }
    if ((part === 'header' || node.type === 'SiteHeader') && typeof props.customCss === 'string' && setsPosition(props.customCss)) {
      report('customCss', 'The header stays at the top or scrolls away through the "When scrolling" setting; remove the "position" lines');
    }
    const ready = READY_BLOCKS[node.type];
    if (ready) {
      const zone = info.depth === 2 && info.parent ? layoutPartOf(info.parent) : undefined;
      if (zone !== ready.part) report('id', `The site ${ready.part} block can only be placed directly in the site ${ready.part}`);
      else if (readyCount[ready.part]++ > 0) report('id', `The site ${ready.part} can have only one ${ready.part} block`);
      if (text(props.logoSrc) !== undefined && !text(props.logoAlt)?.trim()) report('logoAlt', 'Describe the logo for screen readers');
    }

    if (node.type === 'Button' && !text(props.label)?.trim() && !text(props.ariaLabel)?.trim()) {
      report('ariaLabel', 'Add a label so screen readers can describe this button');
    }

    if (node.type === 'Image' && text(props.src) === undefined && text(props.source) === undefined) {
      report('src', 'Choose an image from the media library');
    }

    if (node.type === 'Icon' && isClickable(node) && !text(props.ariaLabel)?.trim()) {
      report('ariaLabel', 'Add a label so screen readers can describe this icon');
    }

    if (node.type === 'Input') inputIssues(props, report);
    if (node.type === 'Switcher' && text(props.defaultValue) && !(Array.isArray(props.options) && props.options.includes(props.defaultValue))) {
      report('defaultValue', 'Choose one of the options');
    }
    if ((node.type === 'Text' || node.type === 'Image') && typeof props.source === 'string' && props.source.startsWith('item.') && !ancestors.some((a) => a.node.type === 'List')) {
      report('source', 'Item data can only be used inside a list');
    }
    if (node.type === 'ProductList' && props.pagination === true && props.loadMore === true) {
      report('loadMore', 'Choose page buttons or Show more, not both');
    }
    if (node.type === 'ProductList' && props.layout === 'carousel' && (props.pagination === true || props.loadMore === true)) {
      report('layout', 'Page buttons and Show more work only in a grid');
    }
    if (node.type === 'List' && ancestors.some((a) => a.node.type === 'List')) {
      report('pageSize', 'A list cannot be placed inside another list');
    }
    if (node.type === 'Carousel' && ancestors.some((a) => a.node.type === 'Carousel')) {
      report('slidesPerView', 'A carousel cannot be placed inside another carousel');
    }
    if (node.type === 'Form') formIssues(node, ancestors, report);
    if (FIELD_TYPES.has(node.type)) {
      const holder = [...ancestors].reverse().find((x) => x.node.type === 'Form');
      if (holder) {
        const names = namesOf.get(holder.node) ?? new Set<string>();
        namesOf.set(holder.node, names);
        const name = text(props.name);
        if (name !== undefined && names.has(name)) report('name', 'Another field in this form has the same name; change it under Advanced');
        if (name !== undefined) names.add(name);
      }
    }
    if (FORBIDDEN_IN_FORM.has(node.type) && ancestors.some((a) => a.node.type === 'Form')) {
      report('id', 'A list, product list, cart or embedded frame cannot be placed in a form');
    }
    if (node.type === 'Modal') {
      if (ancestors.some((a) => a.node.type === 'Modal')) report('label', 'A popup cannot be placed inside another popup');
      if (props.openAtStart === true) {
        if (openAtStart) report('openAtStart', 'Only one popup can open when the page loads');
        openAtStart = true;
      }
    }
    if (node.type === 'Accordion' && typeof props.openItem === 'number' && !(Array.isArray(props.items) && props.openItem <= props.items.length)) {
      report('openItem', 'Choose one of the questions');
    }
    if (node.type === 'Checkbox') {
      if (text(props.linkLabel) && !text(props.href)) report('href', 'Add the link address too');
      if (text(props.href) && !text(props.linkLabel)) report('linkLabel', 'Add the link text too');
    }

    if (node.type === 'Breadcrumbs' && Array.isArray(props.items)) {
      props.items.forEach((step: { href?: unknown }, i) => {
        const to = text(step?.href);
        if (to?.startsWith('#') && !typeOfId.has(to.slice(1))) report(`items.${i}.href`, 'The block to scroll to is not on this page');
      });
    }

    if (CLICKABLE_TYPES.has(node.type)) {
      for (const issue of clickIssues(props as ClickProps)) report(issue.field, issue.message);
      checkClick(node, report);
    }

    const holder = nearestClickable(node, ancestors);
    if (holder && !reported.has(holder.node)) {
      reported.add(holder.node);
      const field = text(holder.node.props.href) ? 'href' : 'action';
      issues.push({ path: `${holder.info.path}.props.${field}`, message: 'A clickable container cannot hold buttons, links or inputs' });
    }

    ancestors.push({ node, info, clickable: isClickable(node) });
  });

  return issues;

  function formIssues(node: PageNode, above: { node: PageNode }[], report: (field: string, message: string) => void) {
    forms++;
    if (forms > PAGE_MAX_FORMS) report('displayName', `A page can have at most ${PAGE_MAX_FORMS} forms`);
    if (above.some((a) => a.node.type === 'Form')) report('displayName', 'A form cannot be placed inside another form');
    let fields = 0;
    let sends = 0;
    const visit = (nodes: unknown) => {
      if (!Array.isArray(nodes)) return;
      for (const child of nodes as PageNode[]) {
        if (child.type === 'Form') continue;
        if (FIELD_TYPES.has(child.type)) fields++;
        if (child.type === 'Button' && child.props.action === 'submit') sends++;
        visit(child.props.children);
      }
    };
    visit(node.props.children);
    if (fields === 0) report('children', 'Add at least one field to the form');
    if (fields > FORM_MAX_FIELDS) report('children', `A form can have at most ${FORM_MAX_FIELDS} fields`);
    if (sends === 0) report('children', 'Add a Send button');
    if (sends > 1) report('children', 'A form can have only one Send button');
  }

  function checkClick(node: PageNode, report: (field: string, message: string) => void) {
    const { props } = node;
    const action = text(props.action);
    const href = text(props.href);
    if (isAction(action) && (action === 'addToCart' || action === 'toggleWishlist') && node.type !== 'Button' && node.type !== 'Image') {
      report('action', 'Only a button or an image can do this');
    }
    if (action === 'submit') {
      if (node.type !== 'Button') report('action', 'Only a button can submit a form');
      else if (!ancestors.some((a) => a.node.type === 'Form')) report('action', 'A submit button must be inside a form');
    }
    if (href?.startsWith('#') && !typeOfId.has(href.slice(1))) {
      report('href', 'The block to scroll to is not on this page');
    }
    const quantityFrom = text(props.quantityFrom);
    if (quantityFrom !== undefined) {
      if (action !== 'addToCart') report('quantityFrom', 'A quantity field only works with Add to cart');
      else if (!numberFields.has(quantityFrom)) report('quantityFrom', 'Choose a number field on this page');
    }
    if (action === 'invoke') {
      const target = text(props.target);
      const method = text(props.method);
      if (target !== undefined && !typeOfId.has(target)) report('target', 'The block to control is not on this page');
      else if (target !== undefined && method !== undefined && !canDo(typeOfId.get(target)!, propsOfId.get(target)!, method)) {
        report('method', 'This block cannot do that');
      }
      if (ancestors.some((a) => repeating.has(a.node.type))) {
        report('action', 'A control inside a repeated block cannot control another block');
      }
    }
  }
}

const READY_BLOCKS: Partial<Record<string, { part: LayoutPart }>> = Object.fromEntries(SITE_PART_TYPES.map((type) => [type, { part: SITE_PART_ZONE[type] }]));

const FORBIDDEN_IN_FORM: ReadonlySet<string> = new Set(['List', 'ProductList', 'Cart', 'Iframe']);
const FIELD_TYPES: ReadonlySet<string> = new Set(['Input', 'Select', 'Checkbox', 'Switcher']);

const STEP_METHODS: ReadonlySet<string> = new Set(['stepUp', 'stepDown']);

function canDo(type: string, props: PageNode['props'], method: string): boolean {
  if ((GENERAL_METHODS as readonly string[]).includes(method)) return true;
  const own = (methodRegistry as Record<string, Record<string, unknown> | undefined>)[type];
  if (own === undefined || !Object.hasOwn(own, method)) return false;
  return !STEP_METHODS.has(method) || props.type === 'number';
}

const NUMBER_SETTINGS = ['min', 'max', 'step', 'stepper'] as const;

function inputIssues(props: PageNode['props'], report: (field: string, message: string) => void) {
  const number = props.type === 'number';
  const used = NUMBER_SETTINGS.find((key) => props[key] !== undefined);
  if (!number && used) report(used, 'Number settings need the Number type');
  if (number && typeof props.min === 'number' && typeof props.max === 'number' && props.min > props.max) {
    report('min', 'Smallest must not be larger than Largest');
  }
  if (props.multiline === true && props.type !== undefined && props.type !== 'text') report('multiline', 'A multi-line field is plain text');
  if (props.multiline !== true && props.rows !== undefined) report('rows', 'Rows apply to a multi-line field');
}

// A menu panel opens below the header, and a sticky header needs its ancestors not to clip, so the header takes no overflow rule but `visible`.
const clipsOverflow = (css: string) =>
  parseCustomCss(css).rules.some((rule) => rule.declarations.some((d) => d.prop.startsWith('overflow') && d.value.trim().toLowerCase() !== 'visible'));

// `position` on the header zone would replace what "When scrolling" sets and silently break a header that stays at the top; on the ready block it would undo the header over the first section.
const setsPosition = (css: string) => parseCustomCss(css).rules.some((rule) => rule.declarations.some((d) => d.prop === 'position'));

const INTERACTIVE_TYPES: ReadonlySet<string> = new Set(['Button', 'Input', 'Select', 'Checkbox', 'Switcher', 'Accordion', 'Form', 'Modal', 'Carousel', 'List', 'ProductList', 'Cart', 'LanguageSwitcher', 'SiteHeader', 'SiteFooter']);

function nearestClickable(node: PageNode, ancestors: { node: PageNode; info: WalkInfo; clickable: boolean }[]) {
  const inside = INTERACTIVE_TYPES.has(node.type) || isClickable(node);
  if (!inside) return undefined;
  for (let i = ancestors.length - 1; i >= 0; i--) if (ancestors[i]!.clickable) return ancestors[i]!;
  return undefined;
}
