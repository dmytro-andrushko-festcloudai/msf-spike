# Multi-storefront

Платформа, де кожен тенант Meta4 (та його члени) отримує вебсайт-магазин автоматично: реєстрація, CMS/OMS/CRM, колекція товарів, домен, шаблон, редактор і генерація сторінок агентом.

| Документ | Що всередині |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Архітектура, розгортання магазину, фази, відкриті питання |
| [docs/decisions/0001-site-editor.md](docs/decisions/0001-site-editor.md) | ADR: редактор сторінок (Puck у `msf_pv` + iframe в Meta4) |
| [docs/decisions/0002-content-store.md](docs/decisions/0002-content-store.md) | ADR: власна база Hasura замість Strapi |
| [docs/decisions/0003-agent-page-generation.md](docs/decisions/0003-agent-page-generation.md) | ADR: агент генерує сторінки з наявних блоків |
| [docs/poc/report.md](docs/poc/report.md) | Звіт PoC: вердикти H1–H7, докази, що PoC не доводить, як запустити |
| [docs/poc/measurements.json](docs/poc/measurements.json) | Виміри H4: Base UI проти MUI (JS, LCP, TBT; Lighthouse) |
| [docs/meta4-reference.md](docs/meta4-reference.md) | Довідка про Meta4 |
| [docs/strapi-reference.md](docs/strapi-reference.md) | Довідка про Strapi |
| [docs/storefront-frontend-reference.md](docs/storefront-frontend-reference.md) | Довідка про Next.js-фронт `msf_pv` |

Статус: **чернетка; PoC на мок-даних завершено** (код у `poc/`, гілка `feat/poc`; remote Meta4 у гілці `feat/storefront-poc` worktree `fest/meta4-storefront-poc`, не запушено). Документи описують запропонований напрямок; що з нього перевірено PoC, сказано у [звіті](docs/poc/report.md).
