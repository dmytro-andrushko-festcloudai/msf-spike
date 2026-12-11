import { formatVersion, type PublishOptions } from '@msf/data';
import { revalidateTag } from 'next/cache';
import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { BadRequest, handle, json, readJsonObject } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

async function readOptions(req: Request): Promise<PublishOptions> {
  const text = await req.clone().text();
  if (text.trim() === '') return {};
  const body = await readJsonObject(req);
  const opts: PublishOptions = {};
  if (body.pages !== undefined) {
    const { pages } = body;
    const isRef = (p: unknown): p is { slug: string; locale: string } =>
      typeof p === 'object' && p !== null && typeof (p as { slug?: unknown }).slug === 'string' && typeof (p as { locale?: unknown }).locale === 'string';
    if (!Array.isArray(pages) || !pages.every(isRef)) throw new BadRequest('Invalid pages');
    opts.pages = pages.map((p) => ({ slug: p.slug, locale: p.locale }));
  }
  if (body.theme !== undefined) {
    if (typeof body.theme !== 'boolean') throw new BadRequest('Invalid theme');
    opts.theme = body.theme;
  }
  if (body.settings !== undefined) {
    if (typeof body.settings !== 'boolean') throw new BadRequest('Invalid settings');
    opts.settings = body.settings;
  }
  if (body.home !== undefined) {
    if (typeof body.home !== 'boolean') throw new BadRequest('Invalid home');
    opts.home = body.home;
  }
  return opts;
}

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const opts = await readOptions(req);
    const version = await getData().publish.create(claims.tenantId, storeId, claims.sub, opts);
    revalidateTag(`store:${storeId}`, { expire: 0 });
    return json({ ...version, version: formatVersion(version.number) });
  });
}

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const versions = await getData().publish.list(claims.tenantId, storeId);
    return json({ versions: versions.map((v) => ({ ...v, version: formatVersion(v.number) })) });
  });
}
