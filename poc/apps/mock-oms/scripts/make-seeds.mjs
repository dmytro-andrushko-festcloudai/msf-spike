import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

let counter = 0;
const id = (prefix) => `${prefix}-0000-4000-8000-${String(++counter).padStart(12, '0')}`;
const at = '2026-12-01T10:00:00.000Z';
const base = { tenant_id: 1, audit_created_at: at, audit_created_by: 'seed', audit_source: 'mock-oms' };

const workgroups = ['Копальня кави', 'тестBL', 'ТестBLGroup', 'ФЕСТ КЛАУД AI', 'Холдинг'].map((name) => ({
  ...base, fcp_id: id('aaaaaaaa'), name, deleted: false, parent_fcp_id: null, structure_type: 'ORGANIZATIONAL',
}));

const categoryNames = ['На презент', 'Лімітована колекція кави', 'Наша Незалежність', 'Кавовий календар Просвіта', 'Кавова підписка', 'Кава', 'Дріпи', 'Кава на подарунок', 'Чай', 'Какао | Гарячий шоколад', 'Пластова лінійка', 'Шоколад'];
const product_categories = categoryNames.map((name) => {
  const fcp_id = id('bbbbbbbb');

  return { ...base, fcp_id, name, description: null, product_category_fcp_id: fcp_id };
});
const category = (name) => product_categories.find((item) => item.name === name).fcp_id;

const units_of_measure = [
  { ...base, fcp_id: id('cccccccc'), code: 'PCS', name: 'шт', full_name: 'штука', tax_code: null },
  { ...base, fcp_id: id('cccccccc'), code: 'GRM', name: 'г', full_name: 'грам', tax_code: null },
];
const [pcs, gram] = units_of_measure;
const nomenclature_types = [{ ...base, fcp_id: id('dddddddd'), name: 'Готова продукція', meal_type: null, nomenclature_kind: 'GOODS', unit_of_measure_fcp_id: pcs.fcp_id }];
const codes_uktzed = [{ ...base, fcp_id: id('eeeeeeee'), code: '0901', name: 'Кава', type: 'GOODS' }, { ...base, fcp_id: id('eeeeeeee'), code: '0902', name: 'Чай', type: 'GOODS' }];
const price_types = [{ ...base, fcp_id: id('ffffffff'), name: 'Роздрібна', external: null }];

const PRODUCTS = [
  ['Кава Різдвяна', ['Кава', 'Лімітована колекція кави', 'На презент'], [['', 520]]],
  ['Тубус Різдвяна кава', ['На презент', 'Кава на подарунок'], [['', 280]]],
  ['Адвент календар', ['Кавовий календар Просвіта', 'На презент'], [['', 2100]]],
  ['Різдвяний чорний чай', ['Чай', 'На презент'], [['', 250]]],
  ['Кава Просвіта Лев', ['Дріпи', 'Кавовий календар Просвіта'], [['', 60]]],
  ['Кава «Ефіопія»', ['Кава'], [[' 100 г', 120], [' 250 г', 280], [' 500 г', 520]]],
  ['Гарячий шоколад зі смаком банану', ['Какао | Гарячий шоколад'], [['', 150]]],
  ['Гарячий шоколад зі смаком лісового горіха', ['Какао | Гарячий шоколад'], [['', 150]]],
  ['Гарячий шоколад зі смаком полуниці', ['Какао | Гарячий шоколад'], [['', 150]]],
  ['Гарячий шоколад зі смаком солоної карамелі', ['Какао | Гарячий шоколад'], [['', 150]]],
  ['Матча', ['Чай'], [['', 250]]],
  ['Чай Різдвяний', ['Чай', 'На презент'], [['', 30]]],
  ['Трави мольфара «Імунний чай»', ['Чай'], [['', 90]]],
  ['Какао-порошок WOW CACAO «VELVET BROWN»', ['Какао | Гарячий шоколад'], [['', 450]]],
  ['Какао в тубусі BRI BRI', ['Какао | Гарячий шоколад', 'На презент'], [['', 1150]]],
];

const products = [];
const product_category_items = [];
const nomenclatures = [];
const prices = [];

