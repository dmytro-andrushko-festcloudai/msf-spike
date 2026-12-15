export const CONSENT_COOKIE = 'msf_consent';
export const CONSENT_MAX_AGE = 180 * 24 * 60 * 60;

export type Consent = 'granted' | 'denied';

/** What a visitor chose, read from a `Cookie` header or `document.cookie`; anything but the two exact values is no choice. */
export function consentOf(cookieHeader: string | null | undefined): Consent | undefined {
  for (const part of (cookieHeader ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at < 0 || part.slice(0, at).trim() !== CONSENT_COOKIE) continue;
    const value = part.slice(at + 1).trim();
    return value === 'granted' || value === 'denied' ? value : undefined;
  }
  return undefined;
}

export function consentCookie(value: Consent, secure: boolean): string {
  return `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`;
}
