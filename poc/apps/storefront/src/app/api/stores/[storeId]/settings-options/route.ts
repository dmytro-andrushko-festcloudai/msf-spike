import { CURRENCIES, TIME_ZONES, currencyLabel, timeZoneLabel } from '@msf/block-schema';
import { requireClaims } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { handle, json } from '../../../../../lib/http';

type Ctx = { params: Promise<{ storeId: string }> };

export function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const claims = await requireClaims(req);
    const { storeId } = await ctx.params;
    await getData().stores.get(claims.tenantId, storeId);
    return json({
      timeZones: TIME_ZONES.map((value) => ({ value, label: timeZoneLabel(value) })),
      currencies: CURRENCIES.map((value) => ({ value, label: currencyLabel(value) })),
    });
  });
}
