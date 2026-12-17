import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PRIMITIVE_TYPES, SECTION_TYPES, blockDefinitions, advancedProps, alignProps, backgroundProps, identityProps, lookProps, sizeProps, spacingProps, type BlockType } from '@msf/block-schema';
import { BLOCK_FIELD_HINTS, FIELD_HINTS, HEADER_SCROLL_HINT, CUSTOM_CSS_HINT, FIELD_LABELS, labelOf, isFieldShown, GROUP_TITLES, SCOPE_LABELS, StyleGroupView, TABS, sectionsOf, applyEdit, cssIssues, displayValue, overriddenKeys, styleGroupsOf, type ControlProps } from './style-fields';
import { writeAt } from './write-at';
import { Segmented } from '@msf/editor-ui';
import { buildPuckConfig } from '../config';

type P = Record<string, unknown>;
const TYPES: BlockType[] = [...PRIMITIVE_TYPES, ...SECTION_TYPES];

describe('styleGroupsOf', () => {
  it('has the six groups in order with their English titles', () => {
    expect(Object.values(GROUP_TITLES)).toEqual(['General', 'Size', 'Alignment', 'Spacing', 'Look', 'Advanced']);
    expect(styleGroupsOf('Stack').map((g) => g.title)).toEqual(['General', 'Size', 'Alignment', 'Spacing', 'Look', 'Advanced']);
  });

  it('puts every offered key of the block in exactly one group (no key lost, none twice), children and adaptive excluded', () => {
    for (const type of TYPES) {
      // The click fields are written by the On click control, which takes the place of all of them.
      const container = type === 'Stack' || type === 'Form' || (SECTION_TYPES as readonly string[]).includes(type);
      const all = (blockDefinitions[type].schema as unknown as { shape: P }).shape;
      const shape = Object.keys(all).filter(
        (k) => k !== 'adaptive' && k !== 'children' && k !== 'mediaId' && (container || !['horizontalAlign', 'verticalAlign'].includes(k)) &&
          !('action' in all && ['href', 'newTab', 'action', 'target', 'method', 'arg', 'quantityFrom'].includes(k)),
      );
      const grouped = styleGroupsOf(type).flatMap((g) => g.keys).filter((k) => k !== 'onClick' && k !== 'formName');
      expect([...grouped].sort(), type).toEqual([...shape].sort());
      expect(new Set(grouped).size).toBe(grouped.length);
    }
  });

  it('maps the Meta4 sections: own fields, size, alignment, spacing, look, extra', () => {
    const keys = (type: BlockType, title: string) => styleGroupsOf(type).find((g) => g.title === title)?.keys;
    expect(keys('Stack', 'General')).toEqual(['as', 'direction', 'gap', 'wrap', 'headerScroll', 'ariaLabel', 'onClick']);
    expect(keys('Stack', 'Size')).toEqual(['widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight']);
    expect(keys('Stack', 'Alignment')).toEqual(['horizontalAlign', 'verticalAlign']);
    expect(keys('Stack', 'Spacing')).toEqual(['padding', 'margin']);
    expect(keys('Stack', 'Look')).toEqual(['bgColor', 'borderColor', 'borderRadius', 'backgroundImage', 'overlay', 'hidden']);
    expect(keys('Text', 'Look')).toEqual(['bgColor', 'borderColor', 'borderRadius', 'hidden']);
    expect(sectionsOf('Image').flatMap((s) => s.keys)).not.toContain('mediaId');
    expect(keys('Stack', 'Advanced')).toEqual(['customCss', 'displayName']);
    expect(keys('Text', 'General')).toEqual(['text', 'variant', 'source', 'color', 'align']);
    expect(keys('Button', 'General')).toEqual(['label', 'ariaLabel', 'variant', 'size', 'onClick']);
  });

  it('puts the name of a form with its messages, where it cannot be missed, and not under Advanced', () => {
    const keys = (title: string) => styleGroupsOf('Form').find((g) => g.title === title)?.keys;
    expect(keys('General')?.[0]).toBe('displayName');
    expect(keys('General')).toEqual(expect.arrayContaining(['successMessage', 'errorMessage', 'redirectTo']));
    expect(keys('Advanced')).toEqual(['customCss']);
  });

  it('asks for the form name as "Form name" with a hint, on the Form and on the Contact form section that wraps one', () => {
    for (const type of ['Form', 'ContactSection'] as const) {
      const key = type === 'Form' ? 'displayName' : 'formName';
      expect(styleGroupsOf(type)[0]!.keys[0], type).toBe(key);
      expect(labelOf(type, key), type).toBe('Form name');
      expect(styleGroupsOf(type)[0]!.hints?.[key], type).toBe('Shown in the list of answers so you can tell your forms apart');
    }
    expect(styleGroupsOf('Stack').flatMap((g) => g.keys)).not.toContain('formName');
  });

  it('puts On click on the blocks that can be clicked, and nowhere else', () => {
    for (const type of TYPES) {
      const has = styleGroupsOf(type).flatMap((g) => g.keys).includes('onClick');
      expect(has, type).toBe(type === 'Stack' || type === 'Button' || type === 'Image' || type === 'Link' || type === 'Icon' || (SECTION_TYPES as readonly string[]).includes(type));
    }
  });

  it('shows the alignment group only for containers, and sections use the Stack groups', () => {
    for (const type of ['Text', 'Button', 'Input', 'Image'] as const) {
      expect(styleGroupsOf(type).map((g) => g.title), type).not.toContain('Alignment');
    }
    for (const type of SECTION_TYPES.filter((t) => t !== 'ContactSection')) expect(styleGroupsOf(type)).toEqual(styleGroupsOf('Stack'));
  });

  it('uses only keys of the Task 2 field sets for size, spacing, look and extra', () => {
    const known = new Set(
      [sizeProps, alignProps, spacingProps, lookProps, backgroundProps, advancedProps, identityProps].flatMap((set) => Object.keys(set)),
    );
    for (const g of styleGroupsOf('Stack').slice(1)) for (const key of g.keys) expect(known.has(key), key).toBe(true);
  });
});

