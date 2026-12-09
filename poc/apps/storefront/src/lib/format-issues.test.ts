import { describe, expect, it } from 'vitest';
import { formatIssues } from './format-issues';

const content = [
  { type: 'Banner', props: { id: 'b' } },
  { type: 'Stack', props: { id: 's', children: [{ type: 'Text', props: { id: 't1' } }, { type: 'Text', props: { id: 't2' } }, { type: 'Stack', props: { id: 'in', children: [{ type: 'Button', props: { id: 'x' } }] } }] } },
];
const issue = (path: string, message = 'Погано') => ({ path, message });

describe('formatIssues', () => {
  it('names a flat block by its type and 1-based position', () => {
    expect(formatIssues([issue('content.0.props.ctaHref')], { content })).toBe('Блок 1 (Banner): Погано');
  });

  it('follows the nested path through children', () => {
    expect(formatIssues([issue('content.1.props.children.1.props.customCss', 'Некоректна декларація "foo"')], { content })).toBe(
      'Блок 2 (Stack) → Блок 2 (Text): Некоректна декларація "foo"',
    );
    expect(formatIssues([issue('content.1.props.children.2.props.children.0.props.href')], { content })).toBe(
      'Блок 2 (Stack) → Блок 3 (Stack) → Блок 1 (Button): Погано',
    );
  });

  it('falls back to the raw dotted path when a node cannot be resolved', () => {
    expect(formatIssues([issue('content.7.props.padding')], { content })).toBe('content.7.props.padding: Погано');
    expect(formatIssues([issue('content.1.props.children.9.props.gap')], { content })).toBe('content.1.props.children.9.props.gap: Погано');
    expect(formatIssues([issue('root.props.title')], { content })).toBe('root.props.title: Погано');
    expect(formatIssues([issue('content.0.props.x')], null)).toBe('content.0.props.x: Погано');
  });

  it('shows the message alone for an empty path', () => {
    expect(formatIssues([issue('')], { content })).toBe('Погано');
  });

  it('shows the first issue and counts the rest', () => {
    const many = [issue('content.0.props.a', 'Перша'), issue('content.1.props.b'), issue('content.1.props.c')];
    expect(formatIssues(many, { content })).toBe('Блок 1 (Banner): Перша та ще 2');
  });

  it('returns an empty string without issues', () => {
    expect(formatIssues([], { content })).toBe('');
  });
});
