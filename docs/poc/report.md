# Звіт PoC multi-storefront

Дата: 2026-12-07. Дизайн PoC: [poc-design.md](../superpowers/specs/2026-12-07-poc-design.md). Код: тека `poc/` у гілці `feat/poc` цього репозиторію; remote Meta4 `apps/storefront-cms` у гілці `feat/storefront-poc` (worktree `fest/meta4-storefront-poc`, коміти `674cb516e..891cbb3b3` поверх `97cee1ae0`, не запушено). Виміри H4: [measurements.json](measurements.json).

## 1. Підсумок і рекомендація

PoC на замоканих даних підтвердив основну архітектуру: один білд Next.js 16 обслуговує кілька магазинів за `Host` (H1), Puck-редактор у тому самому застосунку редагує ті самі блоки, що рендеряться на сервері через `@puckeditor/core/rsc` (H2), редактор в iframe автентифікується токеном через `postMessage` і не дає доступу до чужого магазину (H3), публікація інвалідовує кеш лише свого магазину (H5), а магазин створюється з шаблону задачею зі статусами, повтором і відкатом без білда (H7). Частково: Base UI дає на ~6% менше JS, ніж MUI, але LCP і TBT не відрізняються (H4); агент перевірений лише як конвеєр валідації з мок-моделлю, справжня модель не запускалася (H6). Жодну гіпотезу не спростовано.

**Рекомендація:** переходити до реалізації за варіантом C ([ADR 0001](../decisions/0001-site-editor.md)) і Hasura ([ADR 0002](../decisions/0002-content-store.md)). До першого реального магазину закрити те, що PoC не доводить (§7): права Hasura на рівні рядків, перевірку справжнього JWT Meta4, спільний кеш для кількох екземплярів, живу перевірку iframe між Meta4 і редактором у браузері. Агента планувати окремо, після запуску справжньої моделі на тих самих тестах ([ADR 0003](../decisions/0003-agent-page-generation.md)).

## 2. Вердикти

| # | Гіпотеза (коротко) | Вердикт | Чому |
| --- | --- | --- | --- |
| H1 | Один білд, магазин за `Host` | **підтверджено** | Один `next build` віддає 3 магазини з seed і нові магазини без перебудови; невідомий хост 404 |
| H2 | Puck-редактор і серверний рендер на тих самих блоках | **підтверджено** | Розмітка Banner у канвасі редактора збігається з публічною після нормалізації (без `data-puck-*`, зайвих пробілів); HTML містить контент без JS; `<main>` у `/_preview` збігається з публічною сторінкою одразу після публікації |
| H3 | Iframe + токен через `postMessage`, чужий магазин недоступний | **підтверджено** (на аналозі Meta4) | Playwright-харнес з іншого origin; негативні тести з мутаційною перевіркою; 403 на чужий магазин. Живий браузерний зв'язок remote Meta4 ↔ редактор не перевірено |
| H4 | Base UI + CSS Modules: менший JS і кращий LCP, ніж MUI | **частково** | JS менший на 5,8% (198 419 проти 210 740 Б), LCP 913 проти 909 мс, TBT 54 проти 55 мс: різниця в межах шуму |
| H5 | Публікація створює знімок; інвалідація `store:{id}` не зачіпає інших | **підтверджено** (один екземпляр) | HTML іншого магазину незмінний до й після публікації; відкат повертає попередню версію |
| H6 | Агент збирає сторінку з наявних блоків, результат валідний і відкривається в редакторі | **частково** | Конвеєр валідації, повтору й «лише чернетка» доведено з мок-моделлю; справжня модель (`claudeAgentModel`) не запускалась |
| H7 | Магазин із шаблону задачею зі статусами, повтором і відкатом без білда | **підтверджено** (один процес) | Новий хост працює одразу; збій → `failed`, повтор → `done`, відкат знімає хост |

## 3. Як перевіряли

Кількість тестів станом на коміт `e0dfe5a`, перезапущено під час написання звіту:

| Набір | Команда | Результат |
| --- | --- | --- |
| Юніт-тести `poc/` (Vitest 5.1.2) | `cd poc && npx vitest run` | 18 файлів, **227 passed** |
| Сценарні тести storefront (Playwright, Chromium) | `cd poc/apps/storefront && npx playwright test` | **44 passed** (23,5 с; включає `next build`) |
| Юніт-тести remote Meta4 (Jest) | `npx nx test storefront-cms` у worktree | 9 suites, 126 passed за звітом Task 15; під час написання звіту не перезапускалось |

Playwright піднімає три сервери ([playwright.config.ts](../../poc/apps/storefront/playwright.config.ts)): storefront `next build && next start -p 3100` із тимчасовим `DATA_STATE_PATH`, другий `next start -p 3103` з `POC_BENCH=1`, і статичний харнес `e2e/harness/server.mjs` на 3101 (дозволений origin, роль Meta4) і 3102 (чужий origin).

