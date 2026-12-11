# Базові блоки, секції як шаблони дерев, стилі як у Meta4

Статус: дизайн, 2026-12-09.

## Навіщо

Зараз сторінка це плоский список із 7 готових блоків (`Header`, `Banner`, `RichText`…), кожен зі своїм фіксованим CSS Module. Власник сайту чи агент не можуть змінити розкладку, відступи чи вигляд поза пропсами, які автор блока передбачив.

Хочемо модель low-code Meta4: кілька базових блоків (Stack, Text, Button, Input), з яких складаються секції, з секцій сторінки, зі сторінок сайти. Позиціонування й стилі задаються даними однаково для кожного блока, плюс `customCss` на кожному блоці. Без JS: усе рендериться на сервері в HTML і CSS.

Довідка про Meta4: `meta4/apps/lowcode/src/runtime/layout/` (`types.ts`, `layout-style.ts`, `align-style.ts`, `parse-css.ts`, `adaptive.ts`), блоки `blocks/stack`, `blocks/button`, `blocks/input`.

## Цілі

- Базові блоки `Stack`, `Text`, `Button`, `Input`, `Image` із спільними полями розкладки (`layoutFields`) і вигляду (`visualFields`) у формі Meta4.
- Сторінка стає деревом: `Stack` має слот `children` (слоти Puck).
- Адаптивність: будь-яке поле розкладки чи вигляду може мати значення для `tablet` і `mobile` в `adaptive`, з наслідуванням desktop → tablet → mobile, як у Meta4.
- `customCss` на кожному базовому блоці: синтаксис Meta4 (`&`, `&:hover`, `@tablet {}`, `@mobile {}`), безпечний для публічного сайту.
- Секції: готові дерева з базових блоків, які вставляються з каталогу редактора й далі редагуються вузол за вузлом.
- Набір дефолтних секцій для типових сторінок (див. «Секції»).
- Агент генерує сторінки-дерева, валідні за тією ж схемою, що й редактор.

## Не цілі

- Рушій Meta4: сигнали, `{{ }}`-вирази, скрипти, події (`onClick`), запити. Динаміки на базових блоках немає.
- Надсилання форм. `Input` рендерить нативне поле; форма з `Stack as="form"` нікуди не відправляється, як і `ContactForm` сьогодні.
- Перенесення панелей властивостей Meta4 як коду. Беремо форму даних, а не реалізацію.
- Міграція наявних сторінок і шаблонів на секції.
- Винесення CSS опублікованої версії в окремий файл (`/_css/<publishVersionId>.css`): окремий крок після spike.

## Анти-цілі

- Користувацький чи агентський CSS, що виходить за межі свого блока (глобальні селектори, `@import`, `url(`), або будь-який шлях вставити сирий текст у `<style>`.
- Обсяг CSS, що росте лінійно з кількістю вузлів дерева.
- Клієнтський JS для розкладки (у Meta4 адаптивність тримається на `matchMedia`-сигналі; тут лише `@media`).

## Обмеження

- Next 16 / React 19, RSC-рендер через `Render` з `@puckeditor/core/rsc`, Puck 0.24.2 (слоти є: `SlotField`, `allow`, `minEmptyHeight`).
- У серверних компонентах немає React-контексту, тож напрямок батьківського Stack не можна передати контекстом, як у Meta4 (`LayoutContext`).
- Стилі блоків на CSS Modules і змінних теми з `tokens.css` (ADR 0001, Q14).
- Документ сторінки до `MAX_PAGE_BYTES` (200 000); валідація zod у `@poc/block-schema` спільна для редактора, API й агента.

## Підходи

