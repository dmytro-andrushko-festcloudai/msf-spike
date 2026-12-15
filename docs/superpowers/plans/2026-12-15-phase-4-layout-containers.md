# Фаза 4: контейнери розкладки. План виконання

> **Для виконавця:** використовуй superpowers:executing-plans (одна сесія) або superpowers:subagent-driven-development. Кроки з чекбоксами `- [ ]`. Тести пишемо до коду й дивимося, як вони падають.

**Мета:** довести категорію Layout до складу плану палітри: Accordion (замість Faq), Modal, Carousel і List, плюс один механізм прив'язки `item.*` для елемента списку.

**Архітектура:** схеми блоків у `block-schema` (новий файл `layout-blocks.ts` за зразком `form-blocks.ts`), рендер у `blocks/src/layout/`. Усе, що можна, нативне й без JS: Accordion це `<details>`, Modal це `<dialog>`, Carousel це `scroll-snap`. Малий клієнтський код лише там, де без нього не обійтись: відкриття Modal (`showModal`), стрілки й крапки Carousel, перемикач сторінок List. Дії над блоками йдуть через наявний `ActionDispatcher` і `methodRegistry` (`open`, `close`, `next`, `previous`, `setPage`), нового каналу немає.

**Стек:** TypeScript, zod 4.6, Next.js 16, Puck 0.23, vitest, Playwright.

**Специфікація:** [палітра блоків v2, фаза 4](2026-12-14-blocks-palette-v2.md); попередня фаза: [фаза 3](2026-12-15-phase-3-form-inputs.md).

## Глобальні обмеження

- Робочий каталог `poc/`, гілка `feat/fsf-poc-v2`. UI, код, коментарі й коміти англійською; коміти без префіксів типу й без рядків атрибуції; коментар лише там, де причина неочевидна.
- Зворотної сумісності немає: `Faq` зникає зі схеми, конфігу й seed, сторінки переписуються на `Accordion`.
- Перевірка кожної стадії з `poc/`: `npx vitest run <каталог>`, у кінці стадії `npx vitest run`, `npm run typecheck`, `npm run check:english`. Перед закриттям фази `npm run build --workspace @msf/storefront`, `PORT=3114 npm run e2e` у `packages/editor` і e2e вітрини.
- Лише закриті списки: жодного HTML, виразів чи CSS від тенанта; вміст Accordion і List це текст, а не розмітка.
- Нові блоки з'являються в категорії Layout; підписи панелі англійські, без слів `id`, `method`, `target`, `slot`.

## Рішення, прийняті в плані (прошу підтвердити або змінити)

1. **Спершу стиснути JSON Schema (стадія 4.0).** Фаза 3 підняла бюджет з 60 до 66 КБ, а фаза 4 додає чотири блоки: кожен тягне повний спільний набір стилів. Виносимо спільні пропси стилів у `$defs` і посилаємося `$ref`, бюджет 66 КБ лишається межею, а не піднімається знову.
2. **Accordion: відповідь це текст, а не слот.** Пункт це `{ question, answer }`, як у Faq (рядки до 200 і 2000 символів, 1–30 пунктів). Слот у кожному пункті масиву Puck 0.23 не підтримує надійно; блоки всередині відповіді не потрібні для FAQ. Параметри: `allowMultiple` (типово ні: усі `<details>` мають спільний `name`, тож відкритий лише один, без JS) і `openItem` (номер пункту, відкритого на старті, чи нічого).
3. **Modal: «×» вбудовано й не вимикається.** Користувач завжди може закрити вікно (кнопка «Close», Esc, за бажанням клік по фону `closeOnBackdrop`, типово так). `openAtStart` (типово ні) відкриває вікно при завантаженні сторінки. Ім'я для скрінрідера це поле `label` («Name for screen readers»). Modal не вкладається в Modal і не кладеться в клікабельний контейнер.
4. **Carousel: кількість слайдів на екрані адаптивна** (`slidesPerView` 1–6 для desktop, tablet, phone, як `columns` у Grid), `gap`, `arrows` і `dots` (типово обидва так). Без JS це горизонтальна прокрутка зі `scroll-snap`; стрілки й крапки з'являються після завантаження (як кнопки числового поля). Методи `next` і `previous` для `invoke`.
5. **List: елемент це `{ title, text, image, href }`** (текст до 120 і 500, `image` лише `MediaUrl`, `href` через `Href`), 1–100 елементів. `pageSize` 1–50 (типово 6), `pagination` (типово ні), `emptyText`. Усі елементи вже в HTML; перемикач сторінок це клієнтський стан (URL не змінюється), без JS видно всі елементи. Метод `setPage` реєструється, а пункту в «On click» для нього поки немає. Дублі `id` у копіях шаблону **лишаємо**: правило дерева забороняє націлюватися на блоки всередині List (`repeating`), а стилі беруться з класів, не з `id`; тест це підтверджує.
6. **`item.*` замість другого механізму.** Text отримує `source` `item.title` і `item.text`, Image отримує `source: item.image`; `bindProduct` узагальнюється в `bindSource` з одним контекстом `{ product } | { item }`. `item.*` дозволено лише всередині List, `product.*` лише там, де є товар (правило дерева з повідомленням біля блока).

