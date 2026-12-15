import { settingsOrDefault, type SiteSettings } from '@msf/data';

/** The contacts a page may show: plain strings from the settings, which come from the published version on the live site. */
export function contactsOf(settings: SiteSettings | undefined): { email?: string; phone?: string } {
  const { contact } = settingsOrDefault(settings);
  return { ...(contact?.email ? { email: contact.email } : {}), ...(contact?.phone ? { phone: contact.phone } : {}) };
}
