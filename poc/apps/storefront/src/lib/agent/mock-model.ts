import { blockDefinitions, type BlockType } from '@msf/block-schema';
import type { AgentModel } from './index';

function example(type: BlockType): Record<string, unknown> {
  return blockDefinitions[type].examples[0] as Record<string, unknown>;
}

function page(title: string, description: string, types: BlockType[]) {
  return {
    content: types.map((type, i) => ({ type, props: { id: `${type.toLowerCase()}-${i + 1}`, ...example(type) } })),
    root: { props: { title, description } },
  };
}

const line = (prompt: string, label: string) => new RegExp(`^${label}: (.+)$`, 'm').exec(prompt)?.[1]?.trim();

const quoted = (prompt: string, label: string): string | undefined => {
  const v = line(prompt, label);
  try {
    return v ? (JSON.parse(v) as string) : undefined;
  } catch {
    return undefined;
  }
};

function cannedPage(prompt: string) {
  const p = prompt.toLowerCase();
  // Site runs name the page ("Page: Title (/slug)") and give its brief; single-page edits may show the current values.
  const planned = /^Page: (.+) \(\/[^)]*\)$/m.exec(prompt)?.[1]?.trim();
  const brief = line(prompt, 'Page brief');
  const make = (title: string, description: string, types: BlockType[]) => {
    const keepTitle = quoted(prompt, 'Current page title');
    const keepDescription = quoted(prompt, 'Current page description');
    const change = has(p, 'new title', 'новий заголовок'); // uk-input
    return page(
      (change ? undefined : keepTitle) ?? planned ?? title,
      ((change ? undefined : keepDescription) ?? (brief ? brief : description)).slice(0, 160),
      types,
    );
  };
  if (p.includes('landing')) {
    return make('Landing', 'Main offer, products and answers to common questions', ['Header', 'Banner', 'RichText', 'ProductList', 'Accordion', 'ContactForm', 'Footer']);
  }
  if (p.includes('faq')) return make('FAQ', 'Answers to common questions', ['Header', 'Accordion', 'Footer']);
  if (p.includes('contacts')) return make('Contacts', 'Contact form and details', ['Header', 'ContactForm', 'Footer']);
  return make('New page', 'Page description', ['Header', 'Banner', 'Footer']);
}

const invalidPage = {
  content: [{ type: 'Banner', props: { id: 'bad-1', title: 'x', ctaLabel: 'Go', ctaHref: 'javascript:alert(1)' } }],
  root: { props: {} },
};

const has = (p: string, ...words: string[]) => words.some((w) => p.includes(w));

const SITE_WORDS = ['сайт', 'site', 'магазин', 'shop', 'store', 'лендінг', 'landing', 'візитк', 'кав\'ярн', 'ресторан', 'блог', 'blog', 'портфоліо', 'сторін']; // uk-input
const MIN_REQUEST = 6;
const CLARIFY = 'Which site should I create? Describe what it is about and who it is for.';

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', // uk-input
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', // uk-input
  ы: 'y', э: 'e', ъ: '', // uk-input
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

/** The name after a Ukrainian "name:" or "is called" keyword, else the first «X» or "X" in the text. */
function nameFrom(prompt: string): string | undefined {
  const named = /(?:назва|називається)\s*:?\s*(?:[«"]([^»"]+)[»"]|([^\s,.;]+(?:\s+[^\s,.;]+){0,3}))/i.exec(prompt); // uk-input
  const quoted = /[«"]([^»"]+)[»"]/.exec(prompt);
  const name = (named?.[1] ?? named?.[2] ?? quoted?.[1])?.trim();
  return name ? name.slice(0, 80) : undefined;
}

function cannedPlan(prompt: string, templates: { id: string; serveType: string }[], feedback: boolean) {
  const p = prompt.toLowerCase();
  if (p.trim().length < MIN_REQUEST || !has(p, ...SITE_WORDS)) return { clarify: CLARIFY };
  const name = nameFrom(prompt) ?? 'Grain';
  const base = transliterate(name);
  const color = /#[0-9a-f]{6}\b/i.exec(prompt)?.[0];
  const shop = has(p, 'магазин', 'shop', 'store', 'одяг', 'fashion'); // uk-input
  const landing = has(p, 'landing', 'лендінг'); // uk-input
  const serveType = shop ? 'dynamic' : 'static';
  const preferred = shop ? 'tpl-fashion' : landing ? 'tpl-landing' : 'tpl-business';
  const templateId = templates.find((t) => t.id === preferred && t.serveType === serveType)?.id;
  const pages = [
    { slug: 'home', title: 'Home', brief: 'A banner with the name and a call to action' },
    ...(shop ? [{ slug: 'catalog', title: 'Catalog', brief: 'A product grid' }] : []),
    { slug: 'faq', title: 'FAQ', brief: 'faq: answers to common questions' },
    { slug: 'contacts', title: 'Contacts', brief: 'contacts: a contact form' },
  ];
  if (has(p, 'too many')) {
    for (let i = 0; i < 9; i++) pages.push({ slug: `extra-${i}`, title: `Extra ${i}`, brief: 'Text' });
  }
  return {
    name,
    subdomain: has(p, 'taken') && !feedback ? 'store-a' : has(p, 'always taken') ? 'store-a' : feedback ? `${base}-2` : base,
    serveType,
    ...(templateId ? { templateId } : {}),
    colors: has(p, 'low contrast')
      ? { primary: color ?? '#6f4e37', secondary: '#8a5a00', text: '#cccccc', bg: '#ffffff' }
      : { primary: color ?? '#6f4e37', secondary: '#8a5a00', text: '#2b1d14', bg: '#fbf7f2' },
    seo: {
      titleTemplate: has(p, 'always bad seo') || (has(p, 'bad seo') && !feedback) ? '%page_title% | %page_title%' : `%page_title% | ${name}`,
      description: `Site "${name}": ${pages[0]!.brief.toLowerCase()}`.slice(0, 320),
    },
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