## Review Focus

1. Accordion з 0, 31 пунктом, з `openItem` поза діапазоном, з `<script>` у питанні: межі схеми, текст екранується (4.1).
2. Modal без жодного способу закрити, у клікабельному контейнері, у Modal, з `invoke open` на блок, що не Modal: схема чи правило дерева відхиляє з поясненням (4.2).
3. Modal з `openAtStart` на сторінці без JS: вміст лишається доступним (не `display: none` назавжди), сторінка не ламається (4.2).
4. Carousel з одним слайдом і з нулем слайдів, `slidesPerView` 0 чи 7, `next` на блок, що не Carousel (4.3).
5. List з 0 елементів (порожній стан), `pageSize` більший за кількість елементів, `item.*` поза List, `invoke` на блок усередині шаблону (4.4, 4.5).

## Безпека (хто атакує, що зупиняє, який тест)

| Хто | Атака | Що зупиняє | Тест |
|---|---|---|---|
| Тенант, агент | HTML чи скрипт у питанні, відповіді, елементі, підписі | усе виводиться як текст Reactʼом; ліміти довжини; жодного `dangerouslySetInnerHTML` | 4.1–4.4: рендер `<script>` дає текст |
| Тенант, агент | `javascript:` чи `data:` в `href` елемента List | `Href`, рендер ще раз перевіряє `isSafeHref` | 4.4 |
| Тенант, агент | зображення не з бібліотеки в елементі List | `image` лише `MediaUrl` | 4.4 |
| Тенант, агент | вікно, яке не закрити, чи яке відкривається при кожному вході й тримає відвідувача | «×» і Esc вбудовані й не вимикаються; `openAtStart` лише одне вікно; вміст не ховається назавжди | 4.2 |
| Тенант, агент | `invoke` з `open`, `next`, `setPage` на блок не того типу | `methodRegistry` за типом цілі; інші цілі дають «This block cannot do that» | 4.2–4.4 |
| Тенант, агент | перевантаження сторінки: 10 000 елементів, пунктів, слайдів | ліміти: List до 100, Accordion до 30, `pageSize` до 50, `slidesPerView` до 6 | 4.1, 4.3, 4.4 |
| Тенант, агент | вкладений Modal, List у List, Carousel у Carousel (заплутує контекст і фокус) | правила `validateTree` | 4.2–4.4 |
| Відвідувач | клавіатура й скрінрідер: фокус у вікні, поза ним, на прихованих слайдах | нативний `<dialog>` тримає фокус; слайди поза екраном без `tabindex` пасток; `aria-label` | 4.2, 4.3 |

## Зручність (хто користувач, як знаходить, що бачить при помилці)

Користувач: менеджер магазину без технічної підготовки, який збирає сторінку.
- Усі чотири блоки в категорії **Layout** поруч зі Stack і Grid; кожен виглядає пристойно відразу після перетягування (Accordion із трьома питаннями, Modal з підписом і кнопкою «Close», Carousel із трьома слайдами, List із трьома елементами).
- Вікно відкривається так, як менеджер вже вміє: у будь-якої кнопки, посилання, картинки чи контейнера в «On click» зʼявляються пункти **Open popup** і **Close popup** зі списком вікон цієї сторінки, а в Carousel **Next slide** і **Previous slide**. Слів `invoke`, `target`, `method`, `id` немає.
- Підписи панелі: Accordion «Items» (список із «Add question»), «Several open at once», «Open at the start»; Modal «Name for screen readers», «Size», «Close when clicking outside», «Open when the page loads»; Carousel «Slides on screen», «Arrows», «Dots», «Space between»; List «Items» (список із «Add item»), «Items per page», «Page buttons», «Text when empty».
- У редакторі Modal видно як звичайний блок із підписом «Popup» (його можна згорнути), щоб наповнювати вміст на полотні; на вітрині це справжнє вікно. Кнопка вмикання «Preview popup» не потрібна: перегляд сторінки відкриває його по кліку.
- Помилки біля поля простою мовою: «Add at least one question», «Choose a popup that exists on this page», «Items can only be shown inside a List», «A popup cannot be placed inside another popup».
- Дошка «Editor: Layout containers» належить окремому кроку документації (відкрито, як для медіа й форм).

