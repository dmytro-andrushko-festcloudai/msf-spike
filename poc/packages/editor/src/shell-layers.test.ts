import { describe, expect, it } from 'vitest';
import { findGlobalBlocks } from './shell-layers';

const text = { type: 'Text', props: { id: 'promo', text: 'x' } };
const header = (children: unknown[]) => ({ type: 'Stack', props: { id: 'site-header', as: 'header', children } });
const footer = (children: unknown[]) => ({ type: 'Stack', props: { id: 'site-footer', as: 'footer', children } });
const root = (props: Record<string, unknown> = {}) => ({ props });

describe('findGlobalBlocks', () => {
  it('finds the header and the footer with the ready block inside each', () => {
    const [head, foot] = findGlobalBlocks(
      [header([text, { type: 'SiteHeader', props: { id: 'site-header-block' } }]), { type: 'Text', props: { id: 'body' } }, footer([{ type: 'SiteFooter', props: { id: 'site-footer-block' } }])] as never,
      root(),
    );
    expect(head).toMatchObject({ part: 'header', id: 'site-header', index: 0, hidden: false, inner: { id: 'site-header-block', index: 1, zone: 'site-header:children', label: 'Site header' } });
    expect(foot).toMatchObject({ part: 'footer', id: 'site-footer', index: 2, inner: { id: 'site-footer-block', index: 0, zone: 'site-footer:children', label: 'Site footer' } });
  });

  it('has no inner row when the zone holds no ready block, or the other kind', () => {
    const [head, foot] = findGlobalBlocks([header([text]), footer([{ type: 'SiteHeader', props: { id: 'wrong' } }])] as never, root());
    expect(head?.inner).toBeUndefined();
    expect(foot?.inner).toBeUndefined();
  });

  it('reads the hide flags and skips a missing zone', () => {
    const [head, foot] = findGlobalBlocks([header([])] as never, root({ hideHeader: true }));
    expect(head?.hidden).toBe(true);
    expect(foot).toBeNull();
  });
});