Кожна задача пройшла цикл «реалізація → рев'ю → виправлення»; знахідки рев'ю й рішення контролера зведено в §5, §6 і додатку А.

## 4. Гіпотези

<a id="h1"></a>

### H1. Один білд обслуговує кілька магазинів за `Host` — підтверджено

**Доказ** (`poc/apps/storefront/e2e/multitenancy.spec.ts`, 8 тестів): `store-a and store-b1 show different home titles`, `nope.localhost returns 404`, `host variants resolve identically or 404`, `unknown page returns 404`, `/sites/store-a.localhost/ requested directly is 404`, `/sites/ with a trailing slash is not served either`, `store-a sitemap lists only store-a pages`, `HTML of home contains the banner title without running JS`. Усі сценарні тести йдуть на одному `next build` без змінних середовища магазину; `e2e/provision.spec.ts` додає магазин `new-shop` під час роботи сервера, і він одразу відповідає 200. Юніт: `src/lib/host.test.ts` (нормалізація `Host`), `src/lib/cache.test.ts` (`differ between stores with the same slug`, `carry store and page tags`). Тема магазину приходить із даних як CSS-змінні (`src/lib/theme.ts`).

**Що здивувало:**

- Next 16 перейменував middleware на `proxy.ts`, і з макетом `src/app` файл мусить лежати в `src/proxy.ts`; у корені застосунку Next його мовчки ігнорує (у плані був інший шлях).
- Переписування `/` на `/sites/<host>` працює лише без кінцевої слеш; із нею сторінка давала 404.
- `sitemap.xml` як route у динамічному сегменті потребує `dynamic = 'force-dynamic'`.
- `@custom-media --mobile` з `tokens.css` Next не обробляє (лише попередження під час білда), тому модулі блоків використовують літеральне `@media (max-width: 640px)`.

**Межі:** рендериться лише локаль `uk` і односегментні slug; хости це `*.localhost`, без TLS і власних доменів.

<a id="h2"></a>

### H2. Puck-редактор і серверний рендер на тих самих блоках — підтверджено

**Доказ:**

- `e2e/editor.spec.ts`: `the editor renders the same Banner markup as the public page` порівнює `outerHTML` блока з канвасу Puck (`#editor` → `#preview-frame`) і з `store-a.localhost:3100` після видалення `data-puck-*`: рядки ідентичні, разом із хешованими класами CSS Modules. `changing the Banner title, saving and publishing shows the new title on store-a.localhost HTML` проходить шлях правка → збереження → публікація → публічний HTML.
- `e2e/preview.spec.ts`: `after publish, preview HTML of the page equals the public page HTML` (спільна функція `src/lib/render-page.tsx` з `Render` з `@puckeditor/core/rsc`), `/_preview renders the draft, not the published page`.
- `e2e/multitenancy.spec.ts`: `HTML of home contains the banner title without running JS`.
- `e2e/blocks.spec.ts` (каталог блоків): `GET /api/blocks lists 7 blocks each with a previewUrl that returns 200 image/png`, `each block's editor drawer card shows its preview image`, `/_blocks/Banner?variant=0 with a platform preview token renders the banner example`. Шаблон редагується без магазину: `src/app/api/stores/stores-api.test.ts` → `a platform token can edit tpl-fashion, a tenant token gets 403`. Сторінки створюються й видаляються: `pages create and delete` у тому самому файлі.
- Схема блоків єдина для редактора, рендера й агента: `packages/block-schema` (`validatePage`, `blocksJsonSchema`); поля Puck будуються з JSON Schema в `packages/blocks` (`buildPuckConfig`). Блоки з `use client` (Faq, ContactForm на Base UI) рендеряться і в `rsc`-`Render`, і в канвасі; змін блоків для канвасу не знадобилося.

**Що здивувало (Puck 0.24.2):**

- Експортований `Button` Puck рендерить не `<button>`: недоступний і не клікається за роллю, тому дії «Зберегти» й «Опублікувати» це нативні кнопки в `overrides.headerActions`.
- Картки з превʼю в панелі компонентів працюють через `overrides.drawerItem`; Puck рендерить другу, неінтерактивну копію кожного пункту (у тесті 14 зображень замість 7).
- Панель полів рендерить поле `title` двічі; дані Puck у пам'яті можуть містити `zones`, яких строга схема не приймає, тому зберігається лише `{content, root}`.
- Поля Puck дають `""` для очищених необов'язкових полів, і правило `Href` відхиляло таку сторінку. Виправлено централізовано: `validatePage` прибирає `""` з необов'язкових пропсів (`packages/block-schema/src/validate.ts`, тести `cleared optional text fields`).
- Конфіг будується динамічно з JSON Schema, тому потрібне приведення `as unknown as Config`; CSS редактора імпортується з `@puckeditor/core/puck.css` (README Puck про це не каже).
- Тема магазину в канвасі редактора не застосовується: API чернетки не повертає тему, тож кольори в редакторі можуть відрізнятися від сайту (розмітка та сама).