PRODUCTS.forEach(([name, cats, sizes], index) => {
  const product = { ...base, fcp_id: id('11111111'), name, type: 'simple', external: null };

  products.push(product);
  cats.forEach((cat) => product_category_items.push({ ...base, fcp_id: id('22222222'), product_fcp_id: product.fcp_id, product_category_fcp_id: category(cat) }));
  sizes.forEach(([suffix, price]) => {
    const nomenclature = {
      ...base, fcp_id: id('33333333'), name: `${name}${suffix}`, sku: `CK-${String(index + 1).padStart(3, '0')}${suffix ? `-${suffix.trim().split(' ')[0]}` : ''}`,
      barcode: null, product_fcp_id: product.fcp_id, unit_of_measure_fcp_id: suffix ? gram.fcp_id : pcs.fcp_id,
      manufacturer_name: 'Копальня кави', country_of_origin: 'Україна', code_uktzed_fcp_id: codes_uktzed[0].fcp_id,
      nomenclature_type_fcp_id: nomenclature_types[0].fcp_id, vat_rate: '20', vat_relief: null, tax_benefit_code: null,
      shelf_life: null, storing_temperature_from: null, storing_temperature_to: null, responsible_manager: null,
      pos_nomenclature_kind: null, nomenclature_kind: 'GOODS', food_cost_type: null, own_production: true, excise_applicable: false,
    };

    nomenclatures.push(nomenclature);
    prices.push({ ...base, fcp_id: id('44444444'), nomenclature_fcp_id: nomenclature.fcp_id, price_type_fcp_id: price_types[0].fcp_id, price_value: String(price), price_value_decimal: price, currency_fcp_id: 'UAH', effective_date: '2026-01-01', workgroup_fcp_id: workgroups[0].fcp_id });
  });
});

const catalogue = (name, filter) => {
  const row = { ...base, fcp_id: id('55555555'), name, workgroup_fcp_id: workgroups[0].fcp_id };

  return [row, products.filter(filter).map((product) => ({ ...base, fcp_id: id('66666666'), product_fcp_id: product.fcp_id, product_catalogue_fcp_id: row.fcp_id }))];
};
const [shop, shopItems] = catalogue('Інтернет-магазин Копальня кави', () => true);
const [gifts, giftItems] = catalogue('Подарунки', (product) => /Тубус|Адвент|Просвіта/.test(product.name));

const collection = (name, workgroup, filter) => {
  const row = { ...base, fcp_id: id('77777777'), name, type: 'MANUAL', product_collection_fcp_id: null, workgroup_fcp_id: workgroup?.fcp_id ?? null, external: null };
  const items = nomenclatures.filter(filter).map((nomenclature) => ({ ...base, fcp_id: id('88888888'), product_collection_fcp_id: row.fcp_id, nomenclature_fcp_id: nomenclature.fcp_id, external: null }));

  return [row, items];
};
const productName = (nomenclature) => products.find((product) => product.fcp_id === nomenclature.product_fcp_id).name;
const [coffee, coffeeItems] = collection('Кава', workgroups[0], (item) => /Кава|Ефіопія/.test(productName(item)));
const [giftSet, giftSetItems] = collection('Подарункові набори', workgroups[0], (item) => /Тубус|Адвент|Просвіта/.test(productName(item)));
const [chocolate, chocolateItems] = collection('Шоколад та какао', workgroups[0], (item) => /шоколад/i.test(productName(item)));
const [sample, sampleItems] = collection('Тестова колекція', workgroups[1], (item) => /Ефіопія/.test(productName(item)));
const [loose, looseItems] = collection('Без воркгрупи', null, (item) => /Чай/.test(productName(item)));

const seeds = {
  product_collections: [coffee, giftSet, chocolate, sample, loose],
  product_collection_items: [...coffeeItems, ...giftSetItems, ...chocolateItems, ...sampleItems, ...looseItems],
  workgroups, product_categories, products, product_category_items, units_of_measure, nomenclature_types, codes_uktzed, price_types,
  nomenclatures, prices, unit_of_measure_multipliers: [], product_catalogues: [shop, gifts], product_catalogue_items: [...shopItems, ...giftItems],
};

writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '../seeds.json'), JSON.stringify(seeds, null, 2));
console.log(Object.fromEntries(Object.entries(seeds).map(([key, rows]) => [key, rows.length])));
