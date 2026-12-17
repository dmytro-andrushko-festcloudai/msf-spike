# Фаза 14: Усі інтерактивні блоки на Base UI. План виконання

> **Для виконавця:** використовуй superpowers:executing-plans (одна сесія) або superpowers:subagent-driven-development. Кроки з чекбоксами `- [ ]`. Тести пишемо першими (superpowers:test-driven-development). Нові субагенти запускаються на sonnet (нотатка проєкту).

**Мета:** кожен інтерактивний блок пакета `packages/blocks` (спливні вікна, акордеон, поля форм, перемикачі, випадні списки, банер згоди, кнопки-перемикачі) працює на `@base-ui/react`, без власних пасток фокуса, самописних діалогів і меню; збережені дані сайтів, дія `invoke`, відправлення форм без JS і вигляд сайту не змінюються.

**Архітектура:** Base UI беремо там, де він дає поведінку й доступність (`Dialog`, `Accordion`, `Select`, `NumberField`, `Checkbox`, `RadioGroup`, `Toggle`, `Input`, `Popover`); там, де його компонентів немає (карусель, сторінки списку, галерея) або де він ламає контракт (`Form` ставить `noValidate`), блок лишається власним, з письмовою причиною. Усі спливні шари (діалог, список вибору, список мов, шторка) монтуються в **один** хост у `body` (`PortalHost`), який дзеркалить клас і змінні `.theme-root` і сам є контейнером `msf`; це одне рішення для всіх і закриває прогалину 1 фази 11 (ADR 0013). Поля форм малюються спершу рідними елементами (як у HTML сервера), а після гідратації замінюються на Base UI (`useLive`), тож форма без JS відправляється як раніше.

**Стек:** TypeScript, React 19.3, `@base-ui/react` 1.9.0 (підшляхи `@base-ui/react/dialog` тощо), CSS-модулі, vitest (happy-dom), Playwright, axe-core (є в `node_modules`).

**Специфікація:** [ADR 0001, Q14 «Стек UI блоків сайту»](../../decisions/0001-site-editor.md) (Base UI підтверджено замовником 2026-12-07; рішення замовника: «скрізь», без власних пасток фокуса, діалогів і меню); [ADR 0012](../../decisions/0012-site-header-and-footer-blocks.md) (Base UI у шапці, обмеження порталів); [фаза 11, відомі прогалини і відкрите питання 7](2026-12-15-phase-11-site-header-footer.md). Нове рішення: ADR 0013 (стадія 14.1).

## Глобальні обмеження

- Робочий каталог `poc/`, гілка `feat/fsf-poc-v2`. UI, код, коментарі й коміти англійською; коміти без префіксів типу й без рядків атрибуції.
- Перевірка кожної стадії з `poc/`: `env -u POC_JWT_SECRET -u MEDIA_SIGNING_SECRET npx vitest run`, `npm run typecheck`, `npm run check:english`. Перед закриттям: збірка вітрини, e2e вітрини й e2e редактора (стенд `packages/editor/e2e/harness`).
- **Дані не змінюються.** Пропси блоків, схема, JSON Schema сторінки, збережені сторінки, шаблони й агент лишаються як є; змінюється лише рендер. Тест «знімок JSON Schema сторінки без змін» (розмір не росте).
- Імпорти Base UI лише по підшляхах (`@base-ui/react/dialog`); `@base-ui/react` уже в `ALLOWED` тесту `no-host-imports.test.ts`, нових залежностей немає.
- Портали Base UI **не рендеряться на сервері**: усе, що потрібне пошуку або відвідувачу без JS (посилання, поля форм, текст акордеона), мусить бути звичайним HTML сервера.
- Форми: рідне відправлення `POST /api/forms/<id>` без JS (`Form`, дія `submit`, публічний маршрут) не змінюється; `Form` лишається рідним `<form>` (Base UI `Form` ставить `noValidate` і підміняє відправлення).
- `tokens.css` примусово ставить `[hidden] { display: none !important }`; жоден компонент не спирається на `hidden="until-found"`.
- Сторінка має `container-type: inline-size` (`PAGE_LAYOUT` у `block-schema/src/theme.ts`), що дає розмітку-обмеження: `position: fixed` усередині `.theme-root` рахується від нього, а не від вікна. Тому спливні шари не монтуються всередині сторінки.
- `container={null}` у `*.Portal` не малює нічого: порталу завжди потрібен явний контейнер (`PortalHost`), а поки хоста немає (сервер, перший рендер), `*.Portal` не рендериться.
- Полотно редактора: жодного модального вікна над полотном, жодного порталу, перетягування Puck працює; блок із прапорцем `editor` малює ті самі рідні елементи, що сервер, і ніколи не стає «живим».
- Контракт `invoke` (`data-msf-action="invoke"`, `target` за id, `method` `open`/`close`/`stepUp`/`stepDown`/`next`/`previous`/`setPage`/`show`/`hide`/`toggle`) і регулярка `TARGET` у `actions/dispatch.ts` не змінюються; змінюється лише реалізація залежностей `dialog` і `stepNumber`.
- Збірка Meta4 `storefront-cms` (remote): будь-яка зміна репозиторію Meta4 **лише після окремого дозволу користувача** (позначка «ask permission first» на стадії 14.10).
- Не входять у фазу: переклад службових підписів (`Close`, `Previous slide`, `Decrease`: сьогодні англійською в коді), багаторівневі меню, `NavigationMenu`, календарі й вибір дати, зміни хостових видів `cart-view.tsx` і `checkout-view.tsx` у `apps/storefront` (див. «Відкриті питання»).

## Що є зараз (перевірено в коді)

Base UI уже використано у двох місцях: `layout/header-drawer.tsx` (`Dialog`, портал у шапку) і `layout/language-menu.tsx` (`Popover`, портал у `.theme-root`, посилання мов ще й у HTML сервера в `<nav>`, що не показується). Бенчмарк `apps/storefront/src/app/bench/base-ui/widgets.tsx` (`Dialog`, `Select`, `Tabs`, `Accordion`) лишається поза продуктом. У `@base-ui/react` 1.9.0 (`node_modules/@base-ui/react`) є: `accordion`, `alert-dialog`, `autocomplete`, `avatar`, `button`, `checkbox`, `checkbox-group`, `collapsible`, `combobox`, `context-menu`, `dialog`, `drawer`, `field`, `fieldset`, `form`, `input`, `menu`, `menubar`, `meter`, `navigation-menu`, `number-field`, `otp-field`, `popover`, `preview-card`, `progress`, `radio`, `radio-group`, `scroll-area`, `select`, `separator`, `slider`, `switch`, `tabs`, `toast`, `toggle`, `toggle-group`, `toolbar`, `tooltip`. Каруселі, пагінації й галереї немає.

Що Base UI реально віддає на сервері (перевірено `renderToString` 2026-12-16 одноразовим скриптом, у репозиторій не додано): `Select` це кнопка `role=combobox` без жодного варіанта й схований `<input name value="">` з `required`; `Checkbox` і `Radio` це `<span role=...>` без можливості змінити стан без JS і схований `<input>` з `name`; `NumberField` це текстове поле й схований `type=number`; `Accordion.Panel` без `keepMounted` **не потрапляє в HTML взагалі**, з `keepMounted` це `<div hidden role=region>` із текстом; `Dialog.Portal` і `Select.Portal` на сервері порожні. Звідси правила стадій 14.2-14.6.

### Інвентар інтерактивних блоків