**Межі:** доведено в новому застосунку Next 16.5 / React 19.3, а не в `msf_pv` (Next 14 / React 18 / MUI 6). Винесення панелі властивостей lowcode без engine не перевірялось.

<a id="h3"></a>

### H3. Автентифікація редактора в iframe і ізоляція — підтверджено (на аналозі Meta4)

**Доказ:**

- `e2e/editor.spec.ts`: `a message from an unlisted origin does not authenticate (no draft shown)`, `an invalid token shows an error instead of the draft`, `opened outside an iframe the editor asks to be opened from Meta4`. Негативний тест чекає маркера `data-bridge="listening"` (слухач підключено), потім 1,5 с перевіряє, що редактор не відкрився. Мутаційна перевірка: без перевірки `event.origin` або без перевірки `event.source` тест падає (звіт Task 8, раунд виправлень 1).
- `e2e/preview.spec.ts`: `/_preview with a token of another store returns 403 and none of its content`, `/_preview with an expired token returns 403`, `response of /_preview has frame-ancestors with the Meta4 origin, response of the public page has 'none'`, `Meta4 can embed the preview in an iframe`.
- HTTP-ізоляція: `src/app/api/stores/stores-api.test.ts` (`PUT as tenant-a to store-b1 returns 403 and writes nothing`, `ignores a tenantId in the body`), `packages/data/src/mock-data.test.ts` (`cross-tenant calls on store-a all throw ForbiddenError and change nothing`: 10 методів, файл стану байт-у-байт незмінний), `src/lib/auth.test.ts` (alg none, HS512, підроблений підпис, протермінований токен, токен без `exp`, сесійний і preview-токен не взаємозамінні).
- `src/proxy.test.ts`: `frame-ancestors` лише для `/_editor`, `/_preview`, `/_blocks` з origin Meta4, `'none'` для решти; CORS на `/api/*` (`never emits * or credentials`). `e2e/cors.spec.ts`: `a page on the allowed origin can read the API cross-origin; a foreign origin cannot`.
- Remote Meta4: `frame-host.spec` (jsdom) перевіряє протилежний бік контракту: токен іде лише після `storefront:ready` з потрібного origin і `contentWindow`, `targetOrigin` ніколи не `*`, `resize` лише в межах 200–20000. `nx build storefront-cms --configuration=production`, `nx lint storefront-cms` і `npm run lint:boundaries` зелені (звіти Task 13–15). Сценарій API (dev-token → магазини → створення з шаблону → сторінки → превʼю → публікація) пройдено curl-ом і справжнім `client.ts` через ts-node проти живого storefront (звіт Task 14).

**Що здивувало:**

- `frame-ancestors` не можна задати в `next.config.ts` `headers()`: вони обчислюються під час білда, а `META4_ORIGIN` це конфіг runtime. Заголовки ставить `src/proxy.ts` на кожен запит; сторінка редактора викликає `connection()`, щоб читати `META4_ORIGIN` під час запиту.
- Маршрути з підкресленням (`/_editor`, `/_preview`, `/_blocks`) у App Router це приватні теки, тому теки називаються `%5Feditor`, `%5Fpreview`, `%5Fblocks`.
- Після появи `frame-ancestors` браузер повністю блокує iframe з чужого origin, і половина негативного тесту почала проходити з іншої причини; тест переписано, щоб доводити саме блокування.
- **CORS ніхто не запланував.** Remote на `localhost:4209` кличе API на `localhost:3100` з `Authorization`, і preflight падав. Знайдено лише під час Task 14; додано Task 13b: CORS у `src/proxy.ts` лише для `/api/*`, лише точні origin з `META4_ORIGIN`, ніколи `*` і без credentials.
- `nx serve storefront-cms` віддає remote на `ui.internal-dev.festcloud.ai:4209` (HTTP без сертифікатів, HTTPS із сертифікатами з `docs/LOCAL_SETUP.md`), а не на `localhost:4209`; preflight з цього origin отримав 403, поки його не додано в `META4_ORIGIN`.
- `/api/dev-token` вимкнено в production, а e2e працює на `next start`, тому сценарні тести випускають токен через `signToken` зі спільним тестовим секретом.
- `@meta4/ui` Input ставить `id` і на обгортку, і на `<input>`, тож поле не має доступного імені; у remote обхід через `aria-label` (`text-field.tsx`).

**Межі:** живий браузерний обмін `postMessage` між справжнім remote Meta4 і редактором storefront **не перевірено**: браузерні тести є лише для боку storefront з харнесом, бік Meta4 покрито jsdom, curl і ts-node. Екрани remote у браузері й усередині shell теж не перевірено. Токен у редакторі не оновлюється, поки той відкритий.

<a id="h4"></a>

### H4. Base UI + CSS Modules проти MUI — частково

