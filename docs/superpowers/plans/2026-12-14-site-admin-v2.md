# План: адмінка сайту v2 (вкладки Design, Submissions, магазин у Products, розділи Settings)

> **Для виконавців:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (рекомендовано) або superpowers:executing-plans, задача за задачею. Кроки позначені `- [ ]`.

**Мета:** привести сторінку сайту в low-code адмінці Meta4 до екранів артефакту «Storefront in Meta4: screen design» і дати PoC дані й API, на яких ці екрани працюють.

**Архітектура:** екрани це low-code сторінки `apps/storefront-cms/lowcode` у репозиторії Meta4 (будуються з `src/*.ts` у `pages/*.json`), дані й API це PoC `poc/` (`@msf/data`, маршрути `apps/storefront/src/app/api`). Задачі 1–4 лише переставляють наявне між вкладками; задачі 5–7 додають дані й залежать від фаз [плану палітри блоків](2026-12-14-blocks-palette-v2.md).

**Технології:** low-code builder скіла `lowcode-page-json` (`tool.mjs build`, `validate`, `render`), Next.js 16, Vitest, TypeScript.

**Джерела:** [екрани](https://claude.ai/artifact/WPEFcWacrZMVGSAkXAW4YX) (дошки вказані в кожній задачі), [план палітри v2](2026-12-14-blocks-palette-v2.md), [дизайн товарів сайту](../specs/2026-12-11-local-products-design.md), [ADR 0011](../../decisions/0011-site-layout-and-editor-chrome.md), [data-model.md](../../data-model.md).

## Глобальні обмеження

- **Головні вимоги** ([вимоги до продукту §0](../../product-requirements.md#0-головні-вимоги)): спершу безпека, потім зручність для нетехнічних людей. Кожна задача нижче має частини «Безпека» і «Зручність»; рев'ю задачі звітує за ними першими.
- Сервер перевіряє, що `storeId` належить робочій групі користувача, у кожному маршруті цього плану; кожен новий маршрут має негативний тест на чужий `storeId`.
- Підписи без технічних слів (`slug`, `URL`, `hex`, `ID`, назви полів БД); помилка поруч із полем каже, як виправити.
- Увесь UI, код, коментарі й коміти англійською; коміти без префіксів типу. План українською.
- Коментарі в low-code скриптах не пишемо; у коді лише там, де причина неочевидна.
- У репозиторії Meta4 жодних git-команд без дозволу; правимо `src/*.ts` і `src/scripts/*.txt`, а `pages/*.json` лише перебудовуємо (`build` зберігає id).
- Збірка й перевірка сторінок Meta4 (з кореня Meta4): `node $T build $L/src/store.ts $L/pages/store.json && node $T validate $L/pages/store.json`, де `T=.claude/skills/lowcode-page-json/scripts/tool.mjs`, `L=apps/storefront-cms/lowcode`; плюс `node $L/scripts/check-english.mjs`.
- Перевірка PoC після кожної задачі, що його змінює: `vitest` усього `poc`, `npm run typecheck`, `npm run check:english`, `next build` вітрини.
- Ключі Hasura ніде не зберігаються.
- Підписи вкладок точно: `Basic information`, `Pages`, `Languages`, `Design`, `History`, `Products`, `Submissions`, `Settings` (у такому порядку), значення `?tab=`: `info`, `pages`, `languages`, `design`, `history`, `products`, `submissions`, `settings`. Вкладку `Languages` збудувала фаза 9 (між `Pages` і `History`); розділ Settings `Localization` її не дублює (див. задачу 4).
- Розділи Settings точно: `General`, `SEO and social`, `Domains`, `Analytics`, `Localization`, `Maintenance and 404`, `Danger zone`; значення `?section=`: `general`, `seo`, `domains`, `analytics`, `locale`, `technical`, `danger`.

## На що дивитися при рев'ю

0. Безпека і зручність кожної задачі за її частинами «Безпека» і «Зручність» нижче.
1. Невідомі чи застарілі `?tab=` і `?section=` (старі посилання на `tab=settings` з якорем теми чи магазину) відкривають вкладку за замовчуванням, а не порожній екран.
2. Незбережені зміни в картці й перехід на іншу вкладку чи розділ: зміни не губляться мовчки (картка показує «Unsaved changes», перехід питає підтвердження або зберігає стан, як нині в Settings).
3. Вимкнення магазину, коли в покупців уже є кошики: попередження в підтвердженні збігається з дизайном товарів (`/products`, `/cart`, `/checkout`, `/order/…` дають 404, товари, сторінки й історія замовлень лишаються).
4. Невідомі ключі в `PATCH { settings }` відхиляються з повідомленням біля поля, а не зберігаються (тест `settings.test.ts` відхиляє справді невідомі ключі на кожному рівні; фаза 10 уже зробила `analytics` відомим).
5. Режим обслуговування не впливає на превʼю чернетки й на `/_preview`, лише на опубліковану вітрину.

---

### Задача 1. Вкладки сторінки сайту

Дошки: усі дошки сайту (рядок вкладок).

**Файли:**
- Змінити: Meta4 `apps/storefront-cms/lowcode/src/store.ts` (вкладки `storeHead`), `src/scripts/storeHead.txt` (`setTab`, перелік значень).
- Створити: `src/design.ts`, `src/submissions.ts` (тіла вкладок, поки з порожнім станом).
- Змінити: `README.md` цієї папки (таблиця маршрутів: сім вкладок).

**Інтерфейси:**
- Дає: `designTab: Node`, `submissionsTab: Node` (експорти нових файлів); `storeHead.tab` приймає сім значень з «Глобальних обмежень».

- [ ] Додати `design` і `submissions` у масив вкладок `Tabs` у `store.ts` у вказаному порядку; `storeHead.setTab` лишає `info` для невідомого значення.
- [ ] `submissionsTab` до фази 8 палітри показує `emptyState` з `shared.ts`: заголовок «No submissions yet», підказка «Forms on the site send their submissions here».
- [ ] Перебудувати й провалідувати `store.json`; `render` сторінки з `?tab=design`, `?tab=submissions` і `?tab=unknown` дає відповідно порожню Design, порожній стан Submissions і Basic information.
- [ ] Звірити рендер із дошками «Site: Design» і «Site: Submissions» за рядком вкладок.

### Задача 2. Магазин у вкладці Products

Дошки: «Site: products (Shop)», «Site: products, shop off and turning off».

**Файли:**
- Змінити: Meta4 `src/settings.ts` (прибрати картку Shop і `disableShopModal`), `src/products.ts` (картка Shop над списком, стан без магазину), `src/scripts/settingsShop.txt` перенести в `src/scripts/productsShop.txt` (ім'я скрипта `productsShop`).
- Змінити: PoC нічого (API лишається `PATCH /api/stores/:id { shopEnabled, catalogId? }`).

**Інтерфейси:**
- Споживає: `PATCH /api/stores/:id { shopEnabled: boolean, catalogId?: string }` (дизайн товарів сайту).
- Дає: скрипт `productsShop` з методами `turnOn(catalogId)`, `askTurnOff()`, `confirmTurnOff()`, `cancel()`.

- [ ] Вкладка Products видима завжди; `PRODUCTS_TAB` для списку товарів лишається `storeHead.tab === 'products' && storeHead.shop`, а картка Shop видима за `storeHead.tab === 'products'`.
- [ ] Магазин увімкнено: картка «Shop» з перемикачем On, бейджем Shop, підказкою про маршрути й рядком «N products · M linked to the platform, K own»; під нею наявний список.
- [ ] Вимкнення: перемикач Off відкриває підтвердження в самій картці з текстом дизайну («Turn the shop off? /products, /cart, /checkout and /order/... will return 404. Products, pages and order history are kept. Carts in visitors' browsers stop working.») і кнопками Cancel, Turn off.
- [ ] Магазин вимкнено: замість `noShop` картка з перемикачем Off, поясненням увімкнення і вибором «Starting catalog»; Save викликає `turnOn`.
- [ ] Перебудувати, провалідувати й відрендерити три стани (увімкнено, підтвердження, вимкнено) і звірити з дошками.

**Безпека:** вимкнення магазину деструктивне для покупців, тому лише з підтвердженням; `catalogId` сервер перевіряє на доступність робочій групі (тест: чужий каталог дає 403).
**Зручність:** наслідки вимкнення сказані до дії; стан «вимкнено» пояснює, що з'явиться після увімкнення.

### Задача 3. Вкладка Design (тема, лого, favicon)

Дошка: «Site: Design (logo and theme)».

Три кроки з різними залежностями; кожен закінчується робочим екраном.

**Крок A, без нових даних.** Перенести наявну картку «Theme colors» (`colorRow`, пресети, `preview`, стани, контраст) і скрипт `settingsTheme.txt` із `src/settings.ts` у `src/design.ts` (скрипт `designTheme`). Поведінка та API ті самі (`PATCH /api/stores/:id { theme, merge }`).
- [ ] Перенести; у Settings картки теми більше немає.
- [ ] Перебудувати, провалідувати, відрендерити `?tab=design`.

**Крок B, після фази 0 палітри (токени теми).** Екран редагує згруповану тему.

**Файли:** PoC `packages/block-schema/src/theme.ts` (`parseTheme`, `themeStyle`, `generateShades` з фази 0), `packages/data/src/types.ts` (`Store.theme`), `apps/storefront/src/app/api/stores/[storeId]/route.ts` (гілка `theme`), Meta4 `src/design.ts`, `src/scripts/designTheme.txt`.

**Інтерфейси:**
- Споживає з фази 0: `type SiteTheme = { colors: { groups: Record<string, { source: string; label?: string; lightness?: Partial<Record<Step, number>> }>; neutrals: { bg: string; surface: string; text: string } }; fonts: { heading: string; body: string } }`, `generateShades(source): Record<Step, string>`.
- Дає: `PATCH /api/stores/:id { theme: SiteTheme }` (повна заміна, `merge` зникає); відповідь 400 з `error` для невалідного hex чи шрифту поза безпечним списком.

- [ ] Тест (PoC, `theme.test.ts`): `parseTheme` приймає тему з групами `primary`, `secondary`, `accent` і власною `sale`; відхиляє `source` не hex, ключ групи з `_` чи пробілом, шрифт поза списком `system-ui, Inter, Georgia, Merriweather, Roboto, Open Sans`.
- [ ] Тест (маршрут): `PATCH { theme }` зберігає тему, наступний `GET` повертає її ж, `themeStyle` видає 11 змінних на групу і `--color-bg`, `--color-surface`, `--color-text`, `--font-heading`, `--font-body`.
- [ ] Реалізувати, переписати теми seed-сайтів у новий формат без міграції (рішення плану палітри).
- [ ] Екран: картки Colors (групи зі смугою 11 ступенів з підписами «Lighter» і «Darker», Change, Add group, Reset to template values), Neutrals (Page background, Cards and panels, Main text), Fonts (Body, Heading), Live preview; інформаційна картка про фіксовані радіуси й відступи. Без кодів ступенів і CSS-змінних у підписах.
- [ ] Тест (`theme.test.ts`): `contrastWarnings(theme)` повертає попередження, коли контраст `text` до `bg` чи білого тексту до `primary` 500 нижчий за 4.5:1; екран показує його біля кольору з пропозицією ступеня, що проходить.

**Безпека:** тема це дані: лише hex і шрифти зі списку, жодного CSS від тенанта (тест `parseTheme` вище).
**Зручність:** попередження про контраст замість нечитабельного сайту; Reset to template values як безпечний відкат.

**Крок C, після фази 2 палітри (медіа).** Картка «Icons and logo»: favicon (PNG, WebP, до 1 MB, 512×512), лого для світлої і темної теми (PNG чи WebP з прозорим тлом, до 2 MB) через `MediaPicker`; у даних `WebsiteTheme.logo_media_asset_fcp_id`, `favicon_media_asset_fcp_id` (у PoC `Store.theme.logo`, `Store.theme.favicon` як `{ mediaId }`).
- [ ] Тест: `PATCH { theme }` з `logo.mediaId` чужого сайту чи не `READY` відхиляється; вітрина пише `<link rel="icon">` з favicon опублікованої версії.
- [ ] Реалізувати й звірити з дошкою.

**Безпека (C):** лише файли з бібліотеки медіа сайту (без SVG), метадані прибрані при завантаженні (фаза 2 палітри).

### Задача 4. Розділи вкладки Settings

**Позначка фази 10 (2026-12-15):** у Meta4 (`storefront-cms`, зміни ще не закомічені) фаза 10 додала розділи General (назва й мова лише для читання з посиланнями, Contact e-mail, Phone, Time zone), Domains (лише для читання, «Coming later»), Analytics, Localization (Currency, перелік мов лише для читання, «Manage languages» веде у вкладку «Languages»), Maintenance and 404, Danger zone поряд із `branding`, `seo`, `shop`; типовий розділ став `general`. **Лишається цій задачі:** перенесення теми й магазину в інші вкладки, `?section=` в URL, кнопка «Insert page title», картка Social card, перенаправлення, роль власника для Danger zone (у PoC ролі немає, тест 403 для не-власника не можливий).

Дошки: «Settings: General», «Settings: SEO and redirects», «Settings: domains», «Settings: analytics», «Settings: localization, 404, technical», «Settings: danger zone and deletion».

**Файли:** Meta4 `src/settings.ts` (ліве меню розділів і тіла розділів), `src/scripts/settings.txt` (`section`, `setSection`).

**Інтерфейси:**
- Дає: `settings.section` з семи значень «Глобальних обмежень», `?section=` у URL; невідоме значення дає `general`.

- [ ] Ліве меню з сімома пунктами (Danger zone окремо внизу, червоним); вгорі розділу банер «Changes go to the draft and appear on the site after publishing».
- [ ] General: картка з полями Contact e-mail, Phone, Time zone (поля зберігаються після задачі 5; до того вони disabled з підказкою «Coming with site settings»). Назва, піддомен і хостинг лишаються в Basic information, у General їх немає.
- [ ] SEO and social: наявна картка SEO (title template, description) переноситься; шаблон заголовка показує мітку `{Page title}` і кнопку «Insert page title», редактор перетворює її на збережений формат і назад (тест скрипта: `%page_title%` ↔ `{Page title}`); картка Social card (Open Graph) з'являється після кроку C задачі 3 (картинка через `MediaPicker`); Redirects це рядок «Coming later» до таблиці `redirects`.
- [ ] Domains: поточний піддомен лише для читання і кнопка «Connect a domain» disabled з «Coming later» (власні домени це фаза 5 roadmap).
- [ ] Analytics, Localization, Maintenance and 404: до задачі 5 і фаз 9–10 палітри показують поля disabled з «Coming later»; у Maintenance and 404 рядок «404 page» лише пояснює, що це сторінка зі slug `404`, і веде у Pages (ADR 0011).
- [ ] Danger zone: «Delete site» з підтвердженням введенням назви сайту, той самий `DELETE /api/stores/:id`, що й у списку сайтів.
- [ ] Перебудувати, провалідувати, відрендерити кожен `?section=` і `?section=unknown`.

**Безпека:** Danger zone бачить і «Delete site» виконує лише власник сайту (рішення 2026-12-14), з підтвердженням назвою; тест: член робочої групи, що не власник, отримує 403 від `DELETE` і не бачить розділу.
**Зручність:** кожен розділ на одному місці; недоступне показане disabled з «Coming later», а не сховане; Delete site пояснює, що зникне.

### Задача 5. Дані налаштувань сайту

**Позначка фази 10 (2026-12-15):** закрита фазою [10](2026-12-15-phase-10-site-settings.md) з відхиленнями: `timeZone` і `currency` вибираються зі закритих списків коду (`TIME_ZONES`, `CURRENCIES`), а не з `Intl.supportedValuesOf`; режим обслуговування працює в `proxy.ts` (503, `Retry-After`, `no-store`) і для форм та замовлень; скрипти аналітики вантажаться лише після згоди (банер і `msf_consent` у 10.4, шаблони в 10.5), тож пункт «лише збереження й валідація» застарів; тест `settings.test.ts` тепер перевіряє невідомий ключ `tracking`. Контакти показує `Text` із джерелом `site.email`/`site.phone`. Лишається: `mailto:`/`tel:`, роль власника.

Залежить від: нічого; екрани задачі 4 вмикаються по мірі готовності.

**Файли:** PoC `packages/data/src/types.ts` (`SiteSettings`), `packages/data/src/settings-rules.ts` (`parseSettingsPatch`, `settingsOrDefault`), `packages/data/src/settings.test.ts`, `apps/storefront` (футер за замовчуванням, режим обслуговування).

**Інтерфейси:**
- Дає:
  ```ts
  interface SiteSettings {
    seo: { titleTemplate: string; description: string };
    currency?: string;
    contact?: { email?: string; phone?: string };
    timeZone?: string;
    analytics?: { ga4Id?: string; gtmId?: string; metaPixelId?: string; searchConsole?: string };
    maintenance?: { enabled: boolean; text?: string };
  }
  ```
  `SettingsPatch` приймає ті самі розділи частково.

- [ ] Тести в `settings.test.ts`: `contact.email` без `@` відхиляється; `timeZone` поза `Intl.supportedValuesOf('timeZone')` відхиляється; `gtmId` `GTM-5KM2P8Q` приймається, `GTM-5k` відхиляється з повідомленням «Expected GTM- followed by 6–8 uppercase letters or digits»; `ga4Id` за шаблоном `^G-[A-Z0-9]{6,12}$`; `metaPixelId` лише 15–16 цифр, порожній рядок вимикає піксель; `maintenance.text` довший за 300 символів відхиляється; невідомий ключ верхнього рівня відхиляється, як зараз.
- [ ] Тест вітрини: при `maintenance.enabled` в опублікованій версії публічна сторінка відповідає 503 з `Retry-After` і текстом обслуговування; `/_preview` того ж сайту рендерить чернетку як звичайно.
- [ ] Тест: `analytics.searchConsole` приймає весь мета-тег `<meta name="google-site-verification" content="abc_123">` чи лише код і зберігає `abc_123`; значення з символами поза `[A-Za-z0-9_-]` відхиляється. Вітрина рендерить лише збережений код у власний мета-тег.
- [ ] Реалізувати; налаштування копіюються в кожну версію публікації, як нині.
- [ ] Скрипти аналітики на вітрині не рендеряться, доки немає рішення про згоду на cookies (фаза 10 палітри, пункт 4); у цій задачі лише збереження й валідація ID.
- [ ] Увімкнути відповідні поля в розділах General, Analytics, Maintenance and 404 (задача 4).

**Безпека:** ID третіх сторін лише за точними шаблонами, жодного довільного коду; скрипти лише після згоди відвідувача.
**Зручність:** помилки ID кажуть, як виглядає правильне значення і де його взяти.

### Задача 6. Вкладка Submissions

Дошки: «Site: Submissions», «Site: Submissions, form settings». Залежить від фази 8 палітри (таблиця `form_submissions`, маршрут прийому форм).

**Файли:** PoC `apps/storefront/src/app/api/stores/[storeId]/form-submissions/route.ts`, `…/form-submissions/[submissionId]/route.ts`, `…/form-submissions.csv/route.ts`, `packages/data/src/form-submissions.ts` (+ тест); Meta4 `src/submissions.ts`, `src/scripts/submissions.txt`.

**Інтерфейси:**
- Дає: `GET /api/stores/:id/form-submissions?form=&status=&page=` → `{ items: FormSubmissionSummary[], total }`; `PATCH /api/stores/:id/form-submissions/:submissionId { status: 'READ' | 'ARCHIVED' | 'SPAM' | 'NEW' }`; `GET /api/stores/:id/form-submissions.csv?form=&status=`.

- [ ] Тести (дані): фільтр за статусом і формою; відкриття через `GET …/:submissionId` міняє `NEW` на `READ`; CSV екранує значення, що починаються з `=`, `+`, `-`, `@`; заявки іншого сайту не повертаються.
- [ ] Реалізувати маршрути й екран: перемикач «Submissions | Form settings», список (дата, форма, контакт, сторінка, статус) з фільтрами All forms, All, New, Read, Archive, Spam і «Export CSV», панель заявки з полями, джерелом (referrer, utm, браузер) і зміною статусу.
- [ ] Form settings: банер «First stage…» з дошки і поля сповіщень (адреси, вебхук) з позначкою Later, disabled.
- [ ] Тести (маршрути): кожен маршрут з чужим `storeId` чи `submissionId` іншого сайту дає 404; `DELETE …/:submissionId` і CSV лише для власника сайту (інший член робочої групи отримує 403), видалення з підтвердженням на екрані; логи маршрутів не містять значень полів заявки.

**Безпека:** заявки це персональні дані (S4, S5 у [плані палітри](2026-12-14-blocks-palette-v2.md)): видно лише робочій групі сайту, видаляє й експортує лише власник; заявки зберігаються безстроково, доки їх не видалять.
**Зручність:** порожній стан каже наступний крок «Add a Form block from Form Inputs in the editor»; видалення пояснює, що заявку не повернути.

### Задача 7. Звірка і документація

- [ ] Пройти всі дошки артефакту, що стосуються сторінки сайту, і зафіксувати розбіжності з відрендереними сторінками (рендер `tool.mjs render`).
- [ ] Оновити таблицю маршрутів у Meta4 `lowcode/README.md`, рядок «Адмінка» в [roadmap.md](../../roadmap.md) і [catalog.md](../../catalog.md) (рядок «Адмінка»: перемикач магазину у вкладці Products).

## Порядок і залежності

| Задача | Залежить від | Можна паралельно з |
| --- | --- | --- |
| 1 | — | 5 |
| 2 | 1 | 3A, 4, 5 |
| 3A | 1 | 2, 4, 5 |
| 3B | 3A, фаза 0 палітри | 6 |
| 3C | 3B, фаза 2 палітри | — |
| 4 | 1 | 2, 3A, 5 |
| 5 | — | 1–4 |
| 6 | 1, фаза 8 палітри | 3B, 3C |
| 7 | усі | — |

## Відкриті питання

1. Перехід між вкладками з незбереженими змінями: підтвердження чи збереження стану картки (зараз Settings тримає стан у скрипті `settings`, після розділення стан у трьох скриптах).
2. Чи лишається «Generate (coming soon)» у шапці сайту: у реальній шапці його немає, з артефакту прибрано.
3. «Discard draft changes» для всієї чернетки сайту: дія в шапці сайту з підтвердженням і переліком змін (U6 плану палітри); окрема задача чи наступний план.