describe('applyEdit', () => {
  const stack = (extra: P = {}): P => ({ id: 's', as: 'div', direction: 'column', children: [], ...extra });

  it('writes a valid value at desktop to the root and at tablet under adaptive', () => {
    expect(applyEdit('Stack', stack(), 'desktop', 'padding', '8px 4px')).toEqual({ props: stack({ padding: '8px 4px' }) });
    expect(applyEdit('Stack', stack(), 'tablet', 'padding', '8px')).toEqual({ props: stack({ adaptive: { tablet: { padding: '8px' } } }) });
  });

  it.each([
    ['padding', '12', 'Spacing'],
    ['padding', '1px 2px 3px 4px 5px', 'Spacing'],
    ['width', '1e3px', 'Size'],
    ['gap', 'calc(1px)', 'Size'],
    ['bgColor', 'red', 'Colour'],
    ['borderColor', 'url(x)', 'Colour'],
    ['borderRadius', '4', 'Size'],
  ])('refuses %s = %j with the schema message and writes nothing', (key, raw, start) => {
    const props = stack();
    const result = applyEdit('Stack', props, 'tablet', key, raw);
    expect(result.error).toMatch(new RegExp(`^${start}`));
    expect(result.props).toBe(props);
  });

  it('shows the message of the Task 2 schema, not a generic one', () => {
    expect(applyEdit('Stack', stack(), 'desktop', 'bgColor', 'red').error).toBe(
      'Colour: use a theme colour, #rrggbb or rgb(...)',
    );
  });

  it('accepts var(--color-*), rgb() and hex', () => {
    for (const raw of ['var(--color-primary-default)', 'rgb(1, 2, 3)', '#abc', '#aabbccdd']) {
      expect(applyEdit('Stack', stack(), 'desktop', 'bgColor', raw).error, raw).toBeUndefined();
    }
  });

  it('removes an optional key for an empty value and refuses an empty required one', () => {
    expect(applyEdit('Stack', stack({ gap: '4px' }), 'desktop', 'gap', '')).toEqual({ props: stack() });
    const text = { id: 't', text: 'x' };
    expect(applyEdit('Text', text, 'desktop', 'text', '').error).toBe('Required field');
    expect(applyEdit('Text', text, 'desktop', 'text', '').props).toBe(text);
  });

  it('removes the tablet value when it equals the inherited one, counting the schema default', () => {
    const props = stack({ adaptive: { tablet: { direction: 'row' } } });
    expect(applyEdit('Stack', props, 'tablet', 'direction', 'column')).toEqual({ props: stack() });
    const unset = { id: 's', children: [] };
    expect(applyEdit('Stack', unset, 'mobile', 'direction', 'column')).toEqual({ props: unset });
  });

  it('writes a non-adaptive key to the root even at mobile, and booleans as booleans', () => {
    expect(applyEdit('Stack', stack(), 'mobile', 'bgColor', '#fff')).toEqual({ props: stack({ bgColor: '#fff' }) });
    expect(applyEdit('Stack', stack(), 'mobile', 'wrap', true)).toEqual({ props: stack({ adaptive: { mobile: { wrap: true } } }) });
  });

  it('refuses an enum value outside the schema', () => {
    expect(applyEdit('Stack', stack(), 'desktop', 'direction', 'diagonal').error).toBeTruthy();
  });

  it('writes customCss text, with issues or not, and refuses only an over-long one', () => {
    const css = 'color:red;&:hover{width:url(x)};height:1px';
    expect(applyEdit('Stack', stack(), 'desktop', 'customCss', css)).toEqual({ props: stack({ customCss: css }) });
    expect(applyEdit('Stack', stack(), 'desktop', 'customCss', 'a'.repeat(2001)).error).toBeTruthy();
  });

  it('works for a section type as for a Stack', () => {
    expect(applyEdit('HeroSection', { id: 'h', as: 'section' }, 'mobile', 'padding', '2px').props).toEqual({
      id: 'h',
      as: 'section',
      adaptive: { mobile: { padding: '2px' } },
    });
  });
});

