import { SignJWT, jwtVerify } from 'jose';

export { allowedOrigins } from './frame';

export interface Claims {
  sub: string;
  tenantId: string;
  role: 'tenant' | 'platform';
}

export class AuthError extends Error {
  static readonly kind = 'AuthError';
  readonly kind = 'AuthError';
  static [Symbol.hasInstance](this: { kind?: string }, value: unknown): boolean {
    return value instanceof Error && (value as { kind?: unknown }).kind === this.kind;
  }
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'AuthError';
  }
}

type Scope = 'preview' | 'live' | 'blocks';
type Audience = 'session' | Scope;

const DEV_SECRET = 'poc-dev-secret-not-for-production';

function secret(): Uint8Array {
  const fromEnv = process.env.POC_JWT_SECRET;
  if (fromEnv) return new TextEncoder().encode(fromEnv);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('POC_JWT_SECRET must be set in production');
  }
  return new TextEncoder().encode(DEV_SECRET);
}

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

async function sign(payload: Record<string, unknown>, aud: Audience, ttlSeconds: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(aud)
    .setIssuedAt(now)
    .setExpirationTime(now + ttlSeconds)
    .sign(secret());
}

async function verify(token: string | null, aud: Audience): Promise<Record<string, unknown>> {
  if (!token) throw new AuthError('Missing token');
  const key = secret();
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], audience: aud, requiredClaims: ['exp'] });
    return payload;
  } catch {
    throw new AuthError('Invalid token');
  }
}

export async function signToken(c: Claims, opts: { ttlSeconds?: number } = {}): Promise<string> {
  return sign({ sub: c.sub, tenantId: c.tenantId, role: c.role }, 'session', opts.ttlSeconds ?? 3600);
}

export async function verifyToken(token: string | null): Promise<Claims> {
  const p = await verify(token, 'session');
  if (!isNonEmptyString(p.sub) || !isNonEmptyString(p.tenantId) || (p.role !== 'tenant' && p.role !== 'platform')) {
    throw new AuthError('Invalid token claims');
  }
  if ((p.role === 'platform') !== (p.tenantId === 'platform')) throw new AuthError('Invalid token claims');
  return { sub: p.sub, tenantId: p.tenantId, role: p.role };
}

export async function signPreviewToken(
  p: { storeId: string; slug: string; scope: Scope },
  ttlSeconds = 300,
): Promise<string> {
  const blocks = p.scope === 'blocks';
  return sign({ storeId: blocks ? '*' : p.storeId, slug: blocks ? '*' : p.slug, scope: p.scope }, p.scope, ttlSeconds);
}

export async function verifyPreviewToken(
  token: string | null,
  scope: Scope,
): Promise<{ storeId: string; slug: string }> {
  const p = await verify(token, scope);
  if (!isNonEmptyString(p.storeId) || !isNonEmptyString(p.slug)) throw new AuthError('Invalid token claims');
  // Preview tokens issued before the scope claim existed have none; only the preview scope accepts them.
  if (p.scope !== undefined ? p.scope !== scope : scope !== 'preview') throw new AuthError('Invalid token claims');
  const wildcard = scope === 'blocks';
  if ((p.storeId === '*') !== wildcard || (p.slug === '*') !== wildcard) throw new AuthError('Invalid token claims');
  return { storeId: p.storeId, slug: p.slug };
}

export async function requireClaims(req: Request): Promise<Claims> {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '');
  return verifyToken(m?.[1] ?? null);
}