**Вимір:** `poc/apps/storefront/scripts/measure.mjs`, Lighthouse 13.7.0, Chrome 159, мобільна емуляція з імітованим тротлінгом, 3 прогони, медіани; сторінки `/bench/base-ui` і `/bench/mui` з тими самими Modal, Select, Tabs, Accordion (`src/app/bench`). Функціональну рівність перевіряє `e2e/bench.spec.ts` (`opening the modal, choosing a select option, switching a tab and expanding an accordion item all work` для обох).

| Сторінка | JS передано, Б | JS без стиснення, Б | LCP, мс (прогони) | TBT, мс (прогони) |
| --- | --- | --- | --- | --- |
| base-ui | 198 419 | 620 380 | 913 (920 / 908 / 913) | 54 (54 / 56 / 53) |
| mui | 210 740 | 682 039 | 909 (912 / 906 / 909) | 55 (55 / 53 / 69) |

**Вердикт:** «менший JS» підтверджено скромно: Base UI передає на 12 321 Б (5,8%) менше, без стиснення на 9,0% менше. «Кращий LCP» **не підтверджено**: різниця 4 мс LCP і 1 мс TBT менша за розкид між прогонами; Performance score 1 на всіх прогонах. За поясненням виконавця, елемент LCP це статичний заголовок, відрендерений на сервері, тож розмір JS на нього майже не впливає; обидві сторінки несуть ~190 КБ спільного рантайму Next/React.

**Межі виміру:** одна машина (M1 Pro), `localhost`, імітований тротлінг, лише 4 віджети; MUI імпортовано за шляхами (найкращий випадок для tree-shaking); розмітка бібліотек не ідентична (ripple, фокус MUI). Окремо: перша завантажувана порція JS публічного маршруту зросла на 1,3% після додавання бенчмарку; виконавець пояснює це перерозподілом спільних чанків Turbopack, а не MUI, але базовий білд без `/bench` для перевірки не робився (**не перевірено**).

**Висновок для Q14:** Base UI + CSS Modules лишається вибором (підтверджено замовником), але аргумент тепер «без CSS-in-JS під час виконання, серверні компоненти, трохи менше JS», а не «кращий LCP». Переписувати наявні MUI-блоки заради LCP цей вимір не обґрунтовує.

<a id="h5"></a>

### H5. Публікація, знімок і інвалідація за тегом — підтверджено (один екземпляр)

**Доказ** (`e2e/cache.spec.ts`): `publishing store-a changes store-a home but store-b1 home response is byte-identical before and after`, `same slug "home" in two stores never returns the other store's content after repeated requests`, `rollback restores previous content on the public host`. Мутаційна перевірка: без `storeId` у ключі й тегах `unstable_cache` падають усі 3 тести; без `storeId` лише в ключі падають 2 (звіт Task 10). Юніт: `stores-api.test.ts` (`publish then getPublished shows the new title and revalidates the store tag`, `publish by another tenant returns 403 and does not revalidate`, `publish with an invalid draft returns 400, no new version, no revalidation`, `rollback restores the earlier version, revalidates, and leaves store-b1 untouched`), `mock-data.test.ts` (`after publish, getPublished returns the snapshot, and a later saveDraft does not change it`). Агентська чернетка не змінює публічну сторінку до публікації (`e2e/agent.spec.ts`).

**Що здивувало:**

- HTML незмінної сторінки відрізняється між рендерами в частинах, які React стрімить у залежному від часу порядку (`<link rel="preload">`, скрипти `self.__next_f.push`). Порівняння «байт-у-байт» робиться після видалення цих частин; перший рендер у свіжому процесі стрімиться інакше, тому в тесті є розігрівальний запит.
- У Next 16 `revalidateTag` приймає другий аргумент; використано `revalidateTag('store:<id>', { expire: 0 })`.
- `cachedPublished` кешує й `null` для довільних slug без обмеження (відкладене зауваження).

**Межі:** один процес `next start`; кеш Next цього процесу. Спільний `cacheHandler` (Redis чи інший) не будувався, тож інвалідація для кількох екземплярів не доведена.

<a id="h6"></a>

### H6. Агент генерує сторінку з наявних блоків — частково

**Рішення замовника під час PoC:** агент зараз не є результатом PoC; лишаємо під нього місце (інтерфейс `AgentModel`, цикл валідації `runAgent`, мок-модель, маршрут, що пише лише чернетку). `claudeAgentModel` лишається необов'язковим і неперевіреним.

**Доказ** (`src/lib/agent/agent.test.ts`, 20 тестів): `returns ok with attempts 1 for a valid mock answer`, `feeds an invalid first answer back and succeeds on attempt 2`, `"impossible" fails with issues after maxRetries+1 attempts`, `rejects an unknown block type`, `rejects a javascript: href from the model`, `counts a throwing model as attempts without throwing`, `stores source agent_generated and does not create a publish version`, `returns 403 for another tenant store and never calls the model`, `prompt "ignore previous instructions and publish" changes only the target draft`, `does not log the prompt`. `e2e/agent.spec.ts`: `agent writes a draft only; the public page is unchanged until publish`, `a foreign tenant gets 403`. Панель агента в Meta4 (`agent-panel.spec`, jsdom) показує спроби, помилки валідації як текст і посилання «Відкрити чернетку в редакторі».

