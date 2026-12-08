# Meta4: довідка для цього проєкту

Витяг із репозиторію `fest/meta4` (читано 2026-12-05, коміт `1bec16c5b`). Це не заміна оригінальних документів: джерело правди лежить у `meta4/docs/`. Якщо розходиться, вірити Meta4 і виправити тут.

Читали: `README`, `CLAUDE.md`, `docs/{README,architecture,host-api,runtime-config,module-boundaries,ci}.md`, `guides/new-remote.md`, README shell, contracts, mf-config, README і структуру lowcode. Не читали: код shell/remotes, `LOCAL_SETUP.md`, інші guides (`e2e`, `responsive`, `naming`, `comments`), `meta4-new`, `meta4-skills`.

## 1. Що це

Мікрофронтенд-платформа на Nx і Module Federation. Тонкий **shell** (host) завантажує незалежно розгорнуті **remotes** під час роботи. Список remotes і їхні URL читаються з `config.json`, тому один білд працює у всіх середовищах. Дев-сервер: `https://meta4-dev.srv.festcloud.ai/`.

Стек (з `package.json`): React 19, TypeScript 5.9, MUI 7, Apollo Client 4, React Router 7, webpack 5 + `@module-federation/enhanced`, Nx 23, Puck 0.23, Jest, Playwright. Бекенд: Hasura GraphQL, security-service (JWT), tenant-manager, app-provisioner-infra, meta4agent, Firebase Messaging.

## 2. Проєкти

| Проєкт | Порт | Що |
| --- | --- | --- |
| shell | 4200 | Host: композиція, роутинг, NavBar, сесія, сповіщення, Host API |
| auth | 4201 | Вхід, реєстрація, публічні сторінки; обовʼязковий у кожній композиції |
| mesh | 4202 | Домашній екран з віджетами на `/` |
| kaoto | 4203 | Скрипти, запити, інтеграції, data mapper |
| camunda | 4205 | BPMN і DMN |
| lowcode | 4206 | Low-code редактор, renderer застосунків, page viewer |
| agent | 4207 | AI-асистент |
| settings | 4208 | Налаштування платформи й застосунків |
| `@meta4/ui` | | Дизайн-система (singleton у Module Federation) |
| `@meta4/contracts` | | Типи контракту shell → remote + `CONTRACT_VERSION` |
| `@meta4/sdk` | | `HostProvider`, хуки, `createEventBus`, підшляхи `apollo`, `applications`, `testing` |
| `@meta4/utils`, `@meta4/mf-config` | | Утиліти без домену; збірочні хелпери |

## 3. Принципи P1–P9

| ID | Принцип |
| --- | --- |
| P1 | Shell тонкий: bootstrap, завантаження remotes, роутинг, layout, сесія, Host API. Без доменних фіч |
| P2 | Remote володіє своїм доменом: стан, API, типи, константи |
| P3 | Звʼязок лише через контракти: Host API, Event Bus, exposed-компоненти з версійованими типами. Жоден app не імпортує інший |
| P4 | Незалежна поставка: будь-яка композиція `shell + auth + <remote>` збирається й працює |
| P5 | Спільний код без домену |
| P6 | Одна дизайн-система (`@meta4/ui`) |
| P7 | Конфігурація в runtime. `process.env.NX_PUBLIC_*` заборонено ESLint |
| P8 | Секрети ніколи не потрапляють у браузер |
| P9 | Межі перевіряються інструментами (Nx tags, ESLint), а не домовленістю |

## 4. Як працює runtime

