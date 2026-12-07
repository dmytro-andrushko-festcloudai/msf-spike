import { formatVersion } from '@poc/data';
import { revalidateTag } from 'next/cache';
import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    const version = await getData().publish.create(claims.tenantId, storeId, claims.sub);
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
