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

function cannedPlan(prompt: string, templates: { id: string; serveType: string }[], feedback: boolean) {
  const p = prompt.toLowerCase();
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
    name: 'Зерно',
    subdomain: has(p, 'taken') && !feedback ? 'store-a' : has(p, 'always taken') ? 'store-a' : feedback ? 'zerno-2' : 'zerno',
    serveType,
    ...(templateId ? { templateId } : {}),
    colors: { primary: '#6f4e37' },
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
