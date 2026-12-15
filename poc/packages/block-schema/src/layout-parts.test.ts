import { describe, expect, it } from 'vitest';
import { LAYOUT_PARTS, layoutPartOf, validatePage, visibleContent, type PageNode } from './index';

const stack = (id: string, props: Record<string, unknown> = {}, children: PageNode[] = []): PageNode =>
  ({ type: 'Stack', props: { id, children, ...props } }) as PageNode;
const page = (content: PageNode[], root: Record<string, unknown> = {}) => ({ content, root: { props: root } });
const messages = (content: PageNode[]) => {
  const r = validatePage(page(content));
  return r.ok ? [] : r.issues.map((i) => i.message);
};

describe('the site header and footer are built of blocks and found by their reserved id', () => {
  it('knows the two parts and the tag each one has', () => {
    expect(LAYOUT_PARTS).toEqual({ header: { id: 'site-header', as: 'header' }, footer: { id: 'site-footer', as: 'footer' } });
    expect(layoutPartOf(stack('site-header'))).toBe('header');
    expect(layoutPartOf(stack('site-footer'))).toBe('footer');
    expect(layoutPartOf(stack('hero'))).toBeUndefined();
  });

  it('accepts a top-level container with the matching tag', () => {
    expect(messages([stack('site-header', { as: 'header' }), stack('hero'), stack('site-footer', { as: 'footer' })])).toEqual([]);
  });

  it('refuses the reserved id on anything else, and says why', () => {
    const wrongTag = messages([stack('site-header', { as: 'div' })]);
    expect(wrongTag).toEqual(['The site header must be a container of type header at the top of the page']);
    expect(messages([stack('site-footer')])).toEqual(['The site footer must be a container of type footer at the top of the page']);
    const text = { type: 'Text', props: { id: 'site-header', text: 'x' } } as PageNode;
    expect(messages([text])).toEqual(['The site header must be a container of type header at the top of the page']);
  });

  it('refuses the reserved id deeper than the top of the page', () => {
    expect(messages([stack('box', {}, [stack('site-footer', { as: 'footer' })])])).toEqual([
      'The site footer must be a container of type footer at the top of the page',
    ]);
  });

  it('lets a page hide them, and only them', () => {
    const content = [stack('site-header', { as: 'header' }), stack('hero'), stack('site-footer', { as: 'footer' })];
    const ids = (hide: Record<string, unknown>) => visibleContent(page(content, hide) as never).content.map((n) => n.props.id);
    expect(ids({})).toEqual(['site-header', 'hero', 'site-footer']);
    expect(ids({ hideHeader: true })).toEqual(['hero', 'site-footer']);
    expect(ids({ hideFooter: true })).toEqual(['site-header', 'hero']);
    expect(ids({ hideHeader: true, hideFooter: true })).toEqual(['hero']);
  });
});
