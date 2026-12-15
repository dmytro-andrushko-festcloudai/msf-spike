# Фаза 2: базові елементи, Grid і сховище медіа. План виконання

> **Для виконавця:** використовуй superpowers:executing-plans (одна сесія) або superpowers:subagent-driven-development. Кроки з чекбоксами `- [ ]`. Тести пишемо до коду й дивимося, як вони падають (superpowers:test-driven-development).

**Мета:** додати до палітри блоки Grid, Divider, Badge, Link, Icon, Breadcrumbs, Iframe, сховище медіа тенанта з вибором файлу в редакторі, фон-зображення контейнера (`backgroundImage`, `overlay`) і `mediaId` в Image.

**Архітектура:** нові блоки збираються через `blockSchema(own, use)` з фази 0 і живуть у `block-schema` (схема) та `blocks` (рендер). Медіа це інтерфейс `MediaStorage` у `@msf/data` з локальним драйвером (папка) і маршрутами вітрини; драйвер GCS додається пізніше без зміни інтерфейсу. Картинка приймається лише за URL на дозволений хост медіа, `url(...)` у стиль складає сервер.

**Стек:** TypeScript, zod 4.6, Next.js 16, Puck 0.23, vitest (середовище node, happy-dom там, де потрібен DOM), Playwright.

**Специфікація:** [палітра блоків v2, фаза 2 і підрозділ «Статика й медіа»](2026-12-14-blocks-palette-v2.md); попередня фаза: [фаза 0](2026-12-14-phase-0-schema-and-tokens.md).

## Глобальні обмеження

- Робочий каталог `poc/`, гілка `feat/fsf-poc-v2`. UI, код, коментарі й коміти англійською; коміти без префіксів типу й без рядків атрибуції; коментар лише там, де причина неочевидна.
- Зворотної сумісності немає (рішення палітри): seed і шаблони переписуємо, міграцій немає.
- Перевірка кожної стадії з `poc/`: `npx vitest run <каталог>` для змінених пакетів, у кінці стадії `npx vitest run`, `npm run typecheck`, `npm run check:english`. Перед закриттям фази ще `npm run build --workspace @msf/storefront` та e2e обох пакетів (вітрина потребує вільного порту 3100).
- Ключі Hasura та GCS ніде не зберігаються; підпис завантажень (`MEDIA_SIGNING_SECRET`) береться зі змінної середовища, у коді лише значення для тестів і локального запуску.
- Лише закриті списки: жодного HTML, виразів чи CSS від тенанта поза білими списками; нові блоки не додають тенантові жодного способу виконати код.
- Блоки, яких ще немає, в палітрі не з'являються: кожна стадія додає свої блоки в категорію таблиці палітри (Basic Elements, Layout).

## Review Focus (що спека мовчки передбачає, а тести задач могли б пропустити)

1. Файл з розширенням `.png` і вмістом SVG чи HTML, подвійне розширення, `../` у ключі, нульовий і величезний файл, картинка з гігантськими розмірами в заголовку («бомба розпакування»): `complete` ніколи не декодує файл, розміри лише читає із заголовка, ліміт стоїть лише на обсязі в байтах; відхилення з людським повідомленням, на диск нічого небезпечного не лишається (2.5).
2. `GET /media/<key>` не віддає файл чужого тенанта, не виходить за корінь сховища (`..`, `%2e%2e`, абсолютний шлях, нуль-байт) і не дає браузеру вгадати тип (`nosniff`) (2.6).
3. `backgroundImage` і `Image.src` з `url(`, лапками, дужками, `;`, `\`, `data:`, чужим хостом, протокол-відносним `//host`: відхилено у схемі, а `url(...)` усе одно складає сервер (2.7).
4. Iframe з `https://youtube.com.evil.com`, `https://evil.com/?https://youtube.com`, користувач у URL (`https://youtube.com@evil.com`), IDN-двійник, порт, `javascript:`: усе відхилено, схожі хости не проходять перевірку за підрядком (2.4).
5. Grid з `columns: 0`, `1000`, дробом, відʼємним; Breadcrumbs з 500 пунктів; Divider з товщиною `1e9px`: межі в схемі, сторінка не ламається (2.1, 2.2, 2.3).

## Безпека (хто атакує, що зупиняє, який тест)

