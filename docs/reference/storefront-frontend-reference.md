# Storefront-фронтенд (`fest/mfe-related/msf_pv`): довідка

> Напрям «Strapi за BFF», який пропонує §8, замінено: [ADR 0002](../decisions/0002-content-store.md) обирає Hasura замість Strapi, без BFF між редактором і даними.

Репозиторій `festcloud/msf_pv`, пакет `storefront-template`, гілка `develop`, останній коміт 2026-11-23 (`ad44a5e`), 763 коміти. Читано 2026-12-05. Окремо існує старий прототип `fest/multi-storefront` (той самий репозиторій `msf_pv` у ранній версії, остання зміна 2024-11-13, 8 комітів); він застарів, і в цій документації не описується.

Не читали: `.env` (секрети), більшість компонентів і сторінок побудовно, `Jenkinsfile` повністю, тести (їх у репозиторії не знайшов), реальні запити до Camel/OMS.

## 1. Стек

Next.js 14.2.13 (App Router), React 18, TypeScript, MUI 6 + `@mui/material-nextjs` + styled-components/emotion, `next-intl` 4 (локалі `uk`, `en`, `pl`), Apollo Client + `graphql-codegen` (типи в `generated/graphql-types.ts`, генерується в Docker перед збіркою), zustand (+ persist), formik/yup, axios, swiper, Google Maps, Nova Poshta, sharp. Node 20 (образ), `npm install` у Docker (при наявному yarn). Husky + lint-staged + prettier.

## 2. Ключовий факт: один деплой = один Project

`PROJECT_ID` (documentId `Project` зі Strapi) задається **змінною оточення на етапі збірки образу** (`ARG` → `ENV` у Dockerfile; Jenkins бере `strapi-token`, `strapi-project-id`, URL з секретів GCP). Він:

- додається як фільтр `project: { documentId: { eq } }` у запитах Strapi (`getPage`, `getProjectRouting`);
- підмішується в тіло запитів до проксі `/api/strapi/graphql` (`projectId`, `data.project`);
- стає `mplId` в усіх POST/PUT запитах до сервісу Camel/OMS (`executeCamelFetchServer`), тобто **`mplId` в OMS = documentId проєкту Strapi**.

`NEXT_PUBLIC_SITE_URL`, `MARKETS_HOST`, локаль за замовчуванням, токени Strapi й OMS теж вшиті у збірку. Отже зараз на кожен магазин потрібен окремий образ і окремий деплой. Для multi-storefront це головна відмінність від цілі «один runtime на всі домени» (див. §8).

## 3. Маршрути (`app/`)

Усе під `/[locale]/`:

| Маршрут | Що |
| --- | --- |
| `/` → редірект на `/{locale}/{PAGE.HOME}` | головна |
| `[slug]` | довільна CMS-сторінка (`getPage` за slug+locale+project), `generateStaticParams` з `getProjectRouting` (ліміт 100), `revalidate = 900` |
| `catalog`, `catalog/[...slug]` | каталог і категорії з фільтрами в URL |
| `product/[slug]` | картка товару (за slug варіанта) |
| `brands`, `brands/[slug]` | бренди |
| `news`, `news/[slug]` | статті |
| `vacancies` | вакансії |
| `profile` | профіль (закрито cookie-перевіркою в middleware) |
| `maintenance`, `catalog-maintenance` | режими обслуговування |
| `markets` | лендінг мережі (окремий хост `MARKETS_HOST`) |
| `robots.ts`, `sitemap.ts` | SEO (revalidate 900 с, `buildSitemapEntries`) |

Кошик і checkout живуть як **блоки CMS** на звичайних сторінках (`cart`, `checkout`, `order-confirmed`), а не як окремі маршрути.

## 4. Як рендериться сторінка

