# PoC multi-storefront на замоканих даних: дизайн

Статус: **на затвердженні** (v2: Meta4-частина тепер справжній remote в окремій гілці). Дата: 2026-12-07. Базується на [architecture.md](../../architecture.md) і ADR 0001–0003. Позначка «моє рішення» означає, що замовник цього не вирішував, і це можна змінити.

## 1. Навіщо PoC

Швидко й дешево перевірити ризики архітектури до того, як будувати Hasura-схему, оркестратор і remotes Meta4. PoC не продукт: код може бути викинутий, значення мають висновки.

Що саме має підтвердитися чи спростуватися:

| # | Гіпотеза | Звідки |
| --- | --- | --- |
| H1 | Один білд Next.js обслуговує кілька магазинів за `Host`, без build-arg на магазин | architecture §4, §7 |
| H2 | Puck-редактор, вбудований у Next, редагує ті самі блоки, що й сайт; той самий JSON рендериться на сервері через `@puckeditor/core/rsc` | ADR 0001, варіант C |
| H3 | Редактор у iframe можна автентифікувати токеном з оболонки (аналог Meta4) через `postMessage`, і чужий магазин недоступний | ADR 0001, міст автентифікації |
| H4 | Блоки на Base UI + CSS Modules дають менший JS і кращий LCP, ніж MUI-версії тих самих блоків | ADR 0001, Q14 |
| H5 | Публікація створює знімок; зміна видна покупцям після інвалідації за тегом `store:{id}`, не торкаючись інших магазинів | architecture §7 |
| H6 | Агент може згенерувати сторінку лише з наявних блоків за єдиною схемою, і результат проходить валідацію та відкривається в редакторі | ADR 0003 |
| H7 | Створення магазину з шаблону як задача зі статусами, повтором і відкатом працює без білда й деплою | architecture §5 |

## 2. Межі

**У межах PoC**

- Next.js-застосунок runtime + редактор (`/_editor`).
- Спільні пакети: схема блоків, блоки.
- Справжній remote `storefront-cms` у Meta4, в окремій гілці `feat/storefront-poc` (git worktree `fest/meta4-storefront-poc`): список магазинів, створення з шаблону, iframe редактора, панель агента, задачі. Дані в ньому теж мокані.
- Mock-шар даних (JSON-файли) за інтерфейсом, який потім замінимо на Hasura.
- Mock-оркестратор (створення магазину з шаблону, задачі зі статусами).
- Агент: валідація й конвеєр повністю; джерело відповіді моє рішення, див. §7.

**Поза межами PoC** (і чого PoC не доводить)

- Реальна Hasura і права на рівні рядків. Ізоляція тенантів у PoC перевіряється **на рівні нашого шару даних і токена**, а не бази: це не заміна тесту Hasura.
- Інтеграція в справжній backend Meta4 (security-service, tenant-manager, Hasura): remote працює на мок-хості Meta4 (`createMockHost`) і, як необовʼязкове розширення, в shell на dev-конфігу. Реєстрація remote в `RemoteName`, `write-runtime-config.mjs`, Jenkins, e2e Meta4 у PoC мінімальна (лише dev), без прод-розгортання.
- Платежі, кошик, checkout, OMS, реальні DNS і TLS, CDN, спільний кеш (Redis), SMS, фіскалізація.
- Міграція зі Strapi, нові блоки від агента, імпорт з Figma (див. §7).

## 3. Структура репозиторію

Дві частини. (1) Нова тека `poc/` у цьому репозиторії; npm workspaces, TypeScript, Node 24 (моє рішення: у середовищі Node 24.20, npm 11.19).

```
poc/
  package.json                 npm workspaces
  packages/
    block-schema/              zod-схеми блоків + метадані; експорт JSON Schema для агента
    blocks/                    React-блоки (Base UI + CSS Modules), tokens.css
    data/                      інтерфейс репозиторіїв + mock-реалізація (JSON)
  apps/
    storefront/                Next.js: runtime, /_editor, API (draft, publish, agent, provision)
  mock-data/                   seed: тенанти, магазини, домени, шаблони, каталог, сторінки
```

(2) Гілка `feat/storefront-poc` від `origin/develop` репозиторію Meta4, у git worktree `/Users/dmytroandrushko/fest/meta4-storefront-poc` (так робоча тека `fest/meta4` з вашою незакоміченою правкою `config.dev.json` лишається недоторканою; гілка без upstream, у віддалений репозиторій не пушиться без вашої команди):

