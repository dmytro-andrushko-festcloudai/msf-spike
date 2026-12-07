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

export const mockAgentModel: AgentModel = {
  async generate({ prompt, feedback }) {
    const p = prompt.toLowerCase();
    if (p.includes('impossible')) return invalidPage;
    if (p.includes('broken') && !feedback) return invalidPage;
    return cannedPage(prompt);
  },
};