1. `fetchPage(slug, locale)` (GraphQL, `api/cms.ts`) тягне `pages` з `blocks` (динамічна зона, 24 фрагменти `Block*`).
2. `PageContent` мапить `__typename` блока на React-компонент через `componentMap` (`components/layout/page-content`): ~30 блоків (`Banner`, `BannerCarousel`, `Carousel`, `ProductsShowCase`, `ProductCarousel`, `ProductTabs`, `Catalog`, `CartSection`, `Checkout`, `OrderConfirmed`, `CategoryCards`, `BrandList`, `Faq`, `FormSection`, `News`, `Vacancies`, `GlobalSection`, `RichContentBlock`, `StoryBlock`, `CollageSection` та ін.), плюс «feature»-блоки під конкретного клієнта (`DecorativeColumns`, `MarketMap`, `StagesCards`, `StartYourBusiness`, `TileCards`).
3. Тема: `getGlobalStyles` → `ThemeStyleProvider` будує MUI-тему з типографіки й палітри Strapi (`global-style`, `typography`, `palette`, `button-theme`), з дефолтами `DEFAULT_TYPOGRAPHY`. Адаптивні стилі блоків (`responsive-style` компоненти Strapi) перетворюються в `sx` через `transformStyleToSx`.
4. SEO: `resolveSeoMetadata` з компонента `shared.seo` (в Strapi лише path, домен додає фронт з `NEXT_PUBLIC_SITE_URL`), `OrganizationJsonLd`, Google Tag Manager за `NEXT_PUBLIC_GOOGLE_TAG`.
5. Кеш: `fetch` з `next.revalidate` (`GLOBALS` 3600 с, `PAGE_CONTENT` 900 с, `SEO` 900 с); у dev і при `revalidate: 0` `no-store`. `revalidateTag`/`revalidatePath`/`unstable_cache` у коді не використовуються: інвалідації за подією немає, зміна в Strapi видна через ≤15 хв. Дедуплікація паралельних запитів до Strapi в памʼяті процесу.

## 5. Дані

- **Strapi (GraphQL):** сервер читає `STRAPI_GRAPHQL_URL` з `Bearer STRAPI_TOKEN` (токен вшитий у образ і живе на сервері). Клієнтські запити (форми, завантаження файлів) йдуть через власний проксі `app/api/strapi/graphql/route.ts`, який підставляє токен і `PROJECT_ID`, щоб токен не потрапляв у браузер. Запити лежать у `graphql/{queries,fragments,mutations}`; кожен блок має свій фрагмент.
- **OMS (через Camel):** `executeCamelFetchServer` (axios, `CAMEL_URL`, `CAMEL_TOKEN`, `mplId=PROJECT_ID`) і Next route handlers `app/api/oms/*`: `orders/{create,cart,list,status,shipment}`, `invoices/create`, `customer-addresses`, `wish-lists`, `storefront/customers/[id]`, `storefront/places/cities`, `sparta/coupons`. Окремо `OMS_GRAPHQL_URL`, `OMS_TOKEN_READ`/`OMS_TOKEN_MUTATION`. Логи роутів пишуть тіла запитів і відповідей (див. ризики).
- **Автентифікація:** `app/api/auth/*` (`login/phone`, `login/sms-code`, `login/anonymous`, `register/{phone,confirm}`, `refresh-token`, `me`, `logout`, `revoke`); токени в cookie (`AUTH_KEY.refreshToken`, `oauthCode`), перевірка і refresh у `lib/auth`. Вхід за телефоном + SMS; анонімний режим для гостьового кошика.
- **Стан клієнта (zustand):** `useCartStore` (кошик, синхронізований з OMS-basket, persist, обробка `BASKET_LOCKED`), `useAuthStore`, `useWishlistStore`, `useViewedProductsStore`, `useGlobalStore`, `useLocaleSlugsStore`.
- **Інтеграції:** Нова Пошта (`app/api/nova`, ключ `NEXT_PUBLIC_NOVA_*` публічний), Google Maps і геокодування, Mono (оплата, `payment=fail`, `PENDING_PAYMENT_COOKIE`), Sparta Loyalty (купони, зображення), `check-loyalty`, `get-discounts`, GTM.

## 6. Middleware (`middleware.ts`)

Виконується на кожному запиті сторінки (крім `api`, `_next`, статики):

