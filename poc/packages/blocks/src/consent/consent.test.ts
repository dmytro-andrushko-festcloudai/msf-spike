import { describe, expect, it } from 'vitest';
import { CONSENT_COOKIE, CONSENT_MAX_AGE, consentCookie, consentOf } from './consent';

describe('consentOf', () => {
  it.each([
    ['msf_consent=granted', 'granted'],
    ['msf_consent=denied', 'denied'],
    ['a=1; msf_consent=granted; b=2', 'granted'],
    ['  msf_consent=denied  ', 'denied'],
  ])('reads %s as %s', (header, expected) => {
    expect(consentOf(header)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    '',
    'msf_consent=',
    'msf_consent=GRANTED',
    'msf_consent=granted2',
    'msf_consent=yes',
    'msf_consent=true',
    'msf_consent=%67ranted',
    'xmsf_consent=granted',
    'msf_consent2=granted',
    'other=msf_consent=granted',
    'msf_consent=__proto__',
  ])('reads %j as no choice', (header) => {
    expect(consentOf(header)).toBeUndefined();
  });

  it('takes the first cookie of that name, like the browser sends the most specific one first', () => {
    expect(consentOf('msf_consent=denied; msf_consent=granted')).toBe('denied');
  });
});

describe('consentCookie', () => {
  it('lasts 180 days', () => {
    expect(CONSENT_MAX_AGE).toBe(180 * 24 * 60 * 60);
  });

  it('is for the whole site, same-site, and not readable as anything but its value', () => {
    expect(consentCookie('granted', false)).toBe(`${CONSENT_COOKIE}=granted; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax`);
    expect(consentCookie('denied', false)).toContain('msf_consent=denied;');
  });

  it('is marked Secure on https only', () => {
    expect(consentCookie('granted', true)).toMatch(/; Secure$/);
    expect(consentCookie('granted', false)).not.toContain('Secure');
  });
});
