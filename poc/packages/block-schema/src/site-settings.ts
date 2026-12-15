/** Time zones a site can choose from: a closed list, so the CMS and the server show and accept the same values. */
export const TIME_ZONES = [
  'UTC',
  'Europe/Kyiv',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Lisbon',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Brussels',
  'Europe/Amsterdam',
  'Europe/Berlin',
  'Europe/Zurich',
  'Europe/Vienna',
  'Europe/Rome',
  'Europe/Prague',
  'Europe/Warsaw',
  'Europe/Budapest',
  'Europe/Copenhagen',
  'Europe/Oslo',
  'Europe/Stockholm',
  'Europe/Helsinki',
  'Europe/Tallinn',
  'Europe/Riga',
  'Europe/Vilnius',
  'Europe/Chisinau',
  'Europe/Bucharest',
  'Europe/Sofia',
  'Europe/Athens',
  'Europe/Istanbul',
  'Asia/Tbilisi',
  'Asia/Yerevan',
  'Asia/Dubai',
  'Asia/Jerusalem',
  'Asia/Almaty',
  'Asia/Tashkent',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Africa/Cairo',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Mexico_City',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
] as const;
export type TimeZone = (typeof TIME_ZONES)[number];

export const isTimeZone = (value: unknown): value is TimeZone => typeof value === 'string' && (TIME_ZONES as readonly string[]).includes(value);

/** The city and its region, like `Kyiv (Europe)`; offsets are left out because they change with daylight saving time. */
export const timeZoneLabel = (zone: TimeZone): string => {
  const [region = zone] = zone.split('/');
  const city = (zone.split('/').pop() ?? zone).replaceAll('_', ' ');
  return zone.includes('/') ? `${city} (${region})` : city;
};

/** The currencies a site can sell in; the first is the default. */
export const CURRENCIES = ['UAH', 'EUR', 'USD', 'PLN', 'GBP'] as const;
export type SiteCurrency = (typeof CURRENCIES)[number];

const CURRENCY_NAMES: Record<SiteCurrency, string> = {
  UAH: 'Ukrainian hryvnia',
  EUR: 'Euro',
  USD: 'US dollar',
  PLN: 'Polish zloty',
  GBP: 'British pound',
};

export const isCurrency = (value: unknown): value is SiteCurrency => typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);

export const currencyLabel = (code: SiteCurrency): string => `${CURRENCY_NAMES[code]} (${code})`;

export const MAINTENANCE_TEXT_MAX = 300;

/** The exact shapes of the tracking IDs a site may store; letters are not case-folded. */
export const GA4_ID_RE = /^G-[A-Z0-9]{6,12}$/;
export const GTM_ID_RE = /^GTM-[A-Z0-9]{6,8}$/;
export const META_PIXEL_ID_RE = /^[0-9]{15,16}$/;
export const SEARCH_CONSOLE_CODE_RE = /^[A-Za-z0-9_-]{10,100}$/;
export const SEARCH_CONSOLE_TAG_RE = /^<meta name="google-site-verification" content="([A-Za-z0-9_-]{10,100})"\s*\/?>$/;
