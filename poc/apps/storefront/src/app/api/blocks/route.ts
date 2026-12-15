import { listBlockMeta } from '@msf/block-schema';
import { hasPreview, iconUrl, previewUrl } from '@msf/blocks';
import { handle, json } from '../../../lib/http';

// Public on purpose: block metadata only, no tenant data.
export function GET(): Promise<Response> {
  return handle(async () => json(listBlockMeta().map((m) => ({ ...m, ...(hasPreview(m.type) ? { previewUrl: previewUrl(m.type) } : { iconUrl: iconUrl(m.type) }) }))));
}
