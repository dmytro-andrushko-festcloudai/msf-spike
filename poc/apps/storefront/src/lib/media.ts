import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { usesMedia } from '@msf/block-schema';
import { createLocalMedia, ForbiddenError, MEDIA_LIMITS, NotFoundError, type LocalMedia, type MediaAsset, type Store } from '@msf/data';
import type { Claims } from './auth';
import { getData } from './data';

const g = globalThis as { __pocMedia?: LocalMedia };

const DEV_SECRET = 'poc-dev-media-secret-not-for-production';

function secret(): string {
  const fromEnv = process.env.MEDIA_SIGNING_SECRET;
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === 'production') throw new Error('MEDIA_SIGNING_SECRET must be set in production');
  return DEV_SECRET;
}

export function mediaRoot(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): string {
  if (env.MEDIA_DIR) return env.MEDIA_DIR;
  if (env.NODE_ENV === 'development') return resolve(cwd, '../../.data/media');
  return join(tmpdir(), 'msf-media');
}

export function getMedia(): LocalMedia {
  g.__pocMedia ??= createLocalMedia({
    root: mediaRoot(),
    secret: secret(),
    websiteExists: async (tenantId, websiteId) => {
      try {
        return !(await getData().stores.get(tenantId, websiteId)).isTemplate;
      } catch {
        return false;
      }
    },
  });
  return g.__pocMedia;
}

/** The site of the caller's own tenant, which is the only site whose library the caller may touch; a template has none. */
export async function mediaSiteOf(claims: Claims, storeId: string): Promise<Store> {
  const store = await getData().stores.get(claims.tenantId, storeId);
  if (store.isTemplate) throw new ForbiddenError('A template has no media library');
  return store;
}

/** A file of this site: another tenant's file and another site's file of the same tenant look the same as a file that does not exist. */
export async function mediaAssetOf(claims: Claims, storeId: string, assetId: string): Promise<MediaAsset> {
  await mediaSiteOf(claims, storeId);
  const asset = await getMedia().get(claims.tenantId, assetId);
  if (asset.websiteId !== storeId) throw new NotFoundError('File not found');
  return asset;
}

export interface MediaUsage {
  slug: string;
  title: string;
  /** The published site shows the file, not only the draft. */
  live: boolean;
}

/** The pages of the site that show the file, in the draft or in the live version. */
export async function mediaUsage(claims: Claims, storeId: string, asset: MediaAsset): Promise<MediaUsage[]> {
  const data = getData();
  const file = { id: asset.id, url: getMedia().publicUrl(asset) };
  const liveId = await data.publish.current(claims.tenantId, storeId);
  const live = liveId ? (await data.publish.list(claims.tenantId, storeId)).find((v) => v.id === liveId) : undefined;
  const found: MediaUsage[] = [];
  for (const page of await data.pages.list(claims.tenantId, storeId)) {
    const draft = (await data.pages.getDraft(claims.tenantId, storeId, page.slug, page.locale)).data.content;
    const published = live?.pages.find((p) => p.slug === page.slug && p.locale === page.locale)?.data.content;
    const isLive = published ? usesMedia(published, file) : false;
    if (isLive || usesMedia(draft, file)) found.push({ slug: page.slug, title: page.title, live: isLive });
  }
  return found;
}

export const mediaView = (asset: MediaAsset) => ({
  id: asset.id,
  url: getMedia().publicUrl(asset),
  originalFilename: asset.originalFilename,
  mimeType: asset.mimeType,
  sizeBytes: asset.sizeBytes,
  ...(asset.width === undefined ? {} : { width: asset.width }),
  ...(asset.height === undefined ? {} : { height: asset.height }),
  ...(asset.alt === undefined ? {} : { alt: asset.alt }),
  createdDate: asset.createdDate,
});

export const MEDIA_FILE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  'Content-Disposition': 'inline',
} as const;

export { MEDIA_LIMITS };
