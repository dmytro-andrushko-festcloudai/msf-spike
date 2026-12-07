// Must match the users /api/dev-token knows.
const DEV_USERS = ['user-a', 'user-b', 'admin-platform'] as const;

export type DevUserId = (typeof DEV_USERS)[number];

export function parseDevUserId(value: unknown): DevUserId | null {
  return typeof value === 'string' && (DEV_USERS as readonly string[]).includes(value) ? (value as DevUserId) : null;
}

// Lets a parent that cannot postMessage (a lowcode Iframe block) open the editor; never under `next start`.
export function devUserIdFor(nodeEnv: string | undefined, user: unknown): DevUserId | null {
  return nodeEnv === 'production' ? null : parseDevUserId(user);
}
