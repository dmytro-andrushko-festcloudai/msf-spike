import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { BadRequest, LOCALE_RE, siteDefaultLocale, handle, json, readJsonObject, str } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    return json({ pages: await getData().pages.list(claims.tenantId, storeId) });
  });
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const body = await readJsonObject(req);
    const slug = body.slug === undefined ? undefined : str(body.slug, 'slug', 100);
    const templateId = body.templateId === undefined ? undefined : str(body.templateId, 'templateId', 60);
    const title = body.title === undefined ? undefined : str(body.title, 'title');
    const locale = body.locale === undefined ? await siteDefaultLocale(claims.tenantId, storeId) : str(body.locale, 'locale', 10);
    if (!LOCALE_RE.test(locale)) throw new BadRequest('Invalid locale');
    return json(await getData().pages.create(claims.tenantId, storeId, { slug, locale, title, templateId }, claims.sub), 201);
  });
}
