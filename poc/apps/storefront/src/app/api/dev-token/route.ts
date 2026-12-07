import { type Claims, signToken } from '../../../lib/auth';

const USERS = new Map<string, Claims>([
  ['user-a', { sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }],
  ['user-b', { sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }],
  ['admin-platform', { sub: 'admin-platform', tenantId: 'platform', role: 'platform' }],
]);

export async function POST(req: Request): Promise<Response> {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Body must be JSON' }, { status: 400 });
  }
  const userId = typeof body === 'object' && body !== null ? (body as { userId?: unknown }).userId : undefined;
  const claims = typeof userId === 'string' ? USERS.get(userId) : undefined;
  if (!claims) return Response.json({ error: 'Unknown userId' }, { status: 400 });
  return Response.json({ token: await signToken(claims) });
}