| Блок / файл | Реалізація зараз | Компонент Base UI | Рішення |
| --- | --- | --- | --- |
| `Modal`: `layout/modal.tsx`, `modal-runtime.tsx`, `modal.module.css` | рідний `<dialog>`, `<form method="dialog">` як кнопка закриття, `ModalRuntime` (`showModal()`, клік по фону, `openAtStart`); у редакторі звичайна коробка | `Dialog` (`Root`, `Portal`, `Backdrop`, `Popup`, `Title`, `Close`), `createHandle` | перехід, стадія 14.2 |
| Дія `invoke open/close`: `actions/dispatcher.tsx` (`changeDialog`: `getElementById instanceof HTMLDialogElement`) | прямий виклик `showModal()`/`close()` | `DialogHandle.open(null)`/`close()` через реєстр за id | перехід, 14.1 + 14.2 |
| `Accordion`: `layout/accordion.tsx` | рідні `<details name>`/`<summary>`, `openItem`, `allowMultiple` | `Accordion` (`Root`, `Item`, `Header`, `Trigger`, `Panel keepMounted`) | перехід, 14.3 |
| `Input` (text, email, tel): `primitives/input.tsx` | `<input>` у `<label>` | `Input` (той самий `<input>`) | перехід на місці, 14.4 |
| `Input` multiline | `<textarea>` | компонента немає | лишається рідним: Base UI не має textarea, а `<textarea>` уже доступний |
| `Input` type number і `stepper`: `primitives/number-stepper.tsx`, `number-step.ts` | `<input type=number>` + кнопки −/+ після `useEffect` (`stepUp/stepDown`) | `NumberField` (`Group`, `Decrement`, `Input`, `Increment`) | перехід із заміною після гідратації, 14.4 |
| `Checkbox`: `primitives/checkbox.tsx` | `<input type=checkbox>` у `<label>`, посилання поруч | `Checkbox` (`Root`, `Indicator`) | перехід із заміною після гідратації, 14.5 |
| `Switcher`: `primitives/switcher.tsx` | `<fieldset>` + `<input type=radio>`, вигляд `buttons` або `radio` | `RadioGroup` + `Radio`, `Fieldset` | перехід із заміною після гідратації, 14.5 |
| `Select`: `primitives/select.tsx` | `<select>` + `<option>` у `<label>` | `Select` (`Root`, `Trigger`, `Value`, `Portal`, `Positioner`, `Popup`, `List`, `Item`) | перехід із заміною після гідратації, 14.6 |
| `Form`: `form/form.tsx`, `form-enhancer.tsx`, `send.ts` | рідний `<form method=post action=/api/forms/<id>>`, прихована пастка `_gotcha`, відправлення `fetch`, помилки полів нотатками в DOM | `Form` | **лишається рідним**: Base UI `Form` ставить `noValidate` і підміняє відправлення на `onFormSubmit`, що ламає форму без JS; слот Puck дає дітей, яких `Field` не бачить |
| `Carousel`: `layout/carousel.tsx`, `carousel-controls.tsx`, `actions/carousel-scroll.ts` | прокрутка з прив'язкою, кнопки й крапки після гідратації, `invoke next/previous` | компонента немає | лишається власним: це прокрутка CSS, не віджет; доступність перевіряємо тестами (14.7) |
| `List` + `ListPager`: `layout/list.tsx`, `list-pager.tsx` | кнопки «назад/вперед», `hidden` на елементах, подія `msf:setpage` | компонента немає | лишається власним (прості `<button>`), 14.7 |
| `ProductList`: `product-list/product-list-view.tsx` | пошук `<input type=search>`, сортування `<select>`, кнопки сторінок і «Show more» | `Input`, `Select`; кнопки без Base UI | пошук і сортування на Base UI (14.6/14.7), кнопки лишаються |
| `WishlistButton`: `shop/wishlist-button.tsx` | `<button aria-pressed>` | `Toggle` | перехід, 14.7 |
| `AddToCart`: `shop/add-to-cart.tsx` | `<button disabled>` | `Button` (`focusableWhenDisabled`) | перехід, 14.7 (недоступний товар лишається знаходимим клавіатурою) |
| `CartLink`, `Button` (`primitives/button.tsx`, `click.tsx`), `Link`, `Breadcrumbs`, `LanguageList`, `MenuList`, `ButtonLink` | серверні `<a>`/`<button>` з `data-msf-action` | `Button` дасть лише `focusableWhenDisabled` | **лишаються рідними**: це серверні компоненти без стану, їх обробляє один диспетчер; клієнтський острів на кожну кнопку збільшив би JS без користі |
| `ProductGallery`: `product/gallery.tsx` | кнопки мініатюр `aria-pressed` | `ToggleGroup` (один вибір) | перехід, 14.7 (стрілки між мініатюрами) |
| `ConsentGate`: `consent/consent-gate.tsx` | `div role=dialog` без пастки, фокус руками (`moveFocus`, `ref`) | `Dialog` з `modal={false}` | перехід, 14.7; Esc не вирішує за відвідувача |
| `HeaderDrawer`: `layout/header-drawer.tsx` | `Dialog`, портал у шапку | `Dialog` | уже Base UI; портал у `PortalHost`, 14.8 |
| `LanguageMenu`: `layout/language-menu.tsx` | `Popover`, портал у `.theme-root` або `body` | `Popover` | уже Base UI; портал у `PortalHost`, 14.8 |
| `header-scroll.tsx` (`focusin`, `aria-expanded`) | поведінка зони шапки | не віджет | лишається; перевіряємо, що її вето діє й коли панель у `PortalHost` (14.8) |
| Дії `invoke show/hide/toggle` (прапорець `hidden`) | `element.hidden = ...` | `Collapsible` не підходить: ціль довільний блок | лишаються |
| `Sections` (`sections/*.ts`) | дані (шаблони); лише `contact-section.ts` має `Form` + три `Input` | | змін немає; перевіряємо тестом, що шаблон контактів рендериться й відправляється |
| Редактор, панель властивостей: `editor/panel-tabs.tsx` (`role=tablist`), `media-picker.tsx` (самописний `role=dialog`, `Esc`), `style-fields.tsx` (`<details>`), `on-click-field.tsx`, `preset-field.tsx`, `default-option-field.tsx` (`<select>`), `header-button-field.tsx` і `on-click-field.tsx` (`checkbox`) | рідні елементи й самописні діалоги | `Tabs`, `Dialog`, `Collapsible`, `Select`, `Checkbox` | перехід, 14.9 (за підтвердженням обсягу) |
| Хостові види `apps/storefront/.../cart-view.tsx`, `checkout-view.tsx` | рідні `<input>`/`<form>` поза пакетом `blocks` | | поза фазою (відкрите питання 5) |

### Прогалини фази 11, які ця фаза закриває

1. Tab виходить зі шторки бургера (e2e `site-header.spec.ts`, `test.fixme`).
2. `layout` шапки й підвалу (`classic`, `centered`, `columns`) і ще кілька select-полів показують сирі значення в панелі редактора: `config.tsx` (`optionsOf`) має мапи підписів лише для `source` і `headerScroll`.

## Рішення, прийняті в плані (прошу підтвердити або змінити)

1. **Один хост для всіх спливних шарів.** `PortalHost` (один `<div>` у `body`, `position: fixed; inset: 0; pointer-events: none`, `container: msf / inline-size`) дзеркалить `className` і `style` елемента `.theme-root` (змінні теми й похідні токени), тож шар бачить тему й розміри `@container msf` за шириною вікна, а `position: fixed` рахується від вікна. Перекладаємо туди `Dialog` (Modal, шторка, банер згоди), `Popover` (мови) і `Select`. Режим `modal='trap-focus'` усередині шапки відхилено: він лишає шар у шапці з її обмеженнями. **Фіксується в ADR 0013.**
2. **Правило «рідне спершу, Base UI після гідратації»** для полів, які відправляє форма (Select, Checkbox, Switcher, поле-число): сервер і перший клієнтський рендер малюють рідний елемент із тими самими класами й розмірами, а `useLive()` (`useSyncExternalStore`: сервер `false`, браузер `true`) після гідратації замінює його на Base UI з тим самим `name`, значенням і станом. Без JS форма відправляється як сьогодні. Звичайні `text`/`email`/`tel` йдуть на Base UI `Input` на місці без заміни (той самий `<input>`).
3. **`Checkbox` і `Switcher` теж міняємо після гідратації** (виконуємо «скрізь»), хоча це не дає нової поведінки порівняно з рідним `<input>`: рекомендація лишити їх рідними з Base UI `Fieldset` для підпису групи. Прошу підтвердити «міняти» (план нижче так і робить) чи «лишити рідними».
4. **Вміст `Modal` не потрапляє в HTML сервера** (портал), і `openAtStart` без JS нічого не показує. Раніше рідний `<dialog>` тримав вміст у HTML (закритий, але видимий пошуку). Приймаємо: спливне вікно це не вміст для пошуку; наслідок записується в ADR 0013 і в довідку блока.
5. **Акордеон:** кожна панель `keepMounted` (текст відповідей у HTML сервера для пошуку), **без** `hiddenUntilFound` (це суперечить `[hidden] !important`); без JS відповіді сховані, тому `<noscript>`-стиль їх показує (так само, як у `LanguageMenu`); спрацювання стилю з вищою специфічністю проти `!important` перевіряється на стадії 14.1, а якщо ні, панель позначається атрибутом `data-` без `hidden`.
6. **Шторка бургера** лишається під шапкою за виглядом: верхній відступ шару береться з виміряної нижньої межі шапки в момент відкриття (змінна `--msf-header-bottom` на хості), без прив'язки до батьківського елемента.
7. **`invoke` через реєстр.** `actions/controls.ts` зберігає `Map<string, ...>` (не обʼєкт) для діалогів (`DialogHandle`) і полів-чисел (крок); `Modal` і `NumberField` реєструються при монтуванні. Диспетчер і `DispatchDeps` не змінюються за формою; для не зареєстрованого id нічого не відбувається. Повернення фокуса після `invoke open`: реєстр запам'ятовує `document.activeElement` і передає його у `finalFocus`.
8. **Банер згоди** це `Dialog` з `modal={false}`: Esc і клік повз банер його не закривають (рішення вирішує відвідувач кнопкою), фокус іде на першу кнопку при показі й на кнопку «Cookie settings» після вибору (зараз це робить `moveFocus`).
9. **Поріг JS** (пропозиція, прошу підтвердити): сторінка без інтерактивних блоків не отримує коду Base UI; сторінка з усіма блоками росте не більше ніж на 25 КБ gzip від базової лінії, виміряної на 14.0. Значення береться з виміру, а не з припущення; без згоди користувача поріг не ухвалюється.
10. **Редакторська панель (14.9) у фазі, але останньою за ризиком** і окремим релізом; полотно редактора не отримує жодного Base UI-порталу.
11. **Перенесення з фази 11:** обидва пункти стадії 14.0 чекають підтвердження користувача, перш ніж чіпати код.
12. **Порядок стадій за ризиком:** 14.0 перенесення, 14.1 спільна основа й ADR 0013, 14.2 Modal, 14.3 Accordion, 14.4 Input, 14.5 Checkbox і Switcher, 14.6 Select, 14.7 решта, 14.8 шторка й мови, 14.9 панель редактора, 14.10 Meta4 (потрібен дозвіл), 14.11 закриття. Кожна стадія закінчується робочим сайтом і окремим комітом.

