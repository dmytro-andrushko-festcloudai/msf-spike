import { verifyPreviewToken } from './auth';

async function pageTokenMatches(scope: 'preview' | 'live', storeId: string, slug: string, pt: string | null) {
  try {
    const t = await verifyPreviewToken(pt, scope);
    return t.storeId === storeId && t.slug === slug;
  } catch {
    return false;
  }
}

export const previewTokenMatches = (storeId: string, slug: string, pt: string | null) =>
  pageTokenMatches('preview', storeId, slug, pt);

export const liveTokenMatches = (storeId: string, slug: string, pt: string | null) =>
  pageTokenMatches('live', storeId, slug, pt);

export async function blocksTokenValid(pt: string | null): Promise<boolean> {
  try {
    await verifyPreviewToken(pt, 'blocks');
    return true;
  } catch {
    return false;
  }
}