```
meta4-storefront-poc/
  apps/storefront-cms/         новий remote за guides/new-remote.md (еталон apps/settings)
  shared/contracts/            + 'storefront-cms' у RemoteName; типи StorefrontCmsProps
  apps/shell/config/config.dev.json, i18n/{en,uk}.json   dev-реєстрація
```

Стек (моє рішення, версії перевірено в npm 2026-12-07): Next 16.5, React 19.3, `@puckeditor/core` 0.24.2, `@base-ui/react` 1.9.0, zod 4.6, jose 6.3 (токени), Playwright для сценарних тестів, Vitest для юніт-тестів. Next 16 і React 19 узгоджені з Meta4 (React 19).

## 4. Архітектура PoC

```mermaid
flowchart LR
  subgraph shell["Meta4: remote storefront-cms (гілка feat/storefront-poc)"]
    login[ідентичність з host.session<br/>або мок-хоста]
    list[магазини тенанта]
    frame[iframe редактора]
    chat[панель агента]
  end
  subgraph sf["apps/storefront (один білд)"]
    mw[middleware<br/>Host → store]
    render["/_stores/[storeId]/…<br/>rsc Render зі знімка"]
    editor["/_editor/[storeId]/[pageId]<br/>Puck"]
    api[API: draft, publish,<br/>agent, provision]
  end
  subgraph pk["packages"]
    schema[block-schema]
    blocks[blocks]
    data[data: mock JSON]
  end
  login -->|dev-токен| frame
  frame -->|postMessage token| editor
  chat --> api
  list --> api
  mw --> render
  render & editor & api --> data
  render & editor --> blocks
  blocks --> schema
  api -->|validate| schema
  api -->|revalidateTag| render
```

### 4.1 Шар даних (`packages/data`)

Інтерфейс, який потім реалізується Hasura без зміни споживачів:

- `domains.resolve(host) → { storeId, tenantId } | null`
- `stores.get/list(tenantId)`, `stores.create(tenantId, templateId)`
- `pages.listRevisions(storeId, pageId)`, `pages.saveDraft(storeId, pageId, puckData, source)`, `pages.getPublished(storeId, slug, locale)`
- `publish.create(storeId) → versionId`, `publish.rollback(storeId, versionId)`
- `media.*`, `catalog.collections.get(collectionId)`, `catalog.products(collectionId)`
- `jobs.create/update/get`

Реалізація `MockData` читає seed із `mock-data/` і пише зміни у файл `.data/state.json` (виживає перезапуск, обнуляється командою reset). **Правило:** кожен метод приймає `storeId`/`tenantId` явним аргументом, ніколи не читає його зі змінної середовища; це і є перевірюваний аналог ізоляції.

Seed (моє рішення): 2 тенанти (A: 1 магазин, B: 2 магазини), 3 магазини зі своїми піддоменами `*.localhost`, 2 шаблони, 1 колекція каталогу на ~24 товари з зображеннями-плейсхолдерами, по 3–4 сторінки на магазин (головна, каталог, про нас, контакти).

### 4.2 Схема блоків (`packages/block-schema`)

Єдине джерело правди для редактора, рендеру й агента. Для кожного блока: `type`, `label`, zod-схема пропсів, значення за замовчуванням, 1–2 приклади, опис українською для агента. Експорти: типи TS, конфіг полів Puck, JSON Schema для tools агента, `validatePage(data)`.

Блоки PoC (7, перетинаються з наявними блоками `msf_pv`, щоб зберегти звʼязок із міграцією): `Header`, `Footer`, `Banner` (hero), `RichText`, `ProductGrid` (за колекцією), `Faq` (accordion на Base UI), `ContactForm`. Додатково для вимірів H4: `Modal`, `Tabs`, `Select` у двох версіях (Base UI+CSS Modules і MUI) лише як вимірювальні сторінки, не як блоки сайту.

### 4.3 Блоки (`packages/blocks`)

React-компоненти без `next/*` імпортів (приймають пропси, посилання й зображення через малий адаптер, щоб працювати і в Next, і в iframe-канвасі). Стилі CSS Modules; токени теми (`--color-*`, `--font-*`, `--radius-*`, відступи, брейкпоінти через `@custom-media`) в одному `tokens.css`; тема магазину перекриває токени на кореневому елементі. Інтерактивні частини (Faq, Tabs, Modal, Select) на Base UI. Пам'ятка: серверні компоненти за замовчуванням, `use client` лише там, де потрібна інтерактивність.