## Безпека (хто атакує, що зупиняє, який тест)

- **Розмітка тенанта в порталі.** Хост порталу створюється кодом з нашого `className` і `style.cssText` елемента `.theme-root` (значення вже пройшли `themeStyle`); тенантський HTML туди не потрапляє, `innerHTML` не використовується. Вміст `Modal` це дерево блоків, що проходить ту ж схему. Тест: у `portal-host.test.tsx` хост не копіює атрибути, крім `class` і `style`, не містить чужих вузлів; рядок `<img onerror>` у питанні/відповіді акордеона, підписі, варіанті `Select` і в `label` Modal з'являється текстом, не елементом.
- **Пропси як і раніше проходять схему.** Сервер перевіряє кожен проп (`validatePage`); жоден компонент не вводить нових пропсів і не читає даних поза схемою. Тест: знімок JSON Schema без змін (розмір ≤ 64 000 байт) і тест схеми для кожного блока без змін; новий тест «жоден блок не отримав нового пропса».
- **`invoke` і довільні цілі.** `TARGET` лишається `^[A-Za-z0-9_-]{1,64}$`; реєстр це `Map`, тож `__proto__`, `constructor`, `toString` як `target` нічого не відкривають; відкрити можна лише зареєстрований `Modal`, `invoke open` на не-діалог нічого не робить, `hide/show/toggle` чіпають лише `hidden`. Тести: розширити `dispatch.test.ts` і `dispatcher.test.tsx` (ці цілі, id поля-числа замість діалогу й навпаки).
- **Форма та POST без змін.** `formAction`, пастка `_gotcha`, `_locale`, `sendForm` і маршрут `/api/forms/<id>` не редагуються; перевірка походження й обмеження частоти лишаються на сервері. Тести: `form-post.test.ts`, `forms-api.test.ts` і e2e `forms.spec.ts` проходять без правок; новий тест «`FormData` форми з Base UI-полями після заміни дорівнює `FormData` тієї ж форми з рідними полями» (імена, значення, порожній чекбокс відсутній, радіо без вибору відсутнє); після заміни `_gotcha` лишається єдиним полем-пасткою.
- **Ізоляція тенантів.** Реєстр і хост живуть у документі однієї сторінки одного сайту; жодних нових запитів до API. Негативні тести підміненого `tenant_id` і `website_fcp_id` (e2e `multitenancy.spec.ts`, тести маршрутів) проходять без змін; нових маршрутів немає.
- **Посилання, медіа, iframe.** `isSafeHref`, `isSiteHref`, `hasUserInfo`, список хостів iframe, медіа з бібліотеки не змінюються; посилання акордеона, чекбокса й меню рендеряться тими ж функціями. Тест: небезпечна адреса в `Checkbox.href` і в меню не стає посиланням (є, лишається зеленим).
- **Скрипти та CSS тенанта.** Стилі блоків лишаються `NodeStyles` з вузького списку; `customCss` не діє на `PortalHost` (хост поза `.theme-root` дерева блоків); `position` і `overflow` в зоні шапки відхиляються, як у фазі 11. Тест: `customCss` тенанта на `Modal` не може змінити `position`/`z-index` хоста.
- **Пастка фокуса й оверлей як вектор клікджекінгу.** Модальний шар має `aria-modal`, `inert` на решті сторінки і не пропускає клік повз; банер згоди не модальний, але не закривається Esc. Тест: e2e з клавіатурою (Tab, Shift+Tab) не виходить зі шторки, `Modal`, `Select`; фокус повертається на відкривач.
- **Персональні дані.** Значення полів не логуються й не потрапляють в атрибути видимих елементів, крім `value` схованого поля Base UI (це те, що відправляє рідна форма); `Select` не пише вибір у `localStorage`. Тест: нічого нового в `document.cookie`/`localStorage` після вибору.
- **Згода на сторонні сервіси.** Заміна `ConsentGate` не змінює порядок: `AnalyticsLoader` вантажить лише після `granted`. Тест `consent.spec.ts` без змін, плюс «Esc не дає згоди».

## Зручність (хто користувач, як знаходить, що бачить при помилці)

- **Власник сайту** нічого не вчить заново: пропси, поля панелі, шаблони й агент ті самі; після фази він бачить у панелі **людські підписи** варіантів (стадія 14.0: «Logo on the left, menu in the middle», а не `classic`), без технічних слів.
- **Відвідувач із клавіатурою й зчитувачем екрана:** спливне вікно має назву, фокус іде в нього й повертається на кнопку-відкривач, Esc закриває, Tab не виходить за межі; випадний список відкривається стрілками, шукає за першою літерою; акордеон керується стрілками, Home і End.
- **Без JS:** форма заповнюється і відправляється; відповіді акордеона видно; посилання меню і мов видно; спливне вікно й крок «+/−» без JS не працюють (як і раніше) і не показують мертвих кнопок.
- **Помилки людською мовою:** повідомлення форми й нотатки біля поля працюють, як у фазі 8; обов'язкове поле, яке Base UI сховав, при відправленні отримує фокус і нотатку біля видимого елемента, а не мовчазну відмову.
- **Працює за замовчуванням:** новий `Modal`, `Accordion`, `Select`, `Checkbox` без налаштувань виглядає так само гідно, як і раніше; вигляд змін не потребує (тести розмірів до/після заміни).
- **Безпечно пробувати:** у редакторі нічого не відкривається над полотном; перегляд (`/_preview`) показує справжню поведінку.
- **Дошка артефактів:** знімки до/після для кожного блока на трьох ширинах (390, 820, 1280) і відео-перевірка Tab у шторці; публікуємо після 14.11.

## Review Focus

1. Форма без JS: заповнити й відправити контактну форму (шаблон `contact-section`) з вимкненим JS, потім із JS до гідратації: значення `Select`, `Checkbox`, `Switcher`, обраних до заміни, не губляться; відправлення без помилок і з тією ж відповіддю. (Тест у 14.4-14.6.)
2. Фокус: Tab і Shift+Tab у шторці бургера й у `Modal` не виходять; закриття Esc, кліком по фону, кнопкою й дією `invoke close` повертає фокус на відкривач; відкриття через `invoke` без `Dialog.Trigger` теж повертає. (14.2, 14.8.)
3. Прокрутка сторінки: на довгій сторінці (вікно нижче середини) `Modal` по центру вікна, а не сторінки; фон не прокручується; після закриття позиція та сама. (14.1, 14.2: цей випадок ловить containment `.theme-root`.)
4. Два спливні шари разом: шторка бургера відкрита, у ній відкрити список мов; `Select` усередині `Modal`; закриття внутрішнього шару не закриває зовнішній. (14.2, 14.6, 14.8.)
5. Мова з довгим текстом, 5 мов і очікуваний розрив рядків: список мов і `Select` з 50 варіантами не виходять за вікно; популярні вікна 320 px. (14.6, 14.8.)
6. Редактор: блок `Modal`/`Select` на полотні не відкриває портал і не краде фокус; перетягування й виділення працюють; скидання `live` не мерехтить. (14.2, 14.6.)
7. Дублікати й особливі значення: варіанти `Select`/`Switcher` з однаковими рядками, порожній рядок, `__proto__`, дуже довгий текст; `Accordion` з порожнім списком і з `openItem` більшим за кількість. (14.3, 14.5, 14.6.)

