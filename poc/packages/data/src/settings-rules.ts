import type { SiteSettings } from './types';

export const MAX_TITLE_TEMPLATE = 120;
export const MAX_DESCRIPTION = 320;
export const PAGE_TITLE_PLACEHOLDER = '%page_title%';

export const defaultSettings = (): SiteSettings => ({ seo: { titleTemplate: '', description: '' } });

/** Settings of a store or version saved before settings existed read as the default. */
export const settingsOrDefault = (s: Partial<SiteSettings> | undefined): SiteSettings => ({
  seo: { ...defaultSettings().seo, ...s?.seo },
  ...(s?.currency === undefined ? {} : { currency: s.currency }),
});

export type SettingsPatch = { seo: Partial<SiteSettings['seo']> };

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const PLACEHOLDER = /%[A-Za-z0-9_]+%/g;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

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

/** Checks a partial settings update and returns it with the strings trimmed, or the first problem found. */
export function parseSettingsPatch(input: unknown): { ok: true; value: SettingsPatch } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  if (!isObject(input)) return fail('Invalid settings');
  for (const key of Object.keys(input)) if (key !== 'seo') return fail(`Unknown settings key "${key}"`);
  const { seo } = input;
  if (!isObject(seo)) return fail('settings.seo must be an object');
  const out: SettingsPatch['seo'] = {};
  for (const [key, value] of Object.entries(seo)) {
    if (key !== 'titleTemplate' && key !== 'description') return fail(`Unknown settings.seo key "${key}"`);
    const error = textError(key, value, key === 'titleTemplate' ? MAX_TITLE_TEMPLATE : MAX_DESCRIPTION);
    if (error) return fail(error);
    const trimmed = (value as string).trim();
    const placeholder = key === 'titleTemplate' ? templateError(trimmed) : null;
    if (placeholder) return fail(placeholder);
    out[key] = trimmed;
  }
  return { ok: true, value: { seo: out } };
}
