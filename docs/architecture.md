# Multi-storefront: план і архітектура

Статус: чернетка v0.1. Усе, що позначено **Припущення** або винесено у [відкриті питання](#відкриті-питання), потребує рішення.

## 1. Мета

Кожен тенант Meta4 і його члени можуть створити вебсайт-магазин (storefront) і керувати ним:

- **CMS**: сторінки, секції, блоки, медіа, навігація, тема, домени, локалі.
- **OMS**: каталог, ціни, залишки, кошики, замовлення, оплати, доставка, повернення.
- **Storefront**: публічний сайт покупця, який швидко рендериться і індексується.

Не цілі першої версії: власний платіжний провайдер, маркетплейс між тенантами, мобільні застосунки.

## 2. Що вже є

| Що | Де | Як використовуємо |
| --- | --- | --- |
| Meta4: shell + remotes (Nx, Module Federation), Host API, `config.json`/`remote.json`, теги Nx для меж модулів | `fest/meta4`, `fest/meta4-new` | Адмінська частина (CMS, OMS) стає remotes у shell. Принципи P1–P9 діють без змін. |
| Meta4 backend: Hasura, security-service (JWT), tenant-manager | зовнішні сервіси | Тенанти, користувачі, ролі й дозволи беремо звідти. |
| Strapi 5 (`festcloud/strapi`): Space → Project → сторінки, глобальні блоки, тема, каталог, форми; ізоляція API-токенів за Space | `fest/mfe-related/strapi` | Сховище контенту; [strapi-reference.md](strapi-reference.md), [ADR 0002](decisions/0002-content-store.md) |
| Storefront-фронт `msf_pv` (`storefront-template`, Next.js 14, ~30 CMS-блоків, каталог, кошик, checkout через OMS/Camel, один Project на деплой) | `fest/mfe-related/msf_pv` | Основа runtime; [storefront-frontend-reference.md](storefront-frontend-reference.md). Старий прототип `fest/multi-storefront` (2024) застарів |
| OMS Meta4 (Hasura: `pricing`, номенклатура, колекції, workgroup), звʼязок зі Strapi через `fcpId` | зовнішній сервіс | Ціни й залишки; межі не досліджено |

## 3. Ключове рішення: дві площини

Meta4 це застосунок за логіном (SPA на Module Federation). Storefront це публічний сайт з SEO, кешем і тисячами доменів. Одна архітектура для обох не підходить, тому розділяємо:

```mermaid
flowchart LR
  subgraph admin["Площина керування (Meta4)"]
    shell[shell]
    cms[remote: storefront-cms]
    oms[remote: storefront-oms]
    shell --> cms & oms
  end
  subgraph data["Дані й сервіси"]
    hasura[(Hasura: тенанти, каталог, OMS)]
    strapi[(Strapi 5: контент, медіа)]
    sec[security-service]
    tm[tenant-manager]
    svc[storefront-service<br/>публікація, домени, checkout]
    media[(Object storage + CDN)]
  end
  subgraph pub["Площина доставки"]
    edge[CDN / edge<br/>host → tenant]
    sf[storefront runtime<br/>Next.js]
  end
  buyer([Покупець]) --> edge --> sf
  member([Член тенанта]) --> shell
  oms --> hasura
  cms --> svc
  svc --> hasura & strapi & media
  sf --> svc
  sf --> media
  shell --> sec & tm
```

- **Площина керування**: тільки автентифіковані члени тенанта. Живе в Meta4.
- **Площина доставки**: публічна, без Meta4 shell. Читає лише *опублікований* знімок (snapshot) даних тенанта.
- Зв'язок між площинами односторонній: адмінка пише чернетки, публікація створює незмінну версію, storefront її читає.

## 4. Мультитенантність

- **Тенант** = `Space` у Strapi; його звʼязок з тенантом Meta4 (tenant-manager, `workgroup`) не з'ясовано (Q9).
- **Магазин (store)** = `Project` у Strapi; один Space має кілька Project, тож «кілька магазинів на тенанта» вже закладено.
- **Резолвінг**: `Host` → `store_id` → `tenant_id` через таблицю доменів. Домени: піддомен платформи (`{slug}.<platform-domain>`) і власний домен з перевіркою DNS та автоматичним TLS.
- **Ізоляція даних**: кожен запис має `tenant_id`; у Hasura права на рівні рядків за claim з JWT. Storefront runtime працює з окремою роллю, яка бачить тільки опубліковані дані і тільки свого тенанта; `tenant_id` бере із зарезолвленого домену, а не з запиту.
- **Секрети** (ключі платіжних провайдерів, токени): тільки на backend (P8). Жодних `NEXT_PUBLIC_*` токенів.

## 5. Площина керування: remotes у Meta4

Нові remotes за [guides/new-remote.md](../../meta4/docs/guides/new-remote.md) Meta4. Вони не імпортують один одного (P3).

| Remote | Володіє | Не робить |
| --- | --- | --- |
| `storefront-cms` | Сторінки, секції/блоки, тема, навігація, медіатека, домени, SEO, чернетки, попередній перегляд, публікація | Каталог і замовлення |
| `storefront-oms` | Каталог (товари, варіанти, категорії), ціни, склад, замовлення, відправлення, платежі, повернення, клієнти | Контент сторінок |
| `storefront-blocks` (опційно) | Бібліотека блоків, спільна для редактора і runtime | Бізнес-логіка |

Спільні типи (`Store`, `PublishedSnapshot`, схеми блоків) живуть у `@meta4/contracts`-подібній бібліотеці без доменної логіки (P5). Remotes реєструються через `remote.json` і `config.json`, тому композиція `shell + auth + cms` працює без `oms` (P4).

**Редактор CMS.** На основі Puck з власним набором блоків сайту, без lowcode-engine; той самий Puck `Data` рендериться на сервері в runtime. Обґрунтування і варіанти: [ADR 0001](decisions/0001-site-editor.md).

## 6. Площина доставки: storefront runtime

- **Стек**: Next.js (App Router), еволюція `msf_pv`: з «один Project на збірку» (`PROJECT_ID` у build-arg) у «один деплой на всі домени» (Project за `Host`). Розбіжності: [storefront-frontend-reference.md §8](storefront-frontend-reference.md). **Припущення**, див. Q3.
- **Маршрутизація**: middleware бере `Host`, резолвить магазин, перезаписує на `/_stores/[storeId]/...`.
- **Рендеринг**: ISR/кеш із тегами `store:{id}`, `page:{id}`, `product:{id}`; публікація й зміна ціни/залишку інвалідовують відповідні теги. Кошик, акаунт, checkout рендеряться динамічно.
- **Блоки**: реєстр `type → React-компонент` + JSON-схема властивостей. Сторінка це дерево блоків із даними; runtime ніколи не виконує код тенанта.
- **Тема**: токени (кольори, шрифти, радіуси) у snapshot; CSS-змінні на рівні магазину. Власного CSS/JS тенанта у v1 немає (безпека, продуктивність).
- **Checkout**: сторінка storefront викликає `storefront-service`; ціни й залишки перевіряються на сервері, не довіряємо клієнту.

## 7. Дані

```mermaid
erDiagram
  TENANT ||--o{ STORE : has
  STORE ||--o{ DOMAIN : has
  STORE ||--o{ PAGE : has
  PAGE ||--o{ PAGE_REVISION : "draft / published"
  STORE ||--o{ PRODUCT : has
  PRODUCT ||--o{ VARIANT : has
  STORE ||--o{ ORDER : has
  ORDER ||--o{ ORDER_LINE : has
  STORE ||--o{ PUBLISH_VERSION : has
```

- **Чернетка та публікація**: `PAGE_REVISION` має стан `draft | published`; `PUBLISH_VERSION` фіксує набір ревізій + тема + навігація як одне ціле. Відкат = вказати попередню версію.
- **Сховище**: контент сторінок, медіа, i18n у Strapi 5 за BFF; тенанти, каталог, замовлення, платежі в Hasura/Postgres ([ADR 0002](decisions/0002-content-store.md)).
- **Медіа**: object storage + CDN, завантаження через підписані URL; ключі шляху містять `tenant_id`.

## 8. Ролі й дозволи

Використовуємо модель Meta4: рядки дозволів `<data_component>_<action>` (`view`/`edit`/`admin`) на сторінках адмінки, фільтрація в shell.

| Роль (пропозиція) | CMS | OMS |
| --- | --- | --- |
| Owner/Admin тенанта | admin | admin |
| Content editor | edit | — |
| Merchandiser | view | edit каталог |
| Fulfilment | — | edit замовлення |

Приховування в UI не є межею безпеки: реальні права виставляються у Hasura (як зазначено в документації Meta4).

## 9. Нефункціональні вимоги

- **Продуктивність**: LCP < 2.5 с на кеш-хіті; публікація видима покупцям < 1 хв.
- **SEO**: SSR/ISR, sitemap і robots на магазин, canonical, структуровані дані товару.
- **Безпека**: ізоляція тенантів (тести на крос-тенантний доступ), rate limit, CSRF для checkout, санітизація rich-text.
- **Спостережуваність**: логи й метрики з `tenant_id`/`store_id`.
- **Конфігурація** в runtime (P7): один образ на всі середовища.

## 10. Фази

| Фаза | Результат | Критерій готовності |
| --- | --- | --- |
| 0. Spike | Runtime резолвить 2 тенанти за `Host` і показує сторінку з snapshot у Hasura | Два домени, дві різні сторінки, крос-читання неможливе |
| 1. CMS MVP | Remote `storefront-cms`: сторінки, блоки, тема, публікація, піддомен | Член тенанта створює й публікує сайт без розробника |
| 2. Каталог | `storefront-oms` частина 1: товари, категорії, ціни; блоки каталогу в runtime | Товари видно на сайті, зміна ціни інвалідовує кеш |
| 3. Замовлення | Кошик, checkout, одна платіжна інтеграція, замовлення в OMS | Наскрізне замовлення в тестовому режимі |
| 4. Домени й масштаб | Власні домени + TLS, мультимагазин, кеш/CDN-тюнінг | Власний домен за хвилини, навантажувальний тест |
| 5. Розширення | Візуальний конструктор, локалізація, доставка, знижки | Окремо плануємо |

## Відкриті питання

| # | Питання | Моя пропозиція |
| --- | --- | --- |
| Q1 | Де зберігати контент CMS: Strapi 5 (є) чи Hasura? | Strapi за BFF для контенту, Hasura для OMS і тенантів ([ADR 0002](decisions/0002-content-store.md)); ізоляцію тенантів у Strapi перевірити spike-ом. |
| Q2 | Один тенант = один магазин чи кілька? | Закрито моделлю Strapi: Space має кілька Project; UI v1 з одним. |
| Q3 | Чи Next.js для runtime, чи SSR на іншому стеку? | Next.js: є досвід і прототип. |
| Q4 | Редактор: lowcode, окремий на Puck чи свій? | Окремий на Puck ([ADR 0001](decisions/0001-site-editor.md)); підтвердити spike-ом. |
| Q5 | Платіжні провайдери й ринки (UA/EU)? | Один провайдер у фазі 3; потрібен вибір від вас. |
| Q6 | Де розгортається runtime (GCP, як Jenkins у прототипі) і яка CDN? | GCP + Cloud CDN, уточнити з інфраструктурою. |
| Q7 | Чи мають покупці акаунти (логін) чи лише гостьовий checkout у v1? | Гостьовий checkout у v1. |
| Q9 | Як Space Strapi звʼязаний з тенантом/workgroup Meta4 (`space.userIDs`, `apiTokenIds`) і хто створює Space при реєстрації тенанта? | З'ясувати в коді плагіна `spaces` і tenant-manager. |
| Q10 | Що вже покриває OMS Meta4 (замовлення, залишки, платежі, доставка), а що треба будувати в `storefront-oms`? | Дослідити Hasura-схему OMS перед фазою 2. |
| Q11 | Як виносити клієнтську логіку Pianavyshnia (редіректи, лендінг мережі, лояльність, вікові обмеження) з `msf_pv`: плагінами/блоками за конфігом проєкту чи окремою гілкою? | Конфіг проєкту у Strapi + опційні блоки; нове ядро без клієнтського коду. |
| Q8 | Remotes у репозиторії `meta4` чи окремо? | У `meta4`: `RemoteName` закритий, образ збирає всі `dist/apps`, нові remotes однаково вимагають змін у Meta4 ([довідка §11](meta4-reference.md#11-що-це-означає-для-multi-storefront)). Окремо лише якщо спершу відкрити `RemoteName`. |
