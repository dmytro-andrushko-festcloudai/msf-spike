import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createExecutor } from './executor.mjs';
import { openStore } from './store.mjs';

const seedFile = join(dirname(fileURLToPath(import.meta.url)), '../seeds.json');
const setup = () => {
  const file = join(mkdtempSync(join(tmpdir(), 'mock-oms-')), 'data.json');

  return { file, run: createExecutor(openStore({ file, seedFile })) };
};

describe('mock-oms', () => {
  it('lists catalogues with a product count, like the page query', () => {
    const { run } = setup();
    const { data } = run({
      query: `query { catalogues: oms_product_v1_product_catalogues(order_by: { name: asc }) { fcp_id name items: productcatalogueitem_product_catalogue_fcp_id_array_aggregate { aggregate { count } } } }`,
    });

    expect(data.catalogues.map((item) => [item.name, item.items.aggregate.count])).toEqual([['Інтернет-магазин Копальня кави', 15], ['Подарунки', 3]]);
  });

  it('filters products with where and variables, with a nested category name', () => {
    const { run } = setup();
    const { data } = run({
      query: `query($where: oms_product_v1_products_bool_exp) { products: oms_product_v1_products(where: $where) { name items: productcategoryitem_product_fcp_id_array { category: product_category_items_product_category_fcp_id_product_categories { name } } } }`,
      variables: { where: { name: { _ilike: '%ефіопія%' } } },
    });

    expect(data.products).toHaveLength(1);
    expect(data.products[0].items[0].category.name).toBe('Кава');
  });

  it('returns a total with the same where', () => {
    const { run } = setup();
    const { data } = run({ query: `query { total: oms_nomenclature_v0_nomenclatures_aggregate(where: { name: { _ilike: "%ефіопія%" } }) { aggregate { count } } }` });

    expect(data.total.aggregate.count).toBe(3);
  });

  it('inserts a category without a parent, making it a root, and saves to the file', () => {
    const { file, run } = setup();
    const result = run({ query: `mutation { c: insert_oms_product_v1_product_categories_one(object: { name: "Новая" }) { fcp_id name } }` });
    const saved = JSON.parse(readFileSync(file, 'utf8')).product_categories.find((item) => item.name === 'Новая');

    expect(result.data.c.name).toBe('Новая');
    expect(saved.product_category_fcp_id).toBe(saved.fcp_id);
  });

  it('inserts a catalogue with nested product items', () => {
    const { run } = setup();
    const productId = run({ query: `query { p: oms_product_v1_products(limit: 2) { fcp_id } }` }).data.p;

    run({
      query: `mutation($object: oms_product_v1_product_catalogues_insert_input!) { c: insert_oms_product_v1_product_catalogues_one(object: $object) { fcp_id } }`,
      variables: { object: { name: 'Тест', productcatalogueitem_product_catalogue_fcp_id_array: { data: productId.map((item) => ({ product_fcp_id: item.fcp_id })) } } },
    });
    const { data } = run({ query: `query { c: oms_product_v1_product_catalogues(where: { name: { _eq: "Тест" } }) { n: productcatalogueitem_product_catalogue_fcp_id_array_aggregate { aggregate { count } } } }` });

    expect(data.c[0].n.aggregate.count).toBe(2);
  });

  it('keeps data between restarts and answers unknown fields with an error', () => {
    const { file, run } = setup();

    run({ query: `mutation { insert_oms_product_v1_products_one(object: { name: "Keep", type: "simple" }) { fcp_id } }` });
    const again = createExecutor(openStore({ file, seedFile }));

    expect(again({ query: `query { p: oms_product_v1_products(where: { name: { _eq: "Keep" } }) { name } }` }).data.p).toHaveLength(1);
    expect(run({ query: `query { nope { a } }` }).errors[0].message).toMatch(/not found/);
  });
  it('lists the collections of a workgroup and keeps a collection without one out of it', () => {
    const { run } = setup();
    const { data } = run({
      query: `query { workgroups: oms_workgroup_v1_workgroups(where: { name: { _eq: "Копальня кави" } }) { collections: productcollection_workgroup_fcp_id_array(order_by: { name: asc }) { name items: productcollectionitem_product_collection_fcp_id_array_aggregate { aggregate { count } } } } orphans: oms_product_collection_v1_product_collections(where: { workgroup_fcp_id: { _is_null: true } }) { name } }`,
    });

    expect(data.workgroups[0].collections.map((item) => item.name)).toEqual(['Кава', 'Подарункові набори', 'Шоколад та какао']);
    expect(data.orphans.map((item) => item.name)).toEqual(['Без воркгрупи']);
  });
});