### 4.4 Storefront (`apps/storefront`)

- **Middleware:** `Host` → `domains.resolve` → переписує запит на `/_stores/[storeId]/…`; невідомий хост це 404. Дозволені лише власні маршрути; `/_stores` і `/_editor` напряму з браузера недоступні без відповідного контексту.
- **Рендер:** сторінка з опублікованого знімка, `Render` з `@puckeditor/core/rsc`, тема магазину як CSS-змінні, `generateMetadata` з SEO-полів, `sitemap.xml`/`robots.txt` на магазин. Сторінки генеруються за першим запитом (без `generateStaticParams`), `fetch`/дані з тегами `store:{id}` і `page:{id}`.
- **Публікація:** `POST /api/publish` створює `publish_version`, викликає `revalidateTag('store:{id}')`; відкат змінює вказівник на попередню версію.
- **Редактор:** `/_editor/[storeId]/[pageId]` це клієнтська сторінка Puck із конфігом із `block-schema`; зберігає чернетку через `POST /api/draft`; відкривається лише з дійсним токеном.
- **Автентифікація:** HS256 JWT (jose) із claim `tenantId`, `userId`, `stores[]`; обидва застосунки поділяють секрет через env (PoC). Кожен API-виклик перевіряє, що `storeId` належить токену.

### 4.5 Remote `storefront-cms` (Meta4, гілка `feat/storefront-poc`)

Справжній remote за guides/new-remote.md Meta4 (див. [meta4-reference.md §8](../../meta4-reference.md)): `apps/storefront-cms` (теги `type:app`, `scope:storefront-cms`), `remote.descriptor.ts` з маршрутом `/storefront/*` і пунктом NavBar, `@meta4/ui` для інтерфейсу, `@meta4/sdk` для хоста, власний клієнт даних. Екрани: список магазинів тенанта, «Створити з шаблону» (задача зі статусами), «Відкрити редактор» (iframe `/_editor/...` на storefront), панель чату агента (поки власна проста; вбудований `./AgentPanel` Meta4 у PoC не використовуємо, бо контекст редактора йому не передається), перегляд задач.

Дані: **мокані** на боці storefront (єдине джерело `packages/data`); remote ходить у REST-API storefront (`/api/stores`, `/api/provision`, `/api/agent/*`) і не має власного мока, щоб не було двох джерел правди. Ідентичність: береться з `host.session.get()` (у мок-хості Meta4 це тестовий користувач; через `createMockHost` можна задати користувачів A і B), обмінюється на dev-токен через `POST /api/dev-token` storefront (аналог майбутньої перевірки JWT Meta4). Токен передається в iframe через `postMessage` з перевіркою `origin`; storefront і Meta4 мають різні origin, щоб перевірити cross-origin.

Режими запуску: (а) основний, `npx nx serve storefront-cms` на мок-хості Meta4 (так працює кожен remote Meta4 без shell); (б) розширений, повний shell з dev-конфігом із `storefront-cms` на локальному порті (залежить від доступу до dev-backend Meta4).

### 4.6 Оркестратор (мок)

`POST /api/provision` створює задачу з кроками: «магазин», «клон сторінок і теми з шаблону», «піддомен», «публікація». Кожен крок має статус, час і журнал; кроки ідемпотентні; один крок має конфігурований збій (прапор у запиті), щоб показати повтор і відкат.

## 5. Агент

- Tools (моє рішення): `list_blocks()` (повертає JSON Schema), `create_page(data)`, `update_block(path, props)`; жоден tool не публікує й не читає інші магазини.
- Конвеєр: вихід агента → `validatePage` → при помилках назад агенту (до 2 ітерацій) → чернетка з `source = agent_generated`.
- Джерело відповіді: **за замовчуванням детермінований мок** (набір готових відповідей за ключовими словами) для стабільних тестів; **за наявності ключа Claude API** підключається справжня модель як другий режим. Вхід із Figma й зображень у PoC лише текстовий опис (причина в §2).

## 6. Фази й критерії

Кожна фаза завершується робочою демонстрацією й комітом.