1. **CSS на кожен екземпляр, як у Meta4** (обрано, з доробками нижче). Пропси вузла на сервері стають CSS. Плюси: та сама форма JSON, що в Meta4; будь-яке поле адаптивне; layout і `customCss` проходять одним генератором. Мінуси в чистому вигляді: CSS росте з деревом, нема кешу, inline `<style>` заважає суворій CSP.
2. **Статичний CSS Module, значення через CSS-змінні в `style`**, динамічний лише `customCss`. Плюси: мінімум генерованого CSS, менше коду. Мінуси: кожне поле треба окремо описати змінною на кожен брейкпоінт; форма даних розходиться з Meta4.

Користувач обрав перший із доробками:

- **Атомарні класи** для значень: пара «властивість + значення + брейкпоінт» це один клас із хешем, тож сто однакових карток дають один клас. Обсяг CSS залежить від кількості унікальних значень.
- **Режими розміру й вирівнювання це статичні класи**, а не згенеровані: їх скінченна кількість.
- **`<style href precedence>` React 19**: блок рендерить свої правила поряд із собою, React виносить їх у `<head>` і прибирає дублікати, і на сервері, і на клієнті (полотно Puck). Окремого проходу по дереву немає.
- **`customCss` не атомізується**: одне правило на вузол, воно рідкісне й має перемагати.
- Окремий файл CSS на опубліковану версію потім (не ціль).

## Дизайн

### Дані

Форма вузла як у Puck зі слотами:

```json
{ "type": "Stack", "props": { "id": "…", "direction": "row", "gap": "16px",
  "widthMode": "fill", "padding": "24px", "customCss": "&:hover { opacity: .9 }",
  "adaptive": { "mobile": { "direction": "column", "padding": "16px" } },
  "children": [ { "type": "Text", "props": { "id": "…", "text": "Привіт", "variant": "h2" } } ] } }
```

Спільні поля (назви й значення як у Meta4 `runtime/layout/types.ts`):

| Набір | Поля |
| --- | --- |
| `layoutFields` | `widthMode`, `heightMode` (`fill` / `hug` / `fixed`), `width`, `height`, `minWidth`, `maxWidth`, `minHeight`, `maxHeight`, `padding`, `margin`, `horizontalAlign`, `verticalAlign` (`start` / `center` / `end` / `space-between` / `stretch`), `hidden`, `customCss` |
| `visualFields` | `bgColor`, `borderColor`, `borderRadius` |
| `adaptive` | `{ tablet?: Partial<…>, mobile?: Partial<…> }` лише з полів, позначених адаптивними: як у Meta4, це `layoutFields` без `customCss` (у ньому для цього є `@tablet` і `@mobile`) і власні поля блоків, позначені нижче; `visualFields` не адаптивні |

`id` вузла відповідає `^[A-Za-z0-9_-]{1,64}$` (він потрапляє в клас `b-<id>`) і унікальний у межах усього дерева.

Значення валідуються zod, тому в CSS ніколи не потрапляє довільний рядок із пропсів:

- розмір: `0`, `auto` або число з `px|rem|em|%|vw|vh`;
- відступ: від 1 до 4 розмірів через пробіл;
- колір: `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()/rgba()` з числами, або `var(--color-<name>)` зі змінних теми.

### Базові блоки

| Блок | Власні поля | HTML |
| --- | --- | --- |
| `Stack` | `as` (`div`, `section`, `header`, `footer`, `nav`, `form`), `direction` (`row` / `column`), `gap`, `wrap`, слот `children` | `<as>` з flex |
| `Text` | `text`, `variant` (`h1`, `h2`, `h3`, `body`, `small`), `color`, `align` | `h1`–`h3` / `p` / `small` |
| `Button` | `label`, `href`, `variant` (`primary`, `secondary`, `outline`), `size` (`sm`, `md`, `lg`), `type` (`link` / `submit`) | `<a>` через наявний `Link` або `<button type="submit">` |
| `Input` | `name`, `label`, `type` (`text`, `email`, `tel`, `textarea`), `placeholder`, `required` | `<label>` + `<input>` / `<textarea>` |
| `Image` | `src` (як `Href`), `alt`, `fit` (`cover` / `contain`), `aspectRatio` | `<img>` |

