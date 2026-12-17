import { ForbiddenError } from '@msf/data';
import { requireClaims } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { templatePictureOf } from '../../../lib/template-previews';
import { BadRequest, handle, json, readJsonObject, str } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    await requireClaims(req);
    const templates = await getData().stores.listTemplates();
    return json(
      templates.map((t) => {
        const picture = templatePictureOf(t.id);
        return {
          id: t.id,
          name: t.name,
          serveType: t.serveType,
          supportsShop: t.supportsShop,
          previewUrl: `/_preview/${t.id}/home`,
          description: picture?.description ?? '',
          pictureUrl: picture?.pictureUrl ?? '',
        };
      }),
    );
  });
}

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    if (claims.role !== 'platform') throw new ForbiddenError('Platform role required');
    const body = await readJsonObject(req);
    const name = str(body.name, 'name');
    if (body.fromStoreId !== undefined && typeof body.fromStoreId !== 'string') throw new BadRequest('Invalid fromStoreId');
    const data = getData();
    const template =
      typeof body.fromStoreId === 'string'
        ? await data.stores.saveAsTemplate(claims.tenantId, body.fromStoreId, { name }, claims.sub)
        : await data.stores.createTemplate(claims.tenantId, { name }, claims.sub);
    return json(template, 201);
  });
}
