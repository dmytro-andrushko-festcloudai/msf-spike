import { describe, expect, it } from 'vitest';
import { formatIssues } from './format-issues';

const content = [
  { type: 'Divider', props: { id: 'b' } },
  { type: 'Stack', props: { id: 's', children: [{ type: 'Text', props: { id: 't1' } }, { type: 'Text', props: { id: 't2' } }, { type: 'Stack', props: { id: 'in', children: [{ type: 'Button', props: { id: 'x' } }] } }] } },
];
const issue = (path: string, message = 'Bad') => ({ path, message });

describe('formatIssues', () => {
  it('names a flat block by its type and 1-based position', () => {
    expect(formatIssues([issue('content.0.props.ctaHref')], { content })).toBe('Block 1 (Divider): Bad');
  });

  it('follows the nested path through children', () => {
    expect(formatIssues([issue('content.1.props.children.1.props.customCss', 'Invalid declaration "foo"')], { content })).toBe(
      'Block 2 (Stack) → Block 2 (Text): Invalid declaration "foo"',
    );
    expect(formatIssues([issue('content.1.props.children.2.props.children.0.props.href')], { content })).toBe(
      'Block 2 (Stack) → Block 3 (Stack) → Block 1 (Button): Bad',
    );
  });

  it('falls back to the raw dotted path when a node cannot be resolved', () => {
    expect(formatIssues([issue('content.7.props.padding')], { content })).toBe('content.7.props.padding: Bad');
    expect(formatIssues([issue('content.1.props.children.9.props.gap')], { content })).toBe('content.1.props.children.9.props.gap: Bad');
    expect(formatIssues([issue('root.props.title')], { content })).toBe('root.props.title: Bad');
    expect(formatIssues([issue('content.0.props.x')], null)).toBe('content.0.props.x: Bad');
  });

  it('shows the message alone for an empty path', () => {
    expect(formatIssues([issue('')], { content })).toBe('Bad');
  });

  it('shows the first issue and counts the rest', () => {
    const many = [issue('content.0.props.a', 'First'), issue('content.1.props.b'), issue('content.1.props.c')];
    expect(formatIssues(many, { content })).toBe('Block 1 (Divider): First and 2 more');
  });

  it('returns an empty string without issues', () => {
    expect(formatIssues([], { content })).toBe('');
  });
});
