export const TABLES = {
  oms_workgroup_v1_workgroups: 'workgroups',
  oms_product_v1_product_categories: 'product_categories',
  oms_product_v1_products: 'products',
  oms_product_v1_product_category_items: 'product_category_items',
  oms_product_v1_product_catalogues: 'product_catalogues',
  oms_product_v1_product_catalogue_items: 'product_catalogue_items',
  oms_product_collection_v1_product_collections: 'product_collections',
  oms_product_collection_v1_product_collection_items: 'product_collection_items',
  oms_nomenclature_v0_nomenclatures: 'nomenclatures',
  oms_nomenclature_v0_codes_uktzed: 'codes_uktzed',
  oms_nomenclature_v0_nomenclature_types: 'nomenclature_types',
  oms_nomenclature_v0_unit_of_measure_multipliers: 'unit_of_measure_multipliers',
  oms_uom_v0_units_of_measure: 'units_of_measure',
  oms_price_v0_prices: 'prices',
  oms_price_type_v0_price_types: 'price_types',
};

const rel = (table, kind, local, remote) => ({ table, kind, local, remote });

export const RELATIONS = {
  products: {
    productcategoryitem_product_fcp_id_array: rel('product_category_items', 'array', 'fcp_id', 'product_fcp_id'),
    productcatalogueitem_product_fcp_id_array: rel('product_catalogue_items', 'array', 'fcp_id', 'product_fcp_id'),
    nomenclature_product_fcp_id_array: rel('nomenclatures', 'array', 'fcp_id', 'product_fcp_id'),
  },
  product_categories: {
    product_categories_product_category_fcp_id_product_categories: rel('product_categories', 'object', 'product_category_fcp_id', 'fcp_id'),
    productcategory_product_category_fcp_id_array: rel('product_categories', 'array', 'fcp_id', 'product_category_fcp_id'),
    productcategoryitem_product_category_fcp_id_array: rel('product_category_items', 'array', 'fcp_id', 'product_category_fcp_id'),
  },
  product_category_items: {
    product_category_items_product_category_fcp_id_product_categories: rel('product_categories', 'object', 'product_category_fcp_id', 'fcp_id'),
    product_category_items_product_fcp_id_products: rel('products', 'object', 'product_fcp_id', 'fcp_id'),
  },
  product_catalogues: {
    productcatalogueitem_product_catalogue_fcp_id_array: rel('product_catalogue_items', 'array', 'fcp_id', 'product_catalogue_fcp_id'),
    product_catalogues_workgroup_fcp_id_workgroups: rel('workgroups', 'object', 'workgroup_fcp_id', 'fcp_id'),
  },
  product_catalogue_items: {
    product_catalogue_items_product_fcp_id_products: rel('products', 'object', 'product_fcp_id', 'fcp_id'),
    product_catalogue_items_product_catalogue_fcp_id_product_catalogues: rel('product_catalogues', 'object', 'product_catalogue_fcp_id', 'fcp_id'),
  },
  workgroups: {
    productcollection_workgroup_fcp_id_array: rel('product_collections', 'array', 'fcp_id', 'workgroup_fcp_id'),
    price_workgroup_fcp_id_array: rel('prices', 'array', 'fcp_id', 'workgroup_fcp_id'),
    productcatalogue_workgroup_fcp_id_array: rel('product_catalogues', 'array', 'fcp_id', 'workgroup_fcp_id'),
    workgroup_parent_fcp_id_array: rel('workgroups', 'array', 'fcp_id', 'parent_fcp_id'),
    workgroups_parent_fcp_id_workgroups: rel('workgroups', 'object', 'parent_fcp_id', 'fcp_id'),
  },
  product_collections: {
    product_collections_workgroup_fcp_id_workgroups: rel('workgroups', 'object', 'workgroup_fcp_id', 'fcp_id'),
    product_collections_product_collection_fcp_id_product_collections: rel('product_collections', 'object', 'product_collection_fcp_id', 'fcp_id'),
    productcollection_product_collection_fcp_id_array: rel('product_collections', 'array', 'fcp_id', 'product_collection_fcp_id'),
    productcollectionitem_product_collection_fcp_id_array: rel('product_collection_items', 'array', 'fcp_id', 'product_collection_fcp_id'),
  },
  product_collection_items: {
    product_collection_items_product_collection_fcp_id_product_collections: rel('product_collections', 'object', 'product_collection_fcp_id', 'fcp_id'),
    product_collection_items_nomenclature_fcp_id_nomenclatures: rel('nomenclatures', 'object', 'nomenclature_fcp_id', 'fcp_id'),
  },
  nomenclatures: {
    nomenclatures_nomenclature_fcp_id_unit_of_measure_multipliers: rel('unit_of_measure_multipliers', 'object', 'fcp_id', 'nomenclature_fcp_id'),
    nomenclatures_code_uktzed_fcp_id_codes_uktzed: rel('codes_uktzed', 'object', 'code_uktzed_fcp_id', 'fcp_id'),
    nomenclatures_nomenclature_type_fcp_id_nomenclature_types: rel('nomenclature_types', 'object', 'nomenclature_type_fcp_id', 'fcp_id'),
    nomenclatures_unit_of_measure_fcp_id_units_of_measure: rel('units_of_measure', 'object', 'unit_of_measure_fcp_id', 'fcp_id'),
    nomenclatures_product_fcp_id_products: rel('products', 'object', 'product_fcp_id', 'fcp_id'),
    productcollectionitem_nomenclature_fcp_id_array: rel('product_collection_items', 'array', 'fcp_id', 'nomenclature_fcp_id'),
    price_nomenclature_fcp_id_array: rel('prices', 'array', 'fcp_id', 'nomenclature_fcp_id'),
  },
  prices: {
    prices_nomenclature_fcp_id_nomenclatures: rel('nomenclatures', 'object', 'nomenclature_fcp_id', 'fcp_id'),
    prices_price_type_fcp_id_price_types: rel('price_types', 'object', 'price_type_fcp_id', 'fcp_id'),
    prices_workgroup_fcp_id_workgroups: rel('workgroups', 'object', 'workgroup_fcp_id', 'fcp_id'),
  },
};