## Файли

| Файл | Дія | Для чого |
|---|---|---|
| `block-schema/src/json-schema.ts` (і тести) | змінити | 4.0: спільні пропси стилів через `$defs` |
| `block-schema/src/layout-blocks.ts` | створити | схеми й визначення Accordion, Modal, Carousel, List |
| `block-schema/src/blocks.ts`, `primitives.ts`, `index.ts` | змінити | прибрати Faq, зареєструвати нові типи |
| `block-schema/src/actions.ts`, `tree-rules.ts` | змінити | методи `open`, `close`, `next`, `previous`, `setPage`; правила вкладення, `item.*` |
| `blocks/src/layout/*` | створити | компоненти й CSS чотирьох блоків, острівці Modal, Carousel, List |
| `blocks/src/actions/dispatch.ts`, `dispatcher.tsx` | змінити | виконання нових методів |
| `blocks/src/editor/on-click.ts` | змінити | пункти Open popup, Close popup, Next slide, Previous slide |
| `blocks/src/product/bind-product.ts` | змінити | `bindSource` з контекстами `product` і `item` |
| `data/src/seed.ts`, `page-templates.ts`, `agent/mock-model.ts` | змінити | Faq → Accordion |
| `blocks/src/faq/*` | видалити | замінено на Accordion |
| `apps/storefront/public/block-previews/*.png`, `block-previews.ts` | додати | превʼю чотирьох блоків |

## Стадія 4.0. JSON Schema: спільні стилі в `$defs`

- [x] Тест: розмір `pageJsonSchema` і схеми секцій менший за нинішній (виміряти перед змінами й записати в тест як межу з запасом), усі типи блоків лишаються по одному разу, варіант кожного блока посилається на спільні `$defs` стилів; наявні тести `json-schema.test`, `sections.test`, `agent.test` зелені.
- [x] Реалізація: у виводі JSON Schema один раз описати поля спільних наборів (`sizeProps`, `spacingProps`, `lookProps`, `advancedProps`, `identityProps`) і підставити `$ref`; бюджет у трьох тестах повернути до 60 000.

**Результат 4.0 (2026-12-15) і відхилення від тексту вище:**
- Окремого коду для `$defs` не знадобилось: `z.toJSONSchema(..., { reused: 'ref' })` сам виносить у `$defs` кожну схему, що повторюється в багатьох блоках (спільні набори стилів збираються з одних і тих самих екземплярів zod). Одна зміна в `json-schema.ts`.
- Розмір схеми сторінки впав із 60 979 до 45 492 байтів; бюджет у `json-schema.test`, `sections.test`, `agent.test` повернено до 60 000, запас близько 14 КБ для чотирьох блоків фази 4. Новий тест перевіряє, що `widthMode` описано один раз, а решта блоків посилаються на нього.

## Стадія 4.1. Accordion (заміна Faq)

- [x] Тести схеми: `items` 1–30 пунктів, питання 1–200, відповідь 1–2000, `allowMultiple`, `openItem` у межах кількості пунктів (правило дерева, повідомлення «Choose one of the questions»); `<script>` приймається як текст.
- [x] Тести рендера: `<details name>` із `<summary>` на пункт, спільний `name` без `allowMultiple` і без `name` з ним, `open` на `openItem`, відповідь як текст, без клієнтського коду; клікабельний контейнер не може його містити.
- [x] Реалізація, панель «Items» (список із «Add question», як `OptionListField`, але пари), seed, `page-templates.ts`, `mock-model.ts`, прибрати `faq/`.