| Хто | Атака | Що зупиняє | Тест |
|---|---|---|---|
| Тенант | завантажує SVG чи HTML під виглядом картинки | лише `jpeg`, `png`, `webp`, `avif`; на `complete` реальний тип визначається за початковими байтами, заявлений MIME має збігатися | 2.5 |
| Тенант | велика картинка чи «бомба розпакування» | ліміт лише за обсягом файлу (байти) в одному місці; розміри в пікселях читаються із заголовка й не обмежуються, файл на сервері ніколи не декодується | 2.5 |
| Тенант, відвідувач | EXIF із GPS, XMP чи текст у завантаженому фото | додано 2026-12-15: `complete` прибирає метадані на рівні байтів, пікселі не декодуються (див. «Пізніше доповнення» у результатах); тести `media-strip.test.ts`, `media-contract.test.ts` | 2.5 |
| Тенант | повторне чи чуже завантаження за токеном | токен HMAC: `assetId`, ліміти, `expiresAt`, одноразовий; ключ береться з запису, а не з запиту; чужий `website_fcp_id` у токені не пише в чужу папку | 2.5, 2.6 |
| Тенант, відвідувач | обхід каталогу в `GET /media/<key>` | ключ перевіряється регулярним виразом, шлях нормалізується й має лишатися в корені сховища | 2.6 |
| Відвідувач | XSS через завантажений файл | `Content-Type` зі збереженого запису, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline` лише для картинок, `Content-Security-Policy: sandbox` на відповіді | 2.6 |
| Тенант, агент | `url(...)`-інʼєкція у фон | `MediaUrl` у схемі (https на хост медіа чи `/media/<ключ>`); сервер складає `url("...")`, символи поза списком відхилено | 2.7 |
| Тенант, агент | Iframe на чужий чи схожий хост | перевірка за розібраним `URL`: схема `https`, точний хост зі списку, без користувача й порту; `sandbox` без `allow-top-navigation`, `allow-forms`, `allow-modals`; CSP `frame-src` збігається зі списком | 2.4 |
| Тенант, агент | `href` Link і `src` Icon як вектор | Link на тих самих `Href` і `AnchorHref`; Icon приймає лише назву зі списку, SVG не передається | 2.2 |
| Тенант | чужа медіатека через API | `tenant_id` і `website_fcp_id` перевіряє сервер, негативні тести лишаються на кожному маршруті медіа | 2.6 |

## Зручність (хто користувач, що він бачить)

Користувач: менеджер чи маркетолог, не розробник. У панелі немає слів `src`, `mediaId`, `iframe`, `sandbox`, `storage`, `MIME`, hex-кодів.

- Картинку вибирають у вікні «Media» з бібліотеки сайту: перетягування файлу, мініатюри, пошук за назвою, підказка про формати й розмір. URL користувач не бачить (2.8).
- Неприйнятий файл: повідомлення біля зони завантаження, що саме не так і що зробити: «This file type is not supported. Use JPG, PNG, WebP or AVIF up to 5 MB» (2.6, 2.8).
- Iframe: поле «Embed link» з підказкою «Google Maps, YouTube or Vimeo»; чужий хост дає «This site cannot be embedded. Use a link from Google Maps, YouTube or Vimeo» (2.4).
- Grid, Divider, Badge, Icon, Link, Breadcrumbs працюють після перетягування без налаштування (значення за замовчуванням виглядають пристойно) і мають людські підписи полів (2.1–2.4).
- Кольори й відступи нових блоків ідуть через ті самі спільні набори й панель, що й старі.
- Дошки для звірки: «Editor: Media picker», «Editor: Grid properties», «Editor: Embed» в артефакті; якщо дошки немає, її додаємо до артефакту перед стадією.

## Файли (карта)

| Файл | Дія | Відповідальність |
|---|---|---|
| `block-schema/src/embed.ts` (+test) | створити | `EMBED_HOSTS`, `EmbedUrl`, `embedHostOf` |
| `block-schema/src/media-url.ts` (+test) | створити | `MediaUrl`, `mediaHosts()`, ліміти файлу в одному місці |
| `block-schema/src/props.ts` | змінити | набір `backgroundProps` (`backgroundImage`, `overlay`) для контейнерів |
| `block-schema/src/blocks.ts`, `primitives.ts`, нові `grid.ts`, `base-blocks.ts` | змінити, створити | схеми Grid, Divider, Badge, Link, Icon, Breadcrumbs, Iframe |
| `block-schema/src/icons.ts` (+test) | створити | закритий список назв іконок |
| `block-schema/src/tree-rules.ts` | змінити | Grid як контейнер, Link як клікабельний, вкладеність |
| `blocks/src/primitives/{grid,divider,badge,link,icon,breadcrumbs,iframe}.tsx` (+css) | створити | рендер, SVG іконок у `icons.tsx` |
| `blocks/src/style/style-of.ts` | змінити | `columns` Grid, фон-зображення |
| `blocks/src/editor/media-picker.tsx` (+test) | створити | кастомне поле вибору файлу |
| `data/src/media.ts`, `media-local.ts` (+tests), `types.ts`, `mock-data.ts` | створити, змінити | `MediaAsset`, `MediaStorage`, локальний драйвер, записи в моці |
| `apps/storefront/src/app/api/media/**`, `app/media/[...key]/route.ts` | створити | створення завантаження, `PUT`, `complete`, список, віддача |
| `apps/storefront/next.config.ts` | змінити | заголовки (CSP `frame-src`, `nosniff` для `/media`) |
| `docs/architecture.md`, `docs/data-model.md`, палітра | змінити | статус фази 2 |

---

## Стадія 2.1. Grid

**Файли:** створити `block-schema/src/grid.ts`, `blocks/src/primitives/grid.tsx`, `grid.module.css`; змінити `blocks.ts` (реєстрація), `validate.ts` (`isContainer`, `slotsOf`), `style-of.ts`, `components.ts`, `config.tsx` (категорія Layout), `tree-rules.ts`, `props.ts`.

**Інтерфейси (дає):**
```ts
export const GRID_MAX_COLUMNS = 12;
export const GridSchema: z.ZodObject; // columns (1..12, adaptive), gap (SizeValue, adaptive), children, sizeProps, alignProps, spacingProps, lookProps, advancedProps, identityProps
export function Grid(props: PrimitiveProps & { children?: ReactNode | ComponentType }): JSX.Element;
```
`columns` ціле число; значення за замовчуванням: 3 на desktop, на tablet і mobile успадковується (власні значення задає `adaptive`; пропозиція за замовчуванням у даних блока `adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } }`). Рендер: `display: grid`, `grid-template-columns: repeat(N, minmax(0, 1fr))` через атом `style-of` для кожного пристрою; `gap` як у Stack.

- [ ] Тести схеми: `columns` 1 і 12 приймаються; 0, 13, 2.5, `-1`, `'3'` відхиляються з «Columns: a whole number from 1 to 12»; `adaptive.mobile.columns` приймається, `adaptive.mobile.children` ні; `GRID_MAX_COLUMNS` відображено в JSON Schema.
- [ ] Тести рендера: три пристрої дають три `repeat(...)`, однакові значення не дублюються; `hidden` і `padding` працюють як у Stack; діти рендеряться прямими нащадками.
- [ ] Тести дерева: Grid у Stack і навпаки, глибина й кількість вузлів рахуються як для Stack; клікабельний Grid (`href` чи `action`) не може містити Button, Input і клікабельні блоки (правило з фази 0 діє).
- [ ] Тест палітри: Grid у категорії Layout після Stack; кожен компонент у рівно одній категорії.
- [ ] Реалізувати; панель показує General (Columns, Gap), Size, Alignment, Spacing, Look, Advanced через `sectionsOf`. Коміт: `Add the Grid block`.

## Стадія 2.2. Divider, Badge, Link, Icon

**Файли:** створити `block-schema/src/base-blocks.ts`, `icons.ts`, `blocks/src/primitives/{divider,badge,link,icon}.tsx` (+css), `icons.tsx`; змінити `blocks.ts`, `components.ts`, `config.tsx`, `tree-rules.ts`, `i18n/dictionary.ts` (за потреби).

**Схеми:**
- Divider: `orientation` (`horizontal`|`vertical`, за замовчуванням horizontal), `thickness` (`SizeValue`, за замовчуванням `1px`), `color` (`ColorValue`, за замовчуванням `var(--color-text)` зі зменшеною непрозорістю в CSS).
- Badge: `text` (1..40, обовʼязковий), `size` (`sm`|`md`), `dot` (булеве), колір через `bgColor` і `color`; `source` (необовʼязково): `product.discount` (знижка у відсотках з `compareAtPrice` і `price`, наприклад «-20%»; без знижки блок не рендериться) і `product.stockStatus` (як у Text). З `source` поле `text` ігнорується; без товару блок не рендериться.
- Link: `text` (1..200), `linkProps`, `actionProps` без `addToCart` і `toggleWishlist`, `variant` для кольору тексту через `textStyleProps`; відрізняється від Button тим, що виглядає як текст. Без `href` і `action` рендериться `<span>`.
- Icon: `name` зі списку `ICON_NAMES` (`cart`, `user`, `heart`, `menu`, `mail`, `phone`, `instagram`, `tiktok`, `facebook`, `linkedin`), `size` (`SizeValue`, 24px), `color` (`ColorValue`), `ariaLabel`; рендер inline SVG з `currentColor`, `aria-hidden` без `ariaLabel`, `role="img"` з ним. Іконка клікабельна через `linkProps` і `actionProps` (обгортка як у Image).

- [ ] Тести схем: кожна відхиляє зайві пропси (strict), `name: 'skull'` і `name: '<svg onload=x>'` у Icon відхиляються з «Choose an icon from the list»; Badge `text` порожній відхиляється; Divider `thickness: '1e9px'` відхиляється, `10px` приймається.
- [ ] Тести рендера: Divider дає `<hr>` для horizontal і `<div role="separator" aria-orientation="vertical">`; Badge екранує `text`; Link з `href` дає `<a>`, з небезпечним `href` `<span>`; Icon рендерить SVG без обробників і без `<script>`, колір успадковує; кожен має `id` у DOM.
- [ ] Тести безпеки: у розмітці Icon немає атрибутів, яких немає в білому списку (`viewBox`, `fill`, `stroke`, `d` тощо); тест обходить усі іконки.
- [ ] Тест палітри: Link, Icon, Badge, Divider у Basic Elements після Image; `tree-rules` бачить Link як клікабельний.
- [ ] Реалізувати. Коміт: `Add the Divider, Badge, Link and Icon blocks`.

## Стадія 2.3. Breadcrumbs

**Файли:** `block-schema/src/base-blocks.ts`, `blocks/src/primitives/breadcrumbs.tsx` (+css), `blocks.ts`, `components.ts`, `config.tsx`.

**Схема:** `items` (масив `{ label: 1..80, href?: Href | AnchorHref }`, від 1 до 8 пунктів), `separator` (`chevron`|`slash`), `collapseAfter` (ціле 2..8, необовʼязково: пункти між першим і останніми двома згортаються в «…»). `source` (необовʼязково, `product.trail`): ланцюжок «Home › назва товару» береться з контексту товару (рішення після реалізації: кроку з назвою колекції немає, бо в моделі товару колекції нема), `items` тоді ігноруються (як `text` у Text із `source`).

- [ ] Тести схеми: 9 пунктів і порожній масив відхиляються з «Add from 1 to 8 steps»; `href` небезпечний відхиляється; `collapseAfter: 1` відхиляється; `source` лише `product.trail`.
- [ ] Тест привʼязки: з `source` і товаром ланцюжок складається з «Home» і назви товару, назви екрануються; без товару чи колекції блок падає на `items` або не рендериться без помилки.
- [ ] Тести рендера: `<nav aria-label="Breadcrumbs"><ol>`; останній пункт без посилання з `aria-current="page"`; роздільник не читається скрінрідером (`aria-hidden`); пункти з `href` дають `<a>`; згортання дає рівно один «…».
- [ ] Реалізувати; панель: список пунктів як масив Puck (підпис і «Link»), без слів `href`. Коміт: `Add the Breadcrumbs block`.

## Стадія 2.4. Iframe

**Файли:** створити `block-schema/src/embed.ts`, `blocks/src/primitives/iframe.tsx`; змінити `base-blocks.ts`, `blocks.ts`, `components.ts`, `apps/storefront/next.config.ts`.

**Інтерфейси (дає):**
```ts
export const EMBED_HOSTS: readonly string[]; // 'www.google.com' (лише шлях /maps/embed), 'www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'
export function embedHostOf(url: string): string | undefined; // розібраний URL: https, точний хост зі списку, без користувача й порту
export const EmbedUrl: z.ZodString;
export const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups';
```
Схема Iframe: `src` (`EmbedUrl`), `title` (обовʼязковий, 1..120), `height` (`SizeValue`, адаптивний, за замовчуванням `360px`), `sizeProps` без `height`. Рендер: `loading="lazy"`, `referrerpolicy="strict-origin-when-cross-origin"`, `sandbox`, без `allow`. CSP `frame-src` збігається зі списком (у заголовках сторінок вітрини), `child-src` не потрібен.

Рішення для підтвердження: перелік хостів. Пропозиція вище; Google Maps лише за шляхом `/maps/embed`, бо решта `www.google.com` не для вбудовування.

- [ ] Тести `embedHostOf` і `EmbedUrl`: приймає `https://www.youtube.com/embed/abc`, `https://player.vimeo.com/video/1`, `https://www.google.com/maps/embed?pb=x`; відхиляє `http://`, `//www.youtube.com`, `https://youtube.com.evil.com`, `https://evil.com/?u=https://www.youtube.com`, `https://www.youtube.com@evil.com`, `https://www.youtube.com:8443/x`, `https://wwW.YouTube.com.` (хост з крапкою в кінці), `https://www.google.com/search?q=x`, `javascript:alert(1)`, `data:text/html,x`, `https://xn--youtube-...` двійник; повідомлення «This site cannot be embedded. Use a link from Google Maps, YouTube or Vimeo».
- [ ] Тести рендера: атрибути `sandbox`, `loading`, `referrerpolicy`, `title`; `sandbox` не містить `allow-top-navigation`, `allow-forms`, `allow-modals`; небезпечний `src`, що проскочив повз схему, не рендериться (страхування в компоненті).
- [ ] Тест заголовків: відповідь сторінки вітрини має `Content-Security-Policy` з `frame-src` рівно з цим списком (імпортується з `embed.ts`, а не копіюється).
- [ ] Реалізувати. Коміт: `Add the Iframe block with an embed allow-list`.

## Стадія 2.5. Сховище медіа: інтерфейс, локальний драйвер, дані

**Файли:** створити `data/src/media.ts`, `media-local.ts`, `media.test.ts`, `media-contract.test.ts`; змінити `types.ts` (`MediaAsset`, `DataSource.media`), `mock-data.ts`, `index.ts`, `block-schema/src/media-url.ts`.

**Інтерфейси (дає):**
```ts
export const MEDIA_LIMITS: { maxBytes: 5_242_880; mimeTypes: readonly ['image/jpeg','image/png','image/webp','image/avif'] };
export interface MediaAsset { id: string; tenantId: string; websiteId: string | null; storageKey: string; originalFilename: string; mimeType: string; sizeBytes: number; width?: number; height?: number; checksum?: string; status: 'PENDING' | 'READY' | 'FAILED'; alt?: string; createdDate: string }
export interface MediaStorage {
  createUpload(input: { tenantId: string; websiteId: string | null; filename: string; mimeType: string; sizeBytes: number }): Promise<{ assetId: string; uploadUrl: string; method: 'PUT'; headers: Record<string, string>; expiresAt: string }>;
  complete(assetId: string, tenantId: string): Promise<MediaAsset>; // перевіряє тип за байтами, розмір, розміри, checksum; ставить READY або FAILED з причиною
  publicUrl(asset: MediaAsset): string;
  remove(assetId: string, tenantId: string): Promise<void>;
}
export function sniffImage(bytes: Uint8Array): { mime: string; width: number; height: number } | undefined; // читає лише заголовок
```
Ключ файлу `<tenant_id>/websites/<website_id>/<asset_id>.<ext>`, `<ext>` береться з розпізнаного типу, а не з імені. Токен завантаження: HMAC-SHA256 (`MEDIA_SIGNING_SECRET`) над `assetId`, `maxBytes`, `expiresAt`; одноразовий (запис про використання в моці).

- [ ] Тести `sniffImage`: коректні мінімальні JPEG, PNG, WebP, AVIF дають тип і розміри; SVG, HTML, PDF, порожній файл, обрізаний заголовок, JPEG із підміненим розширенням дають `undefined` чи відмову з причиною.
- [ ] Тести `createUpload` і `complete`: потік `createUpload` → запис файлу → `complete` дає `READY` з `width`, `height`, `checksum`; заявлений MIME, що не збігається з вмістом, дає `FAILED` з людською причиною; файл більший за `maxBytes` відхиляється ще на `createUpload`; чужий `tenantId` у `complete` дає `NotFoundError`; `websiteId` іншого тенанта відхиляється.
- [ ] Тести токена: прострочений, змінений (один біт), використаний двічі, для іншого `assetId`: відхилено.
- [ ] Контрактний тест `MediaStorage` параметризований драйвером; зараз проганяється для `local`, для `gcs` пізніше.
- [ ] Тест моку: записи `media_assets` переживають перезапуск (`state.json`), списки відфільтровані за `tenantId` і `websiteId`; видалення прибирає файл.
- [ ] Реалізувати. Коміт: `Add the media storage with a local driver`.

## Стадія 2.6. Маршрути медіа на вітрині

**Файли:** створити `app/api/media/uploads/route.ts` (створення), `app/api/media/upload/[token]/route.ts` (`PUT`), `app/api/media/[assetId]/complete/route.ts`, `app/api/media/route.ts` (список, `DELETE` окремо), `app/media/[...key]/route.ts`; змінити `lib/auth`-обгортки за зразком інших маршрутів, `next.config.ts` (заголовки).

- [ ] Тести створення: без токена 401, ролі без права 403, чужий `website_fcp_id` 403, шаблон 403, неприйнятий тип чи розмір 400 з людським повідомленням і полем.
- [ ] Тести `PUT`: коректний токен приймає тіло до `maxBytes` (більше обрізається з 413), потрібний `Content-Type`, прострочений 410, використаний 409, чужий підпис 403; тіло пишеться в `.data/media/<ключ>`, поза коренем нічого не створюється.
- [ ] Тести віддачі: `GET /media/<ключ>` повертає файл з `Content-Type` із запису, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`; `..`, `%2e%2e`, `%00`, абсолютний шлях, ключ з іншою структурою 404; файл у статусі `PENDING` чи `FAILED` 404.
- [ ] Тест ізоляції: тенант B не бачить у списку, не завершує й не видаляє файли тенанта A, з негативним тестом для підміни `website_fcp_id`.
- [ ] Реалізувати. Коміт: `Add the media routes to the storefront`.

## Стадія 2.7. Безпечні медіа-URL, Image і фон контейнера

**Файли:** `block-schema/src/media-url.ts`, `props.ts`, `primitives.ts` (Image), `blocks/src/primitives/{image,stack,grid}.tsx`, `style-of.ts`, sections (за потреби).

**Інтерфейси (дає):**
```ts
export const MediaUrl: z.ZodString; // https://<хост медіа>/media/<ключ> або відносний /media/<ключ>; ключ за регулярним виразом
export function mediaHosts(): readonly string[]; // з конфігурації (MEDIA_HOSTS), за замовчуванням порожній: лише відносні шляхи
export const backgroundProps: { backgroundImage: z.ZodOptional<typeof MediaUrl>; overlay: z.ZodOptional<typeof ColorValue> };
```
Image: `src` лишається `Href` для зовнішніх зображень? Рішення плану палітри: лише хост медіа чи шлях бібліотеки. Тому `src` стає `MediaUrl`; додається необовʼязкове `mediaId` (`NodeId`-подібний), за яким сервер доповнює `width` і `height` (`<img width height>`), а `alt` блока перекриває `alt` медіа. `backgroundImage` додається Stack, Grid і секціям, рендериться атомом `background-image: url("<MediaUrl>")` разом із `background-size: cover`; `overlay` це колір поверх через `::before`-подібний шар у CSS модуля (`linear-gradient(overlay, overlay), url(...)`).

- [ ] Тести `MediaUrl`: приймає `/media/t/websites/w/a1.png`, `https://cdn.example/media/...` лише за наявності хоста у `mediaHosts()`; відхиляє `javascript:`, `data:`, `//host`, `http://`, лапки, дужки, `;`, `\`, пробіли, керівні символи, `..`, `url(`, чужий хост, 2001 символ.
- [ ] Тести рендера: `<img>` має `width` і `height` з `mediaId`, без `mediaId` лише `src`; фон дає `background-image:url("...")` без інших символів у значенні; `overlay` без `backgroundImage` нічого не додає; редактор показує те саме.
- [ ] Тест seed: жодне зображення в seed і шаблонах не посилається на довільний URL (зараз у seed картинок немає; тест перевіряє `src` і `backgroundImage` усіх сторінок).
- [ ] Реалізувати; оновити тести Image з фази 0 (`src` тепер `MediaUrl`). Коміт: `Accept images only from the media library`.

## Стадія 2.8. Media Picker

**Файли:** створити `blocks/src/editor/media-picker.tsx`, `media-picker.test.tsx`; змінити `style-fields.tsx` (поле `src`, `backgroundImage` ведуть у Picker), `adaptive-field.tsx`, `messages.ts`.

**Інтерфейси (дає):**
```ts
export function MediaPicker(props: {
  value?: { src: string; mediaId?: string };
  onChange(next: { src: string; mediaId: string } | undefined): void;
  api: { list(query?: string): Promise<MediaItem[]>; upload(file: File): Promise<MediaItem> };
}): JSX.Element;
```
Поведінка: вікно з мініатюрами, пошук за назвою, зона перетягування; завантаження йде `createUpload` → `PUT` → `complete` через `api`; прогрес і помилка біля зони; вибір записує `src` і `mediaId`; кнопка «Remove image». `api` постачає хост редактора (як `products()` у `BlockContext`), тож пакет `blocks` не знає про маршрути.

- [x] Тести (happy-dom): список показує мініатюри з `alt`; пошук фільтрує; вибір викликає `onChange` з `src` і `mediaId`; завантаження файлу `.svg` показує «This file type is not supported. Use JPG, PNG, WebP or AVIF up to 5 MB» і не викликає `upload`; відповідь API з помилкою показується людською мовою; у розмітці немає слів `src`, `mediaId`, `storage`, `MIME`.
- [x] Тест панелі (e2e `media-picker.spec.ts`): для Image у General замість текстового `src` стоїть Picker; для Stack і Grid у Look зʼявляється «Background image» і «Overlay colour» (пресети теми й «Custom» залишаються окремим відкритим пунктом фази 0).
- [x] Реалізувати (коміт `Add the media picker to the editor`). Звірки з дошкою «Editor: Media picker» немає: дошки в артефакті не існує, її не додано.

## Стадія 2.9. Закриття фази

- [x] Повна перевірка з `poc/`: `npx vitest run`, `npm run typecheck`, `npm run check:english`, `npm run build --workspace @msf/storefront`, e2e обох пакетів (вітрина на вільному порту 3100).
- [x] e2e вітрини: завантаження картинки через API, її відображення в Image, віддача `/media/<ключ>` з `immutable`; Iframe на сторінці має `frame-src` у заголовку.
- [x] Оновити палітру («Що є зараз», UI-покриття: бібліотека медіа), `docs/architecture.md` (медіа), `docs/data-model.md` (`media_assets` у PoC), `docs/README.md`.
- [x] Рев'ю за [CLAUDE.md](../../../CLAUDE.md): спершу безпека (кожен рядок таблиці має тест), потім зручність (жодного технічного слова, повідомлення людські). Знахідки виправити до злиття.
- [ ] Коміт: `Record phase 2 results in the plans`.

## Залежності й порядок

| Стадія | Залежить від | Примітка |
|---|---|---|
| 2.1 | фаза 0 | |
| 2.2 | фаза 0 | можна паралельно з 2.1 |
| 2.3 | 2.2 | спільний файл `base-blocks.ts` |
| 2.4 | 2.2 | |
| 2.5 | — | незалежна від блоків |
| 2.6 | 2.5 | |
| 2.7 | 2.5, 2.1 | `backgroundImage` потрапляє й у Grid |
| 2.8 | 2.6, 2.7 | |
| 2.9 | усі | |

## Рішення і відкриті питання до старту

Узгоджено з користувачем 2026-12-14: пункти 1, 3, 5, 6 підтверджено; пункт 2 змінено (лише обсяг файлу); пункт 4 змінено (`source` реалізуємо).

1. **Перелік хостів Iframe** (2.4): Google Maps (лише `/maps/embed`), YouTube (`www.youtube.com`, `www.youtube-nocookie.com`), Vimeo (`player.vimeo.com`). Підтвердити чи змінити.
2. **Ліміт файлу** (2.5): лише за обсягом, 5 МБ. Ліміту розмірів у пікселях немає (рішення користувача); файл не декодується, розміри читаються із заголовка. Змінюється в одному місці (`MEDIA_LIMITS`).
3. **Набір іконок** (2.2): десять із палітри. Додаткові додає команда, не тенант.
4. **`source` у Breadcrumbs і Badge реалізуємо** у фазі (рішення користувача): без нових полів товару, з наявних даних. Breadcrumbs: `product.trail` (колекція й назва); Badge: `product.discount` і `product.stockStatus`. Власних категорій і бейджів у товару нема, їх не вигадуємо.
5. **Seed без зображень:** у `poc/` картинок немає, тож «імпорт `/public/seed/` у `media_assets`» з палітри не потрібен; тест 2.7 лише гарантує, що довільних URL у даних немає.
6. **Image.src лише з медіа** (2.7) ламає вставку довільного зовнішнього зображення; це рішення палітри (безпека), але змінює поведінку агента: він має брати зображення з бібліотеки. Підтвердити.
7. **Мініатюри й варіанти** (`variants`, WebP/AVIF) не входять у фазу: один оригінал, `srcset` з одного URL.

## Результати перевірок

- **Повний прогін 2.9 (2026-12-15, `poc/`).** `npx vitest run`: 118 файлів, 2720 тестів зелені. `npm run typecheck`: 0 помилок. `npm run check:english`: 0 рядків. `npm run build --workspace @msf/storefront`: успішно, маршрути медіа в списку. e2e редактора (`PORT=3114 npm run e2e` у `packages/editor`): 43 тести, зелені (два нові в `media-picker.spec.ts`).
- **Оновлення після 2.9.** Усі e2e вітрини зелені (46): `preview.spec` порівнює сторінки без посилань на товари, а два тести `provision.spec` знайшли вади: магазин, створений із шаблону, брав за головну `delivery`, коли стан перечитувався з файлу (виправлено в `copyTemplatePages`, тест `provision-home.test.ts`).
- **e2e вітрини (на момент закриття).** Порт 3100 зайнятий чужим `next-server` (не запускали й не зупиняли), тож прогін ішов на тимчасовій копії `e2e` і конфігу зі зсунутими портами 3120–3123 (копію видалено). Результат: 43 зелені, 3 червоні. Ті три червоні (`preview.spec` «preview HTML equals the public page HTML», `provision.spec` «new-shop … serves the template's home» і «dedicated store migrates back … rollback») падають і на коміті `013cc10` до стадії 2.7, тобто не від фази 2: прев'ю й публічна сторінка по-різному малюють картку товару (посилання на товар), а тести чекають слогана «Нова колекція вже тут» і «Second version…», яких головна більше не показує. Їх треба оновити окремо.
- **Нове e2e (`e2e/media.spec.ts`).** Завантаження картинки через API (квиток, `PUT`, `complete`), `Image` на опублікованій головній з `width`, `height`, `alt`, віддача `/media/<ключ>` з `immutable`, `nosniff` і `sandbox`; сторінка з картинкою чужого сайту, чужого тенанта чи довільного хоста відхиляється 400; файл з вмістом SVG під назвою `.png` дає 422 на `complete`; чужий тенант не бачить бібліотеку (403) і не видаляє файли; `frame-src` у заголовку збігається зі списком `EMBED_FRAME_SOURCES`.
- **Виправлено за прогоном.**
  - Публічні сторінки віддавали 500 у production без `MEDIA_SIGNING_SECRET`: `mediaMapOf` будував сховище навіть для сторінки без картинок. Тепер сховище береться ліниво, лише коли на сторінці є `mediaId` (тест «does not touch the storage…»). Конфіг e2e задає `MEDIA_DIR` і `MEDIA_SIGNING_SECRET`.
  - `blocks.spec` і `preview.spec` чекали старий CSP без `frame-src` і лише 7 блоків; оновлено. `/api/blocks` дає `previewUrl` для всіх блоків, а PNG намальовано лише для семи класичних: тест перевіряє ті, що намальовано; решта дає 404 (залишено як відкрите).
- **Рев'ю за CLAUDE.md: безпека.** Усі 9 рядків таблиці мають тести: SVG під виглядом картинки, бомба розпакування, токен (`media.test`, `media-contract.test`, `media/media.test.ts`); обхід каталогу, XSS-заголовки (`media/media.test.ts`, e2e `media.spec`); `url(...)`-інʼєкція (`media-url.test`, `style-of.test`, `bound.test`); Iframe (`embed.test`, `iframe.test`, `proxy.test`, e2e `frame-src`); Link і Icon (`base-blocks.test`, `tree-rules.test`); чужа медіатека (негативні тести на кожному маршруті, e2e). Знахідка рев'ю: схема не знає, чия сторінка, тож картинка іншого тенанта чи сайту проходила валідацію. Виправлено: `foreignMediaIssues` у `saveDraft` (`media-owner.test`, `media-urls.test`, e2e). Видалення файла, який показує сторінка, потребує підтвердження (409 з переліком сторінок, `?confirm=1`; вікно «Media» питає «Delete anyway» чи «Keep image»; тести `media.test.ts`, `media-picker.test.tsx`, `media-owner.test.ts`, e2e `media-picker.spec.ts`). Не закрито: сторінка, скопійована з чужого сайту через шаблон `fromStore`, не проходить `saveDraft`.
- **Рев'ю: зручність.** У вікні «Media» і панелі немає слів `src`, `mediaId`, `storage`, `MIME`, `URL` (`media-picker.test`: перевірка тексту й `aria-label`); повідомлення про файл стоять біля зони завантаження й мають спільне джерело з сервером (`MEDIA_MESSAGES`); без бібліотеки в редакторі панель каже «The media library is not available here» замість поля, що не працює. Відкрито: дошки «Editor: Media picker», «Editor: Grid properties», «Editor: Embed» в артефакті не додано, вікно звірено з описом плану, не з дошкою; вибір картинки для favicon і OG.
- **Закриття відкритих пунктів (2026-12-15).**
  - Превʼю блоків: `capture-previews` проходить усі 34 блоки (`ALL_BLOCK_TYPES`), пропускає ті, що нічого не малюють, і чекає на Iframe; `previewTree` у `lib/blocks.ts` дає порожнім Stack і Grid зразкові елементи, `ProductSection` бере `productSection()`. Список `BLOCK_PREVIEWS` збігається з текою (`block-previews.test.ts`), `blocks.spec` перевіряє `200 image/png` для кожного блока. Зразок Iframe це перевірена карта (як типове значення), не відео; `ONLY=Iframe,Grid npm run capture-previews` перемальовує лише названі блоки.
  - Google Maps: типове значення Iframe тепер справжнє посилання на вбудовування; Google віддає 200 без `X-Frame-Options`, у тілі координати Києва. Попередній рукописний URL давав 400.
  - Хлібні крихти: крок із назвою колекції прибрано (`collectionName` видалено з `ProductContext`), ланцюжок «Home › назва товару».
  - Meta4: `mediaApi` передає `NativeEditor` (`native-page-editor.tsx`), клієнт має `listMedia`, `uploadMedia` (квиток, `PUT` без токена користувача на адресу з того ж origin, `complete`), `removeMedia` (409 повертається як запитання). Редактор на іншому origin не бачить `/media/…`, тому `buildPuckConfig` приймає `mediaBase` (origin вітрини; `withMediaBase` ігнорує все, що не схоже на origin), а `MediaApi.previewUrl` дає адресу мініатюр. Збережені дані лишаються відносними. Перевірки Meta4: jest `storefront-cms` 128 тестів зелені, eslint чистий; `tsc` для spike дає дві помилки про `SiteTheme`, вони були до цих змін (картка теми шле пласкі дані).
  - Повний прогін: vitest 2762 тести (119 файлів), typecheck 0, `check:english` 0, збірка вітрини, e2e редактора 44, e2e вітрини на зсунутих портах 46.
- **Пізніше доповнення: метадані (2026-12-15).** Спочатку `complete` лише розпізнавав тип, розмір і перейменовував файл, тож EXIF із GPS, XMP, IPTC і текстові блоки віддавалися з `/media/...` без змін, хоча CLAUDE.md і вимоги обіцяють їх видалення. Рішення користувача: прибирати на рівні байтів, без декодування й без нативної бібліотеки зображень; ліміту пікселів, як і раніше, немає. `stripImageMetadata` (`data/src/media-strip.ts`) викликається в `complete` після розпізнавання типу й до збереження; розмір і `checksum` рахуються зі збережених байтів, ширина й висота з заголовка (після очищення перевіряється, що `sniffImage` дає те саме).
  - JPEG: прибирає APP1 (EXIF, XMP), APP13 (IPTC), COM, а також інші APPn, крім JFIF (APP0), профілю ICC (APP2) і Adobe (APP14); у JFIF лишається лише заголовок на 16 байтів, вбудовану мініатюру прибрано (розміри мініатюри 0); дані зображення лишаються; байти після кінця зображення відкидаються. Орієнтація фото, не рівна 1, повертається мінімальним APP1 з єдиним тегом. Усі формати (JPEG, PNG, WebP) пишуть залишені байти прямо в один заздалегідь виділений буфер (вхід плюс сегмент орієнтації) без обʼєкта чи вікна на кожен шматок, тож памʼять не росте від кількості маркерів чи чанків; тести рахують виклики `subarray` (їх менше 10 для 100 тисяч шматків).
  - PNG: лишає лише дозволений список чанків (`IHDR`, `PLTE`, `IDAT`, `IEND`, `tRNS`, `gAMA`, `cHRM`, `sRGB`, `iCCP`, `sBIT`, `bKGD`, `pHYs`, `acTL`, `fcTL`, `fdAT`, `cICP`, `mDCV`, `cLLI`) з незмінними CRC; усе інше (`eXIf`, `tEXt`, `iTXt`, `zTXt`, `tIME`, `caBX`, `sPLT`, приватні чанки) прибирається. Без `IEND` файл відхиляється; байти після `IEND` відкидаються. Орієнтація з `eXIf` повертається чанком з єдиним тегом перед першим `IDAT`.
  - WebP: прибирає чанки `EXIF` і `XMP `, скидає їхні прапорці у `VP8X`, виправляє розмір RIFF. Орієнтацію WebP не зберігає (поза рішенням користувача); для фото з телефона це JPEG.
  - AVIF: структура не переписується; елементи `Exif`, `xml `, `mime`, `uri ` знаходяться через `iinf` і `iloc`, їхні байти в `mdat` заповнюються нулями на місці, а вміст верхньорівневих `uuid`, `free`, `skip`, `udta` також обнуляється. Файл, який не вдається розібрати повністю (метод побудови не 0, фрагмент за межами файлу чи нульової довжини, `infe` старої версії, байти після останнього блоку), відхиляється.
  - Усе, що не розбирається безпечно (обрізаний сегмент, довжина за межами файлу), отримує `FAILED` з наявним повідомленням про тип; оригінал не зберігається ніколи. Вихід ніколи не більший за вхід плюс мінімальний сегмент орієнтації.
  - **Відома прогалина:** файли, завантажені до цього доповнення, не очищено (міграції в PoC немає); вони зберігають свої метадані, доки їх не завантажать знову.
  - **Відомі прогалини (рев'ю, не виправлено):** вкладені блоки AVIF поза списком елементів (`iinf`/`iloc`) не обнуляються; невідомі маркери JPEG не відсіюються за списком дозволених; орієнтація береться лише з першого EXIF; помилка, що не є `InvalidImageError`, піднімається далі, а не стає `FAILED`.
