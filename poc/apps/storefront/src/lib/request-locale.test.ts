import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));

const { htmlLang, requestLocale } = await import('./request-locale');

beforeEach(() => {
  incoming = {};
});

describe('requestLocale', () => {
  it('is the language of the address when the site has it', async () => {
    incoming = { 'x-site-locale': 'pl' };
    expect(await requestLocale({ locales: ['uk', 'pl'] })).toBe('pl');
  });
  it('falls back to the default language for one the site does not have or that is not a language', async () => {
    incoming = { 'x-site-locale': 'pl' };
    expect(await requestLocale({ locales: ['uk'] })).toBe('uk');
    incoming = { 'x-site-locale': '"><script>' };
    expect(await requestLocale({ locales: ['en', 'uk'] })).toBe('en');
    expect(await requestLocale({ locales: ['en'] })).toBe('en');
  });
  it('is the default language of a site that sent no header', async () => {
    expect(await requestLocale({ locales: ['pl', 'en'] })).toBe('pl');
  });
});

describe('htmlLang', () => {
  it('is a language of the closed list only', async () => {
    incoming = { 'x-site-locale': 'en' };
    expect(await htmlLang()).toBe('en');
    incoming = { 'x-site-locale': '"><script>alert(1)</script>' };
    expect(await htmlLang()).toBe('en');
    incoming = { 'x-site-locale': 'de' };
    expect(await htmlLang()).toBe('en');
    incoming = { 'x-site-locale': 'uk' };
    expect(await htmlLang()).toBe('uk');
  });
});
