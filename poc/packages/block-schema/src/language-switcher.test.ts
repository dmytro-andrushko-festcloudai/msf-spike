import { describe, expect, it } from 'vitest';
import { blockDefinitions } from './blocks';
import { validatePage, type PageNode } from './validate';

const schema = blockDefinitions.LanguageSwitcher.schema;
const node = (props: Record<string, unknown> = {}): PageNode => ({ type: 'LanguageSwitcher', props: { id: 'lang', ...props } }) as PageNode;
const page = (content: PageNode[]) => validatePage({ content, root: { props: { title: 'Home' } } });

describe('LanguageSwitcher', () => {
  it('is a block of the layout category that works with no props', () => {
    expect(blockDefinitions.LanguageSwitcher.category).toBe('layout');
    expect(schema.safeParse({}).success).toBe(true);
    expect(schema.safeParse(blockDefinitions.LanguageSwitcher.defaults).success).toBe(true);
  });

  it('takes the shared size and look props and refuses anything else', () => {
    expect(schema.safeParse({ margin: '8px', hidden: true }).success).toBe(true);
    expect(schema.safeParse({ languages: ['uk', 'xx'] }).success).toBe(false);
    expect(schema.safeParse({ href: 'https://evil.test' }).success).toBe(false);
  });

  it('is a valid page node in the page and in the site header', () => {
    expect(page([node()]).ok).toBe(true);
    const header = { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'row', children: [node()] } } as PageNode;
    expect(page([header]).ok).toBe(true);
  });

  it('cannot sit inside a clickable container, which cannot hold links', () => {
    const holder = { type: 'Stack', props: { id: 'card', as: 'div', direction: 'column', href: '/about', children: [node()] } } as PageNode;
    const result = page([holder]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]!.message).toBe('A clickable container cannot hold buttons, links or inputs');
  });
});