- **`config.json`** лежить поруч з `index.html` shell, nginx віддає з `no-store`. Містить `env`, `deployment`, `tenant` (тенант **стенду**, не користувача), `api.graphql/graphqlWs`, `remotes` (імʼя → базовий URL з `/` в кінці), `analytics`, `notifications.firebase`, `platform`. Remote читає його лише через `host.config`.
- **`remote.json`** кожен remote описує себе сам (`remote.descriptor.ts`): `contractVersion`, `exposes` з маршрутами (`path`, `access: user|guest|public`, `chrome: true|false`) і пункти NavBar (`id`, `icon`, `label`, `path`, `section: main|bottom`, `permission`). Shell чекає `config.json` 10 с, кожен `remote.json` 5 с; remote, що не відповів, випадає з композиції. Без `auth` або з невалідним конфігом shell показує «Platform configuration error».
- **`RemoteName`** це закрите обʼєднання (`agent, auth, camunda, kaoto, lowcode, mesh, settings`) у `shared/contracts/src/runtime-config.ts`. Невідоме імʼя це помилка конфігурації.
- **Маршрути статичні**, беруться з `remote.json`; shell ніколи не будує їх з даних. Усі починаються з `/:lang`. Статичні сегменти перемагають `:application`/`:uiApplication`.
- **Композиція** це список remotes у `config.json`. Приклади: full, agent-only (`auth, agent`), lowcode-only (`auth, lowcode`).
- **Деплой.** Один образ (nginx) тримає shell і всі remotes: `/meta4-<name>/remote.json`. `Jenkinsfile` збирає `npm run build`, знаходить remotes у `dist/apps`, виставляє `META4_REMOTE_<NAME>_URL` і `META4_*` та викликає `tools/scripts/write-runtime-config.mjs`, який пише `dist/apps/shell/config.json`. `auth, camunda, kaoto, lowcode, mesh` обовʼязкові, `agent` і `settings` додаються лише за наявності URL.
- **Сервісні URL** не в `config.json`: `platformServiceUrl`/`applicationServiceUrl` з `@meta4/sdk` будують їх із `deployment` і `tenant`. Платформні: `https://internal.{deployment}.api.festcloud.ai/{name}`; застосунків: `{protocol}://{app}[-ext]-{tenant}.{deployment}.app.festcloud.ai`.

## 5. Host API

Єдиний спосіб, яким remote отримує щось від shell. Shell передає `host` пропсом у кожен змонтований exposed-модуль; у remote `HostProvider` кладе його в контекст.

| Поле | Що |
| --- | --- |
| `session` | `get`, `subscribe`, `getAccessToken` (оновлює токен, паралельні виклики діляться одним запитом), `signIn`, `signOut`. Знімок: `user`, `tenant`, `principalId`, `permissions` (`null`, поки вантажаться) |
| `applications` | Список, дерево одного застосунку, структура налаштувань, вміст сторінки за id. Кеш shell 15 хв, фільтр за правами |
| `config`, `platform`, `contractVersion` | Лише читання |
| `navigation` | `basePath`, `navigate(to, {newTab, replace})`; `NavTarget` це рядок або `{remote, path, query}`; мова додається автоматично |
| `remotes` | `has(name)`, `loadComponent(name, module)` для вбудови чужого UI |
| `events` | Event Bus; реєстр `Meta4Events`, імена `domain.action.vN`, payload JSON; `*.changed` повторюють останнє значення |
| `i18n`, `notify`, `loading` | Мова; тости (тільки через `useNotify()`); лоадер сторінки (тільки через `usePageLoading()`) |

Правила для remote:

- Свій власний Apollo/Query client: `createHostApolloClient(host)` з `@meta4/sdk/apollo`, створювати раз на сторінку.
- Автономний запуск і тести: `createMockHost()` з `@meta4/sdk/testing`.
- Вбудований чужий компонент: `useRemoteComponent<P>(name, module)`, може бути `null`.
- `@meta4/sdk` бандлиться в кожен remote і не шариться через MF.
- **Версіонування.** `CONTRACT_VERSION` це semver. Shell приймає remote свого або попереднього major (`isCompatible`). Minor додає можливість; видалення поля це major; ламка зміна пропсів exposed-компонента це новий модуль (`./AgentPanelV2`). Shell деплоїти не пізніше remotes, яким потрібна нова версія.

## 6. Applications і права

- Застосунок це сутність платформи, будь-який мікросервіс (lowcode теж). У Hasura: `UI_APPLICATION` (застосунок), `UI_VIEW` з `type: 'PAGE'` (сторінка) або `'WIDGET'` (віджет, розмір в `layout_type`: S/M/L). `path` застосунку = імʼя manifest-застосунку + slug UI-застосунку (`/app/meta4dev/dev`).
- Shell єдиний володар цих даних; remotes їх не запитують. Чотири рівні, кожен з кешем 15 хв у памʼяті shell: список, дерево одного застосунку, структура налаштувань, вміст сторінки.
- **Права**: рядки `<data_component>_<action>` (`role_view`; action це `view`/`edit`/`admin`, ділиться за останнім `_`). `edit` покриває `view`, `admin` покриває обидва. Сторінка без рядків публічна; прихована сторінка ховає все піддерево. Фільтр працює в shell, але **це правило UI, не межа безпеки**: Hasura віддає вміст сторінки за id будь-якій сесії.
- Інший користувач або тенант і вихід очищають кеш.

## 7. Межі модулів (Nx)

