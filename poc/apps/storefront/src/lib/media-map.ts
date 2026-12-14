import { NotFoundError, type MediaStorage } from '@msf/data';
import { walkNodes, type PageData } from '@msf/block-schema';
import type { MediaFacts } from '@msf/blocks';
import { getMedia } from './media';

/** What the page's library images are, by `mediaId`: only finished files of this tenant's own site or library. */
export async function mediaMapOf(
  data: PageData,
  tenantId: string,
  siteId: string,
  storage: () => Pick<MediaStorage, 'get'> = getMedia,
): Promise<Record<string, MediaFacts>> {
  const ids = new Set<string>();
  walkNodes(data.content, (node) => {
    const id = node.type === 'Image' ? node.props.mediaId : undefined;
    if (typeof id === 'string' && id !== '') ids.add(id);
  });

  const map: Record<string, MediaFacts> = {};
  if (ids.size === 0) return map;
  const media = storage();
  await Promise.all(
    [...ids].map(async (id) => {
      try {
        const asset = await media.get(tenantId, id);
        if (asset.status !== 'READY' || asset.width === undefined || asset.height === undefined) return;
        if (asset.websiteId !== null && asset.websiteId !== siteId) return;
        map[id] = { width: asset.width, height: asset.height, ...(asset.alt ? { alt: asset.alt } : {}) };
      } catch (error) {
        if (!(error instanceof NotFoundError)) throw error;
      }
    }),
  );
  return map;
}
