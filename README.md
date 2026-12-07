# Multi-storefront

Платформа, де кожен тенант Meta4 (та його члени) отримує вебсайт-магазин автоматично: реєстрація, CMS/OMS/CRM, колекція товарів, домен, шаблон, редактор і генерація сторінок агентом.

| Документ | Що всередині |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Архітектура, розгортання магазину, фази, відкриті питання |
| [docs/decisions/0001-site-editor.md](docs/decisions/0001-site-editor.md) | ADR: редактор сторінок (Puck у `msf_pv` + iframe в Meta4) |
| [docs/decisions/0002-content-store.md](docs/decisions/0002-content-store.md) | ADR: власна база Hasura замість Strapi |
| [docs/decisions/0003-agent-page-generation.md](docs/decisions/0003-agent-page-generation.md) | ADR: агент генерує сторінки з наявних блоків |
| [docs/meta4-reference.md](docs/meta4-reference.md) | Довідка про Meta4 |
| [docs/strapi-reference.md](docs/strapi-reference.md) | Довідка про Strapi |
| [docs/storefront-frontend-reference.md](docs/storefront-frontend-reference.md) | Довідка про Next.js-фронт `msf_pv` |

Статус: **чернетка, spike**. Документи описують запропонований напрямок, а не реалізоване.
