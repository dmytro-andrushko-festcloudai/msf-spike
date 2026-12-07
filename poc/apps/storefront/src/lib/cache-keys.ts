export const publishedKey = (storeId: string, slug: string, locale: string) => ['published', storeId, slug, locale];

export const publishedTags = (storeId: string, slug: string) => [`store:${storeId}`, `page:${storeId}:${slug}`];
