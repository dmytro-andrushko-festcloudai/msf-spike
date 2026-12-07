import { getData } from '../../../../lib/data';
import { BadRequest, handle, json } from '../../../../lib/http';

const COLLECTION_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Public on purpose: canvas data for the editor only; the storefront renders products server-side.
export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const collectionId = new URL(req.url).searchParams.get('collectionId') ?? '';
    if (collectionId.length > 64 || !COLLECTION_ID_RE.test(collectionId)) throw new BadRequest('Invalid collectionId');
    return json({ products: await getData().catalog.products(collectionId) });
  });
}
