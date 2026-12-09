import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PRIMITIVE_TYPES, SECTION_TYPES, blockDefinitions, layoutFields, visualFields, type BlockType } from '@poc/block-schema';
import { GROUP_TITLES, StyleGroupView, applyEdit, cssIssues, styleGroupsOf, type ControlProps } from './style-fields';

type P = Record<string, unknown>;
const TYPES: BlockType[] = [...PRIMITIVE_TYPES, ...SECTION_TYPES];

describe('styleGroupsOf', () => {
  it('has the six groups in order with their Ukrainian titles', () => {
    expect(Object.values(GROUP_TITLES)).toEqual(['Властивості', 'Розмір', 'Вирівнювання', 'Відступи', 'Вигляд', 'Додатково']);
    expect(styleGroupsOf('Stack').map((g) => g.title)).toEqual(['Властивості', 'Розмір', 'Вирівнювання', 'Відступи', 'Вигляд', 'Додатково']);
  });

  it('puts every offered key of the block in exactly one group (no key lost, none twice), children and adaptive excluded', () => {
    for (const type of TYPES) {
      // Non-containers accept the alignment keys but ignore them (styleOf), so their panel does not offer them.
      const container = type === 'Stack' || (SECTION_TYPES as readonly string[]).includes(type);
      const shape = Object.keys((blockDefinitions[type].schema as unknown as { shape: P }).shape).filter(
        (k) => k !== 'adaptive' && k !== 'children' && (container || !['horizontalAlign', 'verticalAlign'].includes(k)),
      );
      const grouped = styleGroupsOf(type).flatMap((g) => g.keys);
      expect([...grouped].sort(), type).toEqual([...shape].sort());
      expect(new Set(grouped).size).toBe(grouped.length);
    }
  });

  it('maps the Meta4 sections: own fields, size, alignment, spacing, look, extra', () => {
    const keys = (type: BlockType, title: string) => styleGroupsOf(type).find((g) => g.title === title)?.keys;
    expect(keys('Stack', 'Властивості')).toEqual(['as', 'direction', 'gap', 'wrap']);
    expect(keys('Stack', 'Розмір')).toEqual(['widthMode', 'heightMode', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight']);
    expect(keys('Stack', 'Вирівнювання')).toEqual(['horizontalAlign', 'verticalAlign']);
    expect(keys('Stack', 'Відступи')).toEqual(['padding', 'margin']);
    expect(keys('Stack', 'Вигляд')).toEqual(['bgColor', 'borderColor', 'borderRadius', 'hidden']);
    expect(keys('Stack', 'Додатково')).toEqual(['customCss']);
    expect(keys('Text', 'Властивості')).toEqual(['text', 'variant', 'color', 'align']);
    expect(keys('Button', 'Властивості')).toEqual(['label', 'href', 'variant', 'size', 'type']);
  });

  it('shows the alignment group only for containers, and sections use the Stack groups', () => {
    for (const type of ['Text', 'Button', 'Input', 'Image'] as const) {
      expect(styleGroupsOf(type).map((g) => g.title), type).not.toContain('Вирівнювання');
    }
    for (const type of SECTION_TYPES) expect(styleGroupsOf(type)).toEqual(styleGroupsOf('Stack'));
  });

  it('uses only keys of the Task 2 field sets for size, spacing, look and extra', () => {
    const known = new Set([...Object.keys(layoutFields), ...Object.keys(visualFields)]);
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
    ['padding', '12', 'Відступ'],
    ['padding', '1px 2px 3px 4px 5px', 'Відступ'],
    ['width', '1e3px', 'Розмір'],
    ['gap', 'calc(1px)', 'Розмір'],
    ['bgColor', 'red', 'Колір'],
    ['borderColor', 'url(x)', 'Колір'],
    ['borderRadius', '4', 'Розмір'],
  ])('refuses %s = %j with the schema message and writes nothing', (key, raw, start) => {
    const props = stack();
    const result = applyEdit('Stack', props, 'tablet', key, raw);
    expect(result.error).toMatch(new RegExp(`^${start}`));
    expect(result.props).toBe(props);
  });

  it('shows the message of the Task 2 schema, not a generic one', () => {
    expect(applyEdit('Stack', stack(), 'desktop', 'bgColor', 'red').error).toBe(
      'Колір: #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() з числами або var(--color-<name>)',
    );
  });

  it('accepts var(--color-*), rgb() and hex', () => {
    for (const raw of ['var(--color-primary)', 'rgb(1, 2, 3)', '#abc', '#aabbccdd']) {
      expect(applyEdit('Stack', stack(), 'desktop', 'bgColor', raw).error, raw).toBeUndefined();
    }
  });

  it('removes an optional key for an empty value and refuses an empty required one', () => {
    expect(applyEdit('Stack', stack({ gap: '4px' }), 'desktop', 'gap', '')).toEqual({ props: stack() });
    const text = { id: 't', text: 'x' };
    expect(applyEdit('Text', text, 'desktop', 'text', '').error).toBe('Обовʼязкове поле');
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
    const html = view({ group: group('Stack', 'Відступи'), values: { padding: '4px' } });
    expect(html).toContain('Відступи');
    expect(html).toContain('data-field="padding"');
    expect(html).toContain('data-field="margin"');
    expect(html).toContain('<i data-control="padding">4px</i>');
  });

  it('shows the error of a rejected value next to its field', () => {
    const html = view({ group: group('Stack', 'Відступи'), errors: { padding: 'Відступ: від 1 до 4 розмірів через один пробіл' } });
    expect(html).toMatch(/data-field="padding"[^]*role="alert"[^>]*>Відступ: від 1 до 4 розмірів через один пробіл</);
    expect(html.match(/role="alert"/g)).toHaveLength(1);
  });

  it('marks fields that are written to the root at tablet as shared, and offers a reset for overridden adaptive ones', () => {
    const html = view({ group: group('Stack', 'Вигляд'), device: 'tablet', overridden: ['hidden'] });
    expect(html).toMatch(/data-field="bgColor"[^>]*data-scope="all"/);
    expect(html).toMatch(/data-field="hidden"[^>]*data-scope="tablet"/);
    expect(html.match(/data-reset="/g)).toEqual(['data-reset="']);
    expect(html).toContain('data-reset="hidden"');
  });

  it('shows no device scope at desktop', () => {
    expect(view({ group: group('Stack', 'Вигляд') })).not.toContain('data-scope');
  });

  it('lists every customCss issue with its message under the field', () => {
    const css = 'color:red;&:hover{width:url(x)};height:1px';
    const html = view({ group: group('Stack', 'Додатково'), values: { customCss: css } });
    const messages = cssIssues(css);
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) expect(html).toContain(m.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;'));
    expect(html.match(/<li/g)).toHaveLength(messages.length);
  });

  it('shows no issue list for valid customCss', () => {
    expect(view({ group: group('Stack', 'Додатково'), values: { customCss: 'color: red' } })).not.toContain('<li');
  });
});
