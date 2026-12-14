import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ColorValue,
  NodeId,
  SizeValue,
  SpacingValue,
  AnchorHref,
  Href,
  actionProps,
  clickIssues,
  linkProps,
  validateTree,
  type PageNode,
} from '@msf/block-schema';
import { humanMessage } from './messages';

const FORBIDDEN = /\b(zod|regex|path|schema|invalid_type|href|slug|undefined|null|json|css variable)\b/i;

const refusals = (schema: z.ZodType, values: unknown[]) =>
  values.flatMap((value) => {
    const result = schema.safeParse(value);
    return result.success ? [] : result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
  });

const node = (type: string, props: Record<string, unknown>): PageNode => ({ type, props: { id: 'n', ...props } }) as PageNode;

const issuesFromSchemas = [
  ...refusals(ColorValue, ['red', '#12', 'url(x)', 'var(--font-body)']),
  ...refusals(SizeValue, ['8', '1pt', 'calc(1px)', 'var(--x)']),
  ...refusals(SpacingValue, ['8', '1px 2px 3px 4px 5px', 'url(x)']),
  ...refusals(NodeId, ['a b', '', 'x'.repeat(65)]),
  ...refusals(Href, ['javascript:alert(1)', '//evil.com', 'http://x.y', '/a b']),
  ...refusals(AnchorHref, ['#', '#a b']),
  ...refusals(linkProps.href, ['javascript:alert(1)', 'x']),
  ...refusals(actionProps.action, ['eval', '']),
  ...refusals(actionProps.target, ['a b', '']),
  ...refusals(actionProps.method, ['x()', '1a']),
  ...refusals(actionProps.arg, ['a'.repeat(201)]),
  ...refusals(z.number(), ['x']),
  ...refusals(z.enum(['a', 'b']), ['c']),
  ...refusals(z.strictObject({}), [{ x: 1 }]),
  ...refusals(z.string().min(1), ['']),
  ...refusals(z.string(), [undefined]),
];

const issuesFromRules = [
  ...clickIssues({ href: '/a', action: 'addToCart' }).map((i) => ({ path: i.field, message: i.message })),
  ...clickIssues({ action: 'invoke' }).map((i) => ({ path: i.field, message: i.message })),
  ...clickIssues({ action: 'addToCart', target: 'x', method: 'toggle' }).map((i) => ({ path: i.field, message: i.message })),
  ...validateTree([node('Button', { label: 'a', action: 'invoke', target: 'gone', method: 'toggle' })]),
  ...validateTree([node('Button', { label: 'a', href: '#gone' })]),
  ...validateTree([node('Button', { label: ' ' })]),
  ...validateTree([node('Button', { label: 'a', action: 'submit' })]),
  ...validateTree([node('Stack', { action: 'addToCart', children: [] })]),
  ...validateTree([node('Stack', { href: '/a', children: [node('Button', { label: 'a' })] })]),
];

describe('humanMessage', () => {
  it('has something to check', () => {
    expect(issuesFromSchemas.length).toBeGreaterThan(15);
    expect(issuesFromRules.length).toBeGreaterThan(7);
  });

  it.each([...issuesFromSchemas, ...issuesFromRules].map((i) => [i.message, i] as const))('says %j in plain words', (_message, issue) => {
    const text = humanMessage(issue);
    expect(text, text).not.toMatch(FORBIDDEN);
    expect(text).not.toMatch(/expected .* received|Invalid (input|option|key)|Unrecognized key/i);
    expect(text.length).toBeGreaterThan(10);
    expect(text).toMatch(/^[A-Z]/);
  });

  it('keeps a message that is already written for people', () => {
    expect(humanMessage({ path: 'content.0.props.action', message: 'Choose either a link or an action' })).toBe('Choose either a link or an action');
    expect(humanMessage({ path: '', message: 'Link must start with "/" or "https://"' })).toBe('Link must start with "/" or "https://"');
  });

  it('turns a technical message into advice', () => {
    expect(humanMessage({ path: 'padding', message: 'Invalid input: expected string, received number' })).toBe('This value is not valid. Check it and try again.');
    expect(humanMessage({ path: 'x', message: 'Unrecognized key: "foo"' })).toBe('This value is not valid. Check it and try again.');
  });

  it('does not let a technical word through, whatever the message', () => {
    expect(humanMessage({ path: 'a', message: 'regex failed on the schema path' })).toBe('This value is not valid. Check it and try again.');
  });
});
