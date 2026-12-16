# Multi-storefront: документація

Статус на 2026-12-16, гілка `feat/fsf-poc-v2`.

## Документи

| Документ | Хто читає | Що всередині |
| --- | --- | --- |
| [product-requirements.md](product-requirements.md) | Продукт, замовник | Мета й потік користувача, ролі, обсяг першої версії й що поза ним, що ще потрібно, нефункціональні вимоги |
| [architecture.md](architecture.md) | Розробники, почати звідси | Що збудовано: компоненти, модель даних, журнал і задачі, розміщення й кеш, API, безпека, адмінка; цільова архітектура окремим розділом |
| [data-model.md](data-model.md) | Розробники, архітектори | Цільова схема даних (компонент `storefront` за конвенціями Hasura), мапінг PoC → схема; машинна версія в [schema/](schema/) |
| [catalog.md](catalog.md) | Розробники, продукт | Каталог магазину: що є в OMS на QA, як це робив Strapi, рекомендована організація, власна таблиця залишків, відкриті запитання (чернетка) |
| [agent.md](agent.md) | Розробники, PM | План AI-агента: панель справа, створення й редагування сайтів, підключення через локальний Claude Code CLI, рішення про публікацію |
| [roadmap.md](roadmap.md) | Усі, хто планує | Фази й стан, що не збудовано, дефекти PoC, гіпотези H1–H7, відкриті питання, кандидати на розвиток |
| [operations/local-dev.md](operations/local-dev.md) | Розробники | Запуск, порти, змінні середовища, seed, тести |
| [decisions/](decisions/) | Ті, хто питає «чому так» | ADR, незмінний журнал рішень: [0001 редактор](decisions/0001-site-editor.md), [0002 Hasura замість Strapi](decisions/0002-content-store.md), [0003 агент](decisions/0003-agent-page-generation.md), [0004 рівні розгортання](decisions/0004-deployment-tiers.md), [0005 тип обслуговування](decisions/0005-serve-type-and-profiles.md), [0006 модель даних](decisions/0006-data-model-meta4-conventions.md), [0008 агент і публікація](decisions/0008-agent-publishes-after-confirmation.md), [0007 вибіркова публікація і відкат](decisions/0007-selective-publish-and-rollback.md), [0010 native editor](decisions/0010-native-editor-vs-iframe.md), [0011 site layout and editor chrome](decisions/0011-site-layout-and-editor-chrome.md), [0012 ready site header and footer blocks](decisions/0012-site-header-and-footer-blocks.md) |
| [open-questions/](open-questions/) | Ті, хто приймає рішення | Відкриті питання без ухваленого рішення: [сирий JS і динаміка на сторінках](open-questions/raw-js-and-dynamics.md) |
| [superpowers/specs/](superpowers/specs/) і [superpowers/plans/](superpowers/plans/) | Розробники | Дизайни й плани реалізації; поточні: [нова палітра блоків](superpowers/plans/2026-12-14-blocks-palette-v2.md), [фаза 11: готові шапка й підвал](superpowers/plans/2026-12-15-phase-11-site-header-footer.md) (виконана в `poc/`, результати, таблиця захистів і відомі прогалини в кінці плану), [адмінка сайту v2](superpowers/plans/2026-12-14-site-admin-v2.md), [фаза 0: схема й токени](superpowers/plans/2026-12-14-phase-0-schema-and-tokens.md) (виконана в `poc/`, відкриті пункти в кінці плану), [фаза 2: базові елементи й медіа](superpowers/plans/2026-12-15-phase-2-base-elements-and-media.md) (виконана в `poc/`, результати в кінці плану) |
| UI-артефакти | Продукт, дизайн, розробники | [Екрани адмінки й редактора](https://claude.ai/artifact/WPEFcWacrZMVGSAkXAW4YX) (публічний), [структура даних і ендпойнти](https://claude.ai/artifact/Lc95faJaov3VhGYv7VwnQ1) (приватний) |
| [design-gaps/](design-gaps/) | Продукт, розробники | Блоки й можливості, яких бракує для макетів замовників: [Piana Vishnia](design-gaps/piana-vishnia.md) |
| [reference/](reference/) | Ті, хто інтегрує | Довідки про Meta4, Strapi і фронт `msf_pv`, нотатки про кастомний JS на платформах |

## Код

| Де | Що |
| --- | --- |
| `poc/packages/block-schema` | Схема блоків і валідація сторінки |
| `poc/packages/blocks` | React-компоненти блоків і конфіг Puck |
| `poc/packages/editor` | Оболонка редактора (Puck без iframe) і превʼю сторінки |
| `poc/packages/data` | Мок-шар даних, задачі, seed, шаблони сторінок |
| `poc/apps/storefront` | Next.js: публічні сайти, превʼю, API |
| `fest/meta4`, `apps/storefront-cms` | Low-code сторінки адмінки Meta4 і remote з блоками редактора та превʼю (окремий репозиторій) |

Докладно про кожен компонент: [architecture.md §1](architecture.md#1-огляд-і-компоненти); гілки й коміти: [§11](architecture.md#11-що-де-живе).

## Швидкий старт

[operations/local-dev.md](operations/local-dev.md#запуск).