**Результат 4.1 (2026-12-15) і відхилення від тексту вище:**
- Схема в новому `layout-blocks.ts` (`LAYOUT_TYPES`, `layoutDefinitions`); Accordion це примітив реєстру, як поля форм, а `Faq` повністю видалено з `blocks.ts`, конфігу, компонентів, seed, шаблонів сторінок, мок-моделі агента й каталогу превʼю (`Faq.png` замінено на `Accordion.png`). Правило «`openItem` не більший за кількість пунктів» у `validateTree` («Choose one of the questions»).
- Рендер без клієнтського коду: `<details name={id}>` без `allowMultiple`, `name` не ставиться з ним; `open` на `openItem`. У редакторі `key` перемонтовує пункти, коли змінюється `openItem`, бо `open` діє лише при монтуванні.
- Панель: загальний `ItemListField` (`editor/item-list-field.tsx`: поля пункту, «Add question», «Move question up/down», «Remove question», у сховище йде лише список, який приймає схема, причину видно біля списку); для List у 4.4 він знадобиться ще раз. Мітка поля `items` стала «Items» (для Breadcrumbs було «Steps»). Скорочення пунктів скидає `openItem`, якщо його вже немає.
- Seed і шаблони тепер містять `allowMultiple: false`: публікація зберігає розібрану схемою копію з типовими значеннями, і без цього чернетка й опублікована версія відрізнялись, а `draftVersion` не очищався.
- Meta4 (не змінено): `apps/storefront-cms/lowcode/src/scripts/addPage.txt` і сторінки low-code малюють ескіз блока `Faq` у каталозі шаблонів; для `Accordion` буде загальний ескіз, доки його не оновити (потрібне ваше схвалення на зміни в Meta4).
- Тести: `layout-blocks.test`, `accordion.test`, `item-list-field.test`, `tree-rules`, e2e `layout-containers.spec.ts`; превʼю `Accordion.png`.

## Стадія 4.2. Modal

- [x] Тести схеми: `label` до 120, `size` `sm`, `md`, `lg`, `closeOnBackdrop`, `openAtStart`, слот `content`; Modal у Modal відхилено.
- [x] Тести реєстру й правил: `invoke` з `open` і `close` проходить лише для Modal; ціль має існувати на сторінці; Modal не лежить у клікабельному контейнері.
- [x] Тести рендера: `<dialog aria-label>` зі слотом, вбудованою кнопкою «Close» (`<form method="dialog">`, працює без JS); клік по фону закриває лише за `closeOnBackdrop`; `openAtStart` відкриває при монтуванні; у редакторі це видимий контейнер.
- [x] Реалізація, виконання `open`/`close` у диспетчері (`showModal`, `close`), пункти «Open popup» і «Close popup» в «On click» зі списком вікон цієї сторінки.

**Результат 4.2 (2026-12-15) і відхилення від тексту вище:**
- Слот Modal називається `children`, а не `content`: так його підхоплюють усі обходи дерева (`walkNodes`, `slotsOf`, схема сторінки, перетворення в Puck) без окремого коду; користувач назви слота не бачить. Блок названо «Popup» у палітрі (тип `Modal`).
- Правила `validateTree`: Modal не вкладається в Modal («A popup cannot be placed inside another popup»), не лежить у клікабельному контейнері (`INTERACTIVE_TYPES`), лише одне вікно з `openAtStart` на сторінці («Only one popup can open when the page loads»). `open` і `close` у `methodRegistry.Modal`, тож `invoke` з цими методами на інший блок дає «This block cannot do that».
- Рендер: `<dialog id aria-label>`, вбудована кнопка «Close» у `<form method="dialog">` (працює без JS), стилі блока на внутрішньому `div`, щоб поля діалогу не ламали клік по фону. Клієнтський `ModalRuntime` робить лише дві речі: закриває по кліку на фон і відкриває вікно як модальне при завантаженні. З `openAtStart` сервер пише `open`, тож без JS вміст на сторінці є, а з JS вікно перевідкривається через `showModal`.
- Диспетчер: `DispatchDeps.dialog(id, 'open' | 'close')`; у браузері це `showModal`/`close` для елемента `HTMLDialogElement`, інші елементи ігноруються.
- «On click»: пункти «Open a popup» і «Close a popup» зі списком вікон за назвою (`displayName`, інакше `label`, інакше «Popup»); без жодного вікна на сторінці вимкнені з підказкою «Add a popup to this page first».
- Відхилення від плану: у редакторі вікно це видимий контейнер із підписом «Popup: …», але **згортати його не можна**: Puck перехоплює кліки по вмісту полотна, тож ні `<details>`, ні стан React не спрацьовують. Наповнювати вікно на полотні можна без згортання.
- Приклад блока для каталогу має `openAtStart: true` і два тексти, інакше превʼю було б порожнім (закритий діалог нічого не малює).
- Відкрите: Button у полотні редактора не вдалось вибрати кліком у e2e-харнесі (клік по ньому не вибирає блок), тож у тестах відкривачем служить Stack; варто перевірити вручну.
- Тести: `layout-blocks.test`, `modal.test`, `dispatch.test`, `on-click.test`, `on-click-field.test`, e2e `layout-containers.spec.ts` і справжній браузер у e2e вітрини (`blocks.spec.ts`: вікно відкривається модально, повторно відкривається з кліку, закривається кнопкою й кліком по фону); превʼю `Modal.png`.

