import { ValidationError } from '@msf/data';
import { getData } from './data';
import { collectionProducts, omsId } from './oms';
import { refreshPlatformProducts } from './platform-products';

export interface CollectionChoice {
  workgroupId: string;
  collectionId: string;
}

export function readCollectionChoice(body: Record<string, unknown>): CollectionChoice | null {
  if (body.collectionId === undefined && body.workgroupId === undefined) return null;
  if (body.catalogId !== undefined || body.catalogIds !== undefined) {
    throw new ValidationError('Choose either a collection or catalogs');
  }
  return { workgroupId: omsId(body.workgroupId, 'workgroupId'), collectionId: omsId(body.collectionId, 'collectionId') };
}

/** Read before the site changes, so a wrong pair is refused while nothing exists yet. */
export async function checkChoice(choice: CollectionChoice): Promise<void> {
  const products = await collectionProducts(choice.workgroupId, choice.collectionId);
  if (!products) throw new ValidationError('The collection does not belong to the workgroup');
}

/** Binds the shop to the collection and reads its products once now; later reads follow the refresh lifetime. */
export async function bindCollection(tenantId: string, storeId: string, choice: CollectionChoice): Promise<{ products: number }> {
  const data = getData();
  const store = await data.shop.setPlatformSource(tenantId, storeId, choice);
  await refreshPlatformProducts(store, { force: true });
  const shown = (await data.shop.products(tenantId, storeId)).filter((p) => p.id.startsWith('oms-'));
  return { products: shown.length };
}
