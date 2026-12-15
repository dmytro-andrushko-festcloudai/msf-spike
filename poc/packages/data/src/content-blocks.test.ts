import { blockDefinitions, validatePage, walkNodes, type PageNode } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { contactForm, hero, textSection } from './content-blocks';
import { sectionTree } from '../../blocks/src/sections';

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

describe('the seed blocks follow the sections the editor offers', () => {
  const keys = (n: PageNode) => ({ bg: n.props.bgColor, align: n.props.horizontalAlign });
  const textColours = (content: PageNode[]) => nodes(content).filter((n) => n.type === 'Text').map((n) => n.props.color);

  it('a hero has the same fill and light text as the Hero section', () => {
    const seed = hero('h', 'T', 'S', { label: 'Go', href: '/x' });
    const offered = sectionTree('HeroSection')[0]!;
    expect(keys(seed)).toEqual(keys(offered));
    expect(seed.props.adaptive).toEqual(offered.props.adaptive);
    expect(new Set(textColours([seed]))).toEqual(new Set(textColours([offered])));
    expect(nodes([seed]).filter((n) => n.type === 'Text').map((n) => n.props.variant)).toEqual(['h1', 'body']);
  });

  it('a text section has the same width and spacing as the Text section', () => {
    const seed = textSection('t', 'H', 'B');
    const offered = sectionTree('TextSection')[0]!;
    for (const key of ['maxWidth', 'margin', 'padding', 'gap', 'adaptive'] as const) expect(seed.props[key], key).toEqual(offered.props[key]);
  });
});

describe('the contact form of the seed', () => {
  const texts = { heading: 'Write to us', intro: 'We answer in a day.', name: 'Name', email: 'Email', message: 'Message', consent: 'I agree', send: 'Send' };

  it('has the same blocks, spacing and width as the Contact form section, with ids from its own id', () => {
    const seed = contactForm('c', texts);
    const offered = sectionTree('ContactSection')[0]!;
    expect(seed.type).toBe('ContactSection');
    expect(nodes([seed]).map((n) => n.type)).toEqual(nodes([offered]).map((n) => n.type));
    for (const key of ['maxWidth', 'margin', 'padding', 'gap', 'adaptive'] as const) expect(seed.props[key], key).toEqual(offered.props[key]);
    expect(nodes([seed]).map((n) => n.props.id)).toEqual(['c', 'c-heading', 'c-intro', 'c-form', 'c-name', 'c-email', 'c-message', 'c-consent', 'c-send']);
  });

  it('is a page the rules accept, with a Send button, and sends to the form named after it', () => {
    const page = { root: { props: { title: 'T' } }, content: [contactForm('c', texts)] };
    expect(validatePage(page).ok).toBe(true);
    const form = nodes(page.content).find((n) => n.type === 'Form')!;
    expect(form.props.displayName).toBeTruthy();
    expect(nodes(page.content).find((n) => n.type === 'Button')!.props.action).toBe('submit');
  });
});