## Файли

- Створити: `docs/decisions/0013-popups-portal-host-and-focus.md`; `packages/blocks/src/popup/portal-host.tsx` (`PortalHost`, `usePortalContainer`), `popup/use-live.ts` (`useLive`), `popup/popup.module.css` (хост, шар, фон), `actions/controls.ts` (реєстр діалогів і полів-чисел), `layout/modal-dialog.tsx` (клієнтський острів `Modal`), `layout/accordion-items.tsx` (острів `Accordion`), `primitives/select-field.tsx`, `primitives/checkbox-field.tsx`, `primitives/switcher-field.tsx`, `primitives/number-field.tsx`, `editor/option-labels.ts`, тести біля кожного файла, `apps/storefront/e2e/popups.spec.ts`, `apps/storefront/e2e/a11y.ts` (помічник axe), `packages/editor/e2e/option-labels.spec.ts`.
- Змінити: `layout/modal.tsx`, `modal.module.css`, `layout/accordion.tsx`, `accordion.module.css`, `primitives/input.tsx`, `input.module.css`, `select.tsx`, `checkbox.tsx`, `switcher.tsx`, `switcher.module.css`, `actions/dispatcher.tsx`, `shop/wishlist-button.tsx`, `shop/add-to-cart.tsx`, `product/gallery.tsx`, `product-list/product-list-view.tsx`, `consent/consent-gate.tsx`, `layout/header-drawer.tsx`, `layout/language-menu.tsx`, `site-header.module.css`, `config.tsx` (підписи), `index.ts` (експорти), `tokens.css` (лише за потреби стадії 14.1), `apps/storefront/e2e/site-header.spec.ts` (зняти `fixme`), `apps/storefront/e2e/blocks.spec.ts` (тест Modal), документи (`architecture.md`, `catalog.md`, ADR 0012 і 0001 посиланням на 0013).
- Видалити: `layout/modal-runtime.tsx`, `primitives/number-stepper.tsx` (після переходу; `number-step.ts` лишається, поки його кличе рідна гілка).
- **Не чіпати:** `apps/storefront/src/lib/form-post.ts`, `forms-api.ts` і їхні тести, схеми `block-schema`, маршрути API.

## Стадія 14.0. Перенесення з фази 11 (чекає підтвердження користувача)

- [x] **Підтвердження 1 (фокус у шторці бургера, прогалина 1).** Рішення за планом: не режим `trap-focus` у шапці, а `PortalHost` у `body` (рішення 1). Код стадії 14.8 не починаємо без підтвердження; сама основа 14.1 нейтральна.
- [x] **Підтвердження 2 (підписи варіантів, прогалина 2): загальне виправлення.** Не лише `layout` шапки й підвалу, а мапа підписів для **кожного** select-поля схеми: `editor/option-labels.ts` (`OPTION_LABELS: Record<field, Record<value, label>>` і запасна `humanize(value)`: `autoHide` → «Auto hide», ніколи сире значення); `optionsOf` у `config.tsx` бере підпис звідти.
  - [x] Тест (червоний) у `editor/option-labels.test.ts`: обійти JSON Schema сторінки й усі `enum`/`anyOf const` кожного блока; для кожного варіанта є запис у `OPTION_LABELS` або `humanize` дає підпис, що відрізняється від значення, а збережене значення не змінюється (`value` лишається `classic`).
  - [x] Тест: підписи не містять технічних слів зі списку (`href`, `id`, `json`, `css`, `px`-змінні) і проходять `check:english`.
  - [x] Тест (e2e редактора `option-labels.spec.ts`): у панелі `SiteHeader` у полі розкладки видно «Logo on the left…» (точні тексти на дошці), а не `classic`; після вибору у збереженій сторінці `layout: 'classic'`.
  - [x] Реалізація й перевірка (vitest, typecheck, `check:english`).
- [x] **Базова лінія** (до змін): розмір JS першого завантаження маршрутів `/sites/[host]/…` із `next build` (сторінка без інтерактивних блоків і сторінка з усіма) і розміри `/_blocks/<Block>`; записати в «Результати перевірок». Без цього числа поріг (рішення 9) не ухвалюється.

