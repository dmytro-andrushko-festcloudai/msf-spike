import type { Store } from '@msf/data';
import { getData } from './data';
import { collectionProducts, OmsUnavailable } from './oms';

type Site = Pick<Store, 'id' | 'tenantId' | 'shopEnabled' | 'platformSource'>;

const DEFAULT_TTL_SECONDS = 30;
const RETRY_AFTER_FAILURE_MS = 5_000;

const checkedAt = new Map<string, number>();
const running = new Map<string, Promise<boolean>>();

const ttlMs = () => {
  const seconds = Number(process.env.PLATFORM_PRODUCTS_TTL_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_TTL_SECONDS) * 1000;
};

async function load(store: Site): Promise<boolean> {
  const source = store.platformSource;
  if (!source) return false;
  try {
    const items = await collectionProducts(source.workgroupId, source.collectionId);
    // The pair is gone or no longer matches: keep what the shop has rather than empty it on a doubtful answer.
    if (items === null) return false;
    const result = await getData().shop.syncPlatform(
      store.tenantId,
      store.id,
      items.map(({ id, sku, title, price }) => ({ id, sku, name: title, price })),
    );
    checkedAt.set(store.id, Date.now());
    return result.added + result.updated + result.removed > 0;
  } catch (e) {
    if (!(e instanceof OmsUnavailable)) throw e;
    checkedAt.set(store.id, Date.now() - ttlMs() + RETRY_AFTER_FAILURE_MS);
    console.error(`Platform products of store ${store.id} could not be read`);
    return false;
  }
}

/**
 * Brings the shop's platform products up to date when they were last read more than the lifetime ago. A platform that
 * does not answer leaves the shop as it is. Resolves to whether anything changed.
 */
export function refreshPlatformProducts(store: Site, opts: { force?: boolean } = {}): Promise<boolean> {
  if (!store.shopEnabled || !store.platformSource) return Promise.resolve(false);
  const last = checkedAt.get(store.id);
  if (!opts.force && last !== undefined && Date.now() - last < ttlMs()) return Promise.resolve(false);
  const active = running.get(store.id);
  if (active) return active;
  const started = load(store).finally(() => running.delete(store.id));
  running.set(store.id, started);
  return started;
}

export function forgetPlatformRefresh(): void {
  checkedAt.clear();
  running.clear();
}
