import { blockDefinitions, validatePage, walkNodes, type PageNode } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { hero, textSection } from './content-blocks';

const nodes = (content: PageNode[]) => {
  const out: PageNode[] = [];
  walkNodes(content, (n) => out.push(n));
  return out;
};

describe('the blocks that stand in for Banner and RichText', () => {
  it('a hero is a section with a heading, a line and a button', () => {
    const page = hero('h', 'Title', 'Line', { label: 'Go', href: '/catalog' });
    expect(page.type).toBe('HeroSection');
    expect(nodes([page]).map((n) => n.type)).toEqual(['HeroSection', 'Text', 'Text', 'Button']);
    expect(nodes([page]).map((n) => n.props.id)).toEqual(['h', 'h-title', 'h-subtitle', 'h-cta']);
  });

  it('a hero without a button has none', () => {
    expect(nodes([hero('h', 'T', 'S')]).some((n) => n.type === 'Button')).toBe(false);
  });

  it('a text section starts a paragraph after each blank line', () => {
    const texts = nodes([textSection('t', 'Heading', 'One\n\nTwo\n\n\nThree')]).filter((n) => n.type === 'Text');
    expect(texts.map((n) => n.props.text)).toEqual(['Heading', 'One', 'Two', 'Three']);
    expect(texts[0]!.props.variant).toBe('h2');
  });

  it('give no ids when none is given, for a template that gets them on use', () => {
    for (const n of nodes([hero(undefined, 'T', 'S', { label: 'Go', href: '/' }), textSection(undefined, 'H', 'B')])) expect(n.props.id).toBeUndefined();
  });

  it('are valid and carry every value the schema fills in', () => {
    const content = [hero('h', 'T', 'S', { label: 'Go', href: '/x' }), textSection('t', 'H', 'A\n\nB')];
    expect(validatePage({ root: { props: {} }, content }).ok).toBe(true);
    for (const n of nodes(content)) {
      const { id, ...own } = n.props;
      expect(blockDefinitions[n.type].schema.parse(own), String(id)).toEqual(own);
    }
  });
});
