# MSF: цільова схема даних (data component `storefront`)

Затверджено як основу, 2026-12-08 ([ADR 0006](decisions/0006-data-model-meta4-conventions.md)). Машинна версія: [`schema/storefront.data-component.json`](schema/storefront.data-component.json) (14 записів у форматі data component Meta4, як `sales_channel_setup` в OMS); генерується [`schema/gen_schema.py`](schema/gen_schema.py). Дошки в артефакті [«MSF: структура даних»](https://claude.ai/artifact/KDMJaxd4TzKyouhPjQWTAm). Тут читабельна версія, рішення й мапінг на PoC.

**Ревізія 3** (відповіді на відкриті питання 1–4 ревізії 2):

- Головний запис зветься **Website** (не Store і не Site). Перейменовано всюди: `Store` → `Website` (`websites`, FK `website_fcp_id`), `StoreTheme` → `WebsiteTheme` (`website_themes`), `StoreProvisioning` → `WebsiteProvisioning` (`website_provisionings`), `StoreProvisioningLog` → `WebsiteProvisioningLog` (`website_provisioning_logs`), `StoreProvisioningLogDetail` → `WebsiteProvisioningLogDetail` (`website_provisioning_log_details`); поля `store_*` → `website_*` (`store_provisioning_fcp_id` → `website_provisioning_fcp_id`, `store_provisioning_log_fcp_id` → `website_provisioning_log_fcp_id`, `template_store_fcp_id` → `template_website_fcp_id`); етап `STORE` → `WEBSITE`; кроки `create_store`/`delete_store`/`purge_store` → `create_website`/`delete_website`/`purge_website`; запуск етапу `storefront_provisioning_store` → `storefront_provisioning_website`; словник ключів `storefront_store_external` → `storefront_website_external`; scope превʼю `STORE` → `WEBSITE`; заголовок Hasura `X-Hasura-Store-Id` → `X-Hasura-Website-Id`; ключ медіа `<tenant>/websites/<websiteFcpId>/…`.
- Без змін, бо це імʼя застосунку, а не запису: компонент `storefront`, namespace `ai.festcloud.model.tenant.fest.storefront.storefront`, схема БД `storefront`, корінь GraphQL `fest_storefront_storefront_v0_*`, префікс `storefront_` у словниках і `workflow_name`.
- jsonb підтверджено: `{"type":"string","logicalType":"json"}` лишається для jsonb-колонок.
- Прогноз кореня GraphQL і імен звʼязків прийнято.
- `workflow_name` у WebsiteProvisioning прийнято.
- PoC API поки лишає `stores`/`storeId`; перейменування API це окремий пізніший крок (§7).

**Ревізія 2** (рішення: «використовуй такий самий неймінг як і в Hasura»): імена й набори значень узято з meta4dev без паралельних винаходів.

- Статуси задачі, запуску й кроку лише `IN_PROGRESS | OK | FAILED`; PENDING і ROLLED_BACK прибрано (задача в черзі це IN_PROGRESS, відкат provisioning це запуск зі `state = DEPROVISION`). Словник `storefront_step_statuses` злито в `storefront_provisioning_statuses`.
- `state` тепер етап (WEBSITE, PAGES, DOMAIN, PUBLISH, ROUTING, DEPROVISION, HARD_DEPROVISION), вид операції пішов у `workflow_name` (`storefront_publish`, `storefront_migration_tier`…); `workflow_name` додано й у WebsiteProvisioning. Кожен етап задачі це окремий запуск (log), як `application.provisioning.infra` у Meta4.
- Імена через `_`: значення `workflow_name`, `identifier`, словники. У Meta4 `workflow_name` має крапки (`application.provisioning.infra`), у storefront підкреслення за рішенням користувача.
- Перейменовано поля: `draft_changed_at` → `draft_changed_date`, `verified_at` → `verified_date`, `tls_expires_at` → `tls_expiry_date`, `Domain.kind` → `domain_type`, `Page.sort_order` → `position`, `PreviewLink.expires_at` → `valid_to` (+ `valid_from`), `revoked_at` → `is_active`, `last_used_at` → `last_used_date`, `FormSubmission.payload` → `content`, `WebsiteProvisioning.input` → `details.input`.
- Статуси PublishVersion і PageRevision без змін за значеннями, але визначені за змістом meta4dev (§3).
- Відкриті питання зібрано в §10; питання про статуси й `state` закрито.

Загальне для всіх записів:

- Namespace `ai.festcloud.model.tenant.fest.storefront.storefront`, `meta.data.component.name: storefront`, схема БД `storefront`, `cdc: true`, `knl.enabled: true`.
- `meta.persistence.application.db.graphql.name` записано як `storefront_<db.name>` (за зразком `oms_sales_channels`). Корінь GraphQL, який згенерує платформа, очікуємо як `fest_storefront_storefront_v0_<db.name>` (за зразком `fest_oms_oms_sales_channel_setup_v0_sales_channels` і `application_provisioning_v1_application_provisionings`); прогноз підтверджено (ревізія 3).
- Кожен запис має `fcp_id` (uuid, `uuid()`), `tenant_id` (Int, `tenant_id()`, індекс), `audit_created_at/by` (`now()`, `principalfestcloudid()`), `audit_updated_at/by`, `audit_source` (`applicationName()`). Нижче в таблицях ці поля не повторюються.
- `deleted` (soft delete) мають записи, які користувач видаляє: Website, WebsiteTheme, Domain, Page, MediaAsset, Redirect, FormSubmission. Записи, що лише додаються (ревізії, версії, журнал, посилання превʼю), `deleted` не мають.
- FK: поле з типом FQN цільового запису, `join.field: fcp_id`, `ManyToOne`, колонка й GraphQL-імʼя `<x>_fcp_id`. Звʼязки Hasura за правилом QA: на дочірньому боці `<table>_<fk>_<target table>` (`messages_conversation_fcp_id_conversations`), на батьківському `<record>_<fk>_array`, де `<record>` це імʼя запису малими літерами без `_` (`messageaction_message_fcp_id_array`, `applicationprovisioninglogdetail_application_provisioning_log_fcp_id_array`). Повний перелік 30 звʼязків storefront на дошці «Storefront у Hasura: таблиці та ключі».
- `jsonb` у формі Avro записано як `{"type":"string","logicalType":"json"}` (у прикладах Meta4 jsonb-колонки в Avro-формі немає; підтверджено, що платформа приймає цю форму як jsonb). JSON, який лише пишеться й читається цілим (журнал задач), це `string` з іменем `details` або `content`, як у meta4dev; jsonb-колонки, що валідуються чи фільтруються, теж звуться `content`, коли це головний вміст запису (`PageRevision.content`, `FormSubmission.content`).
- Статуси, типи й етапи це рядки UPPER_CASE зі словника (`validation.value`); ідентифікатори кроків і `workflow_name` snake_case, як `identifier` у meta4dev. Нове значення словника не змінює схему.
- Час: `audit_created_at`/`audit_updated_at` лише в аудиті; решта моментів має суфікс `_date` (`start_date`, `end_date`, `verified_date`), вікно дії доступу `valid_from`/`valid_to`, як у привʼязках Meta4. Тип це `_type` (`serve_type`, `domain_type`, як `channel_type` в OMS), прапорець це `is_*`, блокування без видалення `is_active`.

## 1. ER-діаграма

```mermaid
erDiagram
  TENANT ||--o{ Website : "tenant_id"
  SalesChannel_OMS ||--o| Website : "sales_channel_fcp_id"
  LegalEntity_MDM ||--o{ Website : "legal_entity_fcp_id"
  Workgroup_MDM ||--o{ Website : "workgroup_fcp_id"
  Website |o--o{ Website : "template_website_fcp_id"
  Website ||--|| WebsiteTheme : "website_fcp_id"
  Website ||--o{ Domain : "website_fcp_id"
  Website ||--o{ Page : "website_fcp_id"
  Page ||--o{ PageRevision : "page_fcp_id"
  PageRevision |o--o{ PageRevision : "based_on_page_revision_fcp_id"
  Website ||--o{ PublishVersion : "website_fcp_id"
  Website }o--o| PublishVersion : "current_publish_version_fcp_id"
  PublishVersion |o--o{ PublishVersion : "based_on_publish_version_fcp_id"
  PublishVersion ||--o{ PublishVersionPage : "publish_version_fcp_id"
  PublishVersionPage }o--|| PageRevision : "page_revision_fcp_id"
  PublishVersionPage }o--|| Page : "page_fcp_id"
  Website ||--o{ WebsiteProvisioning : "website_fcp_id"
  WebsiteProvisioning ||--o{ WebsiteProvisioningLog : "website_provisioning_fcp_id"
  Website ||--o{ WebsiteProvisioningLog : "website_fcp_id"
  WebsiteProvisioningLog ||--o{ WebsiteProvisioningLogDetail : "website_provisioning_log_fcp_id"
  WebsiteProvisioningLog }o--o| PublishVersion : "publish_version / based_on_publish_version"
  WebsiteProvisioningLog }o--o| PageRevision : "page_revision_fcp_id"
  Website ||--o{ MediaAsset : "website_fcp_id"
  WebsiteTheme }o--o| MediaAsset : "logo / favicon"
  Website ||--o{ PreviewLink : "website_fcp_id"
  Website ||--o{ Redirect : "optional"
  Website ||--o{ FormSubmission : "optional"
```

Каталог: `Website.sales_channel` → OMS `SalesChannel` → `SalesChannelParticipant` (SELLER) → `SalesChannelCatalog` → `product_collection` + `price_list` → `product_collection_items` → `oms_nomenclature_v0_nomenclatures` → `oms_product_v1_products`. Товар входить у колекцію через номенклатуру, а не напряму; ціна лежить в `oms_price_v0_prices` за номенклатурою (звірено з QA 2026-12-11).

## 2. Записи

### Website (`websites`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `name` | string | ні | 1–100 символів |
| `serve_type` | string | ні | `storefront_serve_types`; береться з шаблону; лише STATIC → DYNAMIC |
| `tier` | string | ні | `storefront_tiers`; STATIC завжди SHARED; змінює лише задача `storefront_migration_tier` |
| `is_template` | boolean | ні | індекс; шаблон під тенантом платформи |
| `template_category` | string | так | `storefront_template_categories`; лише в шаблону |
| `template_website` → `template_website_fcp_id` | Website | так | з якого шаблону клоновано (як `template_artifact_fcp_id`) |
| `sales_channel` → `sales_channel_fcp_id` | OMS SalesChannel | так | унікальне: один сайт на канал; null у шаблону й сайту без продажів |
| `legal_entity` → `legal_entity_fcp_id` | MDM LegalEntity (`mdm_legal_entity_v1_legal_entities`) | так | юрособа, від імені якої сайт продає; null лише у шаблону; продавець (SELLER) каналу `sales_channel` має бути цією юрособою |
| `workgroup` → `workgroup_fcp_id` | MDM Workgroup (`mdm_workgroup_v1_workgroups`) | так | робоча група, що керує сайтом: її учасники редагують і публікують; за нею OMS обирає ціни й каталоги; null лише у шаблону |
| `locales` | array&lt;string&gt; | ні | |
| `default_locale` | string | ні | `storefront_locales` |
| `current_publish_version` → `current_publish_version_fcp_id` | PublishVersion | так | живий знімок; відкат міняє лише його |
| `draft_changed_date` | timestamp | так | остання зміна сторінок чи теми |
| `is_active` | boolean | ні | false блокує публічний сайт |
| `settings` | jsonb | так | SEO, аналітика (ID), валюта, контакти, часовий пояс, режим обслуговування; копіюється в кожну версію |
| `external` | map&lt;string&gt; | так | ключі `storefront_website_external` |

Унікальність `subdomain` живе в Domain, не тут.

### WebsiteTheme (`website_themes`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | ні | унікальне (1:1) |
| `colors` | jsonb | так | групи (`primary`, `secondary`, `accent`, власні) з одного `source` → 11 ступенів `--color-<група>-<ступінь>`; `neutrals` (`bg`, `surface`, `text`) |
| `font_family`, `heading_font_family` | string | так | токени шрифтів |
| `logo_media_asset` → `logo_media_asset_fcp_id` | MediaAsset | так | |
| `favicon_media_asset` → `favicon_media_asset_fcp_id` | MediaAsset | так | |
| `tokens` | map&lt;string&gt; | так | інші CSS-змінні під санітайзером |

Чернетка теми; живу тему віддає `PublishVersion.theme`.

### Domain (`domains`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | ні | |
| `hostname` | string | ні | нормалізований; унікальний серед не видалених (partial unique index у міграції) |
| `subdomain` | string | так | мітка для SUBDOMAIN, null для CUSTOM |
| `domain_type` | string | ні | `storefront_domain_types` |
| `is_primary` | boolean | ні | один на сайт серед не видалених |
| `redirect_to_primary` | boolean | так | `www` → основний |
| `verification_status` | string | ні | `storefront_domain_verification_statuses` |
| `verification_token` | string | так | значення TXT |
| `verified_date` | timestamp | так | |
| `tls_status` | string | ні | `storefront_domain_tls_statuses` |
| `tls_expiry_date` | timestamp | так | кінець дії сертифіката |
| `external` | map&lt;string&gt; | так | `storefront_domain_external` |

Зміна піддомену (`storefront_domain_subdomain`): старий рядок `deleted = true` (хост перестає працювати одразу, мітка звільняється), новий рядок SUBDOMAIN.

### Page (`pages`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | ні | |
| `slug` | string | ні | унікальний на (website, locale) серед не видалених |
| `locale` | string | ні | `storefront_locales` |
| `title` | string | ні | дзеркало `content.root.props.title` останньої ревізії |
| `is_home` | boolean | ні | не видаляється |
| `locale_group_id` | string (uuid) | так | спільний для перекладів однієї сторінки |
| `position` | int | так | порядок у списках і навігації; null: за часом створення |

### PageRevision (`page_revisions`), патерн artifact

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `page` → `page_fcp_id` | Page | ні | |
| `website` → `website_fcp_id` | Website | ні | денормалізовано: індекс, партиціювання, права |
| `revision` | int | ні | 1, 2, 3… на сторінку; унікальний (page, revision) |
| `version` | string | так | `0.0.N` версії, де ревізія вперше стала живою |
| `status` | string | ні | `storefront_page_revision_statuses`: DRAFT → PROVISION при публікації (§3) |
| `source` | string | ні | `storefront_page_revision_sources` |
| `content` | jsonb | ні | Puck `Data` |
| `content_bytes` | int | ні | байти UTF-8 для ліміту |
| `based_on_page_revision` → `based_on_page_revision_fcp_id` | PageRevision | так | з якої ревізії почато (див. рішення 6) |
| `website_provisioning_log` → `website_provisioning_log_fcp_id` | WebsiteProvisioningLog | так | запуск, що створив (агент, відновлення, клонування) |

Вміст незмінний; публікація оновлює лише `status` і `version` (один раз). Автор це `audit_created_by`, час `audit_created_at`. Чернетка сторінки це ревізія з найбільшим `revision`.

### PublishVersion (`publish_versions`), патерн manifest

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | ні | |
| `version` | string | ні | `0.0.N` |
| `revision` | int | ні | N, від 1 на сайт; відкат номера не бере |
| `status` | string | ні | `storefront_publish_version_statuses` (§3) |
| `based_on_publish_version` → `based_on_publish_version_fcp_id` | PublishVersion | так | що було живим у момент публікації (у PoC `basedOnId`; немає в першої версії й у старих файлів стану) |
| `theme` | jsonb | ні | знімок теми з URL логотипа |
| `settings` | jsonb | так | знімок `Website.settings`; у PoC `PublishVersion.settings` (`{ seo: { titleTemplate, description } }`), версія без нього читається як дефолт |

Версія це повний знімок. Вибіркова публікація ([ADR 0007](decisions/0007-selective-publish-and-rollback.md)) бере голову ревізії лише для вибраних сторінок, а решту сторінок і (без вибору теми чи налаштувань) тему й налаштування переносить із живої версії: ті самі `page_revision`, `theme` і `settings`. Відкат повертає налаштування разом із сторінками й темою. Тому ревізія може входити в кілька версій, а `PageRevision.version` лишається першою з них; усі версії ревізії дає запит по `PublishVersionPage` (у PoC `RevisionSummary.versions`).

### PublishVersionPage (`publish_version_pages`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `publish_version` → `publish_version_fcp_id` | PublishVersion | ні | |
| `page` → `page_fcp_id` | Page | ні | |
| `page_revision` → `page_revision_fcp_id` | PageRevision | ні | що віддається |
| `slug` | string | ні | на момент публікації; унікальний (version, slug, locale) |
| `locale` | string | ні | |
| `is_home` | boolean | ні | |

### WebsiteProvisioning (`website_provisionings`), задача; патерн application_provisioning

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | так | null, доки етап WEBSITE задачі `storefront_provisioning` не створив сайт |
| `workflow_name` | string | ні | вид задачі: `storefront_provisioning`, `storefront_migration_tier`, `storefront_domain_subdomain`… (§3) |
| `state` | string | ні | поточний етап, `storefront_provisioning_states` |
| `status` | string | ні | статус поточного етапу, `storefront_provisioning_statuses`, індекс |
| `details` | string (JSON) | так | `{"input": {...}, "message": "..."}`: запит для повтору й останній підсумок |
| `start_date`, `end_date` | timestamp | так | прийнято; востаннє зупинилась (OK або FAILED) |

Як у meta4dev: задача проходить етапи, кожен етап це окремий запуск (WebsiteProvisioningLog) зі своїм `state` і `workflow_name`; `state`/`status` задачі дорівнюють етапу, що виконується або зупинився. Задача в черзі: `status = IN_PROGRESS`, у запуску `start_date` ще null. Відкат provisioning (PoC `rolled_back`): невдалий запуск лишається FAILED, задача отримує `state = DEPROVISION`, створюється запуск `storefront_deprovisioning` (DEPROVISION) з кроками `release_subdomain`, `delete_website`, і `status` задачі стає статусом цього запуску (OK: прибрано). Повтор задачі зі `state = DEPROVISION` заборонено (PoC `ConflictError ... was rolled back`).

Одна активна задача на сайт: перевірка в оркестраторі в транзакції (або partial unique index на `website_fcp_id` для IN_PROGRESS).

### WebsiteProvisioningLog (`website_provisioning_logs`), запуск; патерн provisioning_log

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website_provisioning` → `website_provisioning_fcp_id` | WebsiteProvisioning | так | null для миттєвої операції |
| `website` → `website_fcp_id` | Website | так | |
| `workflow_name` | string | ні | `storefront_provisioning_website`, `storefront_publish`, `storefront_rollback`… (§3) |
| `state` | string | ні | етап, який виконав запуск |
| `status` | string | ні | IN_PROGRESS, OK, FAILED |
| `attempt` | int | ні | спроба етапу в задачі, від 1 |
| `publish_version` → `publish_version_fcp_id` | PublishVersion | так | створена (`storefront_publish`, `storefront_provisioning_publish`) або поставлена (`storefront_rollback`) |
| `based_on_publish_version` → `based_on_publish_version_fcp_id` | PublishVersion | так | що було живим до запуску |
| `page_revision` → `page_revision_fcp_id` | PageRevision | так | створена ревізія (`storefront_revision_restore`, `storefront_revision_generate`) |
| `details` | string (JSON) | так | `{"tier":{"from","to"}}`, `{"subdomain":{"from","to"}}`, `{"hostname"}` |
| `start_date`, `end_date` | timestamp | так | `start_date` null, доки запуск у черзі |

### WebsiteProvisioningLogDetail (`website_provisioning_log_details`), крок; патерн log_detail

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website_provisioning_log` → `website_provisioning_log_fcp_id` | WebsiteProvisioningLog | ні | |
| `identifier` | string | ні | snake_case, `storefront_step_identifiers` |
| `position` | int | ні | порядок кроку |
| `status` | string | ні | `storefront_provisioning_statuses` (той самий словник) |
| `content` | string (JSON) | так | `{"message": "..."}` |
| `start_date`, `end_date` | timestamp | так | повтор копіює виконані кроки з первісним часом |

### MediaAsset (`media_assets`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | так | null: спільна медіатека тенанта |
| `folder` | string | так | |
| `storage_key` | string | ні | унікальний; починається з `tenant_id` |
| `original_filename` | string | так | |
| `mime_type` | string | ні | |
| `size_bytes` | long | ні | |
| `width`, `height` | int | так | |
| `checksum` | string | так | SHA-256, індекс |
| `status` | string | ні | `storefront_media_statuses` |
| `variants` | jsonb | так | WebP/AVIF, ширини |
| `alt` | map&lt;string&gt; | так | за локаллю |
| `external` | map&lt;string&gt; | так | `storefront_media_asset_external` |

Блоки посилаються на медіа через `fcp_id` у пропсах (з URL для рендеру); це зміна схеми блоків, не таблиць.

**У PoC** (`@msf/data`, `MediaAsset` у `media.ts`): `id`, `tenantId`, `websiteId` (`null` для спільної медіатеки), `storageKey`, `originalFilename`, `mimeType`, `sizeBytes`, `width`, `height`, `checksum`, `status` (`PENDING`, `READY`, `FAILED`), `reason`, `alt`, `createdDate`. Статуси `UPLOADING` і `PROCESSING` зі словника зведено до `PENDING`; `variants` і `external` не збудовано. Записи лежать у `assets.json` поруч із файлами, не в `state.json` мока.

### PreviewLink (`preview_links`)

| Поле | Тип | Null | Примітки |
| --- | --- | --- | --- |
| `website` → `website_fcp_id` | Website | ні | |
| `page` → `page_fcp_id` | Page | так | null: увесь сайт |
| `scope` | string | ні | `storefront_preview_scopes` |
| `token_hash` | string | ні | SHA-256, унікальний |
| `label` | string | так | для кого |
| `valid_from` | timestamp | ні | ставить сервіс, зазвичай час створення |
| `valid_to` | timestamp | ні | після нього посилання не діє |
| `is_active` | boolean | ні | false: відкликано; хто й коли, в `audit_updated_by/at` |
| `last_used_date` | timestamp | так | |

Короткі 5-хвилинні токени PoC можуть лишатися без запису (підписаний токен); запис потрібен для довгоживучих і відкликаних.

### Redirect (`redirects`), опційно

`website`, `from_path` (унікальний на сайт), `to_path`, `status_code` int (301/302/307/308), `is_active`.

### FormSubmission (`form_submissions`)

`website`, `page` (null), `form_key` (id блоку Puck), `form_name` (читабельна назва форми з `displayName`), `locale`, `content` jsonb (значення полів; персональні дані, не логувати), `metadata` jsonb (referrer, utm, userAgent; персональні дані), `status` (`storefront_form_submission_statuses`). `status` NEW → READ при відкритті, SPAM для пастки (з порожнім `content`); `metadata` лише `referrer` без query й fragment та `userAgent` до 200 символів, IP не зберігається. Заявки живуть 12 місяців від створення, потім сервер їх стирає; власник може видалити одну заявку чи всі заявки форми лише з підтвердженням, видалення сайту стирає все, видалення форми зі сторінки заявок не стирає. Запис робить лише сервер вітрини із серверними правами; публічна роль не має ні читання, ні запису (змінює правило insert у §6: форма йде через маршрут вітрини, а не напряму в Hasura). Вкладка Submissions у CMS читає таблицю для членів робочої групи сайту.

## 3. Словники

| Словник | Значення |
| --- | --- |
| `storefront_serve_types` | DYNAMIC, STATIC |
| `storefront_tiers` | SHARED, DEDICATED |
| `storefront_template_categories` | SHOP, LANDING, BUSINESS, BLANK |
| `storefront_locales` | uk, en, pl (розширюється) |
| `storefront_domain_types` | SUBDOMAIN, CUSTOM |
| `storefront_domain_verification_statuses` | NOT_REQUIRED (SUBDOMAIN), PENDING, VERIFIED, FAILED |
| `storefront_domain_tls_statuses` | WILDCARD (SUBDOMAIN під wildcard-сертифікатом), PENDING, ISSUED, FAILED, EXPIRED |
| `storefront_page_revision_statuses` | DRAFT, PROVISION, IMPORTED (ті самі, що в artifact) |
| `storefront_page_revision_sources` | EDITOR, AGENT_GENERATED, TEMPLATE, RESTORE, IMPORT |
| `storefront_publish_version_statuses` | DRAFT, PROVISION, IMPORTED (ті самі, що в manifest) |
| `storefront_provisioning_states` | WEBSITE, PAGES, DOMAIN, PUBLISH, ROUTING, DEPROVISION, HARD_DEPROVISION |
| `storefront_provisioning_statuses` | IN_PROGRESS, OK, FAILED (задача, запуск і крок, як у meta4dev) |
| `storefront_step_identifiers` | create_website, clone_pages, assign_subdomain, publish, prepare_pool, switch_routing, release_pool, release_subdomain, convert, restore_revision, verify_dns, issue_tls, activate_domain, release_domain, generate_page, validate_page, export_static, delete_website, purge_website |
| `storefront_media_statuses` | UPLOADING, PROCESSING, READY, FAILED |
| `storefront_preview_scopes` | PAGE, WEBSITE, BLOCKS |
| `storefront_form_submission_statuses` | NEW, READ, ARCHIVED, SPAM |
| `storefront_website_external` (ключі) | strapiSpaceId, strapiProjectId, dedicatedPoolId |
| `storefront_domain_external` (ключі) | certificateId, dnsRecordId, cdnHostId |
| `storefront_media_asset_external` (ключі) | strapiMediaId, gcsGeneration |

`workflow_name` словника не має (як у meta4dev), перелік нижче.

### Статуси artifact/manifest: що означають для нас

| Значення | meta4dev | PageRevision | PublishVersion |
| --- | --- | --- | --- |
| DRAFT | ще редагується, не розгорнуто | вміст ще не входив у жодну версію публікації | версія збирається (сторінки ще додаються), стати живою не може |
| PROVISION | розгорнуто (входить у provisioned manifest) | входить щонайменше в одну версію публікації; `version` = перша така | зібрана й розгорнута, може бути поточною; яка саме жива, каже `Website.current_publish_version` |
| IMPORTED | завезено ззовні, не створено в редакторі | вміст перенесено зі Strapi | версію перенесено зі Strapi |

### Етапи (`state`)

Стиль як у meta4dev (INFRA, METADATA, SERVICE, APPLICATION_ARTIFACTS, DEPROVISION, HARD_DEPROVISION): етап це частина сайту, яку змінює запуск, а не вид дії.

| state | Кроки PoC і нові | Чому окремий етап |
| --- | --- | --- |
| WEBSITE | `create_website`, `convert` | Змінюють сам запис Website (створення, `serve_type`); аналог INFRA/METADATA: основа, без якої нема решти |
| PAGES | `clone_pages`, `restore_revision`, `generate_page`, `validate_page` | Пишуть Page/PageRevision; аналог APPLICATION_ARTIFACTS (ревізія = artifact) |
| DOMAIN | `assign_subdomain`, `release_subdomain`, `verify_dns`, `issue_tls`, `activate_domain`, `release_domain` | Змінюють Domain і DNS/TLS, зовнішні системи з власними відмовами |
| PUBLISH | `publish`, `export_static` | Створюють PublishVersion або рухають `current_publish_version` (і відкат версії теж: PoC пише його кроком `publish`); аналог розгортання manifest |
| ROUTING | `prepare_pool`, `switch_routing`, `release_pool` | Пул і маршрутизація хоста на runtime (tier); аналог SERVICE: де працює сайт |
| DEPROVISION | `release_subdomain`, `release_pool`, `delete_website` | Як у meta4dev: прибирання; відкат provisioning і видалення сайту (`deleted = true`) |
| HARD_DEPROVISION | `purge_website` | Як у meta4dev: фізичне видалення рядків і медіа після DEPROVISION (ретеншн, запит на видалення даних) |

### `workflow_name`

Вид операції. Meta4 пише його через крапку (`application.provisioning.infra`, `application.service.deploy`); у storefront через `_` за рішенням користувача, будова та сама: `storefront_<операція>[_<обʼєкт>]`, для етапу задачі `<задача>_<етап>`.

| `workflow_name` | Де | `state` | Кроки (`identifier`) | PoC |
| --- | --- | --- | --- | --- |
| `storefront_provisioning` | задача | WEBSITE → PAGES → DOMAIN (PoC: без PUBLISH, новий сайт лишається чернеткою) | (через запуски нижче) | Job `provision` |
| `storefront_provisioning_website` | запуск задачі | WEBSITE | `create_website` | |
| `storefront_provisioning_pages` | запуск задачі | PAGES | `clone_pages` | |
| `storefront_provisioning_domain` | запуск задачі | DOMAIN | `assign_subdomain` | |
| `storefront_provisioning_publish` | запуск задачі | PUBLISH | `publish` | У PoC провіженінг цього кроку вже не має; перша публікація це окремий запуск `publish` |
| `storefront_deprovisioning` | запуск задачі (відкат) або задача (видалення сайту) | DEPROVISION | `release_subdomain`, `release_pool`, `delete_website` | Job `rolled_back` |
| `storefront_deprovisioning_hard` | задача | HARD_DEPROVISION | `purge_website` | немає |
| `storefront_migration_tier` | задача й її запуск | ROUTING | `prepare_pool`, `switch_routing`, `release_pool` | Job/Run `migrate` |
| `storefront_domain_subdomain` | задача й її запуск | DOMAIN | `assign_subdomain`, `release_subdomain` | Job/Run `subdomain` |
| `storefront_domain_custom` | задача й її запуск | DOMAIN | `verify_dns`, `issue_tls`, `activate_domain` | немає |
| `storefront_domain_release` | задача й її запуск | DOMAIN | `release_domain` | немає |
| `storefront_export_static` | задача й її запуск | PUBLISH | `export_static` | немає |
| `storefront_revision_generate` | задача й її запуск | PAGES | `generate_page`, `validate_page` | Run `agent_generated` (ревізія) |
| `storefront_publish` | миттєвий запуск | PUBLISH | `publish` | Run `publish` |
| `storefront_rollback` | миттєвий запуск | PUBLISH | `publish` | Run `rollback` |
| `storefront_convert_serve_type` | миттєвий запуск | WEBSITE | `convert` | Run `convert` |
| `storefront_revision_restore` | миттєвий запуск | PAGES | `restore_revision` | новий (задача A) |
| `storefront_theme_update` | миттєвий запуск | WEBSITE | `theme` | Run `theme` (`PATCH /api/stores/:id { theme }`, зокрема від агента) |
| `storefront_settings_update` | миттєвий запуск | WEBSITE | `settings` | Run `settings` (`PATCH /api/stores/:id { settings }`) |

Задача з одним етапом має запуски з тим самим `workflow_name`, що й задача; повтор етапу це новий запуск з `attempt + 1`.

## 4. Патерни meta4dev → storefront

| meta4dev | storefront | Що взято |
| --- | --- | --- |
| `application_v1_manifests`: `version` "0.0.172", `revision` Int, `status` DRAFT/PROVISION/IMPORTED, `based_on_manifest_fcp_id` | `PublishVersion`: `version` "0.0.N", `revision` Int, `status` DRAFT/PROVISION/IMPORTED, `based_on_publish_version_fcp_id` | Номер і рядок версії, статус і його зміст, посилання на попередню |
| `artifact_v0_artifacts`: `version`, `revision`, `status` DRAFT/PROVISION/IMPORTED, `content`, `template_artifact_fcp_id` | `PageRevision`: `version`, `revision`, `status` (ті самі), `content`, `based_on_page_revision_fcp_id`; `Website.template_website_fcp_id` | Те саме; `content` jsonb замість String (рішення 8) |
| `application_provisioning_v1_application_provisionings`: `manifest_fcp_id`, `state` (етап), `status` IN_PROGRESS/OK/FAILED, `details`, `start_date`, `end_date` | `WebsiteProvisioning` (задача): `website_fcp_id`, `workflow_name`, `state` (етап), `status` IN_PROGRESS/OK/FAILED, `details`, `start_date`, `end_date` | Імена, значення статусів, `state` як етап; + `workflow_name` (вид задачі; у meta4dev задача лише одного виду) |
| `…_application_provisioning_logs`: `application_provisioning_fcp_id`, `workflow_name` `application.provisioning.infra`, `state` INFRA, `status`, `start_date`, `end_date` | `WebsiteProvisioningLog` (запуск): `website_provisioning_fcp_id`, `workflow_name` `storefront_provisioning_website`, `state` WEBSITE, `status`, `start_date`, `end_date` + `attempt`, версії, ревізія, `details` | Ті самі поля й значення; запуск на етап; FK на задачу nullable для миттєвих операцій; `_` замість `.` |
| `…_application_provisioning_log_details`: `application_provisioning_log_fcp_id`, `identifier` (`validate_meta_data_changed`), `status`, `content` `{ "message" }`, `start_date`, `end_date` | `WebsiteProvisioningLogDetail` (крок): ті самі поля + `position` | Повністю |
| Відкат: окремий запуск/provisioning зі `state` DEPROVISION або HARD_DEPROVISION і своїм статусом | Запуск `storefront_deprovisioning` (DEPROVISION) у тій самій задачі, задача переходить у `state = DEPROVISION` | Без окремого статусу ROLLED_BACK |
| `application_instance_v1_application_instances`: `application_provisioning_fcp_id`, `name`, `status` HEALTHY | не віддзеркалено | Знадобиться для реєстру пулів (ADR 0004) як окремий запис; на схему сайту не впливає |
| Ключі `fcp_id`, `tenant_id` Int, `audit_*`, `deleted`, `is_active`, `external` з ключем `<x>_external`, FK `<target>_fcp_id`, `start_date`/`end_date`, `valid_from`/`valid_to`, UPPER_CASE словники, таблиці snake_case у множині | Усі записи | Без змін; моменти поза аудитом `_date` |

## 5. Рішення

| # | Рішення | Чому (один рядок) | Ціна, якщо хибне |
| --- | --- | --- | --- |
| 1 | Website посилається на OMS SalesChannel (`sales_channel_fcp_id`, nullable, унікальне), сам каналом не є; колекцію бере з `SalesChannelCatalog` каналу | Канал і каталог (колекція + прайс + продавець) уже моделює OMS; tier, тема, сторінки не належать OMS | Якщо OMS вирішить «сайт = канал», поле лишається (1:1 уже є); якщо кілька сайтів на канал, знімається лише унікальність. Ціна: колекція за два стрибки, runtime кешує |
| 2 | Шаблон це той самий Website з `is_template` під тенантом платформи, не окремий запис Template | Шаблону потрібні ті самі сторінки, ревізії, тема, медіа, версії; клон це копіювання рядків одного типу; «зберегти як шаблон» тривіальне | Якщо шаблонам знадобляться власні поля (ціна, превʼю), вони додаються nullable-колонками в Website (`template_category` уже є). Ізоляція: виняток у правах на читання `is_template = true` (див. §6), тест на запис у шаблон чужим тенантом обовʼязковий |
| 3 | Поточна версія це FK `Website.current_publish_version_fcp_id`, а не прапорець на версії | Відкат = один UPDATE одного рядка (атомарно без транзакції на два рядки); не буває двох «поточних»; публічна роль бере живу версію одним join | Якщо потрібна історія «що коли було живим», вона вже є в журналі (`storefront_publish`/`storefront_rollback` з `publish_version` і `based_on`); прапорець довелося б підтримувати partial unique index |
| 4 | PublishVersionPage посилається на ревізію, а не копіює `content` | Ревізії незмінні, тож посилання рівносильне копії; незмінена сторінка не дублюється; статус сторінки = порівняння `fcp_id` ревізій, без порівняння JSON | Ревізію в будь-якій версії не можна видаляти чи архівувати (ретеншн мусить це враховувати); публічна роль читає `page_revisions` через звʼязок (правило складніше) |
| 5 | Знімок теми це jsonb у PublishVersion, а чернетка в WebsiteTheme | Тема мала; знімок робить версію самодостатньою, відкат повертає й тему | Історію теми між публікаціями не видно; якщо знадобиться, ще один запис WebsiteThemeRevision без зміни решти |
| 6 | `based_on_page_revision` один для трьох випадків: попередня голова (EDITOR, AGENT), відновлена (RESTORE), ревізія шаблону (TEMPLATE) | Патерн `based_on` meta4dev; дає оптимістичне блокування збереження (based_on ≠ поточна голова → 409) | Щоб знайти «відновлено з», треба дивитися на `source = RESTORE`; якщо хтось хоче обидва посилання одночасно, додати поле |
| 7 | Відновлення ревізії створює нову ревізію (`source = RESTORE`), а не переставляє голову | Ревізії лише додаються, номери монотонні, історія не губиться, «скасувати відновлення» це ще одне відновлення | Більше рядків; немає |
| 8 | `PageRevision.content`, `PublishVersion.theme/settings`, `MediaAsset.variants` це jsonb; `details`/`content` журналу це String JSON | Puck-документ великий, валідується й може фільтруватися (ADR 0002); журнал читається лише цілим, як у meta4dev | Платформа підтвердила jsonb у формі `{"type":"string","logicalType":"json"}`; ризик знято |
| 9 | Job/Run/Step названо й побудовано як provisioning → log → log_detail з тими самими значеннями: `status` IN_PROGRESS/OK/FAILED, `state` етап (WEBSITE…ROUTING, DEPROVISION, HARD_DEPROVISION), вид у `workflow_name`, крок у `identifier`, повідомлення в `content {message}`; відкат це запуск DEPROVISION | Рішення користувача «такий самий неймінг як і в Hasura»: спільні екрани журналу, знання команди, жодних паралельних значень | Черга й виконання не розрізняються статусом (лише `start_date` запуску null); «відкочено» видно з `state = DEPROVISION`, а не зі статусу, тож екран і правило повтору дивляться на `state`. `workflow_name` у задачі це наше розширення (у meta4dev задача одного виду), прийняте |
| 10 | Піддомен живе в Domain (`domain_type = SUBDOMAIN`), а не полем Website | Один шлях резолвінгу хоста для піддоменів і власних доменів; звільнення мітки = soft delete | `Website.subdomain` PoC стає похідним (join); partial unique index на `hostname` обовʼязковий |
| 11 | Головний запис зветься Website (`websites`, `website_fcp_id`); застосунок і компонент лишаються `storefront` | Рішення користувача (ревізія 3): в інтерфейсі це «сайт», а не лише магазин; «store» плутався зі storefront-застосунком; у Hasura немає наявної сутності store чи site | Перейменування до першої міграції нічого не коштує; PoC API (`/api/stores`, `storeId`) перейменовується окремим кроком, до того адаптер мапить `storeId` → `website_fcp_id` |
| 12 | Website належить юрособі (`legal_entity_fcp_id`) і робочій групі (`workgroup_fcp_id`) з MDM, обидва nullable лише через шаблон | Продаж, замовлення й податки ведуться від юрособи; робоча група визначає, хто керує сайтом і за якими прайсами й каталогами OMS працює (так і в каталозі: ціни й колекції мають `workgroup`) | Якщо один сайт має кілька юросіб чи груп, потрібна таблиця зв'язку замість двох FK; поки Q12 відкрите, одна юрособа на сайт |

### Звірка з дошками «Hasura» і «Mapping» (артефакт «MSF: структура даних»)

Взято з дошок без змін (з ревізії 2 також статуси журналу лише IN_PROGRESS/OK/FAILED і `state` як етап): префікс таблиць `fest_storefront_storefront_v0_`, імена `page_revisions`, `publish_versions`, `publish_version_pages`; PublishVersion за патерном Manifest, ревізія за патерном Artifact (`content`), журнал за патерном ApplicationProvisioning + Log + LogDetail (крок це `identifier`, помилка це `content { message }`); `fcp_id` uuid замість slug-id, `tenant_id` Int з `tenant_v0_tenants`, `audit_*` замість `createdAt/updatedAt`; товари читаються з OMS, а не копіюються.

| Де відрізняється | Дошка | Ця схема | Чому |
| --- | --- | --- | --- |
| Головний запис | `stores` | `websites` | Рішення користувача (ревізія 3): запис зветься Website |
| Імена журналу | `jobs`, `runs`, `run_steps` | `website_provisionings`, `website_provisioning_logs`, `website_provisioning_log_details` | Пізніша вимога: не вводити паралельних назв, коли в meta4dev є provisioning → log → log_detail; поля теж звідти (`state`, `status`, `workflow_name`, `identifier`, `content`, `start_date`, `end_date`) |
| `workflow_name` | `application.provisioning.infra` (крапки) | `storefront_provisioning_website` (підкреслення) | Рішення користувача: імена storefront через `_`; будова та сама |
| Статус PublishVersion | DRAFT = чернетка, PROVISION = жива версія | DRAFT = версія ще збирається, PROVISION = завершена й придатна стати живою; жива лише та, на яку вказує `Website.current_publish_version` | Якщо «живість» у статусі, відкат міняє два рядки й можливі дві PROVISION; вказівник робить відкат одним UPDATE (рішення 3) |
| Чернетка сторінки | Revision це чернетка зі статусом DRAFT | Ревізія DRAFT, доки не увійшла в публікацію, потім PROVISION з `version`; чернетка сторінки це ревізія з найбільшим `revision` | Статус ревізії показує, чи вона колись була опублікована, що потрібно для історії сторінки (задача A) |
| Домен | Поки поле `subdomain` у записі сайту, бо аналога нема | Окремий запис Domain (SUBDOMAIN і CUSTOM) | Власні домени в кандидатах (roadmap §6); поле довелося б потім переносити, тобто міняти схему |
| Сторінка | Окремої таблиці сторінок немає (сторінка = slug у ревізії) | Запис Page | Потрібен стабільний id для історії, перейменування slug, локалей (`locale_group_id`), прав і `PublishVersionPage.page` |
| Сайт ↔ Application | Сайт це Application або ApplicationInstance, «не збігається» | Website власний запис; ApplicationInstance не віддзеркалено | Згодні з дошкою: Application це продукт для тенантів, не сайт; ApplicationInstance знадобиться хіба для реєстру пулів |
| Товари | `oms_product_v1_products`, `product_collection_items` через `collectionId` | Через `Website.sales_channel` → `SalesChannelCatalog.product_collection` | Каталог каналу несе ще прайс і продавця; колекція напряму обходила б OMS-канал |
| Нове, чого на дошках немає | | WebsiteTheme, MediaAsset, PreviewLink, Redirect, FormSubmission | Кандидати roadmap §6 і ADR 0002, щоб схема не мінялась при їх появі |

### Звірка з Hasura QA (2026-12-11, лише читання)

- Таблиць storefront у QA ще немає (1439 коренів, жодного `storefront`, `website` чи `page`): схема лишається ціллю.
- Формат підтверджено на живих таблицях (`fest_oms_oms_sales_channel_setup_v0_*`, `*_agent_runtime_v0_*`, `meta4dev_application_v1_manifests`): `fcp_id String!`, `tenant_id Int!` (у `manifests` nullable), `audit_created_at`/`audit_updated_at` `timestamptz`, `audit_*_by` і `audit_source` `String`, `deleted Boolean`, `external jsonb`, статуси `String`. Отже `external` (у нас `map<string>`) у Hasura буде `jsonb`; тип `locales` (`array<string>`) звірити після розгортання.
- Імена звʼязків: на батьківському боці перед `_<fk>_array` стоїть імʼя запису, а не таблиці (`saleschannelparticipant_sales_channel_fcp_id_array`); правило в шапці й імена в §6 виправлено.
- Самопосилання іменуються так само (`manifests_based_on_manifest_fcp_id_manifests`, `manifest_based_on_manifest_fcp_id_array`), тож `websites_template_website_fcp_id_websites`, `pagerevision_based_on_page_revision_fcp_id_array` тощо.
- Каталог OMS: колекція містить номенклатури, а не товари (`product_collection_items.nomenclature_fcp_id`), див. §1.

## 6. Ізоляція й права Hasura

Кожен рядок має `tenant_id`; для ролі члена тенанта всі записи мають правило select/update/delete `{tenant_id: {_eq: X-Hasura-Tenant-Id}}`, insert ставить `tenant_id` з сесії (`tenant_id()`), а колонки `tenant_id`, `is_template`, `current_publish_version_fcp_id`, `status`, `version` недоступні на запис тенанту: їх пише лише сервісна роль оркестратора й публікації. Виняток для шаблонів лише на читання: Website `{_or: [{tenant_id: {_eq: X-Hasura-Tenant-Id}}, {is_template: {_eq: true}, deleted: {_neq: true}}]}`, Page/PageRevision/WebsiteTheme/MediaAsset шаблону через звʼязок на `website.is_template`; запис у шаблони лише ролі `platform`. Публічна роль `storefront_public` ніколи не отримує id від браузера: runtime резолвить `Host` через Domain (лише `hostname`, `website_fcp_id`, `is_primary`, `redirect_to_primary` не видалених доменів активного сайту з не null `current_publish_version`) і далі ходить з `X-Hasura-Website-Id`, виставленим сервером; їй видно лише Website (колонки без `external`, `settings` через версію), PublishVersion `{website_fcp_id: {_eq: X-Hasura-Website-Id}, website_current_publish_version_fcp_id_array: {fcp_id: {_eq: X-Hasura-Website-Id}}}`, PublishVersionPage через цю версію, PageRevision `{publishversionpage_page_revision_fcp_id_array: {publish_version: <те саме правило>}}` (лише `content`), MediaAsset у статусі READY цього сайту, Redirect активні; FormSubmission публічна роль не бачить і не пише (заявку записує сервер вітрини сервісною роллю після перевірки схеми форми). Колонки `audit_*_by` публічній ролі закриті. Негативні тести на підміну `website_fcp_id` і `tenant_id` обовʼязкові до першого сайту (ADR 0002).

## 7. Мапінг PoC → схема

Ліва колонка це типи TS у `poc/packages/data/src/types.ts` і `jobs.ts`, права це запис і поле схеми. У PoC тип і поля лишаються `Store`/`storeId`, а API `stores` (`/api/stores/...`); перейменування PoC API на `websites` це окремий пізніший крок, до нього адаптер мапить `Store` → `Website`, `storeId` → `website_fcp_id`.

| PoC (`@msf/data`) | Запис.поле |
| --- | --- |
| тип `Store` | запис `Website` (`websites`) |
| `Store.id`, `storeId` у всіх типах | `Website.fcp_id`, FK `website_fcp_id` |
| `Store.tenantId` (`'tenant-a'`, `'platform'`) | `*.tenant_id` (Int тенанта Meta4; платформа це окремий Int з конфігу) |
| `Store.name` | `Website.name` |
| `Store.legalEntityId`, `Store.workgroupId` (нові поля PoC) | `Website.legal_entity_fcp_id`, `Website.workgroup_fcp_id` |
| `Store.layouts` (`Record<locale, { header, footer }>`), `PublishVersion.layouts` | у схемі ще немає місця ([§10](#10-відкриті-питання)); header and footer exist once per language, so the record needs a language key |
| `Store.homePageId` | `Page.is_home` (одна головна на сайт серед не видалених, §9) |
| `PublishVersion.homeSlug` | `PublishVersionPage.is_home` |
| `Store.shopEnabled`, `shopDisabled`, `supportsShop` | у схемі ще немає місця ([§10](#10-відкриті-питання)) |
| `PageTemplate` (`page-templates.ts`) | без запису: каталог у коді |
| `Store.isTemplate` | `Website.is_template` |
| `Store.subdomain` | `Domain.subdomain` (рядок SUBDOMAIN, не видалений) |
| `Store.settings` (`seo.titleTemplate`, `seo.description`; порожнє означає вбудоване) | `Website.settings` (jsonb); копіюється зі створеного з шаблону сайту |
| `Store.theme` (`SiteTheme`: `colors` групи з `source`, `neutrals`, `fonts`) | `WebsiteTheme.colors` і `neutrals` (+ `font_family`, `heading_font_family`, `logo_media_asset`); радіуси й відступи фіксовані токени, у темі їх немає |
| `Store.locales` | `Website.locales`, + `Website.default_locale` (у PoC мовою за замовчуванням є `locales[0]`, `defaultLocaleOf`). In PoC the value is a closed list (`SUPPORTED_LOCALES`: `uk`, `en`, `pl`, at most 5 per site, no duplicates), which is the dictionary `storefront_locales` |
| `Revision.locale`, `PublishVersion.pages[].locale`, `FormSubmission.locale` | `Page.locale`, `PublishVersionPage.locale`, `FormSubmission.locale`: every page, revision, published page and form message belongs to one language of the site; a slug is unique per `(website, locale)`, and no slug may be language-like (`en`, `pt-br`) |
| `Catalog` (`catalogs`) | OMS `product_collections` через `SalesChannelCatalog.product_collection` каналу сайту |
| `Product` (`products`, `collectionId`) | OMS `oms_product_v1_products` через `product_collection_items` і `nomenclatures`; ціна з `oms_price_v0_prices` |
| `StoreProduct` (`storeProducts`), `retiredProducts` | у схемі ще немає місця ([§10](#10-відкриті-питання)) |
| `ProductPrice` (`productPrices`: `storeId`, `productId`, `type` `SALE`/`COMPARE_AT`, `money` `{amount, currency}`) | Assumption, verify against QA: a row of `oms_price_v0_prices` (`price_value_decimal`, `currency`, `price_type`, `effective_date`) for the nomenclature. The platform price is copied into the site's records once, when the product is imported (or copied from another site); afterwards the site owns it and the platform's changes do not reach it. A product always has a `SALE` record; `COMPARE_AT` is optional and counts only when above the price. Whether `COMPARE_AT` is a `price_type` and what `sales_channel_catalogs.price_list_fcp_id` points at are still open ([catalog.md](catalog.md), gaps 4 and 7) |
| `Store.settings.currency`, `timeZone`, `contact`, `analytics`, `maintenance` | Inside `Website.settings` (jsonb); the PoC defaults the currency to `UAH`, and platform prices are read in the site's currency |
| `Order` (`orders`) | OMS `oms_order_v1_orders`; замовлення переходять в окремий застосунок |
| `deletedPages` | `Page.deleted` |
| `Store.serveType` `'dynamic'/'static'` | `Website.serve_type` DYNAMIC/STATIC |
| `Store.tier` `'shared'/'dedicated'` | `Website.tier` SHARED/DEDICATED |
| `Store.updatedAt/updatedBy` | `Website.audit_updated_at/by` |
| `Store.draftChangedAt` | `Website.draft_changed_date` |
| шаблон, з якого створено (у PoC не зберігається) | `Website.template_website` |
| `Revision.id/storeId/slug/locale` | `PageRevision.fcp_id`, `website` (`website_fcp_id`), `page` → `Page.slug/locale` |
| `Revision.data` | `PageRevision.content` |
| `Revision.source` `editor/agent_generated/template` | `PageRevision.source` EDITOR/AGENT_GENERATED/TEMPLATE (+ RESTORE, IMPORT) |
| `Revision.createdAt/createdBy` | `PageRevision.audit_created_at/by` |
| немає | `PageRevision.revision`, `version`, `status`, `based_on_page_revision` |
| сторінка (група ревізій за slug+locale), `PageSummary.title` | `Page` (`title`, `is_home`), title із `root.props.title` |
| `PageSummary.status` | обчислюється: голова ревізій ≠ / = `PublishVersionPage.page_revision` поточної версії; `removed` = Page.deleted і є в поточній версії |
| `PageSummary.version` | `PageRevision.version` ревізії з поточної версії |
| `PublishVersion.id/storeId/number` | `PublishVersion.fcp_id`, `website`, `revision` (+ `version` "0.0.N") |
| `PublishVersion.pages[{slug, locale, data}]` | `PublishVersionPage{slug, locale, page_revision → content}` |
| `PublishVersion.theme` | `PublishVersion.theme` |
| `PublishVersion.settings` | `PublishVersion.settings` |
| `PublishVersion.basedOnId` | `PublishVersion.based_on_publish_version` |
| `RevisionSummary.versions` | `PublishVersionPage.page_revision` → `PublishVersion.version` усіх версій, що використали ревізію |
| `StoreSummary.themeChanged` | обчислюється: `WebsiteTheme` ≠ `PublishVersion.theme` поточної версії |
| `StoreSummary.settingsChanged` | обчислюється: `Website.settings` ≠ `PublishVersion.settings` поточної версії |
| `versions[storeId].currentId` | `Website.current_publish_version` |
| `StoreSummary.*` | обчислюється (`profile` з `serve_type` + `tier`, `migratingTo` з активної задачі `storefront_migration_tier`) |
| `Job.id/storeId` | `WebsiteProvisioning.fcp_id`, `website` |
| `Job.kind` `provision/migrate/subdomain` | `WebsiteProvisioning.workflow_name` `storefront_provisioning` / `storefront_migration_tier` / `storefront_domain_subdomain` |
| `Job.status` | `WebsiteProvisioning.status` (+ `state`: поточний етап; `rolled_back` див. нижче) |
| `Job` input (`JobInput`, `MigrateInput`, `SubdomainInput`) | `WebsiteProvisioning.details.input` |
| `Job.createdAt/finishedAt` | `start_date`/`end_date` |
| `Job.steps` | кроки останнього запуску задачі |
| `RunRecord.id/status/attempt/jobId` | `WebsiteProvisioningLog.fcp_id`, `status`, `attempt`, `website_provisioning` |
| `RunRecord.kind` `provision/publish/rollback/migrate/subdomain/convert/theme/settings` | `workflow_name` `storefront_provisioning_<етап>` (запуск на етап: website, pages, domain, publish) / `storefront_publish` / `storefront_rollback` / `storefront_migration_tier` / `storefront_domain_subdomain` / `storefront_convert_serve_type` / `storefront_theme_update` / `storefront_settings_update`; `state` за §3 |
| `RunRecord.versionId` / `fromVersionId` | `publish_version` / `based_on_publish_version` |
| `RunRecord.tier`, `RunRecord.subdomain` | `WebsiteProvisioningLog.details` |
| `RunRecord.createdAt/finishedAt` | `start_date`/`end_date` (+ `audit_created_by`) |
| `RunRecord.steps[{name, status, startedAt, finishedAt, error}]` | `WebsiteProvisioningLogDetail{identifier, status, start_date, end_date, content.message}` |
| статуси `pending`, `running` | IN_PROGRESS (у черзі: `start_date` запуску null) |
| статус `done` | OK |
| статус `failed` | FAILED |
| статус `rolled_back` (Job і RunRecord) | невдалий запуск лишається FAILED; задача `state = DEPROVISION`, новий запуск `storefront_deprovisioning` (DEPROVISION, кроки `release_subdomain`, `delete_website`) зі своїм статусом |
| `NO_ROLLBACK`, `retry` → `ConflictError ... was rolled back` | повтор заборонено, коли `state = DEPROVISION` |
| `domains.resolve(host)` | `Domain` за `hostname` → `website_fcp_id`, `tenant_id` |
| `POST /api/preview-links` (токен 5 хв) | без запису; довгоживучі в `PreviewLink` |
| `Image.src` у `HeroSection` та інших блоках | `MediaAsset` (`fcp_id` + URL варіанта у пропсах) |
| `Image.src` + `Image.mediaId`, `backgroundImage` | `MediaAsset`: `src` це `/media/<storageKey>`, `mediaId` це `id`; розміри й `alt` рендер бере із запису |
| `createUpload` → `PUT` → `complete` (`MediaStorage`) | підписане посилання GCS, перевірка вмісту, `status = READY` |

## 8. Що змінити в моку `@msf/data`

Усі зміни додаткові; імена в TS лишаються camelCase і lowercase, перетворення в UPPER_CASE робить майбутній Hasura-адаптер.

1. `Revision`: додати `number` (послідовний на сторінку від 1), `basedOnId?`, `status: 'draft' | 'provision' | 'imported'`, `version: string | null`; `source` розширити `'restore'`. `normalize()` нумерує старі ревізії за `createdAt` у межах (сайт, slug, locale), ставить `status`/`version` за наявними версіями.
2. `PublishVersion`: додати `version` (`0.0.N`, зараз обчислюється в `history.ts`), `basedOnId: string | null`; у `pages` додати `revisionId` (дані поки лишити, щоб не міняти `getPublished`). Публікація ставить ревізіям, що увійшли, `status: 'provision'` і `version`, якщо його ще немає. `currentId` уже є вказівником, як `Website.current_publish_version`.
3. `PageSummary.status`/`version`: рахувати порівнянням `revisionId` голови з `revisionId` у поточній версії, а не порівнянням JSON.
4. `RunRecord`: `RunKind` + `'restore_revision'` (+ крок `restore_revision`; адаптер мапить у `workflow_name` `storefront_revision_restore`, `state` PAGES); `fromVersionId` перейменувати на `basedOnVersionId` (або лишити й мапити); додати `revisionId?`; у кроках `error` лишається, адаптер кладе його в `content.message`.
5. `saveDraft(..., opts?: { basedOnId?: string })`: якщо `basedOnId` переданий і не дорівнює поточній голові, `ConflictError` (409). Редактор передає id ревізії, яку відкрив.
6. Стабільний id сторінки: зараз сторінка це ключ `slug + locale`; додати `pageId` у `Revision` (для seed і старих файлів генерувати в `normalize()`), щоб історія не губилась, коли зʼявиться перейменування slug.

### Задача A: історія версій сторінки (список ревізій і відновлення)

Методи PoC лишають імена `storeId` і шляхи `/api/stores` (перейменування API окремим пізнішим кроком, §7); у схемі `storeId` це `website_fcp_id`.

`DataStore.pages`:

```ts
listRevisions(tenantId: string, storeId: string, slug: string, locale: string):
  Promise<{ id: string; number: number; source: Revision['source']; status: Revision['status'];
            version: string | null; basedOnId?: string; createdAt: string; createdBy?: string;
            isDraft: boolean; isLive: boolean }[]>;   // новіші першими, без data
getRevision(tenantId: string, storeId: string, revisionId: string): Promise<Revision>;
restoreRevision(tenantId: string, storeId: string, revisionId: string, actor?: string,
                opts?: { basedOnId?: string }): Promise<Revision>;
```

- `isDraft`: найбільший `number`; `isLive`: `revisionId` цієї сторінки в поточній версії.
- `restoreRevision` перевіряє власника й те, що ревізія належить цій сторінці сайту (пошук лише серед власних ключів, `own()`), копіює `data` у нову ревізію `{ source: 'restore', basedOnId: revisionId, number: max + 1, status: 'draft' }`, оновлює `draftChangedAt`, пише миттєвий запуск `restore_revision` (`revisionId`, крок `restore_revision`, статус `done`). У схемі це WebsiteProvisioningLog `{ workflow_name: storefront_revision_restore, state: PAGES, status: OK, attempt: 1, page_revision_fcp_id: <нова>, website_provisioning_fcp_id: null }` з одним кроком `{ identifier: restore_revision, position: 1, status: OK, content: "{\"message\":\"Restored revision 3 as 7\"}" }`. Відновлення живої ревізії допустиме (це скасування чернетки). Відновлює лише чернетку; щоб стало живим, потрібна публікація.
- Видалення сторінки м'яке (`Page.deleted = true`, ревізії лишаються). У PoC мітка це запис `deletedPages[pageKey] = true` у файлі стану (поруч із `pages`, `normalize()` додає порожній запис у старих файлах); ревізії лежать під тим самим ключем. Видалена сторінка для чернетки відсутня: `storePages`, голови публікації, `pages.list` (рядки чернетки), `getDraft`/`saveDraft`/`listRevisions`/`getRevision`/`restoreRevision` дають 404, як раніше. `pages.list` повертає її як `removed`, поки вона в живій версії.
- `restorePage(tenantId, storeId, slug, locale, actor?)` лише для сторінки, що ще є в живій версії і видалена: або з міткою `deleted`, або без списку ревізій (старий файл стану, де `remove` їх скинув); інакше 404 (видалена й вже не жива лишається видаленою). Без списку ревізій створюється голова з номером 1 і без `basedOnId`. Створює нову голову `{ source: 'restore', basedOnId: <ревізія сторінки в живій версії>, number: max + 1, status: 'draft' }` з копією її `data`, знімає мітку `deleted`, оновлює `draftChangedAt`, пише миттєвий запуск `restore_revision` (як `restoreRevision`). Статус після цього `published`, бо дані збігаються з живими. Якщо ревізії живої версії вже немає (старий файл стану), копіюється знімок сторінки з версії.
- `StoreSummary.draftVersion` виводиться зі стану, а не з часу: він заданий, якщо хоч одна сторінка не `published` (`new`, `changed`, `removed`) або тема чернетки відрізняється від живої (або живої версії немає); тож після вибіркової публікації він лишається, поки є що публікувати.
- Створення сторінки з тим самим slug, поки стара видалена, знімає мітку й зберігає стару історію: нова голова це свіжа ревізія з номером max+1, тож нумерація не збивається, а ревізії, на які посилається жива версія, не втрачаються (ADR 0006). Статус `changed`/`new` за звичайним правилом. 409 тут вводити не стали, бо адмінка вже покладається на повторне створення, а відновлення це окрема дія. `restorePage` копіює дані зі знімка живої версії (результат `validatePage`), а не сирі дані ревізії, тож після відновлення статус `published`; якщо живої ревізії вже немає, у запуску немає `revisionNumber`.
- Після публікації без видаленої сторінки вона вже не жива: ревізії лишаються у сховищі й недосяжні, поки сторінки немає в жодній версії, на яку можна відкотити (списку таких сторінок немає). Після відкату всього сайту до версії, де сторінка ще є, вона знову `removed`, і `restorePage` працює. Файли стану до цієї зміни не мають міток: сторінки, видалені раніше, втратили історію, мігрувати нічого.

REST:

| Метод і шлях | Відповідь |
| --- | --- |
| `GET /api/stores/:id/pages/:slug/revisions?locale=` | список вище |
| `GET /api/stores/:id/pages/:slug/revisions/:revisionId` | ревізія з `data` (для превʼю й порівняння) |
| `POST /api/stores/:id/pages/:slug/revisions/:revisionId/restore` `{ basedOnId? }` | 201 нова ревізія; 404 чужа/не тієї сторінки; 409 якщо `basedOnId` не голова |
| `POST /api/stores/:id/pages/:slug/restore?locale=` | 201 нова ревізія (`restore`) видаленої, але живої сторінки; 404 не видалена, невідома або вже не жива; 403 чужий тенант |

Той самий запит у Hasura (імена звʼязків за правилом meta4dev, звірити після деплою):

```graphql
query PageRevisions($page: String!) {
  fest_storefront_storefront_v0_page_revisions(
    where: { page_fcp_id: { _eq: $page } }
    order_by: { revision: desc }
  ) {
    fcp_id revision version status source based_on_page_revision_fcp_id
    audit_created_at audit_created_by
  }
}
```

Відновлення в цілі робить сервіс (не тенант напряму): insert ревізії з `source: RESTORE`, `based_on_page_revision_fcp_id`, `revision = max + 1`, `status: DRAFT` і запуск `storefront_revision_restore` (PAGES, OK) у журналі в одній транзакції.

### Languages: `DataStore.locales`

A site's languages live in `Store.locales` (the first is the default one). Four methods, all owner-only (another tenant gets `ForbiddenError`), return the list of `LocaleSummary { locale, name, isDefault, pages, published }` (`pages`: drafts of the language, `published`: its pages in the live version):

- `locales.list(tenantId, storeId)`.
- `locales.add(tenantId, storeId, { locale, copyFrom? })`: the language must be on the closed list, not already on the site, and the site must stay within 5 languages. `copyFrom: true` copies the default language's pages (and header and footer) as independent drafts; without it the language gets drafts of `404` and, for a site with a shop, of the system pages, from its own texts, and the default language's header and footer. Nothing is published.
- `locales.setDefault(tenantId, storeId, locale)`: the language needs a home page, and a published one when the site is live; it moves to the front of `locales`.
- `locales.remove(tenantId, storeId, locale, confirm)`: `confirm` must be exactly `true`; the default language cannot be removed. It erases the language's drafts, revisions, pages and header and footer, also from earlier published versions; form submissions stay until their retention ends.

Every other method that takes a `locale` (`pages.create`, drafts, revisions, rename, duplicate, publish) refuses a language the site does not have («This language is not on your site»); `normalize()` turns a state with the old single `layout` into `layouts` of the default language. In Hasura the writes are the `Website.locales` and `default_locale` columns plus the `Page` rows of the language; `remove` needs its own permission and a confirmation, as for other destructive actions.

### Site settings: `SiteSettings` and `getLiveSettings`

`Store.settings` (`Website.settings`, jsonb) has these parts, all optional except `seo`; a state without them reads as before:

| Part | Values | Notes |
| --- | --- | --- |
| `seo` | `titleTemplate`, `description` | empty means the built-in text |
| `currency` | one of `UAH`, `EUR`, `USD`, `PLN`, `GBP` (`CURRENCIES`) | `UAH` when unset; refused once the site has an order (`Order` has no currency); prices with their own currency are not converted |
| `timeZone` | one of `TIME_ZONES` (`UTC` and IANA zones, 53) | `UTC` when unset; used by the CSV export of submissions |
| `contact` | `email`, `phone` | shown only through `Text` sources `site.email`, `site.phone` |
| `analytics` | `ga4Id` (`G-…`), `gtmId` (`GTM-…`), `metaPixelId` (15 or 16 digits), `searchConsole` (the verification code) | ids only, matched against exact patterns; there is no field for code; a pasted Search Console meta tag is reduced to its code |
| `maintenance` | `enabled`, `text` (up to 300 characters) | acts from the published version only |

`parseSettingsPatch` takes a patch by part, checks every level against a list of allowed keys (also rejecting `__proto__`, `constructor`, `prototype`), and `null` or an empty string clears a field; `settingsOrDefault` keeps the new parts. The settings travel with the publish version (`settings: false` keeps the live ones) and a rollback restores them. `pages.getLiveSettings(storeId)` returns the settings of the live version, or `null` while nothing is published; like `getPublished` it takes no tenant, because the public site and the proxy find the site by host.

## 9. Обмеження поза мета-тегами

Мета-теги прикладу не виражають складених унікальностей і partial index; їх треба додати міграцією або перевіркою сервісу:

- `pages (website_fcp_id) where is_home and deleted is not true`: одна головна на сайт
- `pages (website_fcp_id, locale, slug) where deleted is not true`
- `page_revisions (page_fcp_id, revision)`; `publish_versions (website_fcp_id, revision)`
- `publish_version_pages (publish_version_fcp_id, locale, slug)`
- `domains (hostname) where deleted is not true`; один `is_primary` на сайт
- `redirects (website_fcp_id, from_path) where deleted is not true`
- одна задача IN_PROGRESS на сайт (`website_provisionings (website_fcp_id) where status = 'IN_PROGRESS'`)

## 10. Відкриті питання

0. **Юрособа й робоча група сайту.** Назви компонентів MDM (`ai.festcloud.model.tenant.fest.mdm.legal_entity.LegalEntity`, `…workgroup.Workgroup`) виведені з коренів GraphQL, не з живого опису: звірити. Правило «non-template: обидва поля задані» і «продавець каналу = юрособа сайту» не виражаються мета-тегами, тому це перевірка застосунку чи міграція. Права: чи видно сайт лише учасникам його робочої групи (додатково до `tenant_id`) і як це узгоджується з ролями Hasura; рішення до першої міграції.

Питання ревізії 2 закрито в ревізії 3: назва запису (Website), jsonb (підтверджено), корінь GraphQL і імена звʼязків (прийнято), `workflow_name` у WebsiteProvisioning (прийнято).

1. **Header і footer сайту.** PoC зберігає їх один раз на сайт **і на мову** (`layouts`) і в чернетці, і в знімку версії ([ADR 0011](decisions/0011-site-layout-and-editor-chrome.md)); `PageRevision.content` у PoC їх не містить. Схемі бракує поля чи запису для чернетки layout і його знімка в `PublishVersion`, зараз також із ключем мови (наприклад, `locale` у такому записі).
2. **Магазин сайту.** PoC тримає `Store.shopEnabled`, `shopDisabled`, у шаблону `supportsShop`, а товари сайту (власні й перекриття товарів платформи, `hidden`) у `storeProducts`. У схемі цьому відповідає лише `Website.sales_channel_fcp_id`; бракує прапорців магазину й запису товару сайту (або його місця в OMS). Головну сторінку покриває `Page.is_home` і `PublishVersionPage.is_home`.
3. **Перейменування сторінки.** PoC уже міняє slug неопублікованої сторінки, переносячи ревізії під новий ключ; у схемі це оновлення `Page.slug` (пункт 6 [§8](#8-що-змінити-в-моку-msfdata) про `pageId` лишається).
4. **PENDING у статусах домену.** `storefront_domain_verification_statuses` і `storefront_domain_tls_statuses` ще мають PENDING, тоді як журнал задач перейшов на IN_PROGRESS (meta4dev). Це життєвий цикл зовнішнього ресурсу (DNS, сертифікат), а не запуску, тож PENDING може лишитися; вирішити разом із задачею `storefront_domain_custom`.