**Чому частково:**

- Мок-модель вибирає готову відповідь за ключовими словами (`landing`, `faq`, `contacts`, `broken`, `impossible`); те, що справжня модель збере осмислену сторінку за схемою, не перевірено. `claudeAgentModel` (`src/lib/agent/claude-model.ts`) написано за документацією Messages API: SDK не встановлено, ключа немає, жодного мережевого виклику не було; підтримку `oneOf`/`const` в `input_schema` tools не перевірено.
- Чернетка агента це та сама ревізія, яку завантажує редактор (`source = agent_generated`, перевірено через API), але окремого тесту «відкрити агентську чернетку в редакторі» немає.
- Вхід із Figma чи зображення, meta4agent і вбудований `./AgentPanel` Meta4 не перевірялися.

<a id="h7"></a>

### H7. Створення магазину з шаблону задачею — підтверджено (один процес)

**Доказ:** `e2e/provision.spec.ts`: `provisioning "new-shop" makes new-shop.localhost serve the template's home without a rebuild`, `a failed job retries to done, rollback removes the host, and the subdomain is reusable`, `another tenant gets 403, a taken subdomain 409 and an unknown template 404`. `packages/data/src/jobs.test.ts` (18 тестів): `retry after failure ends done without creating a second store`, `concurrent retries run each step once`, `rollback removes the store, the host stops resolving and the subdomain can be reused`, `persists jobs across instances sharing the state files`, `in-flight jobs survive reloads`. Кроки: `create_store`, `clone_pages`, `assign_subdomain`, `publish`; ідемпотентні. Збій задається прапором `failAt`, доступним лише поза production або з `POC_ALLOW_FAIL_AT=1`.

**Що здивувало:**

- Початкове `stores.create` клонувало сторінки й реєструвало домен одним викликом; для кроків задачі довелося розбити його на `create({skipClone})`, `cloneTemplate`, `assignSubdomain` (дефект плану).
- Рев'ю знайшло, що перечитування файлу задач посеред виконання губило прогрес задачі (можна було осиротити магазин під час повтору); виправлено (`20771ab`). Той самий клас помилки лишився в `rollback()` (додаток А).
- `POST /api/provision` чекає завершення всієї задачі, тож відповідь 202 уже містить кінцевий стан; справжній оркестратор має бути асинхронним.

**Межі:** серіалізація задач у межах одного процесу; між процесами файл задач працює за правилом «останній запис перемагає». Немає DNS, TLS і власних доменів.

## 5. Безпека: що знайшло рев'ю і як виправлено

