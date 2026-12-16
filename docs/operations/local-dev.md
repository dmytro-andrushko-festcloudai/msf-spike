# Multi-storefront: локальний запуск і тести

Статус на 2026-12-11, гілка `shop-poc`. Як влаштовано те, що тут запускається: [architecture.md](../architecture.md); low-code сторінки Meta4: [architecture.md §7](../architecture.md#7-адмінка-low-code-сторінки-meta4).

## Запуск

Потрібні Node 24 і npm 11.

```bash
cd poc && npm install
cd apps/storefront
META4_ORIGIN=https://ui.internal-dev.festcloud.ai:4200,http://localhost:4209 npm run dev
# сайти: http://store-a.localhost:3100, http://store-b1.localhost:3100, http://site-b4.localhost:3100
```

Shell Meta4 з low-code сторінками: у `fest/meta4` після [встановлення сторінок](#low-code-сторінки-в-shell) `npm run dev` (піднімає shell і remotes разом зі `storefront-cms`; `MSF_SPIKE_DIR` ставиться сам, якщо цей репозиторій лежить поруч), далі маршрут `storefront` будь-якого застосунку, наприклад `https://ui.internal-dev.festcloud.ai:4200/uk/app/<application>/<uiApplication>/storefront?user=user-b`.

### Low-code сторінки в shell

Зібрані сторінки лежать у `fest/meta4/apps/storefront-cms/lowcode/pages`, shell читає їх з git-ignored теки:

```bash
cd fest/meta4
mkdir -p apps/shell/config/page-overrides/storefront
cp apps/storefront-cms/lowcode/pages/*.json apps/shell/config/page-overrides/storefront/
cp apps/storefront-cms/lowcode/overrides.json apps/shell/config/page-overrides/overrides.json   # якщо файл уже є, злити вручну
```

Після копіювання досить перезавантажити вкладку. Після змін у `apps/storefront-cms/remote.descriptor.ts` (входи блоків) `npm run dev` треба перезапустити. Як сторінки збираються: `apps/storefront-cms/lowcode/README.md` там же.

Агент через Claude Code CLI (підписка, без API-ключа): один раз `claude --help` (звірити прапорці з [agent.md §3](../agent.md#3-як-підключити-без-купівлі-токенів)) і `claude login`, потім замість команди вище:

```bash
USE_CLAUDE_CLI=1 META4_ORIGIN=https://ui.internal-dev.festcloud.ai:4200,http://localhost:4209 npm run dev
# інший шлях до бінарника: CLAUDE_CLI_BIN=/шлях/до/claude
```

## Порти

| Порт | Що |
| --- | --- |
| 3100 | storefront: `npm run dev` / `npm start`, e2e |
| 3101, 3102 | e2e harness (`e2e/harness/server.mjs`): a page on an allowed and on a foreign origin that frames a `/_preview` link |
| 3103 | e2e: другий `next start` з `POC_BENCH=1` |
| 3104 | `scripts/measure.mjs` (виміри H4) |
| 3210 | `poc/apps/mock-oms`: mock of the OMS Hasura (`npm run start -w mock-oms`); the site-creation dialogs read workgroups and product collections from it |
| 4209 | remote `storefront-cms` (`nx serve`, хост `ui.internal-dev.festcloud.ai`) |
| 4200 | shell Meta4 (https, `ui.internal-dev.festcloud.ai`) |

## Змінні середовища

| Змінна | Що робить |
| --- | --- |
| `DATA_STATE_PATH` | Файл стану (поруч `<шлях>.jobs.json`). Без неї під `next dev` це `poc/.data/state.json`, інакше стан у памʼяті процесу |
| `MEDIA_DIR` | Тека бібліотеки медіа (файли й `assets.json`). Без неї під `next dev` це `poc/.data/media`, інакше тека в tmp |
| `MEDIA_SIGNING_SECRET` | Секрет підпису квитків завантаження, від 16 символів. Обовʼязковий у production; поза ним є секрет розробки |
| `MEDIA_HOSTS` | Хости CDN медіа через кому (`cdn.example.com`); без них схема приймає лише відносні шляхи `/media/…` |
| `PUBLIC_STOREFRONT_PORT` | Port that the public address of a site (`canonical`, `hreflang`, sitemap, robots) gets. Set by `npm run dev`, `npm start` and `playwright.config.ts`; leave it unset in production. Never read from the `Host` header |
| `POC_JWT_SECRET` | Секрет HS256. Обовʼязковий у production; поза ним без нього вбудований секрет розробки |
| `META4_ORIGIN` | Точні origin через кому: `frame-ancestors` для `/_preview` і `/_blocks` та CORS для API. За замовчуванням `http://localhost:4209`; для low-code сторінок потрібен origin shell |
| `OMS_GRAPHQL_URL` | Where the server reads workgroups, product collections and their products for the "New site" and "Enable online shop" dialogs. Default `http://127.0.0.1:3210/v1/graphql` (the mock-oms); anything else must be `https`. No credentials are sent, so it is the mock only until the real OMS call carries the user's token |
| `PLATFORM_PRODUCTS_TTL_SECONDS` | How long a shop bound to a platform collection trusts its last read of the platform before reading again. Default 30; `0` reads on every request. A price changed on the platform reaches the shop within this time (plus the CDN copy) |
| `POC_ALLOW_FAIL_AT=1` | Дозволяє `failAt` у задачах під `next start` |
| `POC_BENCH=1` | Вмикає `/bench/base-ui` і `/bench/mui` (інакше 404) |
| `USE_CLAUDE_CLI=1` | Агент іде через локальний Claude Code CLI (`claude -p`, підписка після `claude login`, без API-ключа); має пріоритет над `ANTHROPIC_API_KEY`. Деталі в [agent.md §3](../agent.md#3-як-підключити-без-купівлі-токенів) |
| `CLAUDE_CLI_BIN` | Шлях до бінарника CLI для `USE_CLAUDE_CLI=1`, за замовчуванням `claude` з PATH; якщо бінарника немає або він не запускається, агент відповідає 503 |
| `AGENT_TIMEOUT_MS` | Бюджет часу на одну генерацію агентом (усі спроби разом), мс; за замовчуванням 150000 |
| `ANTHROPIC_API_KEY` | Без `USE_CLAUDE_CLI` з ним агент іде в `claudeAgentModel` (SDK не встановлено, шлях не перевірявся); без обох мок-модель |
| `STOREFRONT_URL` | Адреса сервера для `npm run capture-previews` (за замовчуванням `http://localhost:3100`) |

## Стан і seed

- `npm run dev:reset` (в `apps/storefront`) видаляє `poc/.data/state.json` і файл задач (тека `poc/.data` git-ignored). Запускайте його після змін типів блоків: у старому файлі стану лишаються видалені блоки, і редактор показує «No configuration for …», а вітрина порожню сторінку.
- Seed: `store-a` (tenant-a, 3 версії); у tenant-b `store-b1` (переведений на `dedicated`, чернетка змінена після публікації), `store-b2` (відкочений на версію 1), `store-b3` (створення впало на `assign_subdomain`, без піддомену й версій), `site-b4` (статичний сайт, без магазину); шаблони `tpl-fashion`, `tpl-grocery` (динамічні), `tpl-business`, `tpl-landing`, `tpl-empty` (статичні); mock-каталоги `col-drinks`, `col-souvenirs`, `col-bakery`, `col-merch`, `col-grocery` по 5 товарів (у `store-a` імпортовано `col-merch`, у магазинів tenant-b `col-grocery`).
- Запущений `next dev` тримає шар даних у памʼяті процесу: після змін у `packages/data` його треба перезапустити.
- Production-режим: `npm run build`, потім `DATA_STATE_PATH=… POC_JWT_SECRET=… npm start`; `/api/dev-token` і `?user=` там вимкнені.

## Превʼю-картинки блоків і виміри H4

Превʼю-картинки секцій (блоки мають іконки в `public/block-icons`, їх не знімають): білд, `next start -p 3100` з тими самими `POC_JWT_SECRET` і `DATA_STATE_PATH`, потім `npm run capture-previews` (потрібна мережа для picsum.photos). Виміри H4 ([гіпотеза H4](../roadmap.md#4-гіпотези-poc)): білд, потім `node scripts/measure.mjs` (запускає сервер на 3104, перезаписує [docs/poc/measurements.json](../poc/measurements.json)).

## Тести

```bash
cd poc
npm test             # Vitest по всіх пакетах
npm run typecheck
cd apps/storefront
npx playwright install chromium   # один раз
npm run e2e          # playwright test; порт 3100 має бути вільний
```

`npm run e2e` сам робить `next build` і піднімає сервери на 3100–3103 з тимчасовим `DATA_STATE_PATH`, `POC_JWT_SECRET=test-secret` і `POC_ALLOW_FAIL_AT=1`. Порти мають бути вільні: якщо на 3100 працює `next dev`, запускати на копії застосунку зі зсунутими портами.

| Spec (`apps/storefront/e2e`) | Що доводить |
| --- | --- |
| `multitenancy` | Один білд віддає різні магазини за `Host`; невідомий хост, невідома сторінка й прямий `/sites/...` дають 404; sitemap лише свого магазину; контент без JS |
| `preview` | `/_preview` показує чернетку; 403 без токена, з токеном іншого магазину і простроченим; після публікації HTML превʼю дорівнює публічному; `frame-ancestors` |
| `blocks` | Каталог блоків, PNG-превʼю, `/_blocks` лише з blocks-токеном платформи |
| `cache` | Публікація одного магазину не змінює HTML іншого; відкат повертає попередній контент |
| `cors` | CORS лише для дозволеного origin, preflight включно |
| `provision` | Новий магазин працює без перебілда; збій → повтор → відкат; 403/409/404; видалення; переведення `dedicated` → `shared` і відкат у історії |
| `agent` | Агент пише лише чернетку; чужий тенант 403 |
| `shop` | Магазин: системні сторінки, кошик і замовлення |
| `bench` | Сторінки бенчмарку Base UI і MUI працюють однаково; без `POC_BENCH` 404 |

The editor is tested in `packages/editor/e2e` against its own Vite harness (`packages/editor/e2e/harness/README.md`, port 3114): native shell, canvas isolation, zoom and site-against-canvas geometry.
