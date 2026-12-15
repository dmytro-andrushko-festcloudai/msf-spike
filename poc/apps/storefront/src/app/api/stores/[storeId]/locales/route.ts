import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../../../lib/http';
import { localesView } from '../../../../../lib/locale-admin';
import { revalidateStore } from '../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return json(await localesView(claims.tenantId, storeId));
  });
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const body = await readJsonObject(req);
    if (body.copyFrom !== undefined && typeof body.copyFrom !== 'boolean') throw new BadRequest('Choose whether to copy the pages');
    const locales = await getData().locales.add(claims.tenantId, storeId, { locale: body.locale, copyFrom: body.copyFrom });
    revalidateStore(storeId);
    return json(await localesView(claims.tenantId, storeId, locales), 201);
  });
}
