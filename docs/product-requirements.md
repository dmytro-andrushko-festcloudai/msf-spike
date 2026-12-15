# Multi-storefront: вимоги до продукту

Статус на 2026-12-14. Що треба продукту; як це збудовано зараз: [architecture.md](architecture.md); фази й прогрес: [roadmap.md](roadmap.md).

## 0. Головні вимоги

Дві вимоги стоять над усіма іншими і в такому порядку. Їх перевіряють, коли фічу обговорюють, планують, реалізують і рев'юють: план, у якому немає відповіді на обидві, не готовий до виконання, а рев'ю без перевірки обох не закінчене. Якщо зручність суперечить безпеці, перемагає безпека, а зручність шукаємо в іншому рішенні.

### 0.1. Безпека понад усе

Сайти тенантів публічні, їх редагують люди без технічної підготовки і AI-агент, а відвідують покупці, які нічого не знають про платформу. Тому:

- **Дані сторінки це лише дані.** Тенант і агент вибирають із закритих списків (блоки, дії, поля, значення); довільного JS, HTML, виразів, CSS поза білим списком і «вставити код» немає. Усе, що приходить у пропсах, перевіряє сервер за схемою, а не браузер.
- **Ізоляція тенантів.** Кожен запит обмежений тенантом і сайтом на сервері; id з браузера не довіряємо. Негативні тести на підміну `tenant_id` і `website_fcp_id` обов'язкові.
- **Найменші права.** Публічна роль бачить лише опубліковане свого сайту; заявки форм, налаштування й журнал бачать лише члени робочої групи сайту; руйнівні дії (видалення сайту, вимкнення магазину) мають підтвердження і окреме право.
- **Посилання, медіа й вбудовування** лише безпечні: `href` без `javascript:` і подібного, зображення лише з бібліотеки медіа (без SVG від користувача, з видаленням метаданих), iframe лише з білого списку хостів, перехід після форми лише на сторінку цього сайту.
- **Персональні дані** (заявки форм, замовлення): збираємо лише потрібне, не пишемо в логи, експорт і перегляд лише з правом, видалення і строк зберігання визначені до запуску: заявки форм зберігаються 12 місяців і потім стираються, власник видаляє одну заявку чи всі заявки форми лише з підтвердженням, IP відвідувача не зберігається.
- **Сторонні сервіси** лише через перевірені ID (аналітика) і лише після згоди відвідувача; вихідні запити платформи (вебхуки) лише на `https` і не у внутрішню мережу.
- **Кожна фіча має розділ «Безпека»** у дизайні чи плані: що може зробити зловмисник (тенант, агент, відвідувач, бот) і що його зупиняє, з тестом на кожен захист.

### 0.2. Зручно для нетехнічних людей

Сайти ведуть власники бізнесу, менеджери й маркетологи, а не розробники. Тому:

- **Жодних технічних термінів в інтерфейсі:** немає `href`, `id`, `slug` без пояснення, CSS-змінних, JSON, назв полів бази. Користувач вибирає з людських варіантів («Open link», «Scroll to section», «Send form»), а редактор сам перетворює вибір на формат даних.
- **Готове за замовчуванням:** новий блок, форма чи сторінка одразу працюють і виглядають пристойно; налаштування потрібні лише для змін.
- **Одне очевидне місце для кожної речі:** блок шукають за назвою в одній категорії, налаштування сайту в одному розділі; дублікати й приховані режими (наприклад, «увімкни режим форми в контейнері») не робимо.
- **Лише доречні варіанти:** панель не пропонує дій, які тут не спрацюють, а пояснює, чого бракує.
- **Помилки людською мовою біля місця помилки** і з підказкою, як виправити; ніщо не відхиляється мовчки.
- **Безпечно пробувати:** зміни йдуть у чернетку, є превʼю, скасування, відновлення ревізії і відкат публікації; руйнівна дія питає підтвердження і пояснює наслідки.
- **Кожна фіча має розділ «Зручність»** у дизайні чи плані: хто користувач, як він знайде фічу без інструкції і що побачить при помилці, з перевіркою на екрані (дошка артефакту чи рендер).

## 1. Мета

Тенант Meta4 реєструється і без участі розробників отримує вебсайт: магазин або простий сайт.

1. Тенант реєструється; йому розгортаються застосунки **CMS, OMS, CRM** у Meta4.
2. Вибирає **колекцію товарів** (з OMS).
3. Вводить **домен** (DNS).
4. Вибирає **шаблон** сайту зі списку.
5. Доопрацьовує сторінки в **редакторі**, або завантажує дизайн і **агент генерує** сторінки з наявних блоків.
6. Публікує. Магазин приймає замовлення, OMS їх обробляє.