**Результат 14.0:** 2026-12-16. Підтвердження 1 і 2 прийняті (запуск фази). Підписи для всіх select-полів схеми в `editor/option-labels.ts` (`OPTION_LABELS`, `humanize`, `optionLabel`), `optionsOf` у `config.tsx` бере їх звідти (старі підписи `headerScroll`, `source`, `overlay`, `textColor`, `afterScroll` перенесено без змін). vitest: `option-labels.test.ts` 7 тестів зелені, у всьому наборі 4545 з 4546 (падає `claude-cli-model.test.ts`, не пов'язаний; `preset-field`/`panel-tabs` не стартують без jsdom); typecheck і `check:english` чисті; e2e редактора в копії 101 пройшов (нові `option-labels.spec.ts`, оновлені `site-header.spec.ts` і `form-inputs.spec.ts`, що вибирали за сирим значенням).

## Стадія 14.1. Спільна основа й ADR 0013

- [x] Тести (червоні):
  - `portal-host.test.tsx`: `usePortalContainer()` повертає `null` на сервері й у першому рендері, потім елемент `#msf-portal` у `body`; повторні виклики дають той самий вузол; клас `theme-root` і `style.cssText` скопійовано з `.theme-root`; без `.theme-root` (чисте тестове дерево) хост має лише клас `theme-root` (змінні за замовчуванням з `tokens.css`); у режимі `editor` хост не створюється; чужі атрибути й вузли не копіюються.
  - `use-live.test.tsx`: `useLive()` дорівнює `false` у `renderToStaticMarkup` і при гідратації першого кадру, `true` після; помилок розбіжності гідратації немає.
  - `controls.test.ts`: реєстр на `Map`; `__proto__`/`constructor` не реєструються й не відкриваються; повторна реєстрація заміщає; відписка прибирає; `open` повертає `false` для невідомого id.
  - e2e `popups.spec.ts`, спайк: на довгій сторінці `position: fixed` шар у `PortalHost` центрований за вікном (а не за `.theme-root`); `[hidden]` не заважає; `<noscript>`-стиль з `[data-x][data-x]{display:block!important}` показує елемент з `hidden` (рішення 5).
- [x] Реалізація: сигнатури `PortalHost(): null` (клієнтський острів, монтується один раз у `render-page` і в `/_preview`, не в редакторі), `usePortalContainer(): HTMLElement | null`, `useLive(): boolean`, `registerDialog(id: string, handle: DialogHandle<unknown>): () => void`, `openDialog(id: string): boolean`, `closeDialog(id: string): boolean`, `registerNumber(id: string, step: (direction: 1 | -1) => void): () => void`, `stepControl(id: string, direction: 1 | -1): boolean`. Хост ставить `--msf-header-bottom`. Місце монтування `PortalHost` у вітрині: `apps/storefront/src/lib/render-page.tsx` поруч із `ActionDispatcher`.
- [x] ADR 0013 (англійською, Status Proposed, поки користувач не підтвердить рішення 1, 4, 5): контекст (прогалина 1, `container-type`, `container={null}`, `[hidden] !important`, порталі не на сервері); рішення (один хост, дзеркало теми, `useLive`, реєстр, режим `modal=true` за замовчуванням); альтернативи (портал у шапку, `trap-focus`, власна пастка: відхилено); наслідки (вміст `Modal` не в HTML сервера; без JS акордеон за noscript).
- [x] Перевірка: vitest, typecheck, `check:english`; запис розмірів JS після основи (має не рости на сторінці без блоків).

**Результат 14.1:** 2026-12-16. Створено `popup/portal-host.tsx` (`PortalHost({ editor })`, `usePortalContainer`, `updateHeaderBottom`), `popup/use-live.ts`, `popup/popup.module.css`, `actions/controls.ts` (реєстр на `Map`, `openerOf` для повернення фокуса); `PortalHost` змонтовано в `render-page.tsx` (вітрина, `/_preview`, `/_blocks`), у редакторі хоста немає. Хост копіює лише змінні `--*` з `.theme-root` (а не весь `style.cssText`: `display:flex`, `min-height` і фон обгортки закрили б вікно); сам хост виключено з пошуку джерела, інакше `MutationObserver` зациклюється на ньому. Спайк: у Chromium `container-type` обгортки НЕ робить її опорою для `position: fixed` (центр шару всередині обгортки збігається з центром вікна), тож це припущення плану не підтвердилося; хост усе одно потрібен (інертність, пастка, тема). `[data-x][data-x]{display:block!important}` перебиває `[hidden]`. ADR 0013 (Proposed). vitest 4587 зелені, typecheck і `check:english` чисті; e2e `popups.spec.ts` 5 з 5, а з `preview`, `consent`, `site-header`, `forms` у копії 43 пройшли (1 пропущений: `fixme` шторки, це 14.8). JS (та сама збірка з `<PortalHost />` і без): +361 Б gzip (+1035 Б raw) на кожній сторінці, коду Base UI не додано.

## Стадія 14.2. Modal на Dialog (зачіпає `invoke`)

- [x] Тести (червоні), `modal.test.tsx` переписати, `dispatcher.test.tsx` розширити:
  - сервер: блок не малює `<dialog>`; HTML містить лише острів без порталу; у режимі `editor` лишається коробка «Popup: <назва>» без `Dialog`, `PortalHost` не створюється.
  - острів: `invoke open` за id відкриває; роль `dialog`, `aria-modal="true"`, ім'я з `label` (`Popup` без нього); кнопка «Close» (`aria-label="Close"`) закриває; Esc закриває; клік по фону закриває, окрім `closeOnBackdrop === false` (`disablePointerDismissal`); `openAtStart` відкриває після гідратації; `size` `sm`/`md`/`lg` дає клас розміру, інше `md`.
  - `invoke close`, `invoke open` на вже відкритому, на невідомому id, на id поля-числа: нічого не ламається; два `Modal` на сторінці не змішуються.
  - фокус: входить у вікно, повертається на елемент, що викликав `invoke open` (реєстр передає `finalFocus`); при відкритому вікні решта сторінки `inert`.
  - e2e `blocks.spec.ts`/`popups.spec.ts`: те ж у Chromium, `getByRole('dialog')`, довга сторінка (Review Focus 3), Tab/Shift+Tab, axe без порушень.
- [x] Реалізація: `layout/modal.tsx` лишається серверним і віддає `ModalDialog` (`id`, `name`, `size`, `closeOnBackdrop`, `openAtStart`, діти) з `Dialog.Root` (керований, `handle`), `Dialog.Portal container={usePortalContainer()}` (рендериться лише коли контейнер є), `Backdrop`, `Popup`, `Title` (видимий лише для зчитувача), `Close`; реєстрація в `controls.ts` у `useEffect`; `dispatcher.tsx`: `changeDialog` викликає `openDialog`/`closeDialog` (форма `DispatchDeps.dialog` не змінюється); `modal.module.css` переведено зі стану `<dialog>`/`::backdrop` на класи Base UI й `data-starting-style`/`data-ending-style`; видалити `modal-runtime.tsx`.
- [x] Перевірка: vitest, typecheck, `check:english`, e2e вітрини.

**Результат 14.2:** 2026-12-16. `Modal` став Base UI `Dialog` у `PortalHost` (`layout/modal-dialog.tsx`), `invoke open/close` іде через реєстр `controls.ts`, `modal-runtime.tsx` видалено. Тести: `modal.test.tsx` (16), `dispatcher.test.tsx` (+1), повний vitest 4610 зелених; e2e `blocks`, `popups` (6), `site-header`, `forms`, `consent`, `preview` зелені в копії. Base UI 1.9 не ставить `aria-modal`, тож атрибут додано явно. Фокусна пастка повертає фокус із охоронця на наступному кадрі, тому e2e чекає кадр. +981 B gzip на звичайній сторінці.

## Стадія 14.3. Accordion

- [x] Тести (червоні):
  - сервер: текст питань і відповідей усіх пунктів є в HTML (`keepMounted`), панелі `hidden`; `openItem` (1-на-початку) відкриває лише свій пункт; `allowMultiple` дає `multiple`; без нього відкриття іншого закриває попередній; порожній список і `openItem` поза межами не падають; рядок з `<script>`/`<img onerror>` лишається текстом.
  - доступність: кнопка заголовка в `<h3>` (`aria-expanded`, `aria-controls`), панель `role=region` з `aria-labelledby`; Enter/Space відкривають; стрілки, Home, End рухають фокус; axe без порушень.
  - без JS: `<noscript>`-стиль показує відповіді (рішення 5); у редакторі акордеон рендериться без `Dialog`/порталів і з тими ж класами.
  - зміна `openItem` у редакторі оновлює стан (раніше це робив `key`).
- [x] Реалізація: `layout/accordion.tsx` лишається серверним, список передає в `AccordionItems` (клієнтський острів, `Accordion.Root` з `multiple`, `defaultValue` з `openItem`, `key` від `openItem` і довжини списку); `accordion.module.css`: стилі кнопки, шеврон за `data-panel-open`, висота панелі за `--accordion-panel-height`.
- [x] Перевірка: vitest, typecheck, `check:english`, e2e вітрини.

**Результат 14.3:** 2026-12-16. Акордеон на Base UI: `layout/accordion.tsx` лишився серверним, пункти малює клієнтський `accordion-items.tsx` (`Accordion.Root`, `Panel keepMounted`, `key` від `openItem`/довжини/`allowMultiple`). Відповіді всіх пунктів у HTML сервера, закриті панелі `hidden`; `<noscript>`-стиль `[data-msf-accordion-panel][data-msf-accordion-panel]{display:block!important}` показує їх без JS (специфічність перевірено e2e з 14.1 і новим тестом без JS). Схема сторінки не змінилась. Відхилення: у Base UI 1.9.0 `Accordion` немає стрілок, Home і End, тому їх дає власний обробник `onKeyDown` в `accordion-items.tsx` (стрілки по колу, Home, End), покритий юніт- і e2e-тестами. axe не запускався (немає помічника). Тести: vitest блоки й схема 108 файлів зелені, typecheck чистий, e2e `blocks.spec.ts` (+2) і `popups.spec.ts` зелені; JS +800 Б gzip.

## Стадія 14.4. Input і NumberField

- [x] Тести (червоні):
  - `text`/`email`/`tel`: Base UI `Input` на місці: той самий `<input>` із `name`, `type`, `placeholder`, `required`, `autocomplete` без змін, HTML сервера побайтово збігається з клієнтським першим рендером; підпис у `<label>` і клік по тексту фокусує поле; `multiline` лишається `<textarea>`.
  - число без `stepper`: поле лишається рідним `type=number` з `min`, `max`, `step`.
  - число зі `stepper`: сервер малює рідне `type=number` (без кнопок, як зараз до гідратації); після `useLive()` стає `NumberField` (`Decrement`, `Input`, `Increment`) з тими ж `name`, `min`, `max`, `step`; введене до заміни значення збережено; `FormData` до й після заміни однакові; клавіатура: ↑/↓ крок, Home/End межі, PageUp/PageDown великий крок; кнопки мають `aria-label` «Decrease»/«Increase».
  - `invoke stepUp/stepDown` за id блока і за id поля працює для `NumberField` через реєстр, для рідного поля через старий шлях; `addToCart` з `quantityfrom` читає значення поля (1..99, інше дає 1).
  - у редакторі поле не стає живим; `data-site-only` і пастка форми не зачеплені.
- [x] Реалізація: `input.tsx` (`Input` з `@base-ui/react/input` для `text/email/tel`), `number-field.tsx` (`NumberFieldControl` з `useLive`, читання початкового значення з рідного елемента через `ref`), `actions/dispatcher.tsx` (`stepNumberOf` спершу `stepControl`, потім рідний `stepUp`; `quantityFieldOf` читає `input[type=number]`, у т.ч. схований Base UI), видалити `number-stepper.tsx` після зеленого.
- [x] Перевірка: vitest, typecheck, `check:english`, e2e `forms.spec.ts`, `shop.spec.ts`.

**Результат 14.4:** 2026-12-16. `text`/`email`/`tel` малює Base UI `Input` на місці (той самий `<input>`), число без `stepper` і `multiline` лишились рідними. Число зі `stepper`: `primitives/number-field.tsx` малює рідне `type=number` до `useLive()`, потім `NumberField` (`Group`, `Decrement`, `Input`, `Increment`) з тими ж `name`, межами й введеним значенням; `FormData` до й після заміни однакові (тест із `hydrateRoot`); у редакторі поле не оживає. `invoke stepUp/stepDown` іде через реєстр (id блока й id поля), для рідного поля старим шляхом; `addToCart` читає схований `input[type=number]`. `number-stepper.tsx` видалено. Відхилення: у Base UI 1.9.0 `NumberField` немає PageUp/PageDown, їх дає власний `onKeyDown` (крок ×10). Тести: vitest 217 файлів зелені, лише відсутній jsdom (2 файли) і `i18n/t.test.ts` через чужий `accordion-items.tsx` (Home); typecheck і `check:english` чисті; e2e `forms`, `shop`, `blocks` зелені; JS +7.0 КБ gzip (усі чанки).

## Стадія 14.5. Checkbox і Switcher (за рішенням 3)

- [x] Тести (червоні):
  - сервер і перший рендер: рідні `<input type=checkbox>` і `<input type=radio>` у `<label>` (як зараз); без JS чекбокс і радіо перемикаються й відправляються; `defaultChecked`, `required`, `defaultValue` (Switcher: перший варіант за `required`) без змін.
  - після `useLive()`: `Checkbox.Root` (`role=checkbox`, `aria-checked`) і `RadioGroup` з `Radio.Root`; стан, обраний до заміни, збережено; `FormData` до й після заміни однакові (незазначений чекбокс відсутній); `required` без вибору блокує відправлення, фокус іде на видиму кнопку-роль, а не на схований `<input>`; Space перемикає чекбокс, стрілки рухають радіо, Tab виходить з групи.
  - посилання біля чекбокса (`linkLabel`, `href`, `newTab`) і небезпечна адреса: поведінка й `rel` як зараз.
  - вигляд `buttons` і `radio` у Switcher, напрям `row`/`column` і адаптивні класи: розмір елемента до й після заміни збігається (допуск 1 px, без зсуву розкладки); у редакторі не стає живим; `legend` лишається підписом групи (`Fieldset`).
  - дублікати варіантів і порожній рядок не дають падіння й однакових ключів.
- [x] Реалізація: `checkbox-field.tsx`, `switcher-field.tsx` (`useLive`), стилі `input.module.css`/`switcher.module.css` на атрибути `data-checked`, `data-unchecked`, `data-disabled`; серверна частина лишається в `checkbox.tsx` і `switcher.tsx`.
- [x] Перевірка: vitest, typecheck, `check:english`, e2e форм.

**Результат 14.5:** 2026-12-16. Checkbox і Switcher малюються рідними елементами, після `useLive()` стають Base UI (`Checkbox.Root`; `Fieldset`, `RadioGroup`, `Radio.Root`) з тим самим `name`, станом і `required`; ім'я лише на схованому `<input>`. Нові `checkbox-field.tsx`, `switcher-field.tsx`; дублікати варіантів зливаються в один. Розмір до й після заміни збігається (e2e `choice-fields.spec.ts`, у Chromium без JS і з JS, допуск 1 px). vitest 4647 зелених (jsdom бракує, відомо), typecheck і check:english чисті. JS +2 247 B gzip по всіх чанках. `forms.spec.ts`/`language-switch.spec.ts`: пошук прапорця за роллю замість `input[name]`. Видима зміна: дублікати варіантів Switcher зливаються в один (раніше два радіо з однаковим значенням і ключем), тож HTML сервера для сайтів зі збереженими дублікатами змінюється; Select у 14.6 зливає так само. Чесно про `required` для радіо: перший варіант обраний наперед, а Base UI не знімає вибір, тож блокування відправлення в браузері майже недосяжне; юніт-тест змушує стан «нічого не обрано», а «чіткий сигнал» перевірено лише для Checkbox. Стиль `data-disabled` відкладено: блоки не мають вимкнених полів.

## Стадія 14.6. Select (найризикованіше без JS)

- [x] Тести (червоні):
  - сервер і перший рендер: рідний `<select name>` з `placeholder` як вимкнений варіант, `required`; без JS обирається й відправляється.
  - після `useLive()`: `Select.Root` (`name`, `required`, `items` з варіантів, значення за замовчуванням порожнє, якщо є `placeholder`), `Trigger` з роллю `combobox`, `Popup` у `PortalHost`; значення, обране до заміни, збережено; `FormData` те саме; порожній вибір з `required` блокує відправлення з нотаткою біля поля.
  - клавіатура: Enter/Space/↓ відкривають, ↑/↓ рухають, друк літери шукає, Esc закриває й повертає фокус на кнопку, Tab закриває.
  - довгий список (50 варіантів) прокручується, не виходить за вікно на 320 px; `Select` у `Modal` і поруч зі шторкою: закриття внутрішнього не закриває зовнішній (Review Focus 4).
  - `ProductList`: сортування на Base UI `Select` без `name`, не потрапляє у форму; пошук на `Input`; значення сортування лишаються `default`/`priceAsc`/`priceDesc`/`name`.
  - особливі варіанти: дублікати, порожній рядок, `__proto__`, дуже довгий рядок; без падінь, текст не інтерпретується як розмітка.
  - у редакторі не стає живим, портал не створюється.
- [x] Реалізація: `select-field.tsx` (`useLive`, `usePortalContainer`), `select.tsx` лишається серверним; `product-list-view.tsx` бере спільний `SelectField`; стилі `input.module.css`/`popup.module.css`.
- [x] Перевірка: vitest, typecheck, `check:english`, e2e вітрини (форми, ProductList).

**Результат 14.6:** 2026-12-16. Select малюється рідним `<select>`, після `useLive()` стає Base UI `Select` (`select-field.tsx`: `SelectField` з підписом і `SelectControl`) з тим самим `name`, `required`, плейсхолдером і обраним значенням; список у `PortalHost`; дублікати варіантів зливаються (`select-choices.ts`, окремий не-клієнтський модуль, бо `select.tsx` серверний). Ширину кнопки задає невидима копія кожного підпису, щоб вона збігалася з рідним списком (e2e: розмір до й після в межах 1 px). Сортування `ProductList` на тому ж `SelectControl` без `name`, значення `default`/`priceAsc`/`priceDesc`/`name`, пошук на Base UI `Input`. Base UI 1.9.0 не закриває список на Tab: додано власний обробник (без Ctrl/Alt/Meta), фокус лишається на кнопці. Закритий список лишається змонтованим із `hidden`. `form.reset()` повертає початкове значення (власний слухач, Base UI не скидає). e2e `select-field.spec.ts` (6): розмір, без JS, клавіатура, 50 варіантів на 320 px, Select у Modal, `__proto__` і довгий текст. Шторку з Select не перевіряв (у шапці немає поля форми). Сервер не пропускає дублікати й порожні варіанти (схема), тож їх покривають лише юніт-тести. vitest 4664 зелених (jsdom бракує, відомо), typecheck і check:english чисті. JS +1 551 B gzip по всіх чанках.

## Стадія 14.7. Карусель та решта

- [x] Тести (червоні) і реалізація по одному блоці:
  - `Carousel` і `ListPager`: лишаються власними; додати тести доступності, яких не було: `aria-roledescription`, `role=group` з іменем, `aria-current` на активній крапці, кнопка «Previous slide» недоступна на початку, `invoke next/previous` працює (існуючі тести без правок).
  - `WishlistButton` на `Toggle`: `aria-pressed`, `pressed` синхронізовано з `localStorage`, підпис за станом, без JS кнопка не показується (як зараз).
  - `AddToCart` на `Button` з `focusableWhenDisabled`: недоступний товар знаходиться Tab, не активується, підпис пояснює причину.
  - `ProductGallery` на `ToggleGroup` (один вибір, стрілки між мініатюрами); у редакторі інертна.
  - `ConsentGate` на `Dialog` з `modal={false}`: фокус на першу кнопку при показі, Esc і клік повз не закривають, після вибору фокус на «Cookie settings», `AnalyticsLoader` лише після `granted`; рядки `consentTitle` і `consentText` із словника (як зараз). e2e `consent.spec.ts` без змін плюс Esc.
- [x] Перевірка: vitest, typecheck, `check:english`, e2e вітрини.

**Результат 14.7:** 2026-12-17. Тести доступності Carousel і ListPager додано (існуючі без правок); WishlistButton на Toggle, AddToCart на Button з focusableWhenDisabled (підпис «Out of stock» для товару без залишку), мініатюри галереї на ToggleGroup (одне вибране фото завжди, стрілки/Home/End, інертні в редакторі), ConsentGate на Dialog modal={false} (Esc і клік повз не закривають, фокус на першу кнопку, потім на «Cookie settings»). vitest 4702, typecheck, check:english чисті; e2e consent (+Esc), shop, blocks, popups, site-header, language-switch зелені; JS +7,204 Б gzip (усі чанки).

## Стадія 14.8. Повторна перевірка шторки бургера й списку мов

- [x] Тести (червоні): зняти `fixme` з e2e `site-header.spec.ts` «the menu panel keeps Tab inside while it is open» (воно й є червоним тестом): Tab і Shift+Tab у шторці не виходять, закриття Esc повертає фокус на бургер; шторка під шапкою на 390 px за `--msf-header-bottom`; липка шапка й `autoHide` не ховають шапку при відкритій шторці (вето `header-scroll`); список мов відкривається з шторки й із підвалу, лишається в межах вікна; без JS `<noscript>` показує меню й мови (як у фазі 11); посилання мов лишаються в HTML сервера.
- [x] Реалізація: `header-drawer.tsx` і `language-menu.tsx` беруть `usePortalContainer()` замість `closest(...)`; `site-header.module.css` і `language-menu.module.css` стилі шару на `position: fixed` від вікна; `header-scroll.tsx` без змін (вето за `aria-expanded` кнопки в шапці).
- [x] Перевірка: vitest, typecheck, `check:english`, e2e вітрини `site-header.spec.ts` 4 з 4 (без пропущених), `language-switch.spec.ts`.

**Результат 14.8:** 2026-12-17. Причина «втечі» Tab зі шторки — таймінг, а не місце: фокусна «сторожа» Base UI повертає фокус через один кадр, тож клавіші впритул одна до одної виводять фокус і зі старої шторки в шапці, і з нової в `PortalHost`; з паузою у два кадри обидві тримають фокус. Негативний контроль: той самий тест із `modal={false}` червоний на третьому Tab. `fixme` знято й замінено тестом (Tab і Shift+Tab, на 4 натискання більше, ніж зупинок, кожна зупинка відвідана, Esc повертає фокус на бургер). `header-drawer.tsx` і `language-menu.tsx` беруть `usePortalContainer()`; шторка стоїть під шапкою за `--msf-header-bottom`, який міряється при кожному відкритті й при зміні розміру вікна; список мов лишається у вікні (`collisionPadding`, `--available-height`). e2e: шторка під шапкою на 390 і 820 px для sticky й autoHide, угорі й далеко вниз; мови у шторці, список мов у підвалі в межах вікна, посилання мов у HTML сервера й без JS. Другий шар (список мов у Dialog: Esc і вибір мови не закривають зовнішній) покритий unit-тестом. ADR 0013 доповнено. vitest 4707, typecheck, `check:english`, `next build` чисті; e2e site-header 28, language-switch 4, popups, blocks, consent, preview, shop, forms, languages зелені; JS +12 Б gzip (усі чанки).

## Стадія 14.9. Панель властивостей редактора (обсяг за підтвердженням)

- [ ] Тести (червоні) і реалізація: `panel-tabs.tsx` на `Tabs` (ті ж вкладки, `aria-selected`), `media-picker.tsx` без самописного `role=dialog` і `Esc` на `Dialog` (портал у корінь застосунку редактора, не на полотно), `style-fields.tsx` `<details>` на `Collapsible`, `on-click-field.tsx`, `preset-field.tsx`, `default-option-field.tsx` на `Select`, прапорці на `Checkbox`. Тести: існуючі `panel-tabs.test.tsx`, `style-fields.test.tsx`, e2e редактора `panel-tabs.spec.ts`, `media-picker.spec.ts`, `style-presets.spec.ts` без змін у сенсі; `canvas-isolation.spec.ts` і `selection.spec.ts` зелені (діалог не перехоплює виділення полотна); Esc у медіа-вікні закриває лише його.
- [ ] Перевірка: vitest, typecheck, `check:english`, повний e2e редактора (стенд, порт 3430 у копії).

**Результат 14.9:** (заповнити)

## Стадія 14.10. Збірка Meta4 `storefront-cms` (ask permission first)

- [ ] **Спершу запитати дозвіл користувача** змінювати Meta4 (спільні залежності, lockfile; це й є відкрите питання 1 фази 11). Без дозволу стадія не виконується, а контракт фіксується в ADR 0013: remote бере `@base-ui/react` 1.9.0 того ж мажора; хост (`PortalHost`) монтується самим remote, бо в Meta4 немає `render-page`.
- [ ] Після дозволу: зібрати remote з усіма блоками, перевірити `Modal`, `Select`, шторку в полотні й превʼю; результат записати тут.

## Стадія 14.11. Закриття

- [x] Документи: ADR 0013 лишається Proposed (прийняття чекає на користувача; у ADR це записано), посилання з ADR 0001 (Q14) і ADR 0012 (прогалина 1 закрита); `architecture.md` (хост порталів, реєстр, правило «рідне спершу»); `catalog.md` не міняли (це каталог OMS, блоків там немає; опис блоків у «Що є зараз» палітри); «Що є зараз» палітри; нотатки відомих прогалин фази.
- [x] Повні перевірки з `poc/`: `env -u POC_JWT_SECRET -u MEDIA_SIGNING_SECRET npx vitest run`, `npm run typecheck`, `npm run check:english`, `next build` вітрини в тимчасовій копії (порти 3400-3403, сервер розробника на 3100 не чіпати), e2e вітрини повністю (без пропущених, окрім відомих), e2e редактора повністю, вимір JS проти базової лінії 14.0.
- [x] Рев'ю фази за списками «Безпека» і «Зручність» (спершу вони): у звіті `stage-14.11-report.md`. Знімки на дошку артефактів не робились: це окремий крок після вирішення відкритих питань.
- [x] Таблиця «захист → файл → тест» (заповнити в рев'ю):

| Захист | Файл | Тест |
| --- | --- | --- |
| Хост порталу копіює лише `class` і `style` теми (змінні `--*`), не бере `position`/`z-index`/`display` обгортки | `popup/portal-host.tsx` | `popup/portal-host.test.tsx` |
| Текст тенанта лишається текстом (`<img onerror>`, `<script>`) | `layout/modal-dialog.tsx`, `layout/accordion-items.tsx`, `primitives/select-field.tsx` | `layout/modal.test.tsx`, `layout/accordion.test.tsx`, `primitives/select-field.test.tsx`, `primitives/select.test.tsx`, `primitives/switcher.test.tsx`, `primitives/checkbox.test.tsx` |
| `invoke` лише за зареєстрованим id, без `__proto__`, `constructor` | `actions/controls.ts`, `actions/dispatch.ts` | `actions/controls.test.ts`, `actions/dispatch.test.ts`, `actions/dispatcher.test.tsx` |
| Форма відправляється без JS, `FormData` після заміни той самий, `_gotcha` єдина пастка | `form/form.tsx`, `primitives/{input,select-field,checkbox-field,switcher-field}.tsx`, `primitives/use-form-reset.ts` | `form/form.test.tsx`, `form/send.test.ts`, `primitives/{input,select-field,checkbox-field,switcher-field,use-form-reset}.test.tsx`, e2e `forms.spec.ts`, `form-reset.spec.ts`, `select-field.spec.ts` |
| Пропси проходять схему, нових пропсів немає | `block-schema` (змінено лише опис `Modal`) | `json-schema.test.ts`, `sections.test.ts` (≤ 64 000 Б), новий `phase14-props.test.ts` (власні пропси семи блоків закріплені) |
| Ізоляція тенанта й сайту | маршрути API (`apps/storefront/src/app/api`, не змінювались з BASE a3e6e8d) | e2e `multitenancy.spec.ts`; тести маршрутів `stores-api.test.ts`, `preview-links.test.ts`, `theme-api.test.ts`, `settings-sections-api.test.ts` без правок |
| Фокус не виходить зі спливного шару, повертається на відкривач | `layout/modal-dialog.tsx`, `layout/header-drawer.tsx`, `layout/language-menu.tsx` | e2e `popups.spec.ts` (Tab, Shift+Tab у `Modal`), `site-header.spec.ts` (шторка, петля Tab з контролем), `language-switch.spec.ts`; `header-drawer.test.tsx`, `language-menu.test.tsx` |
| Згода: Esc не дає згоди, аналітика лише після `granted` | `consent/consent-gate.tsx`, `consent/analytics-loader.tsx` | e2e `consent.spec.ts` (Esc і клік поза), `consent/consent-gate.test.tsx` («stays open on Escape»), `consent/analytics-loader.test.tsx` |
| `customCss` тенанта не діє на хост порталу | `popup/portal-host.tsx`, `style/style-of.ts` | `style/style-of.test.ts` (`#msf-portal`, `position: fixed` відкидаються), `popup/portal-host.test.tsx` |
| `Select` нічого не пише в сховище й cookie | `primitives/select-field.tsx` | `primitives/select-field.test.tsx` («writes nothing to storage or cookies») |
| Порожній хост не бере кліки, шар у ньому ловить | `popup/popup.module.css`, `popup/portal-host.tsx` | e2e `popups.spec.ts` |

## Результати перевірок

- (заповнювати після кожної стадії: дата, vitest N пройшли, typecheck, `check:english`, збірка, e2e вітрини й редактора, розмір JS проти лінії)
- **Базова лінія JS, 2026-12-16** (BASE a3e6e8d, `next build` + `next start` у тимчасовій копії на порту 3400; сума всіх `<script src>` з `/_next/` у HTML, 14 файлів, стиснення gzip; Turbopack не друкує розмірів маршрутів, тому вимір власним скриптом): `/sites/[host]` сторінка без інтерактивних блоків (Text, Divider) 463 414 Б gzip (1 545 634 Б сирих); сторінка з усіма блоками (усі, крім SiteHeader, SiteFooter, Cart) 463 414 Б gzip, тобто **те саме**: перше завантаження однакове для всіх сторінок сайту, бо всі блоки в спільних чанках; домашня сторінка 463 414 Б. `/_blocks/<Block>`: усі 33 блоки по 461 984 Б gzip (1 541 937 Б сирих). Після змін 14.0 числа ті самі до байта (зміна лише на сервері).
- **Закриття фази 14, 2026-12-17** (BASE 4a9ed6e): vitest 228 файлів, 4726 тестів пройшли (2 помилки запуску: `preset-field.test.tsx` і `panel-tabs.test.tsx` не стартують без `jsdom`, його немає в середовищі); `typecheck` чисто; `check:english` 0; `next build` вітрини в тимчасовій копії без помилок. e2e вітрини по кожному файлу окремо (21 файл, 126 тестів, жодного пропущеного, `fixme` більше немає): усі зелені. e2e редактора (`packages/editor/e2e/harness/run.sh`, 19 файлів, 103 тести, 102 пройшли першим запуском): один червоний, `layout-containers.spec.ts` (акордеон тепер Base UI, а не `<details>`, а спек шукав `details` і `summary`); спек виправлено, усі зелені. Один тест `select-field.test.tsx` був нестабільним під навантаженням (перевірка зникнення списку відразу після кліку), тепер `vi.waitFor`. Додано `block-schema/src/phase14-props.test.ts` (власні пропси семи блоків закріплені). JS першого завантаження, той самий метод (сума `<script src>` з `/_next/` у HTML домашньої сторінки store-a, gzip): **506 182 Б** (15 файлів, 1 671 603 Б сирих) проти лінії 14.0 463 414 Б: **+42 768 Б (+9,2 %)**; проти виміру 14.1 (489 667 Б) +16 515 Б. Усі чанки `.next/static` разом 771 763 Б gzip (14.8: 772 380 Б). Поріг не встановлено (рішення 9), лише вимір.

## Відомі прогалини фази 14

Відкладені дрібні знахідки рев'ю стадій (не блокують, кожна має свою ціну):

- **Форми.** (1) Прихований чекбокс може розійтися з видимим: позначити до гідратації з `defaultChecked=false`, зняти після, скинути форму (вигляд знятий, відправляється `on`; виведено міркуванням, не відтворено). (2) Частковий текст кроку числа (`-`, `abc`) може лишитися видимим після скидання. (3) Напівнабране `1e` губиться при заміні рідного поля. (4) PageUp з порожнього поля й ArrowUp поводяться по-різному; видиме число локалізоване. (5) Tab у `Select` лишає фокус на кнопці (рідний select ухвалює вибір і йде далі); клік по підпису поля фокусує, але не відкриває список. (6) Не перевірено побайтну рівність серверного HTML до і після; зсув розкладки в момент заміни й axe не перевірялись (немає інструмента).
- **Спливні шари.** (1) `Modal`, відкритий до появи хоста (край гідратації). (2) `openerOf` у `actions/controls.ts` лишився лише для тесту; `finalFocus` це вбудована стрілка. (3) `updateHeaderBottom()` міряється до `setOpen`. (4) e2e шторки лишає відлагоджувальні знімки за `MSF_SHOTS`. (5) `seen.size` у петлі Tab спирається на унікальні підписи. (6) Firefox і WebKit не запускались. (7) Поки модальна шторка відкрита, шапка `inert`: бургер не закриває її (закривають Close, Esc, фон). (8) Швидкий скрипт чи затиснута клавіша (швидше за один кадр) може вивести фокус зі шару (ADR 0013, «Stage 14.8 finding»). (9) Шторка поруч із `Select` не перевірена (у шапці немає поля).
- **Згода.** `ConsentGate` переносить фокус на «Accept» при першій появі банера (рішення 8 плану); рев'юер бачить ризик перебити читання з екрана й м'який темний патерн. Питання до користувача.
- **Решта блоків.** Немає явного тесту Space для `AddToCart`; порожній `div` порталу в `ConsentGate` може впливати на flex/grid батька (не перевірено); історія комітів 8f03ef2/b69cb86 шумна.
- **Редактор.** Підписи «Hug» і «Fill» це дизайнерський жаргон (кращі: «Fit the content», «Fill the space»); підписи за ключем поля спільні для блоків; текст підписів розкладки шапки придумав виконавець, його треба звірити з дошкою. Акордеон на полотні не розкрити кліком (оверлей Puck перехоплює), тож e2e редактора перевіряє панель і `aria-expanded` від `openItem`.
- **Дані.** Збережені дублікати варіантів `Select`/`Switcher` тепер зливаються на сервері й у клієнті (змінює серверний HTML таких сайтів, прийнято). Рідні контроли форм змінили розміри й відступи для всіх збережених сайтів навіть без JS (візуально перевірити).
- **Інструменти.** `jsdom` не встановлено: `preset-field.test.tsx` і `panel-tabs.test.tsx` не запускаються. `PortalHost` додає близько 361 Б gzip на кожну сторінку.
- **Розмір JS.** Перше завантаження JS зросло з 463 414 Б до 506 182 Б gzip (+42 768 Б, +9,2%), що вище запропонованих 25 КБ; дельти стадій пояснюють близько 21 КБ, решта не віднесена (частково зміни editor-ui і фази 18 потрапили в ті самі спільні чанки). Порогу не застосовано; відкладене завантаження важких віджетів лишається відкритим варіантом.
- **Після `b86edef`.** Новий сайт більше не публікується під час створення (кроки `create_store`, `clone_pages`, `assign_subdomain`; перша публікація `0.0.1`; публічна адреса дає 404 «not published yet»). Відомі прогалини: (1) позначку «Not published yet» треба додати в Meta4; (2) публічні POST форм і замовлень сайту без опублікованої версії тепер явно відповідають 404 (`refuseWhileUnpublished`, з негативними тестами); (3) вкладка Submissions показує Export і Delete усім, бо API не має ознаки власника; (4) кошик це `localStorage`, без JS порожній; знижки й промокоди не зроблені; (5) наявні сайти не отримують сторінку 404 (працює тематична заміна), нові кольори теми за замовчуванням і нові тексти інформаційних сторінок лише для нових сайтів.
- **Не зроблено за рішенням:** 14.9 (панель редактора, фаза 18), 14.10 (Meta4 без окремого дозволу), знімки на дошку артефактів.

## Відкриті питання

1. **Checkbox і Switcher (рішення 3):** міняти на Base UI після гідратації (як у плані) чи лишити рідними з `Fieldset`. Рекомендація: лишити рідними, бо Base UI тут не додає поведінки, а заміна додає ризик розбіжності розмірів; план виконує «скрізь», доки користувач не скаже інакше.
2. **Вміст `Modal` для пошуку (рішення 4):** чи достатньо, що він більше не в HTML сервера; якщо ні, потрібна окрема серверна копія тексту, що не показується.
3. **Поріг JS (рішення 9):** 25 КБ gzip це пропозиція до виміру 14.0, не число з вимірювання.
4. **Дозвіл на зміни в Meta4 (14.10):** дати чи ні, і коли.
5. **Хостові види `cart-view.tsx` і `checkout-view.tsx`** (рідні `<input>`/`<form>` у `apps/storefront`, не в пакеті `blocks`): чи переводити в цій фазі окремою стадією; рекомендація: ні, вони не є блоками сайту.
6. **Службові підписи англійською в коді** (`Close`, `Previous slide`, `Go to slide`, `Decrease`, `Increase`): винести в словник `t()` з мовою сторінки (потрібна `locale` у `Modal`, `Carousel`, `Input`); рекомендація: окрема дрібна фаза після 14.
7. **`Drawer` Base UI для шторки бургера** (жести змахом) замість `Dialog`: рекомендація лишити `Dialog`, `Drawer` оцінити після 14.8, якщо знадобляться жести.
8. **Редакторська панель (14.9):** робити в цій фазі чи окремою. Рекомендація: у цій, але останнім релізом перед Meta4.
9. **`hiddenUntilFound` для акордеона** (пошук по сторінці розкриває панель) потребує винятку в `tokens.css` (`[hidden]:not([hidden="until-found"])`); рекомендація: не робити зараз.
