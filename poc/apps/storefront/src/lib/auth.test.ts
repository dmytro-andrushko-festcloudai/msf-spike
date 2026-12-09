import { SignJWT } from 'jose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../app/api/dev-token/route';
import {
  AuthError,
  allowedOrigins,
  requireClaims,
  signPreviewToken,
  signToken,
  verifyPreviewToken,
  verifyToken,
} from './auth';

const claims = { sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' as const };
const secretBytes = () => new TextEncoder().encode('poc-dev-secret-not-for-production');

afterEach(() => vi.unstubAllEnvs());

describe('session tokens', () => {
  it.each([
    { sub: 'u', tenantId: 'platform', role: 'tenant' as const },
    { sub: 'u', tenantId: 'tenant-a', role: 'platform' as const },
  ])('rejects mismatched role/tenant coupling %j', async (c) => {
    await expect(verifyToken(await signToken(c))).rejects.toBeInstanceOf(AuthError);
  });
  it('accepts a platform role on the platform tenant', async () => {
    const c = { sub: 'u', tenantId: 'platform', role: 'platform' as const };
    expect(await verifyToken(await signToken(c))).toEqual(c);
  });
  it('verifyToken accepts a freshly signed token', async () => {
    expect(await verifyToken(await signToken(claims))).toEqual(claims);
  });
  it('rejects a tampered signature', async () => {
    const t = await signToken(claims);
    const bad = t.slice(0, -2) + (t.endsWith('AA') ? 'BB' : 'AA');
    await expect(verifyToken(bad)).rejects.toBeInstanceOf(AuthError);
  });
  it('rejects an expired token', async () => {
    await expect(verifyToken(await signToken(claims, { ttlSeconds: -1 }))).rejects.toBeInstanceOf(AuthError);
  });
  it('rejects null, empty and malformed tokens with AuthError', async () => {
    for (const t of [null, '', 'garbage', 'a.b.c']) {
      await expect(verifyToken(t)).rejects.toBeInstanceOf(AuthError);
    }
  });
  it('rejects an alg none token', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const t = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...claims, aud: 'session', exp: now + 600 })}.`;
    await expect(verifyToken(t)).rejects.toBeInstanceOf(AuthError);
  });
  it('rejects a token signed with another algorithm', async () => {
    const t = await new SignJWT({ ...claims })
      .setProtectedHeader({ alg: 'HS512' })
      .setAudience('session')
      .setExpirationTime('1h')
      .sign(secretBytes());
    await expect(verifyToken(t)).rejects.toBeInstanceOf(AuthError);
  });
  it('rejects invalid claim shapes', async () => {
    for (const bad of [{ ...claims, role: 'root' }, { ...claims, tenantId: '' }, { ...claims, sub: 5 }]) {
      const t = await new SignJWT(bad as never)
        .setProtectedHeader({ alg: 'HS256' })
        .setAudience('session')
        .setExpirationTime('1h')
        .sign(secretBytes());
      await expect(verifyToken(t)).rejects.toBeInstanceOf(AuthError);
    }
  });
});

describe('preview and blocks tokens', () => {
  const p = { storeId: 'store-a', slug: 'home', scope: 'preview' as const };
  it('round-trips a preview token', async () => {
    expect(await verifyPreviewToken(await signPreviewToken(p), 'preview')).toEqual({ storeId: 'store-a', slug: 'home' });
  });
  it('verifyPreviewToken rejects a token of the other scope', async () => {
    const preview = await signPreviewToken(p);
    const blocks = await signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' });
    await expect(verifyPreviewToken(preview, 'blocks')).rejects.toBeInstanceOf(AuthError);
    await expect(verifyPreviewToken(blocks, 'preview')).rejects.toBeInstanceOf(AuthError);
  });
  it('blocks tokens carry a wildcard store and slug', async () => {
    const t = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'blocks' });
    expect(await verifyPreviewToken(t, 'blocks')).toEqual({ storeId: '*', slug: '*' });
  });
  it('rejects an expired preview token', async () => {
    await expect(verifyPreviewToken(await signPreviewToken(p, -1), 'preview')).rejects.toBeInstanceOf(AuthError);
  });
  it('rejects null and malformed tokens with AuthError', async () => {
    for (const t of [null, '', 'garbage']) {
      await expect(verifyPreviewToken(t, 'preview')).rejects.toBeInstanceOf(AuthError);
    }
  });
  it('session and preview tokens are not interchangeable', async () => {
    await expect(verifyToken(await signPreviewToken(p))).rejects.toBeInstanceOf(AuthError);
    await expect(verifyPreviewToken(await signToken(claims), 'preview')).rejects.toBeInstanceOf(AuthError);
  });
});

describe('tokens without exp', () => {
  const noExp = (payload: Record<string, unknown>, aud: string) =>
    new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setAudience(aud).sign(secretBytes());
  it('verifyToken rejects a session token without exp', async () => {
    await expect(verifyToken(await noExp(claims, 'session'))).rejects.toBeInstanceOf(AuthError);
  });
  it('verifyPreviewToken rejects preview and blocks tokens without exp', async () => {
    const preview = await noExp({ storeId: 'store-a', slug: 'home' }, 'preview');
    const blocks = await noExp({ storeId: '*', slug: '*' }, 'blocks');
    await expect(verifyPreviewToken(preview, 'preview')).rejects.toBeInstanceOf(AuthError);
    await expect(verifyPreviewToken(blocks, 'blocks')).rejects.toBeInstanceOf(AuthError);
  });
});

describe('requireClaims', () => {
  it('throws AuthError without a Bearer header', async () => {
    await expect(requireClaims(new Request('http://x/api'))).rejects.toBeInstanceOf(AuthError);
    const basic = new Request('http://x/api', { headers: { authorization: 'Basic abc' } });
    await expect(requireClaims(basic)).rejects.toBeInstanceOf(AuthError);
  });
  it('returns claims for a valid Bearer token', async () => {
    const req = new Request('http://x/api', { headers: { authorization: `Bearer ${await signToken(claims)}` } });
    expect(await requireClaims(req)).toEqual(claims);
  });
});

describe('secret handling', () => {
  it('throws in production without POC_JWT_SECRET', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('POC_JWT_SECRET', '');
    await expect(signToken(claims)).rejects.toThrow(/POC_JWT_SECRET/);
    await expect(verifyToken('a.b.c')).rejects.toThrow(/POC_JWT_SECRET/);
  });
  it('uses POC_JWT_SECRET in production when set', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('POC_JWT_SECRET', 'a-production-secret-of-some-length');
    expect(await verifyToken(await signToken(claims))).toEqual(claims);
  });
});

describe('allowedOrigins', () => {
  it('defaults to the Meta4 dev origin', () => {
    vi.stubEnv('META4_ORIGIN', '');
    expect(allowedOrigins()).toEqual(['http://localhost:4209']);
  });
  it('parses, trims and drops empties', () => {
    vi.stubEnv('META4_ORIGIN', ' https://a.example , ,https://b.example,');
    expect(allowedOrigins()).toEqual(['https://a.example', 'https://b.example']);
  });
  it('never returns a wildcard', () => {
    vi.stubEnv('META4_ORIGIN', '*,https://a.example');
    expect(allowedOrigins()).toEqual(['https://a.example']);
  });
});

describe('POST /api/dev-token', () => {
  const post = (body: unknown, raw = false) =>
    POST(new Request('http://x/api/dev-token', { method: 'POST', body: raw ? (body as string) : JSON.stringify(body) }));

  it('returns 404 in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ userId: 'user-a' })).status).toBe(404);
  });
  it('maps users to claims', async () => {
    const res = await post({ userId: 'admin-platform' });
    expect(res.status).toBe(200);
    const { token } = await res.json();
    expect(await verifyToken(token)).toEqual({ sub: 'admin-platform', tenantId: 'platform', role: 'platform' });
  });
  it('returns 400 JSON for an unknown user', async () => {
    const res = await post({ userId: 'mallory' });
    expect(res.status).toBe(400);
    expect(await res.json()).toHaveProperty('error');
  });
  it('returns 400 for a non-JSON body and for inherited keys, ignores extra claims', async () => {
    expect((await post('not json', true)).status).toBe(400);
    expect((await post({ userId: 'constructor' })).status).toBe(400);
    const res = await post({ userId: 'user-a', tenantId: 'tenant-b' });
    expect(await verifyToken((await res.json()).token)).toEqual(claims);
  });
});

describe('live tokens and the scope matrix', () => {
  const ids = { storeId: 'store-a', slug: 'home' };
  const mk = async () => ({
    preview: await signPreviewToken({ ...ids, scope: 'preview' }),
    live: await signPreviewToken({ ...ids, scope: 'live' }),
    blocks: await signPreviewToken({ ...ids, scope: 'blocks' }),
  });

  it('round-trips a live token bound to the store and slug', async () => {
    expect(await verifyPreviewToken((await mk()).live, 'live')).toEqual(ids);
  });

  it('accepts each token only for its own scope', async () => {
    const t = await mk();
    for (const [issued, tok] of Object.entries(t)) {
      for (const scope of ['preview', 'live', 'blocks'] as const) {
        const check = verifyPreviewToken(tok, scope);
        if (issued === scope) await expect(check).resolves.toBeDefined();
        else await expect(check).rejects.toBeInstanceOf(AuthError);
      }
    }
  });

  it('puts the scope into the signed payload', async () => {
    const payload = JSON.parse(Buffer.from((await mk()).live.split('.')[1]!, 'base64url').toString());
    expect(payload).toMatchObject({ ...ids, scope: 'live', aud: 'live' });
  });

  it('rejects a live token whose payload scope does not match its audience', async () => {
    const forged = await new SignJWT({ ...ids, scope: 'preview' })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('live')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('poc-dev-secret-not-for-production'));
    await expect(verifyPreviewToken(forged, 'live')).rejects.toBeInstanceOf(AuthError);
  });

  it('still accepts a legacy preview token without a scope claim, for preview only', async () => {
    const legacy = await new SignJWT(ids)
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('preview')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('poc-dev-secret-not-for-production'));
    expect(await verifyPreviewToken(legacy, 'preview')).toEqual(ids);
    await expect(verifyPreviewToken(legacy, 'live')).rejects.toBeInstanceOf(AuthError);
  });

  it('rejects a live token without a scope claim', async () => {
    const bare = await new SignJWT(ids)
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('live')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('poc-dev-secret-not-for-production'));
    await expect(verifyPreviewToken(bare, 'live')).rejects.toBeInstanceOf(AuthError);
  });

  it('expires after five minutes by default', async () => {
    const payload = JSON.parse(Buffer.from((await mk()).live.split('.')[1]!, 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(300);
  });
});