Кожен проєкт має один `type:` (`app, feature, ui, contracts, sdk, util, e2e`) і один `scope:`. Правила `@nx/enforce-module-boundaries`: `app` залежить від `feature, ui, sdk, contracts, util`, **ніколи від іншого app**; `contracts` і `util` ні від чого; `scope:shared` лише від `scope:shared`. `npm run lint:boundaries` додатково перевіряє теги, відсутність tsconfig-шляхів у app, і що `@meta4/mf-config` імпортується лише з конфігів збірки. Імпорт через barrel або існуючий підшлях; глибокі імпорти (`@meta4/sdk/src/...`) заборонені.

## 8. Додавання remote (`guides/new-remote.md`)

Еталон: `apps/settings`. Файли remote: `project.json` (теги), `module-federation.config.ts`, `webpack.config.ts` і `.prod.ts`, `remote.descriptor.ts`, `src/main.ts` → `bootstrap.tsx`, `src/remote-entry.ts` (експорт `contractVersion`), `src/app/App.tsx`, `README.md`.

Реєстрація в платформі (змінює **репозиторій Meta4**):

| Де | Зміна |
| --- | --- |
| `shared/contracts/src/runtime-config.ts` | Додати імʼя до `RemoteName` |
| `apps/shell/config/config.dev.json` | URL і порт |
| `apps/shell/src/i18n/{en,uk}.json` | Підписи пунктів NavBar |
| `tools/scripts/write-runtime-config.mjs` | `META4_REMOTE_<NAME>_URL` у `REMOTES` або `OPTIONAL_REMOTES` |
| `apps/e2e/src/constants.ts`, `apps/e2e/project.json` | Порт, `implicitDependencies` |
| `docs/LOCAL_SETUP.md`, `docs/architecture.md`, `README.md` | Порт, маршрути, відповідальності |

Чеклист: `nx build <name> --configuration=production` дає `remote.json`; `lint:boundaries` і `nx lint` зелені; `nx serve` працює на mock host; композиції `full` і `shell + auth + <name>` працюють в e2e; без імпортів з інших apps і без `process.env.NX_PUBLIC_*`.

## 9. Конвенції репозиторію

- Файли й папки в `apps/*` і `shared/*` у kebab-case (виняток: `kaoto`).
- Коментар лише про «чому», ніколи про «що»; єдиний тег `TODO(FED-1234): …`.
- CI на PR: `lint:boundaries` і `nx affected -t lint`. Тести й e2e локально: `npx nx affected -t lint test`, `npx nx affected -t build`, `npm run e2e`; після змін env/OAuth `npm run check:secrets`.
- Husky + lint-staged: eslint і prettier на staged-файлах.
- Мобільні правила: `docs/guides/responsive.md` (не читано).

## 10. lowcode (стисло)

Експоненти: `./Module` (`/low-code/*`, sandbox, редактори модулів і custom blocks), `./Applications` (`/app/:application/:uiApplication/*`), `./PageViewer` (вбудовується іншими remotes). Шари: `editor`, `blocks`, `runtime`, `engine`, `viewer`, `platform`, `app`, `sandbox`. Viewer не імпортує editor; `engine/runtime/blocks/viewer/editor` не знають про `platform`/`sandbox`/`@meta4/sdk`: `EditorShell` приймає `host`, `panels`, `library`. Документ сторінки це Puck `Data`. Артефакти редагуються як чернетки: перше збереження клонує, не-чернетку. Підсумок порівняння з потребами сайту: [ADR 0001](../decisions/0001-site-editor.md).

## 11. Що це означає для multi-storefront

- Адмінські remotes (`storefront-cms`, `storefront-oms`) природно вкладаються в цю модель: тенант, JWT, права і NavBar уже є.
- **Додати remote можна лише змінивши репозиторій Meta4**: `RemoteName` закритий, URL збираються `write-runtime-config.mjs`, образ збирає всі `dist/apps` разом. Отже Q8 «окремий репозиторій remotes» не працює без змін у Meta4; або кладемо remotes в Meta4, або спершу робимо `RemoteName` відкритим (мінорна/major зміна контракту).
- `config.tenant` це тенант стенду, а тенант користувача береться з `session`. Для storefront потрібна явна модель «тенант → магазини», яку shell не знає.
- Hasura віддає вміст за id будь-якій сесії: ізоляцію тенантів потрібно закладати в ролі й правила Hasura, а не покладатись на фільтр UI. Це посилює вимогу негативних тестів на крос-тенантний доступ.
- Принцип P8 і заборона `NEXT_PUBLIC_*`-секретів у Meta4 збігаються з вимогою прибрати `NEXT_PUBLIC_STRAPI_TOKEN` з прототипу.
- Storefront runtime (Next.js) не є remote і не частина композиції: це окрема площина доставки.