| Фаза | Що будуємо | Критерій готовності (перевіряємо тестом) |
| --- | --- | --- |
| P0. Каркас | workspaces, `block-schema`, `data` з seed, перші 3 блоки, мінімальний Render | Юніт-тести схем і шару даних зелені; сторінка рендериться з seed |
| P1. Багатотенантність (H1) | middleware, 3 хости, тема на магазин, SEO | Playwright: два хости показують різний контент; невідомий хост 404; один `next build` без env магазину |
| P2. Редактор (H2) | `/_editor`, 7 блоків, збереження чернетки, публікація, знімки | Правка в редакторі → публікація → видно на сайті; один JSON рендериться в редакторі й на сервері; HTML містить контент без JS |
| P3. Remote Meta4 + автентифікація й ізоляція (H3) | `apps/storefront-cms` у гілці Meta4, dev-токен, `postMessage`, перевірки в API | Токен тенанта A не читає й не пише магазин B (HTTP-тести 403); iframe без токена не відкривається; `nx build storefront-cms --configuration=production` і `lint:boundaries` Meta4 зелені; remote працює на мок-хості |
| P4. Кеш і публікація (H5) | теги, інвалідація, відкат | Публікація магазину A не змінює відповідь магазину B; відкат повертає попередню версію |
| P5. Оркестратор (H7) | задачі, шаблони, збій і повтор | Новий магазин зʼявляється на новому хості без білда; збій кроку дає статус `failed`, повтор доводить до `done` |
| P6. Агент (H6) | tools, валідація, чернетка, чат | Мок-агент створює валідну сторінку; навмисно невалідна відповідь відхиляється й виправляється; чернетка відкривається в редакторі |
| P7. Виміри (H4) | сторінки Base UI vs MUI, Lighthouse | Звіт: розмір JS, LCP, TBT для двох версій; висновок для Q14 |

## 7. Рішення, які я прийняв (прошу перевірити)

1. Код у `poc/` цього репозиторію, не в `msf_pv` і не в Meta4: PoC не повинен залежати від чужих репозиторіїв чи їх версій.
2. Next 16 / React 19 (а не 14 / 18 як у `msf_pv`): обидва мають бути сумісні з Puck і Base UI; міграцію `msf_pv` оцінює окремо.
3. Справжній remote у гілці `feat/storefront-poc` від `origin/develop` Meta4 (worktree), на мок-хості Meta4: перевіряємо потік автентифікації, iframe та відповідність правилам Meta4. Зміни в Meta4 мінімальні й лише для dev; нічого не пушиться без вашої команди.
4. Агент у PoC на моку з опційним Claude API; без Figma й зображень.
5. Мок-дані зберігаються у файлі, не в SQLite/Postgres: достатньо для PoC, і шар даних ізольований інтерфейсом.
6. HS256-секрет у env для токенів; у справжній системі це JWT Meta4 з перевіркою ключа.

## 8. Ризики PoC

- **Puck + серверний рендер:** `rsc`-рендер вимагає, щоб блоки не мали клієнтських залежностей у серверній частині; блоки з `use client` потрібно відокремлювати. Якщо не вийде, H2 спростовано, і ADR 0001 повертається до варіанту B.
- **Meta4 у гілці:** `develop` Meta4 рухається щодня (вже новіший коміт, ніж у моїй довідці), тож гілку треба періодично оновлювати від `origin/develop`; віддалена гілка `origin/feat/cms-editor` не стосується нас (Select в UI, iframe-блок lowcode).
- **Монорепозиторій Meta4 важкий:** окремий worktree потребує власного `npm install` (великий `node_modules`) і сертифікатів та локального домену з `docs/LOCAL_SETUP.md` (я його не читав).
- **iframe і cookies:** сторонні cookies у iframe блокуються браузерами; тому токен передається через `postMessage`, не cookie.
- **Вимір H4 нечесний, якщо версії блоків різні за функціями:** обидві версії мають реалізовувати ту саму поведінку й дизайн.
- **Мок не доводить Hasura:** твердження про ізоляцію тенантів у PoC слабші, ніж у реальній системі.

## 9. Результат PoC

Звіт `docs/poc/report.md` з відповідями H1–H7 (підтверджено/спростовано/частково, з доказом), виміри H4, перелік знайдених проблем і рекомендація, що змінити в ADR 0001–0003 і architecture.md. Відповіді на відкриті питання Q3, Q4, Q14 оновлюються за результатом.

## 10. Самоперевірка дизайну

Перед затвердженням я перечитав документ очима виконавця, який не бачив цієї розмови, і закрив прогалини, які знайшов: версії, структуру пакетів, інтерфейс шару даних, склад seed, список блоків, критерії готовності кожної фази. Незакритим лишається вибір між SQLite і JSON для моку (прийнято JSON) і те, чи потрібен у PoC реальний виклик Claude API (опційно).
