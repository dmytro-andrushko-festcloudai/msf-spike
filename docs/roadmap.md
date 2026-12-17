# Multi-storefront: план розвитку

Статус на 2026-12-11. Тут прогрес: фази, що не збудовано, дефекти, гіпотези PoC, відкриті питання й кандидати на розвиток. Що треба продукту: [product-requirements.md](product-requirements.md); що збудовано і цільова архітектура: [architecture.md](architecture.md).

## 1. Фази

| Фаза | Результат | Критерій готовності | Стан на 2026-12-11 |
| --- | --- | --- | --- |
| 0. Spike | Runtime резолвить магазини за `Host` з Hasura; 5–7 блоків у Puck з серверним рендером; міст автентифікації; агент збирає сторінку за схемою | Два домени, дві сторінки, крос-читання неможливе; агентський результат валідний | На мок-даних: `Host` → магазин, 7 блоків, `postMessage` на харнесі, ізоляція в шарі даних і токені. Лишилося: Hasura, JWT Meta4, живий міст, справжня модель агента |
| 1. Реєстр і оркестратор | Реєстр звʼязків, задачі, створення магазину з шаблону, піддомен | Тенант отримує магазин без розробника | Задачі `provision`, `migrate`, `subdomain` з кроками, повтором, відкатом і журналом в одному процесі. Додати: асинхронність, стан у базі, реєстр |
| 2. Редактор і публікація | Адмінка, чернетки, публікація, відкат, кеш з тегами | Член тенанта створює й публікує сайт | Low-code сторінки в shell, native-редактор без iframe, спільні header і footer сайту, вікно «Add Page» з шаблонами сторінок і сторінкою 404, дублювання й перейменування сторінок, `/_preview`, публікація, відкат, `Cache-Control` і `Cache-Tag` за профілем. Додати: JWT Meta4, оновлення токена, спільний кеш для кількох екземплярів |
| 3. Catalog | Collection → catalog, catalog blocks | Products on the site; a change to catalog content updates the page, prices are rendered on the server, stock is read by a client island | Mock-каталоги й товари з вибором каталогу на сайті, сітка з видимістю по сайту, сторінка товару `/products/<id>`, зібрана з блоків, вкладка Products, ціна з сервера. Немає читання з OMS, категорій і залишків ([catalog.md §8](catalog.md#8-обсяг-для-poc-спрощений-затверджений)) |
| 4. Замовлення | Кошик, checkout, платіж тенанта, OMS | Наскрізне замовлення в тестовому режимі | Кошик у браузері, `/cart` і замовлення в mock-сховищі, вкладка Orders. Немає оплати, доставки, резерву й OMS ([catalog.md §8](catalog.md#8-обсяг-для-poc-спрощений-затверджений)) |
| 5. Домени й масштаб | Власні домени + TLS, пули, спільний кеш, навантажувальний тест | Власний домен за хвилини | Рівень і профіль у даних; пулів і доменів немає |
| 6. Агент і розширення | Агент у продакшені, ліміти, локалізація, доставка, знижки | Окремо планується | Шов `AgentModel` і цикл валідації з мок-моделлю |
| 7. Міграція зі Strapi | Імпорт контенту Pianavyshnia, вимкнення Strapi | Клієнт працює на новій системі | Не почато |

## 2. Не збудовано і наступні кроки

Що PoC не доводить і що треба зробити, щоб дійти до [цільової архітектури](architecture.md#9-цільова-архітектура-не-збудовано):

- **Hasura** замість мок-шару: інтерфейс `DataStore` як контракт, напрям мапінгу в [«MSF: data structure and endpoints»](https://claude.ai/artifact/Lc95faJaov3VhGYv7VwnQ1); права на рівні рядків і негативні тести на підміну `store_id` до першого магазину.
- **Meta4 JWT** instead of the HS256 dev tokens, for the native editor and preview blocks (the `postMessage` bridge was removed on 2026-12-10, see ADR 0010).
- **Адмінка**: вкладки Design і Submissions, магазин у вкладці Products, розділи Settings за [планом адмінки v2](superpowers/plans/2026-12-14-site-admin-v2.md) і [екранами](https://claude.ai/artifact/WPEFcWacrZMVGSAkXAW4YX); домени; сторінку агента з remote `storefront-cms` на low-code.
- **Пули** ([ADR 0004](decisions/0004-deployment-tiers.md)): маршрутизація й обмеження магазинів на інстанс, реєстр із `Store.tier`, інвалідація між інстансами.
- **Спільний `cacheHandler`** (Redis чи GCS), щойно runtime працює більш ніж на одному екземплярі.
- **Catalog cache granularity** (phase 3, not needed yet: no catalog event exists). Today only the published page tree is cached; products are read on every render, and publish, rollback, delete, `convert` and jobs drop `store:<id>`. When the OMS catalog arrives:
  - cache the catalog read itself, tagged `collection:<id>`, since the id is known before the read;
  - for the CDN, work out the page's tags in `proxy.ts` or store them at publish (the products a page's grid blocks show): a page cannot set `Cache-Tag` while it renders;
  - add `product:<id>` only with a product page or card block, because grids would put many tags into one length-limited header;
  - keep prices rendered on the server (as the PoC does now) and drop them from the cache by `product:<id>` or `collection:<id>`; only stock and the add-to-cart button become a client island;
  - settle static sites separately: with `s-maxage` of a year and no CDN purge, a `ProductList` there keeps old data until the CDN is purged, so use a shorter TTL or a purge on the event.
- **Статичний експорт** для `static-edge` у бакет за CDN ([ADR 0005](decisions/0005-serve-type-and-profiles.md)).
- **Асинхронні задачі** зі станом у базі; **справжня модель агента** на тих самих тестах (`agent.test.ts`), вхід із Figma чи зображення, `./AgentPanel` Meta4.
- **Реєстр звʼязків** тенант → магазини → `mplId` в OMS → колекція → домени (Q9); зворотний шлях: тенант пішов, домен звільнений, дані вивантажені.
- **Власні домени** (TXT/CNAME, TLS, редірект `www`, таблиця доменів), SEO й редіректи на магазин (редіректи в даних, структуровані дані товару); обмеження піддоменів (довжина 63, зарезервовані імена).
- **Публічний сайт**: вкладені slug. Languages (phase 9 of the [blocks palette plan](superpowers/plans/2026-12-14-blocks-palette-v2.md)) are built: prefixes, `hreflang`, sitemap per language, a switcher and a Languages tab; what is left is in the known gaps of the [phase 9 plan](superpowers/plans/2026-12-15-phase-9-languages.md).
- **Вбудовування в `msf_pv`** (Next 14 / React 18) не перевірялось; блоки й редактор переносити на Next 16 / React 19.

## 3. Відомі дефекти PoC

Перевірено в коді `6ab1115`:

- `MAX_PAGE_BYTES` рахує символи UTF-16, а не байти (`packages/block-schema/src/validate.ts`).
- `GET /api/templates` дає `previewUrl` на `/_preview/...` без токена, тож картка шаблону не може його показати; картку заміняє `pictureUrl` (статичний SVG) з `description`.
- Новий сайт лишається чернеткою до першої публікації; позначку «Not published yet» у списку й на сторінці сайту ще треба додати в Meta4 (дані є: `publishedVersion: null`). Кнопки Export і Delete вкладки Submissions показані всім учасникам, бо API не віддає ознаки власника (403 чужого тенанта обробляється).
- Превʼю бере живу тему магазину, публічна сторінка тему знімка.
- `cachedPublished` кешує й `null` для довільних slug; `robots.txt` і `sitemap.xml` беруть `x-forwarded-proto` без перевірки.
- `POST /api/dev-token` відповідає без `no-store`.
- Опублікована сторінка `/404` потрапляє в payload кожної сторінки сайту (так Next вкладає `not-found`).
- У темі тестового магазину текст секцій з акцентним фоном (`HeroSection`, `CtaSection`) у стартових шаблонах «Our story», «Services», «Sale» погано читається.
- Рік `s-maxage` для `static-edge` діє й на 404 зарезолвленого хоста (CDN може тримати 404 до очищення за `Cache-Tag`); помилка читання, крім `NotFoundError`, у `cache-policy.ts` дає 500.

## 4. Гіпотези PoC

| # | Гіпотеза | Вердикт | Межі |
| --- | --- | --- | --- |
| H1 | Один білд обслуговує кілька магазинів за `Host` | підтверджено | Лише `*.localhost`, локаль `uk`, односегментні slug |
| H2 | Puck-редактор і серверний рендер на тих самих блоках | підтверджено | У новому застосунку Next 16, не в `msf_pv` |
| H3 | The editor in an iframe authenticates with a token sent through `postMessage`; another tenant's store is not reachable | confirmed on the harness | Superseded: the iframe editor was removed on 2026-12-10; the native editor uses the remote's storefront client (dev token), ADR 0010 |
| H4 | Base UI + CSS Modules дають менший JS і кращий LCP, ніж MUI | частково | JS на 5,8% менший (198 419 проти 210 740 Б), LCP 913 проти 909 мс, TBT 54 проти 55 мс; одна машина, 3 прогони ([measurements.json](poc/measurements.json)) |
| H5 | Публікація створює знімок, інвалідація `store:<id>` не зачіпає інших | підтверджено | Один процес; між інстансами не доведено |
| H6 | Агент збирає валідну сторінку з наявних блоків | частково | Конвеєр валідації з мок-моделлю; справжня модель не запускалась |
| H7 | Магазин із шаблону задачею зі статусами, повтором і відкатом без білда | підтверджено | Один процес; задача синхронна; без DNS і TLS |
| H8 | Low-code рушій Meta4 може рендерити публічні сайти тенантів | не підтверджено | Перевірка AST не є ізоляцією, обхід склеєним ключем конструктора підтверджено; підтримки SSR в `engine/` немає; відкрите питання: [raw-js-and-dynamics](open-questions/raw-js-and-dynamics.md) |

## 5. Відкриті питання

| # | Питання | Пропозиція / стан |
| --- | --- | --- |
| Q2 | Один тенант = один магазин? | Модель допускає кілька, PoC теж |
| Q5 | Платіжні провайдери й ринки | Відкрито; залежить від Q12 |
| Q6 | Де розгортається runtime і яка CDN | GCP + Cloud CDN, уточнити з інфраструктурою; від CDN залежить, чи працює `Cache-Tag` |
| Q7 | Акаунти покупців чи гостьовий checkout у v1 | Гостьовий checkout у v1 |
| Q8 | Remotes у репозиторії `meta4`? | Так: `RemoteName` закритий ([meta4-reference.md §11](reference/meta4-reference.md#11-що-це-означає-для-multi-storefront)); адмінка тепер переважно low-code сторінки |
| Q9 | Звʼязок тенанта Meta4 з магазином, `mplId`, CRM; де реєстр звʼязків | Сайт прив'язаний до юрособи й робочої групи MDM (`websites.legal_entity_fcp_id`, `workgroup_fcp_id`, [data-model.md](data-model.md)); лишається зʼясувати tenant-manager і `mplId`, CRM |
| Q10 | Що вже покриває OMS: каталог-контент, замовлення, платежі, доставка | Дослідити Hasura-схему OMS до фази 3 |
| Q11 | Як виносити клієнтську логіку Pianavyshnia | Конфіг магазину + опційні блоки; чисте ядро |
| Q12 | Хто тенанти: франчайзі одного бренду чи незалежні продавці? | **Відкрито, впливає на платежі, юридичну частину й каталог** |
| Q13 | Як створюється шаблон і хто його підтримує | Шаблонний магазин у базі + копіювання; власник платформа (так і в PoC) |

Закриті: Q1 (Hasura, ADR 0002), Q3 (Next.js 16 / React 19: один білд на всі магазини, H1; перенесення `msf_pv` не перевірялось), Q4 (редактор, ADR 0001), Q14 (Base UI і CSS Modules).

## 6. Кандидати на розвиток

Ідеї зі списку побажань, звірені з кодом PoC (`main`). Це кандидати, а не план: у фази вони ще не внесені.

Словник: список каже `type` `site|store` і `serveType` `static|ssr-shared|ssr-dedicated`. У коді `site|store` це `Store.serveType` `static|dynamic`, а три варіанти списку це похідний профіль (`serveType` + `tier`): `static` → `static-edge`, `ssr-shared` → `dynamic-shared`, `ssr-dedicated` → `dynamic-dedicated` ([ADR 0005](decisions/0005-serve-type-and-profiles.md)).

### Контент і безпека змін

| Ідея | Що вже є в PoC | Чого бракує |
| --- | --- | --- |
| Історія версій з миттєвим відкатом | Публікація робить незмінний знімок усіх сторінок і теми магазину з номером `0.0.N`, автором і часом; відкат переставляє вказівник поточної версії й інвалідує кеш магазину; вкладка «Історія» показує журнал ([architecture §2–3](architecture.md#2-модель-даних)) | Збудовано в даних і API: публікація вибраних сторінок і/або теми, порівняння версій (`…/publish/:versionId/diff`), список ревізій сторінки з відновленням і `versions`, відмова відкату на живу версію ([ADR 0007](decisions/0007-selective-publish-and-rollback.md)). В адмінці (low-code) є діалог «Що опублікувати?», версії з «Відкотити до цієї версії», історія ревізій з «Опублікувати цю сторінку» і «Відновити сторінку». Бракує: перевірка посилань між сторінками (за рішенням її немає, евристичне сканування можна додати пізніше); збірка папки на версію й перемикання маршрутизації при статичному експорті |
| Shareable preview links на чернетку | `POST /api/preview-links` дає `/_preview/:storeId/:slug?pt=` з токеном на 5 хв лише на цей магазин і сторінку; кнопка «Переглянути чернетку» в адмінці | Довгоживучі посилання для людей поза тенантом і їх відкликання; превʼю й публічна сторінка беруть різну тему ([§3](#3-відомі-дефекти-poc)) |
| Theme / Brand Kit | Тема магазину це CSS-змінні `--color-<ключ>` через санітайзер (`theme.ts` у `@msf/block-schema`), входить у знімок публікації; у seed лише `primary`. Шрифт, скруглення й відступи це спільні для всіх магазинів токени `packages/blocks/src/tokens.css` | Шрифти, скруглення й логотип на магазин (шапка має лише текстову назву); агент тему не читає й не пише (ціль в [ADR 0003](decisions/0003-agent-page-generation.md)) |
| Медіатека з WebP/AVIF, ресайзами й CDN | Немає: картинка це URL у пропсах блоку (`Image.src`) | Таблиця `media` і завантаження в GCS ([ADR 0002](decisions/0002-content-store.md)), конвертація у WebP/AVIF, ресайзи, CDN |

### Інфраструктура

| Ідея | Що вже є в PoC | Чого бракує |
| --- | --- | --- |
| Власні домени з перевіркою CNAME/A і автоматичним SSL | Лише піддомен `<subdomain>.localhost`, зміна задачею `subdomain`; таблиці доменів немає | Таблиця доменів, перевірка DNS, видача TLS ([§2](#2-не-збудовано-і-наступні-кроки)) |
| Zero-downtime міграція static → dynamic і shared → dedicated фоновою задачею | Задача `migrate` з кроками `prepare_pool`, `switch_routing`, `release_pool`, повтором і журналом; `prepare_pool` і `release_pool` нічого не роблять, рівень перемикається в `switch_routing`. static → dynamic це миттєвий `PATCH` (запуск `convert`) без задачі, бо обидва типи рендерить той самий Next | Пули; підняття поду, health-check, атомарне перемикання upstream і прогрів кешу в кроках задачі; static → dynamic як задача, коли зʼявиться статичний експорт |
| Graceful degradation (кешовані сторінки, якщо кошик чи залишки недоступні) | Кошика й залишків немає; публічні сторінки мають `stale-while-revalidate` за профілем | `stale-if-error`, клієнтські острівці кошика й залишків із запасним станом, поведінка при недоступності OMS |

### AI-агент

| Ідея | Що вже є в PoC | Чого бракує |
| --- | --- | --- |
| Точкове редагування виділеного блоку | `POST /api/agent/generate { storeId, slug, prompt }` пише цілу сторінку як чернетку `agent_generated` після `validatePage`; модель мокова | Виділення блоку в редакторі як контекст агента, заміна одного блоку в чернетці, панель агента в редакторі |
| Автозаповнення SEO (title, description, alt, OpenGraph) | Публічна сторінка бере `title` і `description` з `root.props` сторінки; поля `alt` у блоків немає | Генерація цих полів агентом, поле `alt` у блоках із картинками, OpenGraph |

### Для власника бізнесу

| Ідея | Що вже є в PoC | Чого бракує |
| --- | --- | --- |
| Базова вбудована аналітика (перегляди, кліки CTA, конверсія) | Немає | Збір подій на публічному сайті, звіт в адмінці; конверсія потребує замовлень (фаза 4) |
| AI-переклад сторінки | Сторінки й ревізії мають `locale`, API приймає `?locale=`, у магазину є `locales`; сайт має мови з префіксами адрес (`/en/about`), копіювання сторінок при додаванні мови, `hreflang` і sitemap на мову; seed лише `uk` | Переклад агентом: клонування JSON блоків у нову локаль |
| Автоматичні sitemap, robots і JSON-LD | `robots.txt` і `sitemap.xml` на магазин, sitemap лише з опублікованих сторінок | JSON-LD: Product для магазину, Organization / LocalBusiness для сайту |

Пріоритет зі списку (пропозиція, не рішення): спершу історія версій з відкатом і Theme / Brand Kit; далі точкове редагування агентом і AI-переклад; далі власні домени й фонова міграція `serveType`.
