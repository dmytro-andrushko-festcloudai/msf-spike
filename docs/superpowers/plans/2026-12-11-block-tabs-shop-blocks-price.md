# План: вкладки Blocks / Shop blocks / Sections, магазинні блоки з простих блоків, ціна як сутність

> **Для виконавців:** ОБОВ'ЯЗКОВИЙ ДОПОМІЖНИЙ НАВИК: superpowers:subagent-driven-development (рекомендовано) або superpowers:executing-plans, щоб виконувати план задача за задачею. Кроки позначені чекбоксами (`- [ ]`) для відстеження.

**Мета:** Редактор має три вкладки зліва (Blocks, Shop blocks, Sections); секції й магазинні блоки складаються з простих блоків і налаштовуються як вони; ціна стає окремою сутністю, яку власник редагує у вкладці Products.

**Архітектура:** Прості блоки (`Stack`, `Text`, `Button`, `Input`, `Image`) отримують прив'язку до даних (`source`, дія `addToCart`), тож «Product title», «Product price» та інші магазинні блоки стають псевдонімами простих блоків із фіксованою прив'язкою (як секції це псевдоніми `Stack`). Блок `ProductList` повторює свій шаблон по товарах сайту. Ціна живе в записі `ProductPrice` поруч із товаром сайту, а не полем самого товару.

**Стек:** TypeScript, React 19, Puck 0.23.0 (закріплено), zod, vitest, Playwright; адмінка Meta4 (`fest/meta4`, `apps/storefront-cms/lowcode`).

**Специфікація:** [primitive-blocks-design](../specs/2026-12-09-primitive-blocks-design.md), [local-products-design](../specs/2026-12-11-local-products-design.md); новий розділ про ціну додає Задача 2.

Репозиторії: `S` = `multi-storefront-spike`, `M` = `meta4`. Шляхи без префікса лежать у `S/poc`.

## Що знайдено в історії