## 2. Ролі

| Роль | Хто це | Що робить |
| --- | --- | --- |
| Член тенанта (власник сайту) | Автентифікований користувач тенанта в Meta4 | Проходить потік §1: створює сайт із шаблону, редагує сторінки, запускає агента, публікує, відкочує. Бачить лише сайти свого тенанта. Розподіл прав усередині тенанта: рядок «Ролі» в [§5](#5-ще-потрібно-поза-початковим-потоком) |
| Покупець | Відвідувач публічного сайту без входу в Meta4 | Бачить лише опубліковане свого магазину; купує, замовлення обробляє OMS (акаунти чи гостьовий checkout: [Q7](roadmap.md#5-відкриті-питання)) |
| Адміністратор платформи | Роль `platform` | Створює й підтримує шаблони, бачить каталог блоків ([Q13](roadmap.md#5-відкриті-питання)) |

## 3. Обсяг першої версії

Перша версія це потік §1 від реєстрації до першого замовлення:

- створення сайту з шаблону без розробника: магазин або простий сайт;
- колекція товарів з OMS на сайті;
- домен сайту;
- мови сайту: власник додає другу й наступні мови, перекладає сторінки окремо для кожної, відвідувач бачить сайт своєю мовою за зрозумілою адресою ([§7](#7-мови-сайту));
- редактор сторінок із блоків і генерація сторінки агентом лише з наявних блоків ([ADR 0003](decisions/0003-agent-page-generation.md));
- публікація й відкат;
- замовлення, які обробляє OMS.

## 4. Поза обсягом першої версії

Власний платіжний провайдер, маркетплейс між тенантами, мобільні застосунки, нові блоки, згенеровані агентом.

## 5. Ще потрібно (поза початковим потоком)

| Тема | Що треба |
| --- | --- |
| Гроші й закон | Платіжний акаунт тенанта, фіскалізація чеків, ключ доставки тенанта, юридичні сторінки в шаблоні |
| Повідомлення | SMS для входу й листи про замовлення від імені магазину |
| SEO на магазин | sitemap, robots, `canonical` і `hreflang` (є в PoC), редіректи в даних, GTM, валюта, регіональні обмеження |
| Експлуатація | Ліміти й тарифи, логи й метрики з `store_id`, блокування магазину, бекапи, без логування персональних даних і секретів |
| Клієнтська логіка | Відокремити специфіку Pianavyshnia від ядра `msf_pv` |
| Ролі | Модель Meta4 `<data_component>_<action>`: owner/admin, content editor, merchandiser, fulfilment; запрошення членів тенанта розгортає оркестратор |
| Секрети тенанта | Платіжні ключі, SMS, Нова Пошта лише на backend, не в образі (P8) |

## 6. Нефункціональні вимоги

- LCP < 2.5 с на кеш-хіті; публікація видима < 1 хв.
- SEO: SSR/ISR, sitemap і robots на магазин, canonical, структуровані дані товару.
- Безпека (деталізація [§0.1](#01-безпека-понад-усе)): тести на крос-тенантний доступ, rate limit, CSRF для checkout, санітизація rich-text, обмеження tools агента.
- Спостережуваність: логи й метрики з `tenant_id`/`store_id`.
- Конфігурація в runtime (P7): один образ на всі середовища.

## 7. Site languages

A site can be offered in more than one language. The owner adds a language, translates each page separately, and the visitor sees the site in the language of the address, can switch language, and never gets another language put in silently. Search engines see every published language.

**What the owner can do.** Pick languages from a closed list (Українська, English, Polski; at most 5 per site; adding a language outside the list is not possible); add a language with or without a copy of the default language's pages, header and footer; make another language the default one; remove a language. Nothing a new language holds is public until it is published. Header and footer, system pages (products, cart, checkout, order, 404) and the texts of blocks exist in every language. Product names and descriptions are shown in the default language on every language until product translations exist (an open question).

**Addresses.** The default language has no prefix (`/about`); the others have one (`/en/about`). A page address cannot be a language code. A page a language does not have answers that language's 404, never a page in another language.

**Search.** Every page has a canonical address and `hreflang` links to the languages it is published in; there is a sitemap per language and one index; draft languages appear nowhere.

### 7.1. Security

- **Who can attack:** a tenant (another site's language, or a free-text language used as a key), a visitor or bot (a crafted address to get an open redirect or a forged language header), the agent (a language outside the site).
- **What stops them:** the language is always checked against the site's own list, which is a subset of a closed list, on every route and data method; only the owner changes the language list; the proxy removes a language header sent by a browser and builds a redirect that cannot leave the site; `hreflang`, sitemap and the switcher list only published pairs of page and language; the language name and `<html lang>` come from code, never from tenant data; deleting a language needs a confirmation.
- **Tests:** see the review of phase 9 in the [plan](superpowers/plans/2026-12-15-phase-9-languages.md).

### 7.2. Usability

- **Who the user is:** a business owner who does not know language codes or address rules.
- **How they find it:** the «Languages» tab on the site page; languages are shown by their own names, never by codes.
- **What they see on an error:** plain sentences next to the action («This language is not on your site», «This address is reserved for a language», «Publish the home page in this language first»); changing the default language and deleting a language explain the consequences before they are confirmed.
- **Safe to try:** a new language is invisible until published; copying pages is an option that is on by default.

## 8. Site settings

The owner keeps the facts about the site in one place, the Settings tab: contact e-mail and phone, the time zone used in exported files, the currency, the ids of Google Analytics, Tag Manager, Meta Pixel and Search Console, and a switch that closes the site for visitors. Everything goes into the draft and reaches the live site only after publishing.

**What the owner can do.** Set or clear each value; show the contacts in the footer or any page with a text block whose source is the site e-mail or phone; turn tracking on by an id (the platform adds the code itself); see a cookie banner appear on the site as soon as an id is set; close the site with a message and open it again; delete the site after typing its name. The site name and the languages are changed where they already are, and Settings links to them.

**What the visitor sees.** A closed site answers every address, sitemap, form and order with a «We'll be back soon» page in the site's default language (status 503, so search engines try later); the draft preview keeps working for the owner. A site with tracking ids asks for cookie consent in the language of the page, with «Accept» and «Decline» of equal weight; nothing from a third party loads before «Accept», and the choice can be changed with «Cookie settings».

### 8.1. Security

- **Who can attack:** a tenant or the agent (a script or markup pushed in through a setting, a swapped site or tenant, a currency change that rewrites order history), a visitor or bot (collecting contacts, reading a draft, seeing a closed site through a cache), a regulator (tracking without consent).
- **What stops them:** settings have no field for code; every level is checked against a list of allowed keys, ids against exact patterns (checked again when the page is built), time zone and currency against closed lists, and the maintenance text is escaped on a page with no script and a strict policy; all routes take the tenant from the token and refuse another one; contacts, tracking ids and the maintenance switch come from the published version only; the closed page is `no-store` without a cache tag, and publishing resets the site's cache tag; third-party scripts come from fixed hosts only after a stored `granted`; the currency cannot change once orders exist; the agent changes `seo` only; deleting a site belongs to the site's tenant. The typed-name confirmation exists only in the Meta4 client and is not verified; the server does not enforce it.
- **Gaps:** there is no separate owner role (any member of the tenant can change settings and delete the site); no `script-src` policy yet; consent is not recorded on the server. The full list is in the [plan](superpowers/plans/2026-12-15-phase-10-site-settings.md) (known gaps); the main ones: the Meta4 Settings tab is uncommitted and was never clicked in a browser; the public `blocks/products` route is not tied to a site; purging the CDN by tag was not tested; the new e2e specs were not run in the repository's own configuration (port 3100 was busy), only in a copy on other ports.
- **Tests:** see the review of phase 10 in the [plan](superpowers/plans/2026-12-15-phase-10-site-settings.md), with the table of each defence and its test.

### 8.2. Usability

- **Who the user is:** a business owner who does not know what a tracking id or a time zone database is.
- **How they find it (designed in the Meta4 tab, rendered but not yet driven in a browser):** the «Settings» tab of the site, sections «General», «SEO», «Analytics», «Localization», «Maintenance and 404», «Danger zone»; each field has an example and says where to find the value.
- **What they see on an error:** one plain sentence next to the field that says how to fix it («Tag Manager ID looks like GTM-ABC1234: it starts with GTM- and has 6 to 8 capital letters or digits», «This site already has orders, so its currency cannot be changed»); nothing is refused silently.
- **Works by default:** a site with no settings behaves as before; the closed page has a ready text; no tracking and no banner until an id is set.
- **Safe to try:** the Meta4 tab is designed to say that changes appear after publishing and that the draft preview works while the site is closed, and to explain the consequences of a currency change and of deleting a site first; this is not yet verified in a browser.