Адаптивні власні поля: `direction`, `gap`, `wrap`, `variant`, `align`, `size`. Власні стилі блока (вигляд кнопки, типографіка `variant`) лишаються в CSS Module на змінних теми; генеровані класи накладаються зверху.

`Image` у запиті не було; без нього не зібрати банер чи картку, тому додано (рішення виконавця, див. кінець).

### Як пропси стають CSS

Одна чиста функція `styleOf(type, props) → { className, atoms }`, однакова на сервері й у полотні.

**Режими розміру й вирівнювання це статичні класи** у `layout.module.css` (новий файл у `@poc/blocks`). Напрямок батька тут вирішує CSS-селектор, а не контекст, тому RSC не потрібен React-контекст:

```css
.row > .wFill  { flex: 1 1 0; min-width: 0 }
.col > .wFill  { align-self: stretch }
.row > .wFixed { flex: 0 0 auto }
.col > .hFill  { flex: 1 1 0; min-height: 0 }
/* …і так для hug/fixed по обох осях; ті самі класи з префіксами t- і m- усередині @media */
```

Stack ставить `row`/`col` (і `t-row`, `m-col`…) на елемент, у якому лежать діти слота. Для цього діти мусять бути прямими нащадками цього елемента. У RSC `Render` так і є: `SlotRender` рендерить елементи без обгорток. А от у редакторі `DropZoneChild` Puck огортає кожен компонент, який не `inline`, у власний `div`. Тому, як у Meta4, базові блоки реєструються з `inline: true` і вішають `puck.dragRef` на свій кореневий елемент. Для цього `buildPuckConfig` передає компоненту `dragRef`, коли рендерить для редактора, і не передає його в RSC, де функції не перетинають межу серверних компонентів. Полотно має збігатися з опублікованою сторінкою, тож e2e перевіряє `fill` у редакторі. Вирівнювання `horizontalAlign`/`verticalAlign` мапиться на `justify-content`/`align-items` за напрямком, як у `align-style.ts` Meta4, і теж має скінченний набір класів.

**Значення це атомарні класи.** Для кожної пари (брейкпоінт, властивість, значення) клас `a-<хеш>`, де хеш стабільний (той самий вхід дає той самий клас на будь-якій сторінці). Блок рендерить:

```tsx
<style href={`a-${hash}`} precedence="msf">{`.a-${hash}{padding:24px}`}</style>
```

Генеруються лише довгі властивості (`padding-top`… а не `padding`), щоб скорочення не перебивали одне одне.

**Брейкпоінти.** Desktop-first: `@media (max-width: 1024px)` для `tablet`, `@media (max-width: 640px)` для `mobile` (як `--mobile` у `tokens.css`). Значення `adaptive.tablet` діє й на мобільному, поки `adaptive.mobile` його не перевизначить: це дає сам каскад `@media`, тож обчислювати наслідування в коді не треба.

**Порядок без залежності від порядку вставки.** React вставляє групи `precedence` у порядку першої появи, тому порядок задає специфічність, а не порядок:

| Шар | Селектор |
| --- | --- |
| desktop | `.a-x` |
| tablet | `.a-x.a-x` у `@media` |
| mobile | `.a-x.a-x.a-x` у `@media` |
| `customCss` | `.b-<id>.b-<id>.b-<id>.b-<id>` (+ свої псевдокласи) |

`hidden` це `display:none` на сайті й напівпрозорий пунктир у редакторі, як `hiddenStyle` у Meta4.

### `customCss`

Синтаксис Meta4 (`parse-css.ts`): декларації верхнього рівня, правила з селектором на `&`, блоки `@tablet {}` і `@mobile {}`. Розбір через `stylis` (як у Meta4), але **вивід будуємо самі з розібраного дерева**, а не з вхідного тексту.

Дозволено:

- селектори: `&`, `&:hover`, `&:focus-visible`, `&:active`, `& > *`, `& <тег>` з короткого білого списку (`p`, `a`, `img`, `h1`–`h3`, `span`);
- властивості з білого списку: розміри, відступи, flex і grid, типографіка, кольори, фон без `url`, рамки, тіні, `opacity`, `transform`, `transition`, `overflow`, `position` з `relative|absolute|sticky` (без `fixed`), `z-index` до 10;
- значення без `url(`, `expression(`, `@import`, `\`, `<`, `javascript:`, з довжиною до 200 символів;
- весь `customCss` до 2 000 символів.

`validatePage` розбирає `customCss` тим самим кодом і повертає помилку на кожне недозволене: так редактор показує, що відкинуто, а агент отримує зворотний звʼязок. Рендер санітизує ще раз (захист у глибину) і мовчки відкидає зайве. Правило вузла має клас `b-<id вузла>`.

У редакторі, як у Meta4, `display`, `position` і `transform` верхнього рівня не застосовуються, щоб не ламати оверлеї Puck.

### Дерево, валідація й агент

- Схема вузла рекурсивна (`z.lazy`): `Stack.children` це масив вузлів. Межі: глибина до 12, вузлів на сторінці до 600, плюс наявний `MAX_PAGE_BYTES`.
- `validatePage` стає обходом дерева. Рекурсивними стають перевірка унікальності `id` (на все дерево), `normalizePage`/`dropEmptyOptional`, перевірка типу вузла, межі й розбір `customCss`. Шляхи в помилках повні (`content[2].props.children[0].props.padding`).
- Наявні 7 блоків лишаються типами вузлів-листків (їх можна класти в `Stack`); `ProductGrid`, `Faq`, `ContactForm` несуть дані й поведінку, яких базові блоки не мають. Нові сторінки й секції будуються з базових блоків.
- `buildPuckConfig` додає базові блоки й поле `slot` для `Stack.children`; поля адаптивності й `customCss` у правій панелі (див. «Редактор»).
- `pageJsonSchema` для агента стає рекурсивною (`$defs` + `$ref`) і генерується з тих самих zod-схем (`z.toJSONSchema` обробляє `z.lazy`, перевірено). Типи секцій входять у схему як типи вузлів, кожен один раз. У промпті вони йдуть як приклади дерев, не як окремі схеми. На початку плану перевіряється, чи шляхи CLI (`--json-schema`) і API приймають `$ref`. Якщо ні, схема розгортається інлайном до межі глибини.
- `mock-model` і його тести далі збирають наявні плоскі сторінки зі старих блоків, тож ці тести не міняються. Додається одна сторінка з секцій і тест на неї.

### Секції

Секція це піддерево з коренем `Stack as="section"`. У даних вона нічим не відрізняється від Stack; після вставки її вузли редагуються як будь-які інші.

Як вставляти: у Puck кожна секція реєструється окремим компонентом каталогу (`HeroSection`, `FeaturesSection`…) з тим самим `render` і полями, що в `Stack`, і `defaultProps`, у яких лежить дерево дітей. Для Puck 0.24.2 не перевірено, чи він дає нові `id` вузлам слотів із `defaultProps` при вставці. План перевіряє це першим. Якщо не дає, `id` перегенеровуються в `resolveData` на вставку, бо дві вставлені `HeroSection` з однаковими `id` зламали б валідацію й класи `b-<id>`. Тип вузла в JSON лишається назвою секції, а схема в нього як у `Stack` з `as="section"`. Так у даних видно, з якої секції почалося піддерево (агентові й аналітиці), а валідація не множиться.

Дефолтні секції (дерева описані в коді, одна секція це один файл):

| Секція | Склад |
| --- | --- |
| `HeroSection` | Image фоном + Stack: Text h1, Text body, Button |
| `FeaturesSection` | Text h2 + Stack row (wrap) із 3 карток: Image, Text h3, Text body |
| `SplitSection` | Stack row: Image і Stack із Text h2, Text body, Button; на mobile column |
| `CtaSection` | Stack з фоном: Text h2, Button |
| `TextSection` | Text h2 + Text body, обмежена ширина |
| `FormSection` | Stack `as="form"`: Text h2, Input×3, Button submit |

### Редактор

- Права панель: «Властивості» (поля блока) і «Стилі»: «Розмір», «Вирівнювання», «Відступи», «Вигляд», «Додатково» (`customCss`), як `layout-sections.ts` Meta4, на стандартних полях Puck (`select`, `radio`, `text`, `textarea`).
- Адаптивність: перемикач пристрою в панелі (desktop / tablet / mobile) пише в `adaptive.<device>` замість кореня, як `writeAt` у Meta4; ширина полотна перемикається тим самим (вʼюпорти Puck).
- Полотно рендерить ті самі компоненти й ту саму `styleOf`.
- Перший крок плану перевіряє, як `<style href precedence>` поводиться в iframe Puck. AutoFrame Puck дзеркалить стилі батьківського документа зі своїм видаленням дублікатів, а React піднімає теги через портал у `<head>` iframe. Якщо правила дублюються, губляться або не застосовуються, полотно переходить на звичайний `<style>` поруч із блоком. Цей запасний варіант погоджений заздалегідь, бо сайт він не зачіпає.

## Як перевірити

- Модульні тести `styleOf`: режими розміру за напрямком, атомарність і стабільність хешу, порядок шарів за специфічністю, `adaptive` на tablet/mobile.
- Тести санітайзера: кожна заборонена форма (`url(`, глобальний селектор, `@import`, `</style>`, `position:fixed`, довжина) відкидається у `validatePage` і не доходить до HTML.
- Тест валідації: рекурсивне дерево, межі глибини й кількості вузлів.
- Рендер сторінки з усіма дефолтними секціями: у HTML немає `<script>` від блоків, кожен клас `a-*` визначений рівно один раз.
- e2e: секція в редакторі вставляється деревом, зміна `padding` на mobile видна лише у вузькому вʼюпорті.

## Рішення виконавця

Не обговорювались окремо, виконавець може переглянути:

- `Image` як пʼятий базовий блок.
- Брейкпоінти 1024 / 640 і desktop-first.
- Порядок шарів через специфічність, а не через порядок `precedence`.
- Наявні 7 блоків лишаються листками дерева, міграції немає.
- Секція в JSON має власний тип зі схемою `Stack`.
- Межі: глибина 12, 600 вузлів, `customCss` до 2 000 символів.
- Полотно редактора збігається з сайтом: `inline: true` і `dragRef` на корені блока, як у Meta4.
- `visualFields` не адаптивні, як у Meta4.
- Формат `id` вузла `^[A-Za-z0-9_-]{1,64}$`.
- Запасні варіанти, якщо перевірки на початку плану не пройдуть: звичайний `<style>` на полотні, перегенерація `id` у `resolveData`, інлайнова схема без `$ref`.
- Старі тести агента не міняються, секції покриває нова сторінка.

## Open questions

### Repeating a slot (Puck 0.23.0)

A block can render its `children` slot several times, each inside its own React context provider. Checked in `poc/packages/blocks/src/product/repeat.test.tsx` with a test block that renders `<Slot />` three times under three providers:

- Server (`@puckeditor/core/rsc` `Render`): works. The HTML holds three copies of the slot content, each reading its own provider's value.
- Editor (`Puck`, `iframe: { enabled: false }`): the copies render with the right context, but Puck does not make the later ones read-only. Every copy is a full drop zone with the same `data-puck-dropzone` and `data-puck-component` ids, and only one (the last registered) is draggable. The first copy is therefore not the editable one.

Consequence for a repeating block such as `ProductList`: the public site can use the slot as is. In the editor, copies after the first need a non-interactive rendering of the slot items, or the card template has to be kept as a separate `template` field instead of a slot.
