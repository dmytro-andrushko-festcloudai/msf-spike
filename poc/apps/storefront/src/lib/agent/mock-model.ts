import { blockDefinitions, type BlockType } from '@poc/block-schema';
import type { AgentModel } from './index';

function example(type: BlockType): Record<string, unknown> {
  return blockDefinitions[type].examples[0] as Record<string, unknown>;
}

function page(title: string, types: BlockType[]) {
  return {
    content: types.map((type, i) => ({ type, props: { id: `${type.toLowerCase()}-${i + 1}`, ...example(type) } })),
    root: { props: { title } },
  };
}

function cannedPage(prompt: string) {
  const p = prompt.toLowerCase();
  if (p.includes('landing')) {
    return page('Лендінг', ['Header', 'Banner', 'RichText', 'ProductGrid', 'Faq', 'ContactForm', 'Footer']);
  }
  if (p.includes('faq')) return page('Запитання', ['Header', 'Faq', 'Footer']);
  if (p.includes('contacts')) return page('Контакти', ['Header', 'ContactForm', 'Footer']);
  return page('Нова сторінка', ['Header', 'Banner', 'Footer']);
}

const invalidPage = {
  content: [{ type: 'Banner', props: { id: 'bad-1', title: 'x', ctaLabel: 'Go', ctaHref: 'javascript:alert(1)' } }],
  root: { props: {} },
};

const has = (p: string, ...words: string[]) => words.some((w) => p.includes(w));

const SITE_WORDS = ['сайт', 'site', 'магазин', 'shop', 'store', 'лендінг', 'landing', 'візитк', 'кав\'ярн', 'ресторан', 'блог', 'blog', 'портфоліо', 'сторін'];
const MIN_REQUEST = 6;
const CLARIFY = 'Який сайт створити? Опишіть, про що він і для кого.';

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia',
  ы: 'y', э: 'e', ъ: '',
};

export function transliterate(name: string): string {
  const slug = [...name.toLowerCase().replace(/['’ʼ`]/g, '')]
    .map((c) => CYRILLIC[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return slug || 'site';
}

/** «назва: X», «називається X», else the first «X» or "X" in the text. */
function nameFrom(prompt: string): string | undefined {
  const named = /(?:назва|називається)\s*:?\s*(?:[«"]([^»"]+)[»"]|([^\s,.;]+(?:\s+[^\s,.;]+){0,3}))/i.exec(prompt);
  const quoted = /[«"]([^»"]+)[»"]/.exec(prompt);
  const name = (named?.[1] ?? named?.[2] ?? quoted?.[1])?.trim();
  return name ? name.slice(0, 80) : undefined;
}

function cannedPlan(prompt: string, templates: { id: string; serveType: string }[], feedback: boolean) {
  const p = prompt.toLowerCase();
  if (p.trim().length < MIN_REQUEST || !has(p, ...SITE_WORDS)) return { clarify: CLARIFY };
  const name = nameFrom(prompt) ?? 'Зерно';
  const base = transliterate(name);
  const color = /#[0-9a-f]{6}\b/i.exec(prompt)?.[0];
  const shop = has(p, 'магазин', 'shop', 'store', 'одяг', 'fashion');
  const landing = has(p, 'landing', 'лендінг');
  const serveType = shop ? 'dynamic' : 'static';
  const preferred = shop ? 'tpl-fashion' : landing ? 'tpl-landing' : 'tpl-business';
  const templateId = templates.find((t) => t.id === preferred && t.serveType === serveType)?.id;
  const pages = [
    { slug: 'home', title: 'Головна', brief: 'Банер із назвою та закликом до дії' },
    ...(shop ? [{ slug: 'catalog', title: 'Каталог', brief: 'Сітка товарів' }] : []),
    { slug: 'faq', title: 'Запитання', brief: 'faq: відповіді на типові запитання' },
    { slug: 'contacts', title: 'Контакти', brief: 'contacts: форма звернення' },
  ];
  if (has(p, 'too many')) {
    for (let i = 0; i < 9; i++) pages.push({ slug: `extra-${i}`, title: `Додаткова ${i}`, brief: 'Текст' });
  }
  return {
    name,
    subdomain: has(p, 'taken') && !feedback ? 'store-a' : has(p, 'always taken') ? 'store-a' : feedback ? `${base}-2` : base,
    serveType,
    ...(templateId ? { templateId } : {}),
    colors: { primary: color ?? '#6f4e37' },
    pages: has(p, 'no home') ? pages.filter((x) => x.slug !== 'home') : pages,
  };
}

export const mockAgentModel: AgentModel = {
  async plan({ prompt, templates, feedback }) {
    return cannedPlan(prompt, templates, Boolean(feedback));
  },

  async generate({ prompt, feedback }) {
    const p = prompt.toLowerCase();
    if (p.includes('impossible')) return invalidPage;
    if (p.includes('broken') && !feedback) return invalidPage;
    return cannedPage(prompt);
  },
};
