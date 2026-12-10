import { verifyPreviewToken } from './auth';

export async function previewTokenMatches(storeId: string, slug: string, pt: string | null): Promise<boolean> {
  try {
    const t = await verifyPreviewToken(pt, 'preview');
    return t.storeId === storeId && t.slug === slug;
  } catch {
    return false;
  }
}

export async function blocksTokenValid(pt: string | null): Promise<boolean> {
  try {
    await verifyPreviewToken(pt, 'blocks');
    return true;
  } catch {
    return false;
  }
}
