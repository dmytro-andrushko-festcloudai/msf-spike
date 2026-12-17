export interface TemplatePicture {
  description: string;
  pictureUrl: string;
}

// Static and keyed by template id, so no tenant input reaches the address. A template a tenant saves has no entry
// and the client shows its plain placeholder.
const PICTURES: Readonly<Record<string, { slug: string; description: string }>> = {
  'tpl-fashion': { slug: 'fashion', description: 'Одяг та аксесуари' }, // uk-input: seed-language caption
  'tpl-grocery': { slug: 'grocery', description: 'Продукти, кава та напої' }, // uk-input: seed-language caption
  'tpl-business': { slug: 'business', description: 'Сайт компанії та послуги' }, // uk-input: seed-language caption
  'tpl-landing': { slug: 'landing', description: 'Запуск продукту або акція' }, // uk-input: seed-language caption
  'tpl-empty': { slug: 'empty', description: 'Старт з чистого аркуша' }, // uk-input: seed-language caption
  'tpl-blog': { slug: 'blog', description: 'Статті та новини' }, // uk-input: seed-language caption
  'tpl-event': { slug: 'event', description: 'Конференція або воркшоп' }, // uk-input: seed-language caption
};

export const TEMPLATE_PICTURE_SLUGS: readonly string[] = Object.values(PICTURES).map((p) => p.slug);

export function templatePictureOf(templateId: string): TemplatePicture | null {
  const entry = Object.hasOwn(PICTURES, templateId) ? PICTURES[templateId] : undefined;
  return entry ? { description: entry.description, pictureUrl: `/template-previews/${entry.slug}.svg` } : null;
}
