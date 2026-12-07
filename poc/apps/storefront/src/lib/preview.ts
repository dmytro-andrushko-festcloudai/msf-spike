import { verifyPreviewToken } from './auth';

export async function previewTokenMatches(storeId: string, slug: string, pt: string | null): Promise<boolean> {
  try {
    const t = await verifyPreviewToken(pt, 'preview');
    return t.storeId === storeId && t.slug === slug;
  } catch {
    return false;
  }
}