describe('cssIssues', () => {
  it('is empty for valid css and lists every issue with its message', () => {
    expect(cssIssues('color: red; &:hover { opacity: .9 }')).toEqual([]);
    const issues = cssIssues('color:red;&:hover{width:url(x)};height:1px');
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((m) => typeof m === 'string' && m.length > 0)).toBe(true);
    const many = cssIssues('& { position: fixed; z-index: 99; unknown-prop: 1 }');
    expect(many.length).toBeGreaterThanOrEqual(3);
    expect(new Set(many).size).toBe(many.length);
  });
});

describe('StyleGroupView', () => {
  const Control = ({ fieldKey, value }: ControlProps) => <i data-control={fieldKey}>{String(value ?? '')}</i>;
  const group = (type: BlockType, title: string) => styleGroupsOf(type).find((g) => g.title === title)!;
  const view = (props: Partial<Parameters<typeof StyleGroupView>[0]> & { group: ReturnType<typeof group> }) =>
    renderToStaticMarkup(
      <StyleGroupView device="desktop" values={{}} errors={{}} overridden={[]} Control={Control} onChange={() => {}} onReset={() => {}} {...props} />,
    );

  it('renders the title and one row per key with a control', () => {
    const html = view({ group: group('Stack', 'Spacing'), values: { padding: '4px' } });
    expect(html).toContain('Spacing');
    expect(html).toContain('data-field="padding"');
    expect(html).toContain('data-field="margin"');
    expect(html).toContain('<i data-control="padding">4px</i>');
  });

  it('shows the error of a rejected value next to its field', () => {
    const html = view({ group: group('Stack', 'Spacing'), errors: { padding: 'Spacing: 1 to 4 sizes separated by single spaces' } });
    expect(html).toMatch(/data-field="padding"[^]*role="alert"[^>]*>Spacing: 1 to 4 sizes separated by single spaces</);
    expect(html.match(/role="alert"/g)).toHaveLength(1);
  });

  it('marks fields that are written to the root at tablet as shared, and offers a reset for overridden adaptive ones', () => {
    const html = view({ group: group('Stack', 'Look'), device: 'tablet', overridden: ['hidden'] });
    expect(html).toMatch(/data-field="bgColor"[^>]*data-scope="all"/);
    expect(html).toMatch(/data-field="hidden"[^>]*data-scope="tablet"/);
    expect(html.match(/data-reset="/g)).toEqual(['data-reset="']);
    expect(html).toContain('data-reset="hidden"');
  });

  it('shows no device scope at desktop', () => {
    expect(view({ group: group('Stack', 'Look') })).not.toContain('data-scope');
  });

  it('lists every customCss issue with its message under the field', () => {
    const css = 'color:red;&:hover{width:url(x)};height:1px';
    const html = view({ group: group('Stack', 'Advanced'), values: { customCss: css } });
    const messages = cssIssues(css);
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) expect(html).toContain(m.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;'));
    expect(html.match(/<li/g)).toHaveLength(messages.length);
  });

  it('shows no issue list for valid customCss', () => {
    expect(view({ group: group('Stack', 'Advanced'), values: { customCss: 'color: red' } })).not.toContain('<li');
  });
});

describe('the Size section', () => {
  const Control = ({ fieldKey, value }: ControlProps) => <i data-control={fieldKey}>{String(value ?? '')}</i>;
  const size = () => styleGroupsOf('Stack').find((g) => g.id === 'size')!;
  const render = (values: P = {}, extra: Partial<Parameters<typeof StyleGroupView>[0]> = {}) =>
    renderToStaticMarkup(
      <StyleGroupView group={size()} device="desktop" values={values} errors={{}} overridden={[]} Control={Control} onChange={() => {}} onReset={() => {}} {...extra} />,
    );

  it('keeps the same eight keys for the panel', () => {
    expect(size().keys).toEqual(['widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight']);
  });

  it('shows Width and Height as one choice each with Fill, Hug and Fixed', () => {
    const html = render({ widthMode: 'hug', heightMode: 'fill' });
    expect(html).toMatch(/aria-label="Width"[^]*>Fill<[^]*>Hug<[^]*>Fixed</);
    expect(html).toMatch(/aria-label="Height"/);
    expect(html).toMatch(/aria-pressed="true"[^>]*data-value="hug"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*data-value="fill"/);
    expect(html).not.toContain('Width (mode)');
    expect(html).not.toContain('Height (mode)');
  });

  it('shows the number only for Fixed, per axis', () => {
    expect(render({ widthMode: 'hug', heightMode: 'fill' })).not.toMatch(/data-control="(width|height)"/);
    const width = render({ widthMode: 'fixed', width: '320px', heightMode: 'hug' });
    expect(width).toContain('<i data-control="width">320px</i>');
    expect(width).toContain('Fixed width');
    expect(width).not.toContain('data-control="height"');
    const height = render({ widthMode: 'fill', heightMode: 'fixed', height: '50%' });
    expect(height).toContain('<i data-control="height">50%</i>');
    expect(height).not.toContain('data-control="width"');
  });

  it('puts the limits in a collapsed Limits section, two compact fields per row', () => {
    const html = render({ widthMode: 'hug', minWidth: '10px' });
    expect(html).toMatch(/<div[^>]*data-closed=""[^>]*data-style-subgroup="limits"/);
    expect(html).toContain('Limits');
    expect(html).toContain('1 set');
    for (const key of ['minWidth', 'maxWidth', 'minHeight', 'maxHeight']) expect(html).toContain(`data-field="${key}"`);
    expect(html.match(/class="[^"]*pair[^"]*"/g)).toHaveLength(2);
    expect(html).toMatch(/Min width[^]*Max width[^]*Min height[^]*Max height/);
  });

  it('opens Limits when one of its values was refused, so the message is seen', () => {
    const html = render({}, { errors: { maxWidth: 'Size: 0, auto or a number with px, rem, em, %, vw, vh' } });
    expect(html).toMatch(/<div[^>]*data-open=""[^>]*data-style-subgroup="limits"/);
    expect(html).toContain('role="alert"');
  });

  it('hides a field the block does not offer', () => {
    const html = render({ widthMode: 'fixed' }, { visible: (key) => key !== 'width' && key !== 'minWidth' });
    expect(html).not.toContain('data-control="width"');
    expect(html).not.toContain('data-field="minWidth"');
    expect(html).toContain('data-field="maxWidth"');
  });

  it('offers a reset and the device badge for an overridden mode on a device', () => {
    const html = render({ widthMode: 'fill' }, { device: 'mobile', overridden: ['widthMode'] });
    expect(html).toMatch(/data-field="widthMode"[^>]*data-scope="mobile"/);
    expect(html).toContain('data-reset="widthMode"');
  });

  function find(node: ReactNode, test: (el: ReactElement<Record<string, unknown>>) => boolean): ReactElement<Record<string, unknown>>[] {
    if (Array.isArray(node)) return node.flatMap((n) => find(n, test));
    if (!isValidElement<Record<string, unknown>>(node)) return [];
    return [...(test(node) ? [node] : []), ...find(node.props.children as ReactNode, test)];
  }

  it('writes the same value as the old radio: the mode string, nothing else', () => {
    const onChange = vi.fn();
    const tree = StyleGroupView({ group: size(), device: 'desktop', values: { widthMode: 'hug' }, errors: {}, overridden: [], Control, onChange, onReset: () => {} });
    const choices = find(tree, (el) => el.type === Segmented);
    expect(choices.map((el) => el.props.label)).toEqual(['Width', 'Height']);
    for (const choice of choices) (choice.props.onValueChange as (value: string) => void)('fixed');
    expect(onChange.mock.calls).toEqual([
      ['widthMode', 'fixed'],
      ['heightMode', 'fixed'],
    ]);
  });

  it('stores exactly the schema values: mode and size keys only, nothing added', () => {
    const base = { id: 's' };
    const widthFixed = applyEdit('Stack', base, 'desktop', 'widthMode', 'fixed');
    expect(widthFixed.props).toEqual({ id: 's', widthMode: 'fixed' });
    const withWidth = applyEdit('Stack', widthFixed.props, 'desktop', 'width', '320px');
    expect(withWidth.props).toEqual({ id: 's', widthMode: 'fixed', width: '320px' });
    const limits = applyEdit('Stack', withWidth.props, 'desktop', 'minWidth', '100px');
    expect(applyEdit('Stack', limits.props, 'desktop', 'maxHeight', '80vh').props).toEqual({ id: 's', widthMode: 'fixed', width: '320px', minWidth: '100px', maxHeight: '80vh' });
    expect(applyEdit('Stack', base, 'mobile', 'widthMode', 'fill').props).toEqual({ id: 's', adaptive: { mobile: { widthMode: 'fill' } } });
    expect(applyEdit('Stack', base, 'desktop', 'width', 'wide').error).toBeTruthy();
  });

  it('keeps a stored size when the mode is switched away from Fixed', () => {
    const props = { id: 's', widthMode: 'fixed', width: '320px' };
    expect(applyEdit('Stack', props, 'desktop', 'widthMode', 'fill').props).toEqual({ id: 's', widthMode: 'fill', width: '320px' });
  });
});

describe('English labels', () => {
  it('has a label for every key the panel renders, for every primitive and section', () => {
    for (const type of TYPES) {
      for (const key of styleGroupsOf(type).flatMap((g) => g.keys)) {
        expect(FIELD_LABELS[key], `${type}.${key}`).toMatch(/^[A-Z][A-Za-z ().-]+$/);
      }
    }
  });

  it('uses no technical words in the labels of the form fields', () => {
    const technical = /\b(type|min|max|value|regex|json|href|id|css variable|default)\b/i;
    for (const type of ['Input', 'Select', 'Checkbox', 'Switcher'] as const) {
      for (const key of styleGroupsOf(type).filter((g) => g.id === 'properties').flatMap((g) => g.keys)) {
        expect(FIELD_LABELS[key], `${type}.${key}`).not.toMatch(technical);
      }
    }
  });

  it('uses no technical words in the labels of the layout containers', () => {
    const technical = /\b(id|method|target|slot|source|href|json|css variable|default|children|array)\b/i;
    for (const type of ['Accordion', 'Modal', 'Carousel', 'List'] as const) {
      for (const key of styleGroupsOf(type).filter((g) => g.id === 'properties').flatMap((g) => g.keys)) {
        expect(FIELD_LABELS[key], `${type}.${key}`).not.toMatch(technical);
      }
    }
  });

  it('uses the agreed names for the common keys', () => {
    expect(FIELD_LABELS).toMatchObject({
      widthMode: 'Width (mode)',
      width: 'Width',
      padding: 'Padding',
      margin: 'Margin',
      hidden: 'Hide',
      bgColor: 'Background colour',
      borderRadius: 'Border radius',
      customCss: 'Custom CSS',
    });
    expect(SCOPE_LABELS).toEqual({ all: 'all devices', tablet: 'tablet', mobile: 'mobile' });
  });

  it('renders the label and the scope badge instead of the prop name', () => {
    const Control = ({ fieldKey }: ControlProps) => <i data-control={fieldKey} />;
    const g = styleGroupsOf('Stack').find((x) => x.title === 'Spacing')!;
    const html = renderToStaticMarkup(
      <StyleGroupView group={g} device="mobile" values={{}} errors={{}} overridden={[]} Control={Control} onChange={() => {}} onReset={() => {}} />,
    );
    expect(html).toContain('Padding');
    expect(html).toContain('mobile');
    expect(html).toContain('Margin');
    expect(html).not.toMatch(/>padding</);
  });
});

describe('effective defaults and reset of radio fields', () => {
  it('shows what the block does when the prop is absent', () => {
    const stack = { id: 's', children: [] };
    expect(displayValue('Stack', stack, 'desktop', 'widthMode')).toBe('hug');
    expect(displayValue('Stack', stack, 'desktop', 'heightMode')).toBe('hug');
    expect(displayValue('Stack', stack, 'desktop', 'wrap')).toBe(false);
    expect(displayValue('Stack', stack, 'desktop', 'hidden')).toBe(false);
    expect(displayValue('Stack', stack, 'desktop', 'direction')).toBe('column');
    expect(displayValue('Stack', { ...stack, widthMode: 'fill' }, 'desktop', 'widthMode')).toBe('fill');
    expect(displayValue('Stack', { ...stack, adaptive: { mobile: { wrap: true } } }, 'mobile', 'wrap')).toBe(true);
    expect(displayValue('Stack', stack, 'desktop', 'gap')).toBeUndefined();
  });

  it('offers a reset at desktop for a radio that is set, and writeAt removes the key', () => {
    const props = { id: 's', widthMode: 'fill', wrap: true, padding: '4px' };
    expect(overriddenKeys(props, 'desktop', ['widthMode', 'heightMode', 'wrap', 'padding'])).toEqual(['widthMode', 'wrap']);
    expect(writeAt(props, 'desktop', 'widthMode', undefined)).toEqual({ id: 's', wrap: true, padding: '4px' });
    expect(overriddenKeys({ id: 's' }, 'desktop', ['widthMode'])).toEqual([]);
  });

  it('keeps the adaptive reset at tablet and mobile', () => {
    const props = { id: 's', widthMode: 'fill', adaptive: { tablet: { widthMode: 'hug' } } };
    expect(overriddenKeys(props, 'tablet', ['widthMode'])).toEqual(['widthMode']);
    expect(overriddenKeys(props, 'mobile', ['widthMode'])).toEqual([]);
  });
});

describe('sectionsOf', () => {
  const view = (type: BlockType) => sectionsOf(type).map((s) => `${s.tab}:${s.title}`);

  it('has the tabs Properties and Styles', () => {
    expect(TABS).toEqual(['properties', 'styles']);
  });

  it('puts General under Properties, and the rest under Styles', () => {
    expect(view('Button')).toEqual(['properties:General', 'styles:Size', 'styles:Spacing', 'styles:Look', 'styles:Advanced']);
    expect(view('Stack')).toEqual(['properties:General', 'styles:Size', 'styles:Alignment', 'styles:Spacing', 'styles:Look', 'styles:Advanced']);
  });

  it('gives each block only its own sets: a button has no alignment, an input has no On click', () => {
    expect(sectionsOf('Input').flatMap((s) => s.keys)).not.toContain('onClick');
    expect(sectionsOf('Input').flatMap((s) => s.keys)).not.toContain('horizontalAlign');
    const crumbs = applyEdit('Breadcrumbs', { id: 'b', items: [{ label: 'Home' }] }, 'desktop', 'items', [{ label: 'Home', href: '' }, { label: 'Shop', href: '/shop', _arrayId: 'x' }]);
    expect(crumbs.error).toBeUndefined();
    expect((crumbs.props as { items: unknown }).items).toEqual([{ label: 'Home' }, { label: 'Shop', href: '/shop' }]);
    expect(applyEdit('Breadcrumbs', { id: 'b', items: [{ label: 'Home' }] }, 'desktop', 'items', []).error).toBe('Add from 1 to 8 steps');
    const grid = sectionsOf('Grid');
    expect(grid.find((g) => g.id === 'properties')!.keys).toEqual(['columns', 'gap']);
    expect(grid.flatMap((g) => g.keys)).not.toContain('horizontalAlign');
    expect(sectionsOf('Text').flatMap((s) => s.keys)).toEqual(expect.arrayContaining(['color', 'align', 'padding']));
  });
});

describe('the Advanced section', () => {
  it('tells the owner that custom CSS is for fine-tuning only', () => {
    expect(CUSTOM_CSS_HINT).toBe('Only for fine-tuning; prefer the settings above');
  });

  it('says that the canvas does not show the scrolling behaviour, only for the header zone', () => {
    const group = styleGroupsOf('Stack').find((g) => g.keys.includes('headerScroll'))!;
    const props = { group, device: 'desktop' as const, values: {}, errors: {}, overridden: [], Control: () => null, onChange() {}, onReset() {} };
    expect(renderToStaticMarkup(<StyleGroupView {...props} visible={() => true} />)).toContain(HEADER_SCROLL_HINT);
    expect(renderToStaticMarkup(<StyleGroupView {...props} visible={(key) => key !== 'headerScroll'} />)).not.toContain(HEADER_SCROLL_HINT);
  });

  it('explains the cart and the language switcher of the ready header, so a switch that has nothing to show is not a mystery', () => {
    expect(FIELD_HINTS.showCart).toBe('Add products to show the cart');
    expect(FIELD_HINTS.showLanguageSwitcher).toBe('Add a second language to show this');
    const group = styleGroupsOf('SiteHeader').find((g) => g.keys.includes('showCart'))!;
    const props = { group, device: 'desktop' as const, values: {}, errors: {}, overridden: [], Control: () => null, onChange() {}, onReset() {} };
    const html = renderToStaticMarkup(<StyleGroupView {...props} />);
    expect(html).toContain('Add products to show the cart');
    expect(html).toContain('Add a second language to show this');
  });

  it('shows the hint above the custom CSS field', () => {
    const group = styleGroupsOf('Stack').find((g) => g.id === 'extra')!;
    const html = renderToStaticMarkup(
      <StyleGroupView group={group} device="desktop" values={{}} errors={{}} overridden={[]} Control={() => null} onChange={() => {}} onReset={() => {}} />,
    );
    expect(html).toContain(CUSTOM_CSS_HINT);
  });
});

describe('field messages', () => {
  it('say what to do, in plain words, when a value is refused', () => {
    const stack = { id: 's', as: 'div', direction: 'column', children: [] };
    expect(applyEdit('Stack', stack, 'desktop', 'padding', '8').error).toBe('Spacing: 1 to 4 sizes separated by single spaces');
    expect(applyEdit('Stack', stack, 'desktop', 'direction', 'diagonal').error).toBe('This value is not valid. Check it and try again.');
  });
});

describe('Input settings in the panel', () => {
  const keys = (title: string) => styleGroupsOf('Input').find((g) => g.title === title)?.keys;

  it('keeps the field name out of the way, in Advanced', () => {
    expect(keys('General')).toEqual(['label', 'type', 'multiline', 'rows', 'min', 'max', 'step', 'stepper', 'placeholder', 'required']);
    expect(keys('Advanced')).toEqual(['customCss', 'displayName', 'name']);
  });

  it('names the new settings in plain words', () => {
    expect(FIELD_LABELS).toMatchObject({ multiline: 'Multi-line', rows: 'Rows', min: 'Smallest', max: 'Largest', step: 'Step', stepper: 'Number buttons', name: 'Field name' });
  });

  it('shows Rows only for a multi-line field, and the number settings only for a number field', () => {
    const shown = (values: P, key: string) => isFieldShown('Input', values, key);
    expect(shown({ type: 'text' }, 'rows')).toBe(false);
    expect(shown({ type: 'text', multiline: true }, 'rows')).toBe(true);
    for (const key of ['min', 'max', 'step', 'stepper']) {
      expect(shown({ type: 'text' }, key), key).toBe(false);
      expect(shown({ type: 'email' }, key), key).toBe(false);
      expect(shown({ type: 'number' }, key), key).toBe(true);
    }
  });

  it('offers Multi-line only for plain text, so the choices never contradict each other', () => {
    expect(isFieldShown('Input', { type: 'text' }, 'multiline')).toBe(true);
    for (const type of ['email', 'tel', 'number']) expect(isFieldShown('Input', { type }, 'multiline'), type).toBe(false);
  });

  it('shows every other field of every block, and Input fields that are not conditional', () => {
    expect(isFieldShown('Input', { type: 'email' }, 'label')).toBe(true);
    expect(isFieldShown('Stack', {}, 'rows')).toBe(true);
    expect(isFieldShown('Stack', { id: 'site-header' }, 'headerScroll')).toBe(true);
    expect(isFieldShown('SiteFooter', { layout: 'wide' }, 'legalLinks')).toBe(true);
    for (const layout of ['columns', 'simple', undefined]) expect(isFieldShown('SiteFooter', { layout }, 'legalLinks'), String(layout)).toBe(false);
    expect(labelOf('SiteFooter', 'legalLinks')).toBe('Legal links');
    expect(BLOCK_FIELD_HINTS.SiteFooter!.legalLinks).toBe('Shown at the bottom, for example your terms and privacy policy');
    expect(isFieldShown('Stack', { id: 'hero' }, 'headerScroll')).toBe(false);
    expect(isFieldShown('Stack', { id: 'site-footer' }, 'headerScroll')).toBe(false);
    expect(isFieldShown('Text', {}, 'min')).toBe(true);
  });

  it('draws only the fields that are shown', () => {
    const group = styleGroupsOf('Input').find((g) => g.id === 'properties')!;
    const html = renderToStaticMarkup(
      <StyleGroupView group={group} device="desktop" values={{ type: 'text' }} errors={{}} overridden={[]} Control={({ fieldKey }) => <input data-control={fieldKey} />} visible={(key) => isFieldShown('Input', { type: 'text' }, key)} onChange={() => {}} onReset={() => {}} />,
    );
    expect(html).toContain('data-field="multiline"');
    for (const key of ['rows', 'min', 'max', 'step', 'stepper']) expect(html, key).not.toContain(`data-field="${key}"`);
  });
});

describe('the fields of the ready header and footer', () => {
  const keysOf = (schema: unknown, path = ''): string[] => {
    let node = schema as { unwrap?: () => unknown; element?: unknown; shape?: Record<string, unknown> };
    while (node?.unwrap) node = node.unwrap() as typeof node;
    if (node?.element) return keysOf(node.element, path);
    if (!node?.shape) return [];
    return Object.entries(node.shape).flatMap(([key, child]) => (key === 'adaptive' ? [] : [`${path}${key}`, ...keysOf(child, `${path}${key}.`)]));
  };

  it('read in plain words: none falls back to a raw key or to the screen reader label', () => {
    for (const type of ['SiteHeader', 'SiteFooter'] as const) {
      for (const path of keysOf(blockDefinitions[type].schema)) {
        const key = path.split('.').pop()!;
        expect(labelOf(type, key), `${type}.${path}`).not.toBe(key);
        expect(labelOf(type, key), `${type}.${path}`).not.toBe('Description for screen readers');
        expect(labelOf(type, key), `${type}.${path}`).toMatch(/^[A-Z][A-Za-z ().-]+$/);
      }
    }
  });

  it('names the nested fields by what the owner sees, and leaves other blocks alone', () => {
    expect(labelOf('SiteHeader', 'items')).toBe('Menu');
    expect(labelOf('SiteHeader', 'href')).toBe('Page or address');
    expect(labelOf('SiteFooter', 'links')).toBe('Links');
    expect(labelOf('SiteFooter', 'title')).toBe('Title');
    expect(labelOf('Iframe', 'title')).toBe('Description for screen readers');
    expect(labelOf('Link', 'href')).toBe('Link');
  });

  it('gives the nested fields of the Puck config the same labels', () => {
    const field = (type: string, key: string) => (buildPuckConfig({ editor: false }).components[type]!.fields as Record<string, { arrayFields?: Record<string, { label?: string }> }>)[key]!;
    expect(field('SiteHeader', 'items').arrayFields!.href!.label).toBe('Page or address');
    expect(field('SiteFooter', 'columns').arrayFields!.title!.label).toBe('Title');
  });
});

describe('the choice of what the header does after scrolling', () => {
  it('is named in plain words and offered only with the header over the section', () => {
    expect(labelOf('SiteHeader', 'afterScroll')).toBe('After scrolling');
    expect(styleGroupsOf('SiteHeader').find((g) => g.id === 'properties')!.keys).toContain('afterScroll');
    expect(isFieldShown('SiteHeader', { overlay: 'off' }, 'afterScroll')).toBe(false);
    expect(isFieldShown('SiteHeader', {}, 'afterScroll')).toBe(false);
    for (const overlay of ['home', 'all']) expect(isFieldShown('SiteHeader', { overlay }, 'afterScroll'), overlay).toBe(true);
  });

  it('offers the fade colour only for "Fades out", in plain words', () => {
    expect(labelOf('SiteHeader', 'fadeColor')).toBe('Fade colour');
    expect(isFieldShown('SiteHeader', { overlay: 'all', afterScroll: 'fade' }, 'fadeColor')).toBe(true);
    expect(isFieldShown('SiteHeader', { overlay: 'home', afterScroll: 'fade' }, 'fadeColor')).toBe(true);
    for (const values of [{ overlay: 'all', afterScroll: 'solid' }, { overlay: 'all', afterScroll: 'transparent' }, { overlay: 'all' }, { overlay: 'off', afterScroll: 'fade' }, {}]) expect(isFieldShown('SiteHeader', values, 'fadeColor'), JSON.stringify(values)).toBe(false);
    expect(styleGroupsOf('SiteHeader').find((g) => g.id === 'properties')!.keys).toContain('fadeColor');
  });

  it('says what the fade does, and warns about the menu only for "Stays transparent"', () => {
    const group = styleGroupsOf('SiteHeader').find((g) => g.keys.includes('afterScroll'))!;
    const view = (afterScroll: string) =>
      renderToStaticMarkup(<StyleGroupView group={group} device="desktop" values={{ overlay: 'all', afterScroll }} errors={{}} overridden={[]} Control={() => null} visible={() => true} onChange={() => {}} onReset={() => {}} onBlur={() => {}} onEnter={() => {}} />);
    expect(view('fade')).toContain('A soft gradient behind the menu keeps it readable over any content.');
    expect(view('fade')).not.toContain('only on a dark picture');
    expect(view('solid')).not.toContain('soft gradient');
  });

  it('warns about the menu only for "Stays transparent" (kept)', () => {
    const group = styleGroupsOf('SiteHeader').find((g) => g.keys.includes('afterScroll'))!;
    const view = (afterScroll: string) =>
      renderToStaticMarkup(<StyleGroupView group={group} device="desktop" values={{ overlay: 'all', afterScroll }} errors={{}} overridden={[]} Control={() => null} visible={() => true} onChange={() => {}} onReset={() => {}} onBlur={() => {}} onEnter={() => {}} />);
    expect(view('transparent')).toContain('The menu stays readable only on a dark picture.');
    expect(view('solid')).not.toContain('only on a dark picture');
  });
});

describe('the hint of the header over the first section', () => {
  const view = (type: 'SiteHeader' | 'Stack') => {
    const group = styleGroupsOf(type).find((g) => g.keys.includes('overlay'))!;
    return renderToStaticMarkup(<StyleGroupView group={group} device="desktop" values={{}} errors={{}} overridden={[]} Control={() => null} visible={() => true} onChange={() => {}} onReset={() => {}} onBlur={() => {}} onEnter={() => {}} />);
  };
  it('tells the owner to add top space, on the header only', () => {
    expect(view('SiteHeader')).toContain('Add some top space to that section');
    expect(view('Stack')).not.toContain('top space');
  });
});