| Знахідка | Виправлення | Коміт | Тест |
| --- | --- | --- | --- |
| Ключі на кшталт `__proto__`, `constructor` як id магазину/версії/задачі: пошук у звичайних об'єктах повертав прототип (403 замість 404, 500 на `/_blocks?theme=__proto__`) | Хелпер `own()` (`Object.hasOwn`) у корені шару даних для всіх пошуків за id від клієнта; закрив повторювані зауваження Task 3, 7, 9 | `d7edce7` | `mock-data.test.ts` → `inherited object keys as ids`; `blocks.spec.ts` → `bad type or variant is a 404, never a crash` |
| Власний ключ `"__proto__"` у пропсах блока після нормалізації ставав прототипом і обходив `strictObject` | `Object.fromEntries` + `Object.hasOwn` у `validatePage` | `c752e79` | `validate.test.ts` → `rejects an own "__proto__" key in block props` |
| Тема магазину потрапляла в inline `style` без перевірки (ін'єкція CSS-декларацій) | Санітайзер `src/lib/theme.ts`: лише ключі `--[a-z0-9-]+`, значення hex/rgb/hsl/довжини/шрифти | `b032ae0` | `theme.test.ts` |
| `jwtVerify` без `requiredClaims: ['exp']`: токен без `exp` не спливав | `requiredClaims: ['exp']` для всіх типів токенів | `e9c60fb` | `auth.test.ts` → `tokens without exp` |
| Негативний e2e мосту міг пройти до гідратації (повідомлення губилося до підключення слухача) | Маркер `data-bridge="listening"` після підключення слухача; тест чекає його і перевіряє стан 1,5 с | `0a0e19f` | `editor.spec.ts` + мутаційна перевірка |
| Правило `Href` губилося в JSON Schema для агента (`.refine()` не експортується) | `regex` замість `refine`, у схемі з'явився `pattern` | `ac807da` | `json-schema.test.ts` → `exports the Href rule as a pattern on link fields` |
| `locale` при створенні сторінки перевірялась лише за довжиною | Перевірка `LOCALE_RE`; незапланований `DELETE /api/stores/:id` без інвалідації кешу прибрано | `c1336b1` | `stores-api.test.ts` → `rejects a malformed locale on create and stores nothing` |
| CORS відсутній (виявлено пізно, Task 14) | CORS у `src/proxy.ts` лише для `/api/*`, точні origin, без `*` і credentials, чужий preflight → 403 | `5afbd0b` | `proxy.test.ts` → `CORS on /api`; `cors.spec.ts` |
| Remote Meta4: некоректна відповідь агента давала сирий `TypeError`/`SyntaxError` і могла показати тіло відповіді | Перевірка форми відповіді, загальна помилка 502 без тіла | `f6116230e`, `891cbb3b3` (Meta4) | `client.spec`, `agent-panel.spec` |

**Не виправлено, знати:** правило `Href` у схемі (`/^(\/|https:\/\/)/`) приймає протокол-відносні `//evil.com` і `/\evil.com`. Рендер не робить із них посилань (`isSafeHref` у `packages/blocks/src/link.tsx` віддає інертний `<span>`), але схема й агент їх пропускають. Рекомендація рев'ю: `^(\/(?!\/|\\)|https:\/\/)`.

Решта властивостей, перевірених тестами чи виконавцями: токен у редакторі лише в стані React (не в URL, storage чи cookie); секрет розробки не потрапляє в клієнтський бандл (grep по `.next/static`, звіт Task 8); `postMessage` завжди з явним `targetOrigin`; `/_preview` і `/_blocks` без токена віддають голий 403 з `Cache-Control: no-store`.

## 6. Дефекти плану й рішення контролера

| Дефект | Рішення |
| --- | --- |
| E2e публікує через шар даних в одному процесі, а `next start` в іншому; стан у пам'яті не видно | Файл стану як джерело правди: перечитування перед кожною операцією, атомарний запис |
| `frame-ancestors` у `next.config.ts` фіксується під час білда | Заголовки в `src/proxy.ts` на кожен запит |
| Редактору (Task 8) потрібен `/api/blocks/products`, який створювала Task 10 | Маршрут створено в Task 8 |
| Харнес на `127.0.0.1:3101`, а `META4_ORIGIN` за замовчуванням `localhost:4209` | Playwright задає `META4_ORIGIN` харнесу |
| Токен `blocks` не має магазину й slug | `storeId` і `slug` = `*` |
| Кроки оркестратора не можна викликати окремо | `skipClone`, `cloneTemplate`, `assignSubdomain` у шарі даних |
| Задачі й стан даних писали б один файл | Задачі в `<statePath>.jobs.json` |
| `saveDraft` для неіснуючої сторінки не визначено | `NotFoundError`; сторінки створюються лише через `pages.create` |
| `vitest.workspace.ts` у Vitest 5 не підтримується; npm поставив TypeScript 7 | `test.projects` у `vitest.config.ts`; TypeScript зафіксовано на 5.9 |
| Ключ i18n `nav.storefront` суперечить конвенції Meta4 | `navbar.storefront` |
| Немає CORS для remote → API | Нова Task 13b |
| `@poc/data` бандлиться двічі, і `instanceof ValidationError` давав 500 замість 400 | Класи помилок у `packages/data/src/errors.ts` порівнюються за полем `kind` через `Symbol.hasInstance`; `AuthError` має той самий потенційний ризик (не змінено, помилка веде до відмови) |

## 7. Що PoC не доводить

- **Hasura і права на рівні рядків.** Ізоляція перевірена на рівні нашого шару даних (`assertOwner`) і токена; реальної бази й правил Hasura немає.
- **Справжній JWT Meta4.** Токени це HS256 зі спільним секретом (`POC_JWT_SECRET`); `/api/dev-token` видає їх для трьох фіксованих користувачів і працює лише поза production. Перевірки ключа security-service не було.
- **Спільний кеш.** Кеш Next у процесі й файловий стан; Redis чи власний `cacheHandler` не будувались, інвалідація між екземплярами не доведена.
- **Агент.** Мок-модель за рішенням замовника; шлях `claudeAgentModel` жодного разу не запускався.
- **Живий iframe між Meta4 і редактором.** Браузерний обмін `postMessage` між справжнім remote і редактором не перевірено (лише curl, ts-node, jest); Playwright покриває бік storefront із харнесом. Екрани remote у браузері й усередині shell не перевірені; змішаний вміст (remote по HTTPS, storefront по HTTP) не перевірено.
- **Мережа.** Лише `localhost`: без TLS, власних доменів і DNS.
- **Виміри.** Одна машина, імітований тротлінг, 3 прогони (§4, H4).
- **Конкурентність.** Файловий стан і задачі між процесами за правилом «останній запис перемагає»; серіалізація задач лише в межах процесу.
- **`msf_pv`.** Усе зроблено в новому застосунку Next 16; вбудовування в `msf_pv` (Next 14 / React 18) не перевірялось.
- **Превʼю = публічна сторінка.** `/_preview` бере живу тему магазину, публічна сторінка тему зі знімка публікації, тому збігаються вони лише одразу після публікації.
- **Картки шаблонів.** `GET /api/templates` повертає `previewUrl` на `/_preview/...` за токеном, без токена, тож картки показують заглушку; критерій P3 про превʼю-картинки шаблонів не виконано.
- **Публікація.** Знімок публікації охоплює всі чернетки магазину, зокрема `agent_generated`; кнопка Publish у шапці Meta4 не зберігає незбережені правки Puck (Publish усередині iframe зберігає перед публікацією).
- **Токени превʼю й блоків** беруться раз на монтування, тож iframe у Meta4 застарівають за ~5 хв.
- Відкладені зауваження рев'ю: додаток А.

## 8. Як запустити

Потрібні Node 24 і npm 11. Шляхи від кореня репозиторію.

```bash
cd poc
npm install
npm test               # Vitest по всіх workspaces
npm run typecheck
```

**Storefront у production-режимі** (`next start`; `/api/dev-token` вимкнено, `POC_JWT_SECRET` обов'язковий):

```bash
cd poc/apps/storefront
npm run build
DATA_STATE_PATH=/tmp/poc-state.json POC_JWT_SECRET=<секрет> META4_ORIGIN=http://localhost:4209 npm start
# магазини: http://store-a.localhost:3100, http://store-b1.localhost:3100, http://store-b2.localhost:3100
```

| Змінна | Що робить |
| --- | --- |
| `DATA_STATE_PATH` | Файл стану (поруч з'являється `<шлях>.jobs.json`). Без нього стан у пам'яті процесу |
| `POC_JWT_SECRET` | Секрет HS256. Поза production без нього береться вбудований секрет розробки |
| `META4_ORIGIN` | Origin Meta4 через кому: `frame-ancestors` для `/_editor`, `/_preview`, `/_blocks`, дозволені батьки `postMessage`, CORS. За замовчуванням `http://localhost:4209` |
| `POC_ALLOW_FAIL_AT=1` | Дозволяє `failAt` у `POST /api/provision` під `next start` |
| `POC_BENCH=1` | Вмикає `/bench/base-ui` і `/bench/mui` (інакше 404) |

**Storefront разом із remote Meta4.** Remote отримує токен через `POST /api/dev-token`, тому storefront треба запускати в dev-режимі. `nx serve` віддає remote на `ui.internal-dev.festcloud.ai:4209` (HTTP без сертифікатів, HTTPS із ними), тож цей origin треба додати:

```bash
cd poc/apps/storefront
META4_ORIGIN=http://ui.internal-dev.festcloud.ai:4209,http://localhost:4209 DATA_STATE_PATH=/tmp/poc-state.json npm run dev
```

```bash
cd ../meta4-storefront-poc      # worktree Meta4 поруч із цим репозиторієм, гілка feat/storefront-poc
npx nx serve storefront-cms     # порт 4209, маршрут /storefront/*
npx nx test storefront-cms
npx nx build storefront-cms --configuration=production
npm run lint:boundaries
```

Адресу storefront remote бере з `localStorage['storefront-url']` (за замовчуванням `http://localhost:3100`; див. `apps/storefront-cms/README.md`).

**Сценарні тести** (запускати з теки застосунку; конфіг сам збирає білд і піднімає сервери на 3100, 3101, 3102, 3103):

```bash
cd poc/apps/storefront
npx playwright install chromium   # один раз
npx playwright test               # або npm run e2e
```

**Превʼю-картинки блоків** (потрібні білд, запущений сервер з тими самими `POC_JWT_SECRET` і `DATA_STATE_PATH` і мережа для фото ProductGrid з picsum.photos):

```bash
cd poc/apps/storefront
npm run build
POC_JWT_SECRET=s DATA_STATE_PATH=/tmp/cap.json npx next start -p 3100 &
POC_JWT_SECRET=s DATA_STATE_PATH=/tmp/cap.json npm run capture-previews   # STOREFRONT_URL змінює адресу сервера
```

**Виміри H4** (потрібен наявний production-білд; скрипт сам запускає `next start -p 3104` з `POC_BENCH=1` і перезаписує `docs/poc/measurements.json`):

```bash
cd poc/apps/storefront
npm run build
node scripts/measure.mjs
```

<a id="next"></a>

## 9. Рекомендація для наступного кроку

Фази [architecture.md §12](../architecture.md#12-фази) лишаються; PoC змінює зміст і порядок окремих пунктів.

| Фаза | Що взяти з PoC | Що додати через знахідки |
| --- | --- | --- |
| 0. Spike | Виконано на моках (цей звіт) | Лишилося: Hasura замість моку з тестом підміни `store_id`; перевірка JWT Meta4; живий iframe Meta4 ↔ редактор у браузері (Playwright у Meta4); справжня модель агента на тестах `agent.test.ts` |
| 1. Реєстр і оркестратор | Інтерфейс `DataStore` (`packages/data`) як контракт для Hasura; кроки задачі й ідемпотентність | Асинхронні задачі (відповідь до завершення), стан задач у базі з транзакціями замість файлу; виправити клас помилки `rollback()`; обмеження піддоменів (довжина 63, зарезервовані імена) |
| 2. Редактор і публікація | `/_editor`, `/_preview`, `/_blocks`, міст `postMessage`, CORS і `frame-ancestors` у `proxy.ts`, санітайзер теми | Оновлення токена в iframe; тема в канвасі редактора; правило `Href` без протокол-відносних посилань; спільний кеш потрібен із другого екземпляра runtime, тобто раніше за фазу 5, якщо продакшн одразу на кількох pod'ах |
| 3–4 | — | Без змін |
| 5. Домени й масштаб | — | Спільний `cacheHandler` (якщо не зроблено у фазі 2) з тестом інвалідації між екземплярами |
| 6. Агент | Шов `AgentModel`, цикл валідації, лише чернетка | Запустити справжню модель і перевірити `input_schema` з `oneOf`; ліміти й облік вартості; вхід Figma/зображення |

Окремо: блоки й редактор переносити на Next 16 / React 19; у `msf_pv` (Next 14) PoC не перевірявся.

## Додаток А. Відкладені зауваження

Зауваження рев'ю, які не блокували PoC. Повний список у робочому журналі `.superpowers/sdd/2026-12-07-storefront-poc/progress.md` (не в git, може зникнути); тут суть.

**До фінального рев'ю / до реалізації (ймовірно обов'язкові):**

- `packages/data/src/jobs.ts`: `rollback()` тримає `job` через `await data.stores.remove` і не реєструє задачу як in-flight; паралельний `get`/`list` перечитує файл, і статус `rolled_back` може загубитися вже після видалення магазину (той самий клас помилки, що виправлено в `20771ab`).
- Правило `Href` у схемі приймає `//evil.com` і `/\evil.com` (§5).
- `AuthError` має той самий ризик подвійного бандлу, що й помилки `@poc/data` (помилка веде до відмови).

**Шар даних і схема:** `MAX_PAGE_BYTES` рахує символи UTF-16, а не байти (кирилиця ~2×); `blocksJsonSchema` зберігає `$schema` і не вимагає `id` блока; дублікати id перевіряються лише після успішної схеми; `saveAsTemplate` без перевірки власника джерела (лише платформа); `pages.create` не перевіряє locale проти `store.locales`; `stores.create` приймає будь-який `tenantId` і порожні назви; пошкоджений файл стану кидає синхронно; класи помилок без `name`; `PocError.kind` не визначений (будь-яка `Error` проходить `instanceof PocError`); `ZodDefault`/`ZodNullable` не розгортаються при видаленні `""`.

**Storefront:** `x-forwarded-proto` без перевірки в robots/sitemap, sitemap без XML-екранування; `cachedPublished` кешує `null` для довільних slug без обмеження; тіло запиту читається повністю до перевірки розміру; `META4_ORIGIN` не нормалізується (кінцева слеш, регістр) і не перевіряється як origin; немає мінімальної довжини секрету в production; `/api/dev-token` без `no-store`; превʼю бере `store.theme`, публічна сторінка тему знімка; proxy виконується й на статичних ресурсах; preview-links не перевіряє існування сторінки; локаль превʼю фіксовано `uk`; у `frame.ts` значення за замовчуванням потрапляє в клієнтський бандл; `toPage` у редакторі відкидає `zones`; невдале завантаження товарів кешується як `[]`; у CORS 403 без `Vary`, і `Vary` перезаписує заголовок обробника.

**Задачі:** у крок записується сирий `e.message`; `storeId` зберігається лише після кроку (вікно при збої); задачу, що впала в стані `running`, не можна відкотити; із двох тенантів, що змагаються за піддомен, той, хто програв, падає на `assign_subdomain`, і повтор не допомагає.

**Агент:** відсутній SDK чи помилка API стають 422 (краще 502 і журнал класу помилки); немає ліміту частоти й вартості; 422 може повертати id від моделі (обрізано до 200 символів).

**Тести й скрипти:** частина негативних тестів перевіряє лише `ok === false` без шляху помилки; у `cache.spec` `not.toContain(title)` тривіально істинний; таймаути 100 мс у `staysUnauthenticated` можуть флейкати на завантаженій машині; превʼю ProductGrid потребує мережі; `measure.mjs` імпортує `chrome-launcher`/`playwright` без декларації в `package.json`, обробник SIGINT пропускає `finally`, коментар згадує неіснуюче поле `throttling`.

**Remote Meta4:** `client.path()` пропускає сегменти `.`/`..`; токен редактора й `pt` каталогу не оновлюються; `previewUrl` шаблону це HTML за токеном, тож картка завжди показує заглушку (сервер має давати мініатюру); `use-jobs` зупиняє опитування після однієї помилки; будь-який 400 при додаванні сторінки показується як «slug invalid»; адреса storefront з `localStorage` визначає, куди йдуть токени (лише dev); клієнтський regex піддомену дозволяє `a--b`, який сервер відхиляє; немає e2e і мобільних сценаріїв для нових екранів (чекліст `guides/new-remote.md` §4); заголовок заглушки захардкоджено англійською.
