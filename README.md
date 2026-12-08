# Multi-storefront

Spike платформи, де кожен тенант Meta4 автоматично отримує вебсайт: магазин або простий сайт, з шаблону, з редактором сторінок і генерацією агентом. Тут архітектура, рішення і PoC на мок-даних (`poc/`). Поточна гілка: `feat/sites`.

| Документ | Що всередині |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Почати звідси: компоненти, модель даних, журнал і задачі, розміщення, API, адмінка, запуск, тести, рішення, що не збудовано, що де живе |
| [docs/decisions/](docs/decisions/) | ADR: [0001 редактор](docs/decisions/0001-site-editor.md), [0002 Hasura замість Strapi](docs/decisions/0002-content-store.md), [0003 агент](docs/decisions/0003-agent-page-generation.md), [0004 рівні розгортання](docs/decisions/0004-deployment-tiers.md) |
| [docs/reference/](docs/reference/) | Довідки про Meta4, Strapi і фронт `msf_pv` |

Запуск: `cd poc && npm install && npm test`, потім `cd apps/storefront && npm run dev` і відкрити `http://store-a.localhost:3100`. Докладно в [architecture.md §8](docs/architecture.md#8-локальний-запуск).
