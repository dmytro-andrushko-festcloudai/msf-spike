import { listBlockMeta } from '@poc/block-schema';
import { handle, json } from '../../../lib/http';

// Public on purpose: block metadata only, no tenant data.
export function GET(): Promise<Response> {
  return handle(async () => json(listBlockMeta().map((m) => ({ ...m, previewUrl: `/block-previews/${m.type}.png` }))));
}
