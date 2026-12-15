import { requireClaims } from '../../../../../../lib/auth';
import { getData } from '../../../../../../lib/data';
import { BadRequest, handle, json, parseJsonObject, readJsonObject } from '../../../../../../lib/http';
import { localesView } from '../../../../../../lib/locale-admin';
import { revalidateStore } from '../../../../../../lib/store-api';

type Ctx = { params: Promise<{ storeId: string; locale: string }> };

export function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, locale } = await ctx.params;
    const body = await readJsonObject(req);
    if (body.default !== true) throw new BadRequest('Choose what to change');
    const locales = await getData().locales.setDefault(claims.tenantId, storeId, locale);
    revalidateStore(storeId);
    return json(await localesView(claims.tenantId, storeId, locales));
  });
}

export function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId, locale } = await ctx.params;
    const text = await req.text();
    const confirm = text.trim() === '' ? undefined : parseJsonObject(text).confirm;
    const locales = await getData().locales.remove(claims.tenantId, storeId, locale, confirm);
    revalidateStore(storeId);
    return json(await localesView(claims.tenantId, storeId, locales));
  });
}