- Вкладка Sections була плагіном Puck у iframe-редакторі (`46a2938`). Після видалення iframe її код лишився тільки в e2e-стенді: `packages/editor/e2e/harness/sections-plugin.tsx`. Пакет `@msf/editor` її не постачає, тож хост без власної панелі секцій не має.
- Нова оболонка (`c8b40ec`) має одну вкладку «Add» з `Puck.Components`, тобто акордеон категорій. Категорія Shop Elements видима лише з `productPage`, тому на звичайній сторінці магазину її немає, а Sections у конфігу сховані (`visible: false`).
- Категорія `Blocks` у `config.tsx` складається зі семи готових плоских блоків (`Header`, `Footer`, `Banner`, `RichText`, `ProductGrid`, `Faq`, `ContactForm`) із власними CSS-модулями. Їх не можна зменшити чи змінити поза пропсами автора. Магазинні елементи (`ProductTitle`, `ProductPrice`, `BuyButton`…) мають так само фіксований вигляд (`product.module.css`).
- Ціна зараз просто `number` на `Product` і `StoreProduct` (лише власний товар її редагує, прив'язаний бере з платформи). Валюти й старої ціни як сутності немає.

## Глобальні обмеження

- Текст плану, пояснення й опис кроків українською; назви коду, тестів, команд, шляхів, полів і тексти інтерфейсу англійською.
- Повідомлення комітів: коротке наказове речення англійською, без префікса `feat:` і без рядків про авторство. Пуші не робимо.
- Без коментарів, які переказують код. Нових npm-залежностей не додаємо. Puck лишається `0.23.0`.
- Сторінки, збережені до зміни, валідні й рендеряться так само (старі типи `Banner`, `ProductGrid`, `ProductSection` тощо лишаються типами вузлів, але зникають із вкладок).
- Публічний сайт не отримує JavaScript від блоків, крім уже наявних острівців (кошик, кількість, галерея).
- Ціну замовлення й видимість рядка визначає лише сервер.
- Субагентів запускаємо на `sonnet` (рішення користувача).

## Підтверджені рішення (2026-12-11)

1. **Header і Footer** (підтверджено) лишаються плоскими блоками спільного шару сайту (вони мають `permissions`, див. `config.tsx`) і не входять у три вкладки. Вкладки мають лише Blocks, Shop blocks і Sections.
2. **Готові блоки стають секціями.** `Banner` → наявна `HeroSection`, `RichText` → `TextSection`, `ContactForm` → `FormSection`, `Faq` → нова `FaqSection`, `ProductGrid` → магазинна секція `ProductGridSection`. Старі плоскі типи лишаються для збережених сторінок, нових вставок із них немає.
3. **Ціна** (підтверджено, правило «лише для читання» скасовано; варіант B із розділу Задачі 2): окремий запис `ProductPrice` з перевизначенням на рівні сайту. Це скасовує правило «ціна прив'язаного товару лише для читання» зі spec про локальні товари.

## Фокус перевірки

- Сторінка зі збереженими старими блоками (`ProductGrid`, `ProductTitle` зі старими `tag`, `align`) проходить валідацію і рендерить той самий HTML (Задачі 4, 5, 6).
- Магазинний блок поза сторінкою товару й поза `ProductList` не падає і нічого не показує на сайті, а в редакторі показує підказку (Задача 5).
- Ціна з перевизначенням на сайті не змінює ціну того ж товару на іншому сайті (Задача 2).
- Кошик зі старою ціною: замовлення береться за поточною ціною сервера (Задача 2, існуюче правило не ламається).
- Нульова, від'ємна ціна і більш ніж два знаки після коми відхиляються; стара ціна не більша за ціну продажу не показується (Задача 2).
- Дві вставлені секції не діляться `id` вузлів (Задача 6, наявна перевірка `regenerateIds`).

---

### Задача 1: Перевірка, що слот Puck 0.23 рендериться повторно

Це дослідження, від результату залежить Задача 5. Його висновок записується в spec.

**Файли:**
- Create: `packages/blocks/src/product/repeat.test.tsx`
- Modify: `docs/superpowers/specs/2026-12-09-primitive-blocks-design.md` (розділ «Відкриті питання»)

**Інтерфейси:**
- Produces: висновок «слот `children` можна рендерити N разів у N провайдерах контексту товару: так / ні».

- [ ] **Крок 1: Написати тест `renders a slot once per provider on the server`.** Збирає `buildPuckConfig` з тестовим компонентом із слотом, який у `render` викликає слот тричі в різних `ProductContextProvider`; через `@puckeditor/core/rsc` `Render` перевіряє, що в HTML три різні назви товару.
- [ ] **Крок 2: Написати тест `renders a slot repeatedly in the editor`.** Те саме в `Puck` з `iframe: { enabled: false }`; перевіряє, що перший екземпляр редагований, а решта лише зображення.
- [ ] **Крок 3: Запустити** `npx vitest run packages/blocks/src/product/repeat.test.tsx`. Очікується PASS; якщо ні, записати це як відкрите питання й обрати запасний варіант Задачі 5 (шаблон картки зберігається окремим полем `template`, а не слотом).
- [ ] **Крок 4: Закомітити** `Check that a slot renders once per product`.

---

### Задача 2: Ціна як сутність

**Рішення щодо моделі (чому саме так).** У Hasura ціна це `oms_price_v0_prices` за номенклатурою: `price_value_decimal`, `currency`, `price_type`, `effective_date`; `sales_channel_catalogs.price_list_fcp_id` вказує на один такий рядок (прогалина 4 у [catalog.md](../../catalog.md)). Стару ціну (прогалина 7) схоже можна зберігати як окремий `price_type`. Тому:

| Варіант | Що дає | Що коштує |
| --- | --- | --- |
| A. Поля `price`, `compareAtPrice`, `currency` у `StoreProduct` | Найпростіше, нічого не міняється | Прив'язаний товар не має власної ціни; у Hasura це дві різні речі, і перехід вимагатиме розбирати поле |
| **B. Запис `ProductPrice` (за товаром сайту й типом ціни) + ціна платформи з OMS** | Те, що йде з OMS, і те, що задав власник, лежать окремо; «скинути до ціни платформи» це видалення запису; точно лягає на `prices` (`price_type`, `currency`, `effective_date`) | Один запис і одне правило розв'язання в плані |
| C. Спільний прайс на тенанта | Одна правка на всі сайти | Ламає правило «товар належить сайту» |

Обрано **B**. Правило розв'язання: `ProductPrice` сайту для типу `SALE` (якщо є) інакше ціна платформи; те саме для `COMPARE_AT`. Валюта береться із запису, інакше з `settings.currency` сайту, інакше `UAH`. Власний товар завжди має запис `SALE`.

**Файли:**
- Modify: `packages/data/src/types.ts` (типи `PriceType`, `ProductPrice`, `Money`; `AdminProduct`, `ShopProduct` мають `price: Money`, `compareAt?: Money`, `priceSource: 'platform' | 'site'`)
- Create: `packages/data/src/prices.ts`, `packages/data/src/prices.test.ts`
- Modify: `packages/data/src/store-products.*` та `shop.ts` (читання й запис через `prices.ts`; замовлення беруть ціну лише звідти), `mock-data.ts` (стан `state.json` без `productPrices` завантажується: ціна власного товару з його старого `price` стає записом `SALE`)
- Modify: `apps/storefront/src/app/api/stores/[storeId]/products/[productId]/route.ts` і `products.test.ts` поруч
- Modify: `docs/data-model.md` (запис `ProductPrice` і мапінг на `oms_price_v0_prices`), `docs/superpowers/specs/2026-12-11-local-products-design.md` (рядок про ціну), `docs/catalog.md` (прогалини 4 і 7)

**Інтерфейси:**
- Produces:
  - `type PriceType = 'SALE' | 'COMPARE_AT'`
  - `interface Money { amount: number; currency: string }` (`amount` додатний, не більше двох знаків після коми)
  - `interface ProductPrice { id: string; storeId: string; productId: string; type: PriceType; money: Money }`
  - `resolvePrice(product: StoreProduct, platform: Product | undefined, prices: ProductPrice[], siteCurrency: string): { price: Money; compareAt?: Money; source: 'platform' | 'site' }`
  - `formatMoney(money: Money, locale?: string): string` у `@msf/block-schema`, щоб блоки й API форматували однаково.
  - PATCH `/api/stores/:id/products/:productId` приймає `price?: { amount: number; compareAt?: number | null; currency?: string } | null`, де `null` скидає до ціни платформи; для власного товару `null` недопустимий.

- [ ] **Крок 1: Тести `prices.test.ts`.** `resolvePrice` бере ціну платформи без запису; запис сайту перемагає; скидання повертає платформу; валюта береться із запису, потім з налаштувань сайту; `compareAt` не більша за ціну не повертається; `amount` 0, -1 і 1.234 відхиляються; ціна на сайті A не видна на сайті B.
- [ ] **Крок 2: Запустити** `npx vitest run packages/data/src/prices.test.ts`, очікується FAIL (`resolvePrice` не визначено).
- [ ] **Крок 3: Реалізувати** типи й `prices.ts`, під'єднати до читання товарів сайту (`ShopProduct.price` стає розв'язаною) і до оформлення замовлення. Зберегти правило: клієнтська ціна в замовленні ігнорується.
- [ ] **Крок 4: Тест міграції** `loads a state without productPrices`: старий `state.json` завантажується, власні товари зберігають ціну, прив'язані беруть платформну.
- [ ] **Крок 5: Тести API** у `products.test.ts`: PATCH зі `price` для прив'язаного товару створює перевизначення, `price: null` його знімає, невалідна ціна дає 400 з повідомленням англійською, чужий тенант дає 404.
- [ ] **Крок 6: Реалізувати** розширення PATCH і GET (повертає `priceSource`).
- [ ] **Крок 7: Оновити документи** (список вище). У `data-model.md` ціна лягає на `prices` із `price_type`; питання про `price_list_fcp_id` і стару ціну лишаються відкритими.
- [ ] **Крок 8: Звірити з Hasura QA (лише читання).** Прочитати `oms_price_v0_prices` і `sales_channel_catalogs`: чи `price_type` має значення для старої ціни, що таке `price_list_fcp_id`, чи заповнений `price_value_decimal`. Результат записати в `docs/catalog.md` (прогалини 4, 6, 7); мапінг у `data-model.md` лишити позначеним «звірити», якщо QA порожній.
- [ ] **Крок 9: Запустити** `npm test && npm run typecheck`, закомітити `Make the price a record that a site can override`.

