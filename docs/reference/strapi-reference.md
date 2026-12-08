# Strapi (`fest/mfe-related/strapi`): довідка

> Висновки §6 про Strapi як модель тенантів застаріли: [ADR 0002](../decisions/0002-content-store.md) замінює Strapi на Hasura; Strapi лишається лише до міграції наявного клієнта (фаза 7).

Витяг із репозиторію `festcloud/strapi` (локально `fest/mfe-related/strapi`), читано 2026-12-05, остання зміна в клоні 2026-11-20, коміт `a2b64a5` (PR #246), 588 комітів. Джерело правди це сам репозиторій; якщо розходиться, вірити йому.

Не читали: `.env` (git-ignored, там секрети), код більшості контролерів і сервісів, адмін-UI плагінів, `Jenkinsfile` повністю, реальну БД. Схему БД виведено зі схем контент-типів, а не з живого Postgres.

## 1. Стек і деплой

| | |
| --- | --- |
| Strapi | 5.52.2, Node 22 (`>=22 <=24`), yarn, TypeScript, тести vitest |
| БД | `config/database.ts` підтримує `postgres`, `mysql`, `sqlite` за `DATABASE_CLIENT` (за замовчуванням sqlite для локальної розробки). У `package.json` є `pg` і `better-sqlite3`; прод-клієнт з коду не видно, найімовірніше Postgres. Міграцій немає (`database/migrations` порожня), схему веде Strapi з `schema.json` |
| Медіа | GCS через власний провайдер `providers/strapi-provider-multiple-upload-gcs`: два бакети, `cdn` (публічний, `gcp-dp-<env>-cs-strapi-public-content`) і `archive` (за замовчуванням), вибір за `file.storingType`; CDN `https://cdn.festcloud.ai` |
| Плагіни | `graphql` (endpoint `/graphql`, shadowCRUD, persisted queries 1 год), `users-permissions`, `seo` 2.0.9, `color-picker`, `strapi-v5-plugin-populate-deep` (глибина 7), `strapi-plugin-multi-select`, `required-relation-field`; власні `spaces` і `custom-media-library` |
| Образ | Multi-stage Docker, порт 1337, `yarn start`. Збірка в Jenkins, реєстр `europe-west4-docker.pkg.dev/gcp-srv-nprd` (dev/qa) і `gcp-srv-prod` (uat/prod), артефакт `strapi5`. Секрети (`OMS_TOKEN`, Google Sheet) беруться з GCP Secret Manager під час збірки |
| CORS | `localhost:1337`, `localhost:4200`, `https://meta4-dev.srv.festcloud.ai`, `storage.googleapis.com` (shell Meta4 уже в списку) |
| Env-перемикачі ізоляції | `ENFORCE_TOKEN_SPACE`, `DENY_UNBOUND_TOKENS` (див. §4) |

## 2. Модель даних

Усе висить на ланцюгу **Space → Project → контент**. Усі типи мають draft/publish. i18n: `так` нижче.

```mermaid
erDiagram
  SPACE ||--o{ PROJECT : has
  PROJECT ||--o{ PAGE : has
  PROJECT ||--o{ GLOBAL : has
  PROJECT ||--o{ GLOBAL_SECTION : has
  PROJECT ||--o{ ARTICLE : has
  PROJECT ||--o{ PRODUCT : has
  PROJECT ||--o{ PRODUCT_VARIANT : has
  PROJECT ||--o{ PRODUCT_CATEGORY : has
  PRODUCT ||--o{ PRODUCT_VARIANT : variants
  PRODUCT }o--o{ PRODUCT_CATEGORY : categories
  PRODUCT_CATEGORY }o--o{ PRODUCT_CATEGORY : "parent / sub"
  PRODUCT_VARIANT }o--|| BRAND : brand
  PRODUCT_VARIANT }o--o{ PRODUCT_VARIANT_TAG : tags
  ATTRIBUTE ||--o{ ATTRIBUTE_VALUE : values
  PROJECT ||--o{ GLOBAL_STYLE : theme
  PROJECT ||--o{ FORM_RESPONSE : submissions
```

| Тип (таблиця) | i18n | Ключові поля |
| --- | --- | --- |
| `space` (`spaces`) | ні | `spaceName`, `projects`, `userIDs`* (рядок), `apiTokenIds` (рядок); це **тенант** |
| `project` (`projects`) | ні | `projectName`*, `space`; зворотні звʼязки на всі типи нижче; це **сайт/магазин** |
| `page` | так | `pageTitle`*, `slug`*, `componentName`*, `blocks` (dynamic zone, 24 компоненти), `seo`, `project`* |
| `global` | так | `header` (`global.header-v2`), `footer` (`footer-v2`), `seo`, `maintenance`, `loader`, 5 модалок (cookies, age verification, age restriction, card blocked, profile registered), `project`* |
| `global-section` | так | `internalName`*, `slug`, `blocks` (9 компонентів), `project`* (перевикористовувана секція) |
| `modal-dialog` | так | `modalDialogTitle`*, `componentName`*, `content` (7), `confirmButton`, `cancelButton`, `backgroundColor` |
| `article`, `article-category` | так | заголовок, `slug`, `blocks` (4), `thumbnail`, `seo`, `category`, `project`* |
| `review` | так | `reviewTitle`, `rating`, `votingLikeValue/DislikeValue`, `project`* |
| `vacancy`, `vacancy-tag`, `location` | так | вакансії (`salary`, `hr`, `locations`, `tags`) |
| `product` | так | `name`*, `slug`, `description` (blocks), `gallery`, `summary`, `attributes` (comp `product.attribute-with-value`, rep), `categories`, `canonicalCategory`*, `variants`, `recommendedProducts`, `relatedProducts`, `showSingleProductVariant`, `rating`, `fcpId`! |
| `product-variant` | так | `name`, `sku`!, `productCode`!, `fcpId`!, `price`, `oldPrice`, `stock`, `isAvailable`, `attributes` (comp `product.attribute-value`, rep), `thumbnail`, `tags`, `brand`, `product`, `isDefaultForProduct`, `showOnCatalogPage`, `seo`, `project`* |
| `product-category` | так | `name`*, `slug`, `blocks` (12), `image`, `parentCategories`/`subCategories`, `canonicalCategory`, `canonicalProducts`, `products`, `seo`, `fcpId`! |
| `attribute`, `attribute-value` | так | `label`*, `slug` (автоматично з `label`), `fcpId`!, `project`*; `attribute` 1:N `attribute-value` |
| `brand`, `product-variant-tag` | так | бренд (`logo`, `rating`, `blocks` 11), тег (`icon`, кольори) |
| `form-response` | ні | `data` (json), `email`, `phone`, `name`, `formTitle`, `recipientEmails`, `document`, `project` |
| Тема: `global-style`, `palette`, `typography`, `button-theme` | ні | кольори (компонент `theme.palette-theme`), 12 типографічних шаблонів (`h1_700`…), стилі кнопок із hover/active/disabled, усе per `project`* |

`*` обовʼязкове, `!` унікальне, `fcpId` це ідентифікатор сутності в платформі Meta4 (префікс `fcp_` як у Hasura, `fcp_id`).

**Компоненти** (`src/components`, 11 груп, ~230 JSON): `blocks` (28 секцій: banner, banner-carousel, carousel, product-showcase, product-carousel-v2, product-tabs, catalog, cart-section, checkout, order-confirmed, brand-list/page, category-card, faq/faq-groups, form-v2, news, story-block, collage-section, vacancies, contact-us, round-cards, rich-content-block, content-block, base-section, article-content, global-section), `components`, `e-commerce`, `global` (header/footer/menu 3 рівні/language-switcher), `product`, `shared` (seo, link, btn, form-field, select, checkbox, ~45), `style` і `responsive-style` (адаптивні значення для mobile/tablet/pc), `theme`, `metafield`, `custom-fields`.

Висновок: **типи сторінок і блоків ecommerce уже реалізовані** (каталог, кошик, checkout, підтвердження замовлення, картки товару, фільтри), як динамічні зони з типізованими компонентами, а не як Puck-документ.

## 3. API і інтеграції

- **GraphQL** `/graphql` (shadowCRUD, introspection увімкнена в конфігу, але middleware `protect-graphql-introspection` її захищає; `log-graphql` логує запити) і REST (ліміт 25, максимум 100). Прототип `multi-storefront` читає `pages(filters:{Slug, locale})`.
- **Export/import сторінок:** `GET /pages/actions/export/:documentId`, `POST /pages/actions/import` (`utils/content-migration`: нормалізує типографіку/палітру, прибирає службові поля, відновлює звʼязки за іменами). Основа для клонування сайтів між проєктами.
- **OMS Meta4:** `product-variant/update-prices` (query `workgroupFcpId`, `productCollectionFcpId`) викликає `${OMS_URL}/api/oms/graphql/graphqlRedirect` з `OMS_TOKEN` і читає `pricing_prices_v0` (ціна, валюта, номенклатура `sku`, колекція товарів, `workgroup_fcp_id`). Тобто **OMS у Meta4 уже існує** (Hasura-схема: `pricing`, `nomenclatures`, `product_collections`, `workgroup`), ціни тягнуться в Strapi за запитом, `fcpId` звʼязує записи.
- **Синхронізація варіантів:** сервіси `update-product-variant`, `single-product-variant` (з блокуванням `withVariantSyncLock`) генерують імена варіантів із значень атрибутів і слаги (`transliteration`).
- **Google Sheets:** `franchise-sheets-sync` дописує відповіді форм франшизи в таблицю (вимкнено без `GOOGLE_SHEETS_CREDENTIALS`/`GOOGLE_SHEET_ID`).
- **Lifecycles** `attribute`, `attribute-value`: автослаг, перевірка унікальності назви в межах проєкту, очищення після видалення в межах проєкту.

## 4. Ізоляція тенантів (Space)

Це вже зроблено частково, і це головний факт для нас.

- **API-токени Strapi привʼязуються до Space** через поле `space.apiTokenIds`. Розширення `src/extensions/graphql-token-space` (є тести) охороняє GraphQL-поля `find/findOne/create/update/delete` усіх не-single типів: токен бачить і змінює лише проєкти свого Space; усі REST-роути контент-типів для такого токена закриті політикою `global::token-space-rest`. Статуси резолвера: `none` (токен без Space), `conflict` (токен у кількох Space), `space`. Кеш Space-ів 15 с.
- `ENFORCE_TOKEN_SPACE` вмикає ізоляцію; `DENY_UNBOUND_TOKENS=true` відхиляє токени без Space (додано 2026-11-13, за замовчуванням вимкнено). PR #245 «space isolation hardening» злитий 2026-11-16.
- **Адмінка Strapi:** плагін `spaces` і `getSpaceAndProjectFromCookies` обирають поточні Space і Project через cookies `selectedSpace`/`selectedProject`; `custom-media-library` дає медіатеку з папками на Space/Project. Це **UX-вибір у cookie, а не межа безпеки** для адмін-користувачів; ізоляція, що перевірена тестами, стосується саме API-токенів.
- `space.userIDs` (рядок) мапить користувачів на Space; чи це id користувачів Meta4/Keycloak, з коду не перевірено.

## 5. Спостереження й ризики

1. `update-prices.ts` пише в лог значення `OMS_TOKEN` і `OMS_URL` (`console.log("TOKEN>>>", TOKEN)`). Секрет потрапляє в логи; виправити до будь-якого розширення (порушує P8).
2. Ізоляція за токеном **вимкнена за замовчуванням** (`ENFORCE_TOKEN_SPACE`, `DENY_UNBOUND_TOKENS`), у проді її стан невідомий.
3. `introspection: true` у конфігу GraphQL; захист через власний middleware, перевірити, що він справді блокує.
4. Один `Project` відповідає одному сайту, а `Space` кільком: модель «тенант → кілька магазинів» уже є.
5. Без міграцій: зміна схеми це зміна `schema.json` і ризик для даних на проді; потрібна дисципліна релізів.
6. Контент-типи мають поле `project` як `oneToOne` у деяких (`attribute`, `brand`, `product`, `palette` тощо) і `manyToOne` в інших; `oneToOne` на `project` семантично хибне для сутностей, яких у проєкті багато. Перевірити в живій БД, чи не обмежує це кількість записів.

## 6. Що з цього випливає для multi-storefront

- Space = тенант, Project = магазин вже існують; нову модель тенантів у Hasura для контенту не вводимо ([ADR 0002](../decisions/0002-content-store.md) оновлено).
- Ecommerce-контент і каталог уже у Strapi; OMS (ціни, номенклатура, workgroup) уже у Meta4, звʼязок через `fcpId`. Треба з'ясувати межі: що саме покриває наявний OMS Meta4, перш ніж проєктувати `storefront-oms`.
- Редактор: наявні сторінки це dynamic zones (~24 типи секцій). Це змінює вхідні дані для [ADR 0001](../decisions/0001-site-editor.md): або Puck поверх цих компонентів (мапінг), або Puck із власним JSON, або форма-редактор над наявною схемою.
