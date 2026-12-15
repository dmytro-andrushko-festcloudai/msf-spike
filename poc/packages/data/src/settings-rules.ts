import { CURRENCIES, MAINTENANCE_TEXT_MAX, isCurrency, isTimeZone } from '@msf/block-schema';
import { parseGa4, parseGtm, parseMetaPixel, parseSearchConsole, type IdResult } from './analytics-rules';
import type { SiteSettings } from './types';

export const MAX_TITLE_TEMPLATE = 120;
export const MAX_DESCRIPTION = 320;
export const PAGE_TITLE_PLACEHOLDER = '%page_title%';
export const MAX_EMAIL = 254;

export const defaultSettings = (): SiteSettings => ({ seo: { titleTemplate: '', description: '' } });

const CONTACT_KEYS = ['email', 'phone'] as const;
const ANALYTICS_KEYS = ['ga4Id', 'gtmId', 'metaPixelId', 'searchConsole'] as const;

type Cleared<K extends string> = Partial<Record<K, string | null>>;

/** What a settings update asks for. A `null` removes the field; `seo` fields stay strings, where empty is the default. */
export interface SettingsPatch {
  seo?: Partial<SiteSettings['seo']>;
  currency?: string | null;
  timeZone?: string | null;
  contact?: Cleared<(typeof CONTACT_KEYS)[number]>;
  analytics?: Cleared<(typeof ANALYTICS_KEYS)[number]>;
  maintenance?: { enabled?: boolean; text?: string | null };
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function sectionOf<K extends string>(keys: readonly K[], current: unknown, patch: Cleared<K> | undefined): Partial<Record<K, string>> | undefined {
  const out: Partial<Record<K, string>> = {};
  const from = isObject(current) ? current : {};
  for (const key of keys) {
    const value = patch !== undefined && Object.hasOwn(patch, key) ? patch[key] : from[key];
    if (isText(value) && value !== '') out[key] = value;
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

function maintenanceOf(current: unknown, patch: SettingsPatch['maintenance']): SiteSettings['maintenance'] {
  const from = isObject(current) ? current : {};
  const enabled = patch?.enabled ?? (typeof from.enabled === 'boolean' ? from.enabled : false);
  const text = patch !== undefined && Object.hasOwn(patch, 'text') ? patch.text : from.text;
  const kept = isText(text) && text !== '' ? text : undefined;
  return enabled || kept !== undefined ? { enabled, ...(kept === undefined ? {} : { text: kept }) } : undefined;
}

function build(base: Partial<SiteSettings> | undefined, patch: SettingsPatch): SiteSettings {
  const currency = patch.currency === undefined ? base?.currency : patch.currency;
  const timeZone = patch.timeZone === undefined ? base?.timeZone : patch.timeZone;
  const contact = sectionOf(CONTACT_KEYS, base?.contact, patch.contact);
  const analytics = sectionOf(ANALYTICS_KEYS, base?.analytics, patch.analytics);
  const maintenance = maintenanceOf(base?.maintenance, patch.maintenance);
  return {
    seo: {
      titleTemplate: patch.seo?.titleTemplate ?? (isText(base?.seo?.titleTemplate) ? base.seo.titleTemplate : ''),
      description: patch.seo?.description ?? (isText(base?.seo?.description) ? base.seo.description : ''),
    },
    ...(isText(currency) ? { currency } : {}),
    ...(isText(timeZone) ? { timeZone } : {}),
    ...(contact ? { contact } : {}),
    ...(analytics ? { analytics } : {}),
    ...(maintenance ? { maintenance } : {}),
  };
}

/** Settings of a store or version saved before settings existed read as the default; only known fields are kept. */
export const settingsOrDefault = (s: Partial<SiteSettings> | undefined): SiteSettings => build(s, {});

/** The draft settings after the patch: fields merge one by one and what is cleared leaves no key behind. */
export const applySettingsPatch = (settings: SiteSettings, patch: SettingsPatch): SiteSettings => build(settings, patch);

export const isEmptyPatch = (patch: SettingsPatch): boolean => Object.values(patch).every((v) => isObject(v) && Object.keys(v).length === 0);

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
const PLACEHOLDER = /%[A-Za-z0-9_]+%/g;
const EMAIL_ERROR = 'Contact e-mail: enter an address like name@example.com';
const PHONE_ERROR = 'Contact phone: enter 5 to 24 characters with at least 5 digits; only digits, spaces, +, - and brackets are allowed';
const LOCAL_PART = /^[\p{L}\p{N}!#$&*+/=?^_{|}~-]+(?:\.[\p{L}\p{N}!#$&*+/=?^_{|}~-]+)*$/u;
const LABEL = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]{0,61}[\\p{L}\\p{N}])?';
const DOMAIN = new RegExp(`^${LABEL}(?:\\.${LABEL})+$`, 'u');

function textError(field: string, value: unknown, max: number): string | null {
  if (typeof value !== 'string') return `settings.seo.${field} must be a string`;
  const v = value.trim();
  if (v.length > max) return `settings.seo.${field} is too long (at most ${max} characters)`;
  if (CONTROL.test(v)) return `settings.seo.${field} must not contain control characters or line breaks`;
  return null;
}

function templateError(value: string): string | null {
  const tokens = value.match(PLACEHOLDER) ?? [];
  const unknown = tokens.find((t) => t !== PAGE_TITLE_PLACEHOLDER);
  if (unknown) return `settings.seo.titleTemplate has an unknown placeholder ${unknown}`;
  if (tokens.length > 1) return `settings.seo.titleTemplate may contain ${PAGE_TITLE_PLACEHOLDER} only once`;
  return null;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
const good = <T>(value: T): Parsed<T> => ({ ok: true, value });
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

function parseEmail(value: unknown): Parsed<string | null> {
  if (value === null) return good(null);
  if (!isText(value)) return bad(EMAIL_ERROR);
  const v = value.trim();
  if (v === '') return good(null);
  const at = v.indexOf('@');
  if (v.length > MAX_EMAIL || at < 1 || at !== v.lastIndexOf('@')) return bad(EMAIL_ERROR);
  return at <= 64 && LOCAL_PART.test(v.slice(0, at)) && DOMAIN.test(v.slice(at + 1)) ? good(v) : bad(EMAIL_ERROR);
}

function parsePhone(value: unknown): Parsed<string | null> {
  if (value === null) return good(null);
  if (!isText(value)) return bad(PHONE_ERROR);
  const v = value.trim();
  if (v === '') return good(null);
  const digits = v.replace(/\D/g, '').length;
  return /^[0-9+() -]{5,24}$/.test(v) && digits >= 5 ? good(v) : bad(PHONE_ERROR);
}

function parseListed(value: unknown, listed: (v: unknown) => boolean, error: string): Parsed<string | null> {
  if (!isText(value)) return bad(error);
  if (value === '') return good(null);
  return listed(value) ? good(value) : bad(error);
}

const fromId = (parse: (input: unknown) => IdResult) => (x: unknown): Parsed<string | null> => {
  const r = x === null ? { ok: true as const, value: null } : parse(x);
  return r.ok ? good(r.value) : bad(r.error);
};

function parseMessage(value: unknown): Parsed<string | null> {
  if (value === null) return good(null);
  if (!isText(value)) return bad('The maintenance message must be text');
  const v = value.trim();
  if (v.length > MAINTENANCE_TEXT_MAX) return bad(`The message can be up to ${MAINTENANCE_TEXT_MAX} characters`);
  if (CONTROL.test(v)) return bad('The maintenance message must be plain text on one line');
  return good(v === '' ? null : v);
}

type Rules = Record<string, (value: unknown) => Parsed<unknown>>;

/** Reads the fields of one section: only the listed keys are allowed, each by its own rule. */
function parseSection<T>(name: string, input: unknown, rules: Rules): Parsed<T> {
  if (!isObject(input)) return bad(`settings.${name} must be an object`);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const rule = Object.hasOwn(rules, key) ? rules[key] : undefined;
    if (!rule) return bad(`Unknown settings.${name} key "${key}"`);
    const r = rule(value);
    if (!r.ok) return r;
    out[key] = r.value;
  }
  return good(out as T);
}

function parseSeoField(key: string) {
  return (value: unknown): Parsed<string> => {
    const error = textError(key, value, key === 'titleTemplate' ? MAX_TITLE_TEMPLATE : MAX_DESCRIPTION);
    if (error) return bad(error);
    const trimmed = (value as string).trim();
    const placeholder = key === 'titleTemplate' ? templateError(trimmed) : null;
    return placeholder ? bad(placeholder) : good(trimmed);
  };
}

const FIELD_RULES: Rules = {
  seo: (v) => parseSection('seo', v, { titleTemplate: parseSeoField('titleTemplate'), description: parseSeoField('description') }),
  currency: (v) => parseListed(v, isCurrency, `Choose a currency from the list: ${CURRENCIES.join(', ')}`),
  timeZone: (v) => parseListed(v, isTimeZone, 'Choose a time zone from the list'),
  contact: (v) => parseSection('contact', v, { email: parseEmail, phone: parsePhone }),
  analytics: (v) =>
    parseSection('analytics', v, {
      ga4Id: fromId(parseGa4),
      gtmId: fromId(parseGtm),
      metaPixelId: fromId(parseMetaPixel),
      searchConsole: fromId(parseSearchConsole),
    }),
  maintenance: (v) =>
    parseSection('maintenance', v, {
      enabled: (x) => (typeof x === 'boolean' ? good(x) : bad('Maintenance mode must be on or off')),
      text: parseMessage,
    }),
};

/** Checks a partial settings update and returns it with the strings trimmed, or the first problem found. */
export function parseSettingsPatch(input: unknown): { ok: true; value: SettingsPatch } | { ok: false; error: string } {
  if (!isObject(input)) return bad('Invalid settings');
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const rule = Object.hasOwn(FIELD_RULES, key) ? FIELD_RULES[key] : undefined;
    if (!rule) return bad(`Unknown settings key "${key}"`);
    const r = rule(value);
    if (!r.ok) return r;
    out[key] = r.value;
  }
  return { ok: true, value: out as SettingsPatch };
}