- режим обслуговування з Strapi (`getMaintenance(locale)`): `fullSite` або `catalog` → редірект на сторінку обслуговування (додатковий запит до Strapi на запит);
- обмеження за регіоном (`RESTRICTED_COUNTRIES`, за замовчуванням `PL`, країна з заголовка `x-client-country`): кошик/checkout закриті;
- checkout без кошика й профіль без cookie авторизації → на головну;
- окремий хост `MARKETS_HOST` обслуговує лендінг мережі;
- решту передає `next-intl`.

## 7. Що в коді привʼязано до конкретного клієнта (Pianavyshnia)

Це «шаблон» лише за назвою пакета. У репозиторії зашито:

- ~60 редіректів зі старого `shop.pianavyshnia.com` (товари за id, категорії, сторінки) у `next.config.mjs`; прод `NEXT_PUBLIC_SITE_URL="https://pianavyshnia.com"` у `Jenkinsfile`;
- локальний шрифт `PianaVyshnia.woff`, зображення бренду, `components/markets-landing`, feature-блоки (`StartYourBusiness`, `MarketMap` …), форма франшизи (країна/місто), Sparta Loyalty, Bofons, `AGE_RESTRICTED_TAG_SLUGS`, `lib/age-gate`, регіональні обмеження;
- налаштування розгортання (Jenkins, GCP, секрети) під одну інсталяцію.

Тобто чистого мультитенантного ядра там ще немає: ядро (блоки, каталог, кошик, checkout, тема) змішане з клієнтською логікою.

## 8. Розбіжності з метою multi-storefront

| Ціль | Зараз у `msf_pv` | Що змінювати |
| --- | --- | --- |
| Один runtime обслуговує багато доменів | `PROJECT_ID`, `SITE_URL`, токени у змінних оточення на збірці | Резолвити Project за `Host` у middleware, кеш/конфіг на запит; токени не вшивати |
| Контент тенанта ізольований | Єдиний `STRAPI_TOKEN` з повним доступом на сервері, фільтр за `project` у запитах | Токен, привʼязаний до Space (ізоляція вже є в Strapi, [strapi-reference.md](strapi-reference.md) §4), фільтр додає BFF, а не клієнт |
| Інвалідація за подією | Лише `revalidate` за часом (≤15 хв) | Теги `store:{id}`, `page:{id}` + webhook публікації зі Strapi/BFF |
| Блоки з редактора | Типізовані динамічні зони + `componentMap` | Мапінг Puck ↔ блоки або заміна, див. [ADR 0001](../decisions/0001-site-editor.md) |
| Секрети тільки на сервері (P8) | `NEXT_PUBLIC_NOVA_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` публічні за природою; `STRAPI_TOKEN`, `OMS_*`, `CAMEL_TOKEN` передаються як Docker build-arg (лишаються в шарах образу) | Передавати секрети в runtime, не в `build-arg` |
| Окрема тема й локалі на тенанта | Тема з Strapi вже динамічна; локалі `uk/en/pl` у коді, шрифт у репозиторії | Локалі й шрифти з конфігу магазину |

## 9. Ризики й спостереження

1. **Секрети в логах:** route handlers `app/api/oms/*` логують тіла запитів/відповідей (`console.log("[OMS_CREATE] Request body:", body)`): персональні дані покупців (телефон, адреса). `executeCamelFetchServer` логує всі дані запитів. Прибрати перед масштабуванням.
2. **Секрети в Docker build-arg** (`STRAPI_TOKEN`, `OMS_TOKEN_*`, `CAMEL_TOKEN`) залишаються в історії шарів образу.
3. `getProjectRouting` бере максимум 100 сторінок/статей/варіантів/брендів, тож `generateStaticParams` і sitemap неповні на великих каталогах (потрібна пагінація).
4. Middleware робить запит до Strapi для режиму обслуговування на кожен перехід; без кешу це навантаження і точка відмови.
5. Автоматичних тестів у репозиторії не знайдено.
6. Next 14.2.13 з пакетами `@next/eslint-plugin-next ^15` і `@mui/material-nextjs/v15-appRouter`: змішані мажорні версії.
7. `app/api/proxy-svg` і `app/api/nova` — проксі, які варто перевірити на SSRF та обмеження хостів.
8. Реальних адмін-функцій тут немає: це лише публічна частина; CMS-редактор для членів тенантів у цьому репозиторії відсутній.
