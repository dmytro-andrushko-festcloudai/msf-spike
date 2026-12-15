export interface RateLimiter {
  /** Counts one hit for the key and says whether it is still within the limit. */
  hit(key: string): boolean;
}

const MAX_KEYS = 10_000;

export function createRateLimiter(max: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    hit(key) {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((at) => t - at < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.delete(key);
      hits.set(key, recent);
      // The oldest keys go first, so a flood of fresh addresses cannot grow the table without bound.
      if (hits.size > MAX_KEYS) hits.delete(hits.keys().next().value as string);
      return true;
    },
  };
}