## Стадія 4.3. Carousel

- [x] Тести схеми: `slidesPerView` 1–6 з адаптивністю, `gap`, `arrows`, `dots`; слот `children`; Carousel у Carousel відхилено.
- [x] Тести рендера: без JS усі слайди в одній прокручуваній доріжці зі `scroll-snap`; ширина слайда від `slidesPerView`; стрілки й крапки лише після монтування й лише коли слайдів більше, ніж видно; крапка активного слайда; одна й нуль слайдів не ламають.
- [x] Тести методів: `next` і `previous` лише для Carousel; на краю не крутять по колу.
- [x] Реалізація, стилі в редакторі (слайди видно як блоки, прокрутки немає), пункти «Next slide» і «Previous slide».

**Результат 4.3 (2026-12-15) і відхилення від тексту вище:**
- Схема: `slidesPerView` (адаптивне, 1–6, типово 3; для планшета 2 і телефона 1 у типових значеннях блока), `gap`, `arrows`, `dots`, слот `children` (як у Modal). Нового пункту «слот `children`» у `validate.ts` лише додано тип Carousel в `isContainer`. Правила: Carousel не вкладається в Carousel («A carousel cannot be placed inside another carousel») і не лежить у клікабельному контейнері; `next` і `previous` у `methodRegistry.Carousel`.
- Стиль: `slidesPerView` і `gap` для Carousel стають змінними `--msf-slides` і `--msf-gap` по пристроях (`style-of.ts`), ширину слайда рахує CSS: `calc((100% - (n - 1) * gap) / n)`. Звичайний `gap` для інших блоків не змінився.
- Без JS це горизонтальна доріжка зі `scroll-snap`, доступна з клавіатури (`tabindex="0"`, `role="group"`, `aria-roledescription="carousel"`). Стрілки й крапки малює клієнтський `CarouselControls` лише після завантаження й лише коли слайдів більше, ніж видно на цій ширині (кількість береться з обчисленого `--msf-slides`, запасний варіант це значення для широкого екрана); крапок стільки, скільки позицій прокрутки; стрілки на краях вимкнені, по колу не крутять.
- Логіка прокрутки в чистих функціях `actions/carousel-scroll.ts` (`activeSlide`, `slideTarget`, `moveCarousel`), їх же використовує диспетчер для `invoke` з `next` і `previous` (`DispatchDeps.slide`).
- Редактор: слайди видно як звичайні блоки в переносному рядку, без прокрутки й без стрілок.
- «On click»: «Next slide» і «Previous slide» зі списком каруселей (назва з `displayName`, інакше «Carousel»); без каруселі вимкнені з підказкою «Add a carousel to this page first».
- Тести: `layout-blocks.test`, `carousel-scroll.test`, `carousel.test` (сервер і браузер), `style-of.test`, `dispatch.test`, `on-click.test`, `on-click-field.test`, e2e редактора (слайди видно, поле «Slides on screen» із помилкою для 9) і справжній браузер у e2e вітрини (стрілки, крапки, краї, зміна кількості крапок із шириною); превʼю `Carousel.png`.

## Стадія 4.4. List

