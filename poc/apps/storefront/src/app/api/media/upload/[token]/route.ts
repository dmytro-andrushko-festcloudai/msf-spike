import { MEDIA_LIMITS, MEDIA_MESSAGES, ValidationError } from '@msf/data';
import { handle, json, noContent } from '../../../../../lib/http';
import { getMedia } from '../../../../../lib/media';

type Ctx = { params: Promise<{ token: string }> };

const tooLarge = () => json({ error: MEDIA_MESSAGES.tooLarge }, 413);

// Stops reading as soon as the body is over the limit, so a huge upload never sits in memory.
async function readCapped(req: Request, cap: number): Promise<Uint8Array | null> {
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > cap) return null;
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > cap) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const body = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    body.set(part, at);
    at += part.length;
  }
  return body;
}

/** The ticket in the address is the only credential: it names one file, one size and one moment. */
export function PUT(req: Request, ctx: Ctx): Promise<Response> {
  return handle(async () => {
    const { token } = await ctx.params;
    const body = await readCapped(req, MEDIA_LIMITS.maxBytes);
    if (body === null) return tooLarge();
    try {
      await getMedia().receive(token, body, req.headers.get('content-type') ?? '');
    } catch (e) {
      if (e instanceof ValidationError && e.message === MEDIA_MESSAGES.tooLarge) return tooLarge();
      throw e;
    }
    return noContent();
  });
}
