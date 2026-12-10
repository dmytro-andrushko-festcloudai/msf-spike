import { ForbiddenError } from '@msf/data';
import { requireClaims, signPreviewToken } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { BadRequest, handle, json, readJsonObject, str } from '../../../lib/http';

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const body = await readJsonObject(req);
    const { scope } = body;
    if (scope !== 'preview' && scope !== 'live' && scope !== 'blocks') throw new BadRequest('Invalid scope');

    if (scope === 'blocks') {
      if (claims.role !== 'platform') throw new ForbiddenError('Only the platform role can preview blocks');
      const pt = await signPreviewToken({ storeId: '*', slug: '*', scope });
      return json({ url: `/_blocks?pt=${encodeURIComponent(pt)}` });
    }

    const storeId = str(body.storeId, 'storeId', 100);
    const slug = str(body.slug, 'slug', 100);
    if (claims.role === 'platform') await getData().stores.ownerOf(storeId);
    else await getData().stores.get(claims.tenantId, storeId);

    const pt = await signPreviewToken({ storeId, slug, scope });
    const prefix = scope === 'live' ? '_live' : '_preview';
    return json({ url: `/${prefix}/${encodeURIComponent(storeId)}/${encodeURIComponent(slug)}?pt=${encodeURIComponent(pt)}` });
  });
}