- [x] Тести схеми: `items` 0–100 з `title`, `text`, `image` (`MediaUrl`), `href` (`Href`); `pageSize` 1–50; `pagination`; `emptyText`; слот шаблону; List у List відхилено.
- [x] Тести рендера: шаблон повторюється для кожного елемента; порожній список показує `emptyText`; з `pagination` без JS видно всі елементи, з JS одну сторінку й перемикач «Previous page», «Next page», «Page 1 of N»; розмітка в тексті елемента лишається текстом; дублі `id` у копіях не ламають стилі.
- [x] Тести правил: `invoke` на блок усередині шаблону відхилено (`REPEATING_TYPES` отримує List); метод `setPage` лише для List.
- [x] Реалізація, панель «Items» (список з «Add item»: чотири поля на елемент), острівець перемикача.

**Результат 4.4 (2026-12-15) і відхилення від тексту вище:**
- Схема: `items` 0–100 (типово порожній, щоб блок з одним шаблоном був чинним), `pageSize` (типово 6), `pagination` (типово вимкнено), `emptyText`, слот `children` як шаблон. `List` додано в `isContainer`, `INTERACTIVE_TYPES` і `REPEATING_TYPES`. Правило «A list cannot be placed inside another list». `methodRegistry.List = { setPage }` з рядковим аргументом.
- **Безпека, понад план:** перевірка чужих картинок перед збереженням (`foreignMediaIssues`, `usesMedia` у `media-owner.ts`) дивилася лише на `src` і `backgroundImage`. Картинки елементів списку (`items[n].image`) обійшли б ізоляцію медіа між орендарями. Обидві функції тепер читають і їх, шлях помилки `…props.items.1.image`, нечинні елементи не ламають перевірку. Тести в `media-owner.test.ts`.
- Рендер: `layout/list.tsx` малює шаблон для кожного елемента в `ItemProvider` (контекст `useItem()` для стадії 4.5), кожна копія в `div[data-list-item]`. Без JS видно все. Перемикач `ListPager` (клієнтський) з'являється після монтування, ховає зайві елементи атрибутом `hidden`, показує «Page N of M», кнопки на краях вимкнені, зайвої сторінки не буде, коли елементів меншає. Редактор малює шаблон один раз з підписом «Template, repeated for each of N items» (перший елемент як зразок).
- `setPage`: диспетчер приймає ціле число від 1 до 999999 (`PAGE`), решту ігнорує; сам перехід це подія `msf:setpage` на елементі списку, яку слухає перемикач, неіснуючу сторінку ігнорує. Пункту «Go to page» у «On click» немає: аргумент потребує окремого поля, а власні кнопки перемикача покривають потребу; метод лишається в схемі для агента.
- Панель: `ItemListField` отримав поля-картинки (`media: true`, зберігає лише адресу; без бібліотеки пише «The media library is not available here») і `optional` (порожнє поле не зберігається, обов'язкове лишається чернеткою з причиною). Для List чотири поля: Title, Text, Picture, Link. Підписи: «Items per page», «Page buttons», «Text when empty».
- Відхилення: `item.*` у Text і Image ще немає (4.5), тому приклад шаблону показує однаковий текст; `List.png` буде перезнято після 4.5. У e2e редактора List вибирається кліком по краю блока: клік по центру потрапляє в шаблон.
- Тести: `layout-blocks.test`, `media-owner.test`, `list.test` (сервер і браузер), `dispatch.test`, `item-list-field.test`, e2e редактора (список, чернетка з небезпечним посиланням, ліміт сторінки) і справжній браузер у e2e вітрини (сторінки, краї).

## Стадія 4.5. `item.*` у Text і Image

- [x] Тести схеми й правил: Text `source` приймає `item.title` і `item.text`, Image `source` приймає `item.image` (разом із `product.image`); `item.*` поза List відхилено, `product.*` лишається як було.
- [x] Тести рендера: елемент підставляється в Text і Image шаблону; немає даних, чужий або небезпечний адрес картинки, поза List: нічого не малюється; розмітка в елементі лишається текстом.
- [x] Реалізація, панель (вибір джерела словами: «Item title», «Item text», «Item picture»).

**Результат 4.5 (2026-12-15) і відхилення від тексту вище:**
- Замість `bindSource` над деревом (як `bindProduct`) використано контекст React: вітрина малює сторінку через Puck `Render` (RSC), слот шаблону непрозорий, тож дерево підмінити не можна, а контекст працює і на сервері, і в редакторі. `bindProduct` не чіпали.
- Text і Image з `item.*` малюють лише клієнтські обгортки `ItemText` і `ItemImage` (`layout/item-context.tsx`); теги, класи й стилі рахує сервер, як і раніше. HTML лишається готовим на сервері (клієнтські компоненти теж рендеряться там).
- Безпека: картинка елемента показується лише коли адреса проходить `isMediaUrl` (ті самі правила, що й для власного `src`), текст виводиться як текст React. `alt` картинки це заголовок елемента. Клік по такій картинці не підтримується (`item.href` для посилань залишено на потім).
- Правило дерева: `item.*` поза List відхилено з текстом «Item data can only be used inside a list», на будь-якій глибині шаблону.
- Панель: значення `source` тепер названі словами для всіх блоків (було «product.name»): «Product name», «Price», «Old price», «Product photo», «Discount», «Path to the product», «Item title», «Item text», «Item picture»; тест, що підписи не містять крапки.
- Типові значення й приклад List мають шаблон із двох Text: `item.title` (h3) і `item.text`; `List.png` перезнято, на ньому видно елементи й перемикач.
- Тести: `layout-blocks.test`, `primitives.test`, `item-binding.test`, `blocks.test`, e2e вітрини (заголовок і текст елемента в справжньому браузері).

## Стадія 4.6. Палітра, JSON Schema, документація

- [x] Категорія Layout: Stack, Grid, Carousel, List, Modal, Accordion (`blocks.test.tsx`: рівно одна категорія для кожного, порядок); `json-schema.test` покриває нові схеми й межі (`maxItems`).
- [x] Перевірка слів у панелі: у підписах немає `id`, `method`, `target`, `slot`, `source` (як у `style-fields.test`).
- [x] Каталог блоків `/_blocks` і PNG-превʼю: `ONLY=Accordion,Modal,Carousel,List npm run capture-previews`; `BLOCK_PREVIEWS` без `Faq` і збігається з текою.
- [x] Документи: розділ «Що є зараз» палітри, `architecture.md`, результати перевірок цього плану.
- [x] Повний прогін: vitest, typecheck, `check:english`, збірка вітрини, e2e редактора (новий `layout-containers.spec.ts`: додати Accordion і змінити пункти, додати Modal, відкрити його кнопкою в перегляді, додати слайди в Carousel, створити List і побачити помилку для `item.*` поза ним) і e2e вітрини.

**Результат 4.6 (2026-12-15):**
- Порядок категорії Layout (Stack, Grid, Carousel, List, Modal, Accordion) і превʼю `Accordion`, `Modal`, `Carousel`, `List` вже перевіряли тести попередніх стадій; `Faq` ніде не лишився.
- Нові тести: підписи панелі контейнерів без технічних слів (`id`, `method`, `target`, `slot`, `source`, `children`...); JSON Schema для агента містить межі контейнерів (Accordion до 30 питань, List до 100 елементів і 50 на сторінку, Carousel 1–6 слайдів на екрані).
- Документи: розділ «Що є зараз» палітри й `architecture.md` (з нього прибрано Faq).

## Результати перевірок

Фаза 4 завершена (2026-12-15):
- vitest: 139 файлів, 3082 тести, усе пройшло.
- `npm run typecheck`: 0 помилок; `npm run check:english`: 0 нечистих рядків; збірка вітрини успішна.
- e2e редактора: 58 з 58. e2e вітрини (на зсунутих портах, бо 3100 зайнятий чужим процесом): 49 з 49.
- Відхилення від переліку 4.6: окремого e2e-кроку «Item data поза List» у редакторі немає, правило перевіряють тести схеми (`layout-blocks.test`); у редакторі помилки дерева показує публікація, а не полотно.
- Не перевірено вручну: крок числового поля в справжньому браузері, вибір Button кліком у стенді e2e (Puck перехоплює клік), сторінка «Editor: Layout containers» для дошки артефактів не створена, ескіз Faq у Meta4 (`addPage.txt`) застарів і потребує погодження.

## Відкриті питання

- Стилі й вибір елементів усередині слотів Puck: у редакторі слот огортає дітей у службові блоки, тож стилі Carousel (`> *`) і List треба перевірити на полотні, а не лише на сервері (4.3, 4.4).
- Колекційне джерело List (товари, категорії) чекає даних (питання 1 палітри); у фазі 4 елементи вводяться вручну.
- Пункт «On click» для `setPage` і `scroll` до сторінки List: не в цій фазі.
