# ADR 0006: модель даних за конвенціями Meta4

Статус: **прийнято як основу**, 2026-12-08. Схема: [data-model.md](../data-model.md), машинна версія [schema/storefront.data-component.json](../schema/storefront.data-component.json). У PoC ще не застосовано: мок-шар `@poc/data` переходить на неї поступово, починаючи з історії ревізій сторінки.

## Контекст

PoC зберігає дані в JSON-файлі з власними іменами (`Store`, `RunRecord`, статуси `pending`/`done`/`rolled_back`). Ціль це Hasura в Meta4 ([ADR 0002](0002-content-store.md)), де таблиці описуються компонентом даних (записи у форматі Avro з мета-тегами), мають спільні поля й імена, а журнал провіженінгу застосунків уже має усталену форму (`application_provisionings` → `…_logs` → `…_log_details`). Щоб не переробляти модель при переході на Hasura, схему треба зафіксувати зараз і будувати PoC на ній.

## Рішення

- Модель описується компонентом даних `storefront` у форматі Meta4; таблиці `fest_storefront_storefront_v0_<множина>`.
- Імена й набори значень як у Hasura (meta4dev): `fcp_id`, `tenant_id`, `audit_*`, `deleted`, `is_active`, `external`; зовнішні ключі `<ціль>_fcp_id`; дати `*_date`; значення словників великими літерами.
- Головний запис зветься **Website** (`websites`, `website_fcp_id`). Він посилається на канал продажу OMS і бере колекцію товарів з каталогу каналу. Також Website належить юрособі й робочій групі MDM (`legal_entity_fcp_id`, `workgroup_fcp_id`; обидва nullable лише через шаблони).
- Ревізії сторінки (`PageRevision`) за зразком артефакту, версії публікації (`PublishVersion`) за зразком маніфесту: `version` «0.0.N», `revision`, `status` `DRAFT | PROVISION | IMPORTED`, `based_on_<x>_fcp_id`. Поточна версія це вказівник `Website.current_publish_version_fcp_id`.
- Задачі й журнал за зразком провіженінгу: `WebsiteProvisioning` → `WebsiteProvisioningLog` → `WebsiteProvisioningLogDetail`; статуси лише `IN_PROGRESS | OK | FAILED`; `state` це етап, тип операції у `workflow_name`; імена через `_` (`storefront_publish`, `create_website`).
- Відновлення ревізії створює нову ревізію (`source = RESTORE`), історія лише доповнюється.
- Вміст сторінки, знімок теми й варіанти медіа це jsonb.

## Наслідки

- Мок-шар PoC і його API поки кажуть `stores`/`storeId`; перейменування API на `website` це окремий крок.
- Відкат створення сайту не статус, а окремий запуск зі `state = DEPROVISION`; інтерфейс виводить «відкочено» з етапу.
- Ревізії, використані в будь-якій версії, не можна видаляти.
- Унікальності, яких не виражають мета-теги (сторінка в межах сайту й локалі, хост домену, одна активна задача на сайт), потребують окремих міграцій ([data-model.md](../data-model.md), §9).
- Відкрито: статуси перевірки домену й TLS досі мають `PENDING` як життєвий цикл зовнішнього ресурсу.
