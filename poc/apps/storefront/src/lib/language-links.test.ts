import { describe, expect, it } from 'vitest';
import { listsLanguages } from './language-links';

const zone = (children: unknown[]) => [{ type: 'Stack', props: { id: 'site-header', children } }];

describe('listsLanguages', () => {
  it('sees a Language Switcher, and a header or footer that has the switcher on or says nothing', () => {
    expect(listsLanguages(zone([{ type: 'LanguageSwitcher', props: { id: 'l' } }]))).toBe(true);
    expect(listsLanguages(zone([{ type: 'SiteHeader', props: { id: 'h' } }]))).toBe(true);
    expect(listsLanguages(zone([{ type: 'SiteHeader', props: { id: 'h', showLanguageSwitcher: true } }]))).toBe(true);
    expect(listsLanguages([{ type: 'Stack', props: { id: 'site-footer', children: [{ type: 'SiteFooter', props: { id: 'f' } }] } }])).toBe(true);
  });

  it('is false when every header and footer has the switcher off, so the other languages are not looked up', () => {
    expect(listsLanguages(zone([{ type: 'SiteHeader', props: { id: 'h', showLanguageSwitcher: false } }]))).toBe(false);
    expect(listsLanguages([...zone([{ type: 'SiteHeader', props: { id: 'h', showLanguageSwitcher: false } }]), { type: 'Text', props: { id: 't' } }])).toBe(false);
  });

  it('is true when one of several has it on', () => {
    expect(listsLanguages([...zone([{ type: 'SiteHeader', props: { id: 'h', showLanguageSwitcher: false } }]), { type: 'Stack', props: { id: 'site-footer', children: [{ type: 'SiteFooter', props: { id: 'f' } }] } }])).toBe(true);
  });

  it('is false for a page without any', () => {
    expect(listsLanguages([{ type: 'Text', props: { id: 't' } }])).toBe(false);
    expect(listsLanguages(null)).toBe(false);
  });
});