---

### Задача 3: Редагування ціни у вкладці Products (`M`)

**Файли:**
- Modify: сторінки Products у `M/apps/storefront-cms/lowcode` (JSON сторінки: рядок товару, модалка Edit, модалка створення). Користуйся навиком `lowcode:lowcode-page-json`.
- Modify: `docs/superpowers/specs/2026-12-11-local-products-design.md`, розділ «Admin UI»

**Інтерфейси:**
- Consumes: PATCH і GET із Задачі 2.

- [ ] **Крок 1:** У модалці Edit для прив'язаного й для власного товару показати поля `Price` і `Compare-at price` (необов'язкове), `Currency` (лише для читання, береться з налаштувань сайту) і підпис «Platform price: X» з кнопкою «Reset to platform price» (лише для прив'язаного з перевизначенням).
- [ ] **Крок 2:** У рядку товару колонка ціни показує розв'язану ціну; перекреслена стара ціна, якщо є; позначка «Custom» при перевизначенні. Сортування за ціною використовує розв'язану.
- [ ] **Крок 3:** Форма створення й клонування містить `Price`; клон переносить ціну й стару ціну.
- [ ] **Крок 4:** Перевірити руками на локальному стенді: змінити ціну, побачити її в сітці й на сторінці товару після ревалідації; скинути; перевірити, що кошик із старою ціною оформлюється за новою.
- [ ] **Крок 5: Закомітити** в `M`: `Edit product prices in the Products tab`.

---

### Задача 4: Прив'язка простих блоків до товару

Прості блоки отримують `source`. Саме це дає магазинним блокам розмір, відступи, колір, `adaptive` і `customCss` без власних CSS-модулів.

**Файли:**
- Modify: `packages/block-schema/src/primitives.ts` (`Text.source`, `Image.source`, `Button.type` отримує `'addToCart'`), `json-schema.ts` і тести `primitives.test.ts`, `json-schema.test.ts`
- Modify: `packages/blocks/src/primitives/text.tsx`, `image.tsx`, `button.tsx`, `packages/blocks/src/product/context.ts` (`ProductContext.currency`, провайдер `ProductContextProvider` і хук `useProduct`)
- Test: `packages/blocks/src/primitives/bound.test.tsx`

**Інтерфейси:**
- Produces:
  - `PRODUCT_TEXT_SOURCES = ['product.name', 'product.price', 'product.compareAtPrice', 'product.description', 'product.sku', 'product.stockStatus'] as const`
  - `Text.source?: (typeof PRODUCT_TEXT_SOURCES)[number]`: якщо задано, `text` береться з товару, а поле `text` у панелі ховається.
  - `Image.source?: 'product.image'`; `Button.type: 'link' | 'submit' | 'addToCart'`.
  - `ProductContextProvider({ product, children })`, `useProduct(): ProductContext | undefined`.
  - Без товару в контексті прив'язаний блок повертає `null`.

- [ ] **Крок 1: Тести `bound.test.tsx`:** `Text` із `source: 'product.price'` показує `formatMoney`; з `product.compareAtPrice` показує перекреслене лише коли вона більша за ціну; без контексту пустий результат; `Image` з `product.image` бере першу картинку; `Button` з `addToCart` додає рядок у кошик і не потребує `href`; прив'язані блоки приймають `adaptive` і `customCss`, як звичайні.
- [ ] **Крок 2: Запустити** `npx vitest run packages/blocks/src/primitives/bound.test.tsx`, очікується FAIL.
- [ ] **Крок 3: Реалізувати** схеми й компоненти. `Button` з `addToCart` лишається клієнтським острівцем (єдиний JS), `Text` і `Image` лишаються серверними.
- [ ] **Крок 4: Тест агентської схеми:** `pageJsonSchema` містить нові поля, а сторінка з `source` проходить `validatePage`.
- [ ] **Крок 5: Запустити** `npm test && npm run typecheck && npm run check:english`, закомітити `Bind primitive blocks to the product`.

---

### Задача 5: Магазинні блоки з простих блоків

**Файли:**
- Modify: `packages/block-schema/src/blocks.ts` (типи `ProductTitle`, `ProductPrice`, `ProductDescription`, `StockStatus`, `ProductMeta` отримують схему `Text`, `ProductGallery` отримує схему `Image`, `BuyButton` схему `Button`; кожен із фіксованим `source`/`type`), нове `ProductList` у `primitives.ts` поруч зі `Stack`
- Create: `packages/blocks/src/product/product-list.tsx`, `packages/block-schema/src/shop-sections.ts`, `packages/blocks/src/sections/product-card-section.ts`, `product-grid-section.ts`, `product-details-section.ts`
- Modify: `packages/blocks/src/config.tsx` (псевдоніми будуються на `primitiveComponents`; прибрати `product.module.css` з цих блоків), `packages/blocks/src/components.ts`
- Test: `packages/blocks/src/product/shop-blocks.test.tsx`, `packages/block-schema/src/shop-blocks.test.ts`

**Інтерфейси:**
- Consumes: `source`, `ProductContextProvider`, висновок Задачі 1.
- Produces:
  - `SHOP_BLOCK_TYPES = ['ProductList', ...PRODUCT_ELEMENT_TYPES] as const` і `SHOP_SECTION_TYPES = ['ProductGridSection', 'ProductCardSection', 'ProductDetailsSection'] as const`.
  - `ProductList` це `Stack` із полями `columns: 1..6` і `limit`, слотом `children` як шаблоном картки; на сайті шаблон повторюється для кожного видимого товару сайту, в редакторі показаний на демо-товарі.
  - Старі типи `ProductTitle` тощо приймають і старі пропси (`tag`→`variant`, `align`, `color`, `showCompareAt`→окремий вузол `ProductComparePrice` не потрібен: стара ціна лишається полем `showCompareAt` блока `ProductPrice`).
  - `REQUIRED_PRODUCT_BLOCKS` не змінюється; `ProductDetailsSection` містить `ProductTitle`, `ProductPrice`, `BuyButton`, тож сторінка товару з неї валідна.

- [ ] **Крок 1: Тести схеми.** Збережений `ProductTitle` `{ tag: 'h2', align: 'center' }` валідний і рендериться `<h2>`; новий `ProductTitle` приймає `padding`, `widthMode`, `adaptive`; `ProductList` приймає `children` тих самих типів, що й `Stack`.
- [ ] **Крок 2: Тести рендера `shop-blocks.test.tsx`.** `ProductGridSection` на трьох товарах дає три картки з назвою, ціною й кнопкою; `ProductList` у режимі `editor` показує одну картку; блок поза товаром і поза списком не друкує нічого; зміна `fontSize`/`width` на `ProductPrice` лягає в клас вузла, як у `Text`.
- [ ] **Крок 3: Запустити** обидва файли, очікується FAIL.
- [ ] **Крок 4: Реалізувати** схеми, `ProductList`, псевдоніми в конфігу й три дерева секцій (одна секція це один файл, як `hero-section.ts`).
- [ ] **Крок 5: Перебудувати системні сторінки** в `packages/data/src/shop-pages.ts` (сторінка товару й каталог) на `ProductDetailsSection` і `ProductGridSection`. Старі збережені сторінки не мігруємо; тест `loads a page that still has ProductSection` це підтверджує.
- [ ] **Крок 6: Запустити** `npm test && npm run typecheck`, а також e2e `apps/storefront/e2e/shop.spec.ts`; закомітити `Build the shop blocks from primitive blocks`.

---

### Задача 6: Готові блоки як секції

**Файли:**
- Create: `packages/blocks/src/sections/faq-section.ts`
- Modify: `packages/block-schema/src/sections.ts` (`FaqSection`; розділити `SECTION_TYPES` на загальні й `SHOP_SECTION_TYPES` із Задачі 5), `packages/blocks/src/sections/index.ts`, `sections.test.tsx`
- Modify: `packages/data/src/page-templates.ts`, `seed.ts`, `apps/storefront/src/lib/agent/mock-model.ts` і `page-schema.ts` (нові сторінки збираються з секцій, а не зі старих плоских блоків)
- Modify: `packages/blocks/src/config.tsx` (старі плоскі блоки лишаються в `components`, але без категорії у вкладках)

**Інтерфейси:**
- Produces: `FaqSection` у `SECTION_TYPES`; `legacyBlockTypes = ['Banner', 'RichText', 'ProductGrid', 'Faq', 'ContactForm']` (імпорт нових вставок із них вимкнений, рендер працює).

- [ ] **Крок 1: Тест `sections.test.tsx`:** `FaqSection` це піддерево з `Stack`, `Text` без плоских типів; дві вставки мають різні `id`; кожен клас `a-*` визначений один раз; сторінка зі збереженим `Banner` досі рендериться.
- [ ] **Крок 2: Запустити** `npx vitest run packages/blocks/src/sections`, очікується FAIL.
- [ ] **Крок 3: Реалізувати** секцію й перемкнути шаблони сторінок, seed і мок-агента на секції (тести агента не міняють очікувань типів лише там, де сторінки збирались зі старих блоків, додати нову сторінку із секцій).
- [ ] **Крок 4: Оновити прев'ю.** `apps/storefront/scripts/capture-previews.ts` робить знімки для всіх секцій і магазинних секцій; `block-previews.test.ts` вимагає файл на кожну.
- [ ] **Крок 5: Запустити** `npm test && npm run typecheck`, закомітити `Offer the ready blocks as sections`.

---

### Задача 7: Три вкладки в оболонці редактора

**Файли:**
- Create: `packages/editor/src/block-panels.tsx`, `block-panels.module.css` (перенести з `e2e/harness/sections-plugin.*`), `block-panels.test.tsx`
- Modify: `packages/editor/src/shell-layout.tsx` (замість вкладки `add` із `Puck.Components` вкладки з `blockPanels`; кнопка «Add» на панелі інструментів відкриває останню відкриту з них), `packages/editor/src/index.ts`, `shell-icons.tsx`
- Modify: `packages/blocks/src/config.tsx` (категорії `elements`, `shopElements`, `sections`, `shopSections`; `blocks` із готових блоків прибрати)
- Modify: `packages/editor/e2e/harness/main.tsx` (стенд бере панелі з пакета), `e2e/native-shell.spec.ts`
- Remove: `packages/editor/e2e/harness/sections-plugin.tsx` і `.module.css`

**Інтерфейси:**
- Produces: `blockPanels(options: { shop: boolean }): ShellPanel[]`, повертає `Blocks`, `Shop blocks` (лише з `shop`), `Sections`. Панель це `Drawer` Puck з карткою й прев'ю (`DrawerCard`). `ShellLayoutProps.panels` лишається для власних вкладок хоста. Вкладка Sections містить загальні секції, а магазинні секції показує вкладка Shop blocks разом із `ProductList` і елементами.
- `PuckEditorShell` отримує `shop?: boolean`.

- [ ] **Крок 1: Тест `block-panels.test.tsx`:** без `shop` дві вкладки (`Blocks`, `Sections`), з `shop` три; у `Blocks` рівно `Stack`, `Text`, `Button`, `Input`, `Image`; у `Shop blocks` `ProductList` і елементи товару; у `Sections` шість секцій плюс `FaqSection`; жоден компонент не потрапляє в категорію «other».
- [ ] **Крок 2: Запустити** `npx vitest run packages/editor/src/block-panels.test.tsx`, очікується FAIL.
- [ ] **Крок 3: Реалізувати** `blockPanels` і підключити до `ShellLayout`; кнопку «Add» навести на останню вкладку.
- [ ] **Крок 4: e2e** у `native-shell.spec.ts`: три кнопки `rail:blocks`, `rail:shop-blocks`, `rail:sections`; перетягування секції на полотно створює дерево; блок «Product price» у списку товарів показує ціну демо-товару й змінює розмір з панелі стилів.
- [ ] **Крок 5: Запустити** `npm test && npm run typecheck && npm --workspace @msf/editor run e2e`, закомітити `Add Blocks, Shop blocks and Sections tabs`.

---

### Задача 8: Підключення в хості (`M`) і документація

**Файли:**
- Modify: редактор у `M/apps/storefront-cms/lowcode`: передати `shop={website.shopEnabled}`
- Modify: `docs/architecture.md`, `docs/README.md`, `docs/superpowers/specs/2026-12-09-primitive-blocks-design.md` (розділи «Секції» і нова «Магазинні блоки»), `poc/README.md`

- [ ] **Крок 1:** Передати прапорець `shop`, перевірити руками: сайт без магазину має дві вкладки, магазин три; на сторінці товару блоки прив'язані до її товару, на каталозі до `ProductList`.
- [ ] **Крок 2:** Оновити документи, прибрати згадки про категорію Blocks із семи готових блоків.
- [ ] **Крок 3: Закомітити** `Describe the block tabs and the shop blocks`.

---

### Задача 9: Заглушка наступного PoC

**Файли:**
- Create: `docs/superpowers/specs/2026-12-11-lowcode-blocks-ssr-poc.md` (заглушка вже створена разом із цим планом)
- Modify: `docs/README.md` (рядок у таблиці, якщо потрібно)

- [ ] **Крок 1:** Перевірити, що заглушка узгоджена з результатами цього плану. Реалізація не входить у цей план.

## Самоперевірка плану

- Покриття вимог: три вкладки (Задача 7), секції з простих блоків (6), магазинні блоки з простих (4, 5), налаштування й зміна розміру (4, 5), ціна як сутність і Products (2, 3), заглушка PoC (9).
- Узгодженість назв: `source`, `ProductContextProvider`, `SHOP_SECTION_TYPES`, `blockPanels`, `resolvePrice` використано однаково у всіх задачах.
- Ризик: Задача 5 залежить від висновку Задачі 1; запасний варіант описано там.
