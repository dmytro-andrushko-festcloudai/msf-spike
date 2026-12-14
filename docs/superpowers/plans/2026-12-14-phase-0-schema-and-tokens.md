# Фаза 0: схема пропсів, токени теми, дії (покроковий план)

> **Для виконавця:** використовуй superpowers:executing-plans (чи subagent-driven-development). Кроки з чекбоксами `- [ ]`. Кожна стадія закінчується окремим комітом і зеленим набором тестів свого пакета; єдиний виняток: стадії 0.2–0.4 (тема) зелені повністю лише разом, тому йдуть одним PR.

**Мета:** нова схема пропсів і стилів блоків (спільні набори, токени теми, посилання й декларативні дії, локалізація) і п'ять примітивів (Stack, Text, Button, Input, Image) на ній. Категорії палітри не змінюються.

**Архітектура:** усе, що описує дані, живе в `packages/block-schema` (zod, чисті функції, без React). `packages/blocks` лише рендерить і містить клієнтський диспетчер дій. `packages/data` зберігає тему сайту у згрупованому форматі. Редактор (`blocks/src/editor`) читає ту саму схему, окремих описів панелі немає.

**Стек:** TypeScript, zod 4, React 19, Puck 0.23, vitest. Усе в `poc/`.

**Специфікація:** [фаза 0 плану палітри](2026-12-14-blocks-palette-v2.md#фаза-0-схема-пропсів-і-стилів) (розділи «Спільні набори пропсів», «Токени теми», «Події й реєстр дій», «Зручність», «Custom CSS», «Локалізація», «Адаптивність», «Опис панелі редактора», «Що робимо»); головні вимоги [§0](../../product-requirements.md#0-головні-вимоги); рев'ю безпеки й зручності в тому ж плані.

## Глобальні обмеження

- Робочий каталог `poc/`, гілка `feat/fsf-poc-v2`. UI, код, коментарі й коміти англійською; коміти без префіксів типу й без рядків атрибуції; коментар лише там, де причина неочевидна.
- Зворотної сумісності зі старими сторінками й темами немає (рішення плану): seed переписуємо, міграцій немає. Виняток одне: збережений стан `.data/state.json` зі старою темою читається як тема за замовчуванням (стадія 0.4), щоб розробника не зустрічав збій після оновлення.
- Перевірка кожної стадії з `poc/`: `npx vitest run <каталог пакета>` для змінених пакетів, у кінці стадії `npx vitest run`, `npm run typecheck`, `npm run check:english`. Перед фінальною стадією ще `npm run build --workspace @msf/storefront`.
- Ключі Hasura ніде не зберігаються.
- Лише закриті списки: жодного коду, виразів чи CSS від тенанта поза білим списком `custom-css.ts`.
- Тести пишемо до коду й дивимося, як вони падають (superpowers:test-driven-development).

## Review Focus (що спека мовчки передбачає, а тести задач могли б пропустити)

1. Порожня й биту тему (`{}`, `null`, старий плаский формат зі стану) сторінка рендерить за замовчуванням, а не падає (тест у 0.2 і 0.4).
2. Тема з 8 групами й 11 ступенями дає 88+ змінних; їх кількість обмежена (`MAX_THEME_GROUPS`), довжина значень теж (0.2).
3. `href` і `action` разом, `#якір` на неіснуючий блок, `invoke` без цілі: помилка біля поля з людським текстом, сторінка не зберігається мовчки зіпсованою (0.6).
4. Клікабельний Stack усередині клікабельного Stack і кнопка в посиланні: заборонено схемою дерева, бо ламає гідрацію (0.6).
5. Диспетчер не виконує нічого з довільного значення атрибута: невідома дія, чужий `data-msf-*`, HTML з сервера з підміненими атрибутами (0.8).

## Безпека (хто атакує, що зупиняє, який тест)

| Хто | Атака | Що зупиняє | Тест |
|---|---|---|---|
| Тенант, агент | CSS-інʼєкція через колір, шрифт, ключ групи теми | `parseTheme`: лише hex `#rrggbb`, шрифт зі списку, ключ групи `^[a-z][a-z0-9-]{0,19}$`, не більше 8 груп | 0.2 |
| Тенант | `url(`, `;`, `}` у значенні відступу, радіуса, кольору блока | `SizeValue`, `SpacingValue`, `ColorValue` лишаються закритими регулярками; нові токени лише `var(--space-N)`, `var(--radius-x)`, `var(--color-<група>-<ступінь>)` | 0.3 |
| Тенант | чужа CSS-змінна в `customCss` (`var(--font-body)`, `var(--x)`) | білий список префіксів `--color-`, `--space-`, `--radius-` | 0.3 |
| Тенант, агент | `javascript:` чи `//host` у `href`, довільний код у `action` | `Href` і `isSafeHrefValue`; `action` зі закритого списку, параметри за схемою дії | 0.6 |
| Тенант, агент | `invoke` на неіснуючий блок чи чужий метод | перевірка дерева на сервері при збереженні й рендері | 0.6 |
| Відвідувач, інʼєкція в HTML | підміна `data-msf-*` на довільні значення | диспетчер працює як `switch` по відомих іменах, параметри лише рядки, жодного `eval` і селекторів зі значень | 0.8 |
| Тенант | довга чи керівна `displayName` | до 80 символів, без керівних символів, рендер лише як текст | 0.5 |
| Тенант | чужа тема через `PATCH /api/stores/:id` | `tenant_id` і `storeId` перевіряє сервер, негативні тести лишаються | 0.4 |

## Зручність (хто користувач, що він бачить)

Користувач: менеджер чи маркетолог, не розробник. У панелі ніколи не з'являються `href`, `action`, `invoke`, `target`, `method`, `arg`, `#id`, CSS-змінні, hex-коди ступенів.

- Одне поле **On click** замість двох; пункти недоречні для сторінки не пропонуються (0.10).
- Колір, відступ, радіус: спершу пресети теми, потім «Custom» (0.10).
- Кожна відмова схеми має повідомлення людською мовою біля поля: що не так і як виправити (0.5, 0.6, 0.10).
- Зміна теми одразу видна в усіх блоках (0.2); тема за замовчуванням виглядає пристойно без налаштувань.
- Дошки для звірки: «Editor: Button properties» (On click), «Site: Design» (токени), інспектор Form не входить у фазу 0.

## Файли (карта)

| Файл | Дія | Відповідальність |
|---|---|---|
| `packages/block-schema/src/shades.ts` (+test) | створити | `generateShades`, `SHADE_STEPS` |
| `packages/block-schema/src/theme-rules.ts`, `theme.ts` (+tests) | змінити | `SiteTheme`, `parseTheme`, `DEFAULT_THEME`, `themeStyle`, `themedPage` |
| `packages/block-schema/src/layout.ts`, `custom-css.ts` | змінити | токени у `SizeValue`, `SpacingValue`, `ColorValue`; білий список `var` |
| `packages/block-schema/src/props.ts` (+test) | створити | спільні набори пропсів і `blockSchema(...)` |
| `packages/block-schema/src/actions.ts` (+test) | створити | реєстр дій, `OnClick`, правила `href`/`action` |
| `packages/block-schema/src/tree-rules.ts` (+test) | створити | перевірка дерева сторінки (`invoke`, якорі, вкладена клікабельність) |
| `packages/block-schema/src/primitives.ts`, `validate.ts`, `href.ts` | змінити | примітиви на нових наборах, виклик правил дерева, `#якір` у посиланні |
| `packages/blocks/src/tokens.css`, `packages/editor/src/canvas-tokens.css` | змінити | нові змінні, ті самі значення в обох (тест звіряє) |
| `packages/blocks/src/**/*.module.css` | змінити | перейменування старих змінних на токени |
| `packages/blocks/src/primitives/*.tsx` | змінити | `id` у DOM, `data-msf-*`, `ariaLabel` |
| `packages/blocks/src/actions/dispatcher.tsx` (+test) | створити | клієнтський диспетчер |
| `packages/blocks/src/i18n/` (+test) | створити | `t(key)`, словник `en` |
| `packages/blocks/src/editor/*` | змінити | панель: Properties/Styles, поле On click, підписи |
| `packages/data/src/types.ts`, `mock-data.ts`, `seed.ts`, `settings-rules.ts` | змінити | `Store.theme: SiteTheme`, `defaultLocale` |
| `apps/storefront/src/app/api/stores/[storeId]/route.ts`, `lib/render-page.tsx`, `lib/agent/site-run.ts` | змінити | API теми, диспетчер у сторінці, агент |

---

## Стадія 0.1. Генератор ступенів

**Файли:** створити `packages/block-schema/src/shades.ts`, `shades.test.ts`; додати `export * from './shades'` в `index.ts`.

**Інтерфейси (дає):**
```ts
export const SHADE_STEPS = ['light-soft','light-hover','light-focus','light-default','light-muted','soft','hover','default','focus','muted','extra'] as const;
export type ShadeStep = (typeof SHADE_STEPS)[number];
export const LIGHTNESS_SCALE: Record<ShadeStep, number>; // 98, 96, 93, 86, 77, 68, 58, 47, 39, 31, 22
export function generateShades(source: string, lightness?: Partial<Record<ShadeStep, number>>): Record<ShadeStep, string> | undefined;
```
Алгоритм копія `generateShades` з Meta4 (`shared/ui/src/lib/theme/design-system/color/{convert,generate,steps}.ts`): hex у HSL, `default` це сам `source`, решта ступенів міняє лише світлість. Імена ступенів через дефіс. Це копія, а не залежність.

- [ ] Написати тести: `generateShades('#0b5fff')` має рівно 11 ключів у порядку `SHADE_STEPS`; `default` дорівнює `#0b5fff`; світлість ступенів (через `parseColor` і власний HSL у тесті) строго спадає від `light-soft` до `extra`; параметр `lightness: { 'light-soft': 90 }` міняє лише цей ступінь; `'red'`, `'#12'`, `''`, `'url(x)'` дають `undefined`; два виклики з одним `source` дають однаковий результат.
- [ ] `npx vitest run packages/block-schema/src/shades.test.ts`: падає, бо модуля немає.
- [ ] Реалізувати `shades.ts` (hex 3 і 6 цифр у вхід, на виході завжди `#rrggbb` малими).
- [ ] Тест зелений; `npm run typecheck`. Коміт: `Add the colour shade generator`.

## Стадія 0.2. Модель теми, змінні CSS, перейменування в блоках

**Файли:** змінити `theme-rules.ts`, `theme.ts`, `theme.test.ts` (переписати), `packages/blocks/src/tokens.css`, `packages/editor/src/canvas-tokens.css`, усі `packages/blocks/src/**/*.module.css`, `sections/hero-section.ts`, `sections/cta-section.ts`. Створити `packages/blocks/src/tokens-usage.test.ts`.

**Інтерфейси (дає):**
```ts
export interface ThemeGroup { source: string; label?: string; lightness?: Partial<Record<ShadeStep, number>> }
export interface SiteTheme {
  colors: Record<string, ThemeGroup>;
  neutrals: { bg: string; surface: string; text: string };
  fonts: { heading: string; body: string };
}
export const THEME_FONTS: readonly ['system-ui','Inter','Georgia','Merriweather','Roboto','Open Sans'];
export const MAX_THEME_GROUPS = 8;
export const DEFAULT_THEME: SiteTheme; // primary #0b5fff, secondary #ce8509, accent #0f9d58; bg #ffffff, surface #f5f6f8, text #1a1a1a; fonts system-ui
export function parseTheme(input: unknown): { ok: true; theme: SiteTheme } | { ok: false; issues: { path: string; message: string }[] };
export function themeOrDefault(input: unknown): SiteTheme;
export function themeStyle(theme: SiteTheme): Record<string, string>;
export function themedPage(theme: SiteTheme): { className: string; style: Record<string, string> };
```
Змінні: `--color-<група>-<ступінь>` на кожну групу (11), `--color-on-<група>` (`pickOnColor` від `default`), `--color-bg`, `--color-surface`, `--color-text`, `--font-heading`, `--font-body` (назва зі списку відображається у стек: `Inter` у `Inter, system-ui, sans-serif`, `Georgia` у `Georgia, serif`). Групи `primary`, `secondary`, `accent` обов'язкові. Фіксовані токени (`--space-1…6`, `--radius-sm|md|lg|full`) лежать лише в `tokens.css`.

**Відповідність старих змінних новим** (одна таблиця, один прохід заміною):

| Було | Стало |
|---|---|
| `--color-primary` | `--color-primary-default` |
| `--color-primary-hover` | `--color-primary-focus` |
| `--color-primary-pressed` | `--color-primary-muted` |
| `--color-primary-disabled` | `--color-primary-light-muted` |
| `--color-primary-focus` (кільце фокуса) | `--color-primary-light-default` |
| ті самі для `secondary` | ті самі для `secondary` |
| `--radius` | `--radius-md` |
| `--color-muted`, `--color-border` | лишаються, похідні в `tokens.css` від `--color-text` і `--color-bg` |

- [ ] Тести `theme.test.ts` (повністю нові): `parseTheme(DEFAULT_THEME)` ok; відхиляє `source` не `#rrggbb`, ключ групи `Sale`, `sale_2`, `sale 2`, 9-ту групу, відсутню `primary`, шрифт поза `THEME_FONTS`, `neutrals.bg` `url(x)`, зайвий ключ верхнього рівня; повідомлення мають вигляд «Colour must be #rrggbb» і вказують `path`. `themeStyle(DEFAULT_THEME)` дає по 11 змінних для кожної з трьох груп, `--color-on-primary`, три нейтральні й два шрифти, жодного значення з `;`, `{`, `url(`. `themeOrDefault({})`, `themeOrDefault(null)`, `themeOrDefault({ primary: '#fff' })` (старий плаский формат) повертають `DEFAULT_THEME`. `themedPage(theme).style` містить `background: var(--color-bg)`, `color: var(--color-text)`, `containerType`, `containerName`.
- [ ] Тест `tokens-usage.test.ts` у `packages/blocks`: у `.css`, `.ts`, `.tsx` поза тестами немає старих імен `var(--color-primary)`, `-hover`, `-pressed`, `-disabled`, `var(--radius)`, а також `var(--color-secondary)` у тій самій формі; кожна `var(--color-<група>-<ступінь>)`, яку вживає CSS, існує в `tokens.css` для `primary`, `secondary`, `accent`.
- [ ] Існуючий `canvas-tokens.test.ts` лишається: `canvas-tokens.css` має ті самі змінні й значення, що й `tokens.css`. Додати перевірку, що значення `tokens.css` за замовчуванням дорівнюють `themeStyle(DEFAULT_THEME)` (тест у `packages/blocks`, що читає файл).
- [ ] Запустити: падають нові тести й `blocks.test.tsx` там, де використано старий `themedPage`. Реалізувати `theme-rules.ts`, `theme.ts`; видалити `sanitizeTheme`, `isSafeThemeValue`, `themeEntryError`, `MAX_THEME_KEYS`, `DEFAULT_THEME_COLORS` (експорти в `data/src/index.ts` оновлюються в 0.4).
- [ ] Переписати `tokens.css` і `canvas-tokens.css` (значення за замовчуванням як у `DEFAULT_THEME`), виконати заміну за таблицею в усіх CSS і в `hero-section.ts`, `cta-section.ts`.
- [ ] Тести пакетів `block-schema` і `blocks` зелені (пакет `data` і `storefront` поки червоні через тип теми: це закривається в 0.4, тому стадії 0.2–0.4 йдуть одним PR; проміжні коміти зеленіють лише в межах пакетів `block-schema` і `blocks`). Коміт: `Group the site theme into colour palettes, neutrals and fonts`.

## Стадія 0.3. Токени у значеннях пропсів

**Файли:** `layout.ts`, `custom-css.ts`, `layout.test.ts`, `custom-css.test.ts`.

**Інтерфейси:** `SizeValue` і `SpacingValue` приймають ще `var(--space-[1-6])` і `var(--radius-(sm|md|lg|full))`; `ColorValue` приймає `var(--color-<група>-<ступінь>)` і `var(--color-(bg|surface|text|muted|border|on-<група>))`, а не будь-яке `var(--color-…)`. Значення `customCss` дозволяє `var(--color-…)`, `var(--space-…)`, `var(--radius-…)`, інші змінні відхиляє з повідомленням «Only theme variables (colour, space, radius) are allowed».

- [ ] Тести: `SizeValue` приймає `var(--space-3)`, `var(--radius-md)`, відхиляє `var(--space-9)`, `var(--font-body)`, `var(--x)`, `calc(1px)`, `var(--space-3);color:red`; `SpacingValue` приймає `var(--space-2) var(--space-4)` і змішане `8px var(--space-3)`; `ColorValue` приймає `var(--color-primary-default)`, `var(--color-text)`, відхиляє `var(--color-evil;x)` і `var(--color-)`; `customCss` приймає `& { padding: var(--space-3); border-radius: var(--radius-md) }`, відхиляє `var(--font-body)`.
- [ ] Реалізувати зміни регулярок; перевірити, що решта тестів `layout`, `custom-css` зелена. Коміт: `Accept theme tokens in size, spacing, colour and custom CSS values`.

## Стадія 0.4. Тема в даних, API, seed, агент

**Файли:** `packages/data/src/types.ts` (`Store.theme`, `SiteVersion.theme`, `updateTheme`), `mock-data.ts` (`updateTheme`, читання стану), `index.ts`, `seed.ts` (`theme: themeFromPrimary(f.primary)`), `theme.test.ts` (переписати); `apps/storefront/src/app/api/stores/[storeId]/route.ts` і `…/theme/route.ts`; `lib/blocks.ts` (`themeOfStore`), `lib/render-page.tsx`, `lib/system-page.tsx`, `lib/agent/site-run.ts`; `packages/editor/src/*` де є тип теми. Тести: `theme-api.test.ts`, `theme-read-api.test.ts`, `site-run.test.ts`, `theme-render.test.ts`.

**Інтерфейси:**
```ts
// @msf/data
interface Store { theme: SiteTheme; /* ... */ }
stores.updateTheme(tenantId: string, storeId: string, theme: SiteTheme, actor?: string): Promise<Store>; // повна заміна, merge зникає
// @msf/block-schema, повторно експортується з @msf/data (його потребує й e2e-стенд редактора)
export function themeFromPrimary(primary: string): SiteTheme; // DEFAULT_THEME з іншим source у primary
// apps/storefront/src/lib/agent/plan-colors.ts
export function applyPlanColors(theme: SiteTheme, colors: Record<string, string>): { theme: SiteTheme; applied: string[]; warnings: string[] };
// HTTP: PATCH /api/stores/:id { theme: SiteTheme } -> 200 Store | 400 { error }  (повідомлення з parseTheme)
```

- [ ] Тести даних: `updateTheme` зберігає тему й додає run `theme`; недійсна тема (`parseTheme`) дає `ValidationError` з першим повідомленням і нічого не змінює та не пише run; чужий `tenantId` дає `ForbiddenError`, неіснуючий `storeId` дає `NotFoundError`; живу версію публікації тема не змінює до `publish`; стан зі старою плоскою темою (`{ primary: '#fff' }`) читається як `DEFAULT_THEME` (`themeOrDefault`).
- [ ] Тести маршруту: `PATCH { theme }` з повною темою повертає 200 і наступний `GET …/theme` повертає її ж; `{ theme: { primary: '#fff' } }` і `{ theme, merge: true }` дають 400 з людським повідомленням; невалідний hex дає 400 і повідомлення містить, яке поле й що чекаємо; запит з токеном іншого тенанта дає 403/404 (існуючі негативні тести лишаються).
- [ ] Тест агента: крок `apply_theme` задає `primary`/`secondary` з плану, решту теми бере з шаблону, контраст рахує з `neutrals.text`/`neutrals.bg` і `colors.primary.source`, а не з `DEFAULT_THEME_COLORS`; кількість груп не виходить за `MAX_THEME_GROUPS`.
- [ ] Реалізувати; seed-сайти переписати через `themeFromPrimary`; `README.md` PoC: `npm run dev:reset` після оновлення.
- [ ] `npx vitest run`, `npm run typecheck`, `npm run build --workspace @msf/storefront`. Коміт: `Store the grouped theme per site and accept it through the API`.

**Залежність поза репозиторієм:** екран теми в Meta4 `storefront-cms` досі шле плаский об'єкт; після цієї стадії він отримає 400. Оновлення екрана це [задача 3A–3B плану адмінки](2026-12-14-site-admin-v2.md); випускати разом зі стадією 0.4.

## Стадія 0.5. Спільні набори пропсів і складання схеми блока

**Файли:** створити `packages/block-schema/src/props.ts`, `props.test.ts`; змінити `layout.ts` (прибрати `layoutFields`, `visualFields`, `ADAPTIVE_OWN_KEYS`), `primitives.ts`, `custom-css.ts` (лише імпорти), `packages/blocks/src/style/style-of.ts` і `editor/write-at.ts` (беруть список адаптивних ключів зі схеми).

**Інтерфейси (дає):**
```ts
export const adaptive = <T extends z.ZodType>(field: T) => T; // позначка `.meta({ adaptive: true })`
export const sizeProps, alignProps, spacingProps, lookProps, advancedProps, identityProps, textStyleProps: Record<string, z.ZodType>;
export function blockSchema<S extends Record<string, z.ZodType>>(
  own: S,
  use: { size?: boolean; align?: boolean; spacing?: boolean; look?: 'all' | 'colours'; advanced?: boolean; identity?: boolean },
): z.ZodObject; // власні + підключені набори + `adaptive` виведений з позначок
export const adaptiveKeysOf = (schema: z.ZodObject): readonly string[];
export const MAX_DISPLAY_NAME = 80;
```
`identityProps.displayName`: рядок до 80 символів без керівних символів (`\u0000-\u001f`, `\u007f-\u009f`, ` `, ` `), `.meta({ label: 'Name' })`. `lookProps` у цій стадії: `bgColor`, `borderColor`, `borderRadius`, `overlay` лише контейнерам;`backgroundImage` у набір додає фаза 2 разом з медіа. Окремого `ADAPTIVE_OWN_KEYS` більше немає.

- [ ] Тести `props.test.ts`: `blockSchema({ gap: SizeValue.optional().meta(adaptive) }, { size: true, spacing: true, look: 'all', advanced: true, identity: true })` має ключі власні плюс `hidden, widthMode, …, padding, margin, bgColor, …, customCss, displayName, adaptive`; жоден ключ не оголошений двічі (спроба оголосити власний `padding` кидає при складанні); `adaptive` приймає лише ключі з позначкою (`{ tablet: { gap: '8px' } }` ok, `{ tablet: { customCss: 'x' } }` і `{ tablet: { displayName: 'x' } }` відхилені); перевизначення не повертають значення за замовчуванням (`mobile: {}` не скидає `direction`); `displayName` довжини 81, з `\n`, з ` ` відхиляється з повідомленням «Name: up to 80 characters, no line breaks»; `alignProps` присутні лише там, де `align: true`.
- [ ] Тест-мірило: `adaptiveKeysOf(StackSchema)` дорівнює об'єднанню старих `ADAPTIVE_LAYOUT_KEYS` і `ADAPTIVE_OWN_KEYS.Stack` (`direction`, `gap`, `wrap`); аналогічно для Text, Button; зафіксувати в `primitives.test.ts` до рефакторингу, щоб поведінка не змінилась.
- [ ] Реалізувати `props.ts`, перевести `primitives.ts` на `blockSchema`; `style-of.ts` і `write-at.ts` беруть адаптивні ключі через `adaptiveKeysOf`. Усі наявні тести `block-schema`, `blocks`, `editor` зелені.
- [ ] Коміт: `Compose block schemas from shared prop sets`.

## Стадія 0.6. Посилання, дії, правила дерева

**Файли:** створити `actions.ts`, `actions.test.ts`, `tree-rules.ts`, `tree-rules.test.ts`; змінити `href.ts` (`#якір`), `primitives.ts` (`linkProps`, `actionProps` на Button, Image, Stack), `validate.ts` (виклик правил дерева), `format-issues.ts` (повідомлення).

**Інтерфейси (дає):**
```ts
export const ACTION_NAMES = ['none','addToCart','toggleWishlist','invoke','submit'] as const;
export const GENERAL_METHODS = ['show','hide','toggle'] as const;
export const linkProps: { href: z.ZodOptional<typeof Href | typeof AnchorHref>; newTab: z.ZodOptional<z.ZodBoolean> };
export const actionProps: { action: z.ZodOptional<z.ZodEnum<...>>; target: z.ZodOptional<typeof NodeId>; method: z.ZodOptional<z.ZodString>; arg: z.ZodOptional<z.ZodString> };
export interface ActionDef { needsProduct: boolean; params: z.ZodType }
export const actionRegistry: Record<ActionName, ActionDef>;
export const methodRegistry: Partial<Record<BlockType, Record<string, z.ZodType>>>; // у фазі 0 порожній: керованих блоків ще немає
export function onClickOf(props: { href?: string; action?: string; target?: string; method?: string; arg?: string; newTab?: boolean }): OnClick;
export type OnClick = { kind: 'none' } | { kind: 'link'; href: string; newTab: boolean } | { kind: 'scroll'; id: string } | { kind: 'invoke'; target: string; method: string; arg?: string } | { kind: 'addToCart' } | { kind: 'toggleWishlist' } | { kind: 'submit' };
export function propsOfOnClick(click: OnClick): Record<string, unknown>; // зворотне перетворення, що редактор пише в дані
export function validateTree(content: PageNode[]): ValidationIssue[];
```
`AnchorHref`: `#` плюс `NodeId`; `isSafeHrefValue` приймає такий якір. Для `submit` у фазі 0 діє перехідне правило: дозволений лише для Button, якому є предок `Stack` з `as: 'form'` (старі FormSection і ContactForm); у фазі 8 його замінює правило «усередині блока Form», а `as: 'form'` зникає (запис у плані фази 8). `toggleWishlist` і `addToCart` лише в Button і Image; `addToCart` потребує товару в контексті (перевіряє рендер, не схема).

- [ ] Тести `actions.test.ts`: `href` і `action` (окрім `none`) разом відхиляються з повідомленням «Choose either a link or an action»; `action: 'eval'` відхиляється; `invoke` без `target` чи `method` відхиляється з «Choose which block to control»; `onClickOf` і `propsOfOnClick` зворотні для кожного пункту таблиці «On click» (`link`, `scroll`, `invoke` з `open`, `addToCart`, `toggleWishlist`); `newTab: true` без `href` ігнорується й не зберігається.
- [ ] Тести `tree-rules.test.ts`: `invoke` з `target`, якого немає на сторінці, відхиляється; `invoke` з `method` поза `GENERAL_METHODS` і `methodRegistry` цілі відхиляється; `invoke` усередині слота, що повторюється (List, ProductList: правило готове, перевіряється на штучному контейнері в тесті, бо самих блоків ще немає) відхиляється; `href: '#hero'` без блока `hero` відхиляється; клікабельний Stack (з `href` чи `action`) з дочірнім Button, Image з дією чи Input відхиляється з «A clickable container cannot hold buttons, links or inputs»; `submit` поза `Stack as=form` відхиляється з «A submit button must be inside a form»; коректне дерево повертає `[]`. Кожне повідомлення має `path` на поле.
- [ ] Тест `validate.test.ts`: `validatePage` додає ці issues; порядок і `path` стабільні; сторінка з 600 вузлами перевіряється без рекурсії (як нині).
- [ ] Реалізувати; `validatePage` після zod викликає `validateTree`. Оновити `json-schema.test.ts`, якщо змінилась форма.
- [ ] Коміт: `Add link and action props with page-level validation`.

## Стадія 0.7. Примітиви на нову схему

**Файли:** `primitives.ts`, `primitives.test.ts`, `packages/blocks/src/primitives/{stack,text,button,input,image}.tsx`, `add-to-cart-button.tsx` (видалити), `link.tsx`, `sections/*.ts` (`type: 'submit'` на `action: 'submit'`, `href` Button), `blocks.test.tsx`, `bound.test.tsx`, `bind-product.ts`, `editor/e2e/harness/main.tsx`.

**Зміни схеми:** Button: `label`, `variant`, `size`, `ariaLabel` (до 120), `linkProps`, `actionProps`, поле `type` видаляється. Image: `linkProps`, `actionProps`, `ariaLabel`, `alt` лишається обов'язковим. Stack: `linkProps`, `actionProps`, `as` лишається з `form`, але панель його не пропонує (перехідне, див. 0.6). Input: `fieldProps`-подібні поля `name`, `label`, `placeholder`, `required`, тип `text|email|tel|textarea` без змін. Усі п'ять: `identityProps`, `sizeProps`, `spacingProps`, `lookProps`, `advancedProps`; Stack ще `alignProps`.

**Зміни рендера:**
- Кожен примітив пише `id` у DOM-корінь (потрібен якорям і `invoke`); `hidden` лишається через стилі.
- Button без `href` і без дії рендериться `<button type="button">`; `href` дає `<a>` через `Link` (`rel="noopener noreferrer"` і `target="_blank"` для `newTab`); `action` пише `data-msf-action`, `data-msf-target`, `data-msf-method`, `data-msf-arg`; для `addToCart` і `toggleWishlist` пише `data-msf-product` (id товару з контексту), `data-msf-name`, `data-msf-price` (контракт розширено цими двома, бо рядок кошика потребує назви й ціни; оновити розділ «Події й реєстр дій» плану палітри в 0.11); без товару в контексті такі кнопки не рендеряться (як нині), а розпроданий товар дає `disabled`. `submit` дає `<button type="submit">`.
- Клікабельні Stack і Image рендеряться як `<a>` або `<button>` тієї ж ролі; `ariaLabel` потрапляє в `aria-label`.
- Усі нові атрибути лише з білого списку імен; значення йдуть через React, не конкатенацією рядків.

- [ ] Тести рендера (`renderToStaticMarkup`): Button з `href: '/catalog'` дає `<a href="/catalog">`; з `newTab` дає `target="_blank" rel="noopener noreferrer"`; `action: 'addToCart'` з товаром дає `data-msf-action="addToCart"` і `data-msf-product`, `data-msf-name`, `data-msf-price`; без товару нічого не рендерить; `action: 'submit'` усередині `Stack as=form` дає `type="submit"`; `href: 'javascript:alert(1)'` дає `<span>`, не `<a>` (страхування `Link`); клікабельний Stack з `href` дає `<a>` з дітьми; кожен примітив має `id` у DOM; `ariaLabel` потрапляє в HTML; кнопка без тексту й без `ariaLabel` повертає issue в `validateTree` («Add a label so screen readers can describe this button»).
- [ ] Існуючі тести примітивів оновити під нову схему (поле `type` зникло); `sections/form-section.ts` переписати на `action: 'submit'`.
- [ ] Реалізувати. `npx vitest run packages/block-schema packages/blocks`, `npm run typecheck`. Коміт: `Rewrite the five primitives on the new schema`.

## Стадія 0.8. Диспетчер дій на клієнті

**Файли:** створити `packages/blocks/src/actions/dispatcher.tsx`, `dispatcher.test.tsx`, `packages/blocks/src/shop/wishlist.ts` (+test); змінити `apps/storefront/src/lib/render-page.tsx` (підключення одного разу на сторінку), `packages/blocks/src/index.ts`.

**Інтерфейси (дає):**
```tsx
'use client';
export function ActionDispatcher(props: { editor?: boolean }): null; // один слухач кліків на document
export function dispatch(el: Element): DispatchResult; // чиста функція для тестів: що б зробив клік
type DispatchResult = { handled: false } | { handled: true; action: ActionName };
```
Поведінка: делегування кліку; шукає найближчий предок із `data-msf-action`; працює як `switch` по `addToCart | toggleWishlist | invoke | none | submit` (submit нічого не робить: нативна форма); невідома дія ігнорується; читає лише атрибути `data-msf-action|target|method|arg|product|name|price`; `price` парситься в скінченне невідʼємне число, `product` і `name` рядки до 200 символів, інакше дія ігнорується; `addToCart` викликає `addLine`/`writeCart` з `shop/cart.ts` (подія `CART_EVENT` лишається `msf:cart`: у плані палітри назва `msf:cart-changed`, привести до коду в 0.11); `invoke` у фазі 0 підтримує лише `GENERAL_METHODS`: перемикає атрибут `hidden` на елементі з `id=target` і більше нічого, інші методи ігнорує; `toggleWishlist` додає чи прибирає id у `localStorage` (`msf:wishlist`, масив до 200 id). У редакторі (`editor: true`) нічого не виконує, лише ставить `data-msf-hint` на елемент. Жодних `eval`, `new Function`, `querySelector` зі значень атрибутів (елемент цілі береться через `document.getElementById`).

- [ ] Модульні тести (у `packages/blocks` немає jsdom, середовище node, тому логіка винесена в чисту `dispatch(attrs: Record<string, string>, deps)`, а `ActionDispatcher` лише збирає атрибути з DOM і викликає її; DOM-прив'язку покриває e2e нижче): виклик по `data-msf-action="addToCart"` з валідними атрибутами додає рядок у кошик; з `price="abc"`, `price="-1"`, `price="1e999"` нічого; невідома дія `data-msf-action="eval"` ігнорується; `invoke` з `method="toggle"` перемикає `hidden` у цілі, `method="open"` ігнорується, `target` з пробілами чи лапками ігнорується; `closestAction(el)` у чистому вигляді над деревом-заглушкою знаходить кнопку з вкладеного елемента; `editor: true` ніколи не змінює кошик і `hidden`.
- [ ] e2e (`apps/storefront/e2e/blocks.spec.ts`): кнопка «Add to cart» на сторінці товару збільшує лічильник кошика; кнопка з `invoke toggle` ховає й показує блок.
- [ ] Реалізувати; видалити `AddToCartButton` і його імпорти. Коміт: `Add the click dispatcher for declarative actions`.

## Стадія 0.9. Локалізація

**Файли:** створити `packages/blocks/src/i18n/{dictionary,t}.ts`, `t.test.ts`; змінити `config.tsx` (`BlockContext`), `block-schema/src/money.ts`, `product/context.ts`, `primitives/text.tsx`, `shop/*.tsx`, `product/*.tsx`, `packages/data/src/types.ts` (`Store.defaultLocale`), `seed.ts`, `settings-rules.ts` не чіпаємо.

**Інтерфейси (дає):**
```ts
export type Locale = string; // 'en', далі 'uk', 'pl'
export const DICTIONARY: Record<Locale, Record<MessageKey, string>>; // лише 'en' зараз
export function t(key: MessageKey, locale?: Locale): string; // немає в мові, падає на 'en', ніколи не повертає сам ключ
interface BlockContext { locale: Locale; currency: string; /* наявні поля */ }
interface Store { defaultLocale: string; locales: string[] }
formatMoney(money: Money, locale: string): string; // локаль обов'язкова, без 'uk-UA' за замовчуванням
```

- [ ] Тести: `formatMoney({ amount: 1234.5, currency: 'UAH' }, 'en')` не збігається з форматом `uk-UA`; відсутній ключ у `uk` падає на `en`; `t('addToCart')` повертає непорожній рядок; тест-обхід: у `packages/blocks/src` (поза `i18n`, тестами й `seed`) немає рядкових літералів з видимого UI, перерахованих у словнику («Add to cart», «Out of stock», «Your cart is empty» тощо: список береться зі самого словника, тест шукає ці літерали деінде).
- [ ] Реалізувати; `Text` і `ProductContext` беруть `currency`/`locale` з контексту; `Store.defaultLocale` додається, seed ставить `'uk'` (як нині `locales`); словник наповнити поточними англійськими рядками ShopBlocks. Рядки нових блоків («Load more», «Required field») додають ті фази, які їх створюють.
- [ ] Коміт: `Take locale and currency from the block context and move UI strings to a dictionary`.

## Стадія 0.10. Панель редактора

**Файли:** `packages/blocks/src/editor/style-fields.tsx` (+test), `adaptive-field.tsx`, створити `editor/on-click-field.tsx` (+test), `editor/messages.ts` (повідомлення схеми для людей), `config.tsx` (`fieldsOfBlock`, `groupedFields`); дошки для звірки «Editor: Button properties» і «Editor: Inspector».

**Інтерфейси (дає):**
```ts
export const TABS = ['properties', 'styles'] as const;
export function sectionsOf(type: BlockType): { tab: 'properties' | 'styles'; id: string; title: string; keys: string[] }[];
export function OnClickField(props: { value: OnClick; onChange(next: OnClick): void; page: PageNode[]; selfId: string }): JSX.Element;
export function optionsFor(page: PageNode[], selfId: string, hasProduct: boolean): OnClickOption[]; // лише доречні пункти
export function humanMessage(issue: { path: string; message: string }): string;
```
Правила: Properties має секцію General (власні пропси й `OnClickField`), Styles має Size, Alignment (лише контейнери), Spacing, Look, Advanced; `customCss` згорнутий за замовчуванням з підказкою «Only for fine-tuning; prefer the settings above»; підписи беруться з `.meta({ label })` схеми, а `FIELD_LABELS` лишається лише для полів без позначки. Пункти On click: Open link (URL, «Open in new tab»), Scroll to section (список блоків сторінки за `displayName`, а якщо імені немає, за типом і номером), Show/Hide/Toggle another block (за назвою), Add to cart і Add to wishlist (лише коли в контексті є товар). Кольори, відступи, радіуси: пресети теми першими, «Custom» останнім; відступи мають перемикач «All sides / Each side». Список блоків береться з `appState.data` (Puck 0.23, `createUsePuck`), а якщо поле не бачить дерева, `target` вводиться текстом (запасний варіант, перевіряється першим кроком).

- [ ] Крок-перевірка: тест-спайк у `editor/on-click-field.test.tsx`: кастомне поле Puck через `createUsePuck()` бачить `appState.data.content`; результат записати в цей план нижче («Результати перевірок»). Якщо не бачить, реалізувати запасне текстове поле й вилучити з критерію вибір за назвою.
- [ ] Тести `optionsFor`: на сторінці без товару немає Add to cart і Add to wishlist; без жодного блока з `displayName` пункт Scroll to section має «This page has no named blocks yet: give a block a name first» і неактивний; сам блок не пропонується як ціль; список ніколи не містить технічних слів (`href`, `invoke`, `target`).
- [ ] Тести `OnClickField`: вибір Open link з URL пише `href` і `newTab`, не `action`; вибір Scroll to section пише `href: '#<id>'`; перемикання пункту очищає поля попереднього (взаємовиключність); невалідний URL показує повідомлення «Link must start with / or https://» біля поля й не пишеться у дані.
- [ ] Тести `humanMessage`: кожне повідомлення схем і правил дерева, що можуть дійти до користувача (список у `messages.test.ts` перебирає всі з `actions.ts`, `tree-rules.ts`, `layout.ts`, `href.ts`), не містить слів зі списку заборонених (`zod`, `regex`, `path`, `schema`, `invalid_type`, `href`, `slug`), закінчується порадою, як виправити, або описує, що очікується.
- [ ] Тести `sectionsOf`: Button дає Properties: General; Styles: Size, Spacing, Look, Advanced, без Alignment; Stack дає ще Alignment; кожен блок підключає лише свої набори; `style-fields.test.tsx` оновити.
- [ ] Реалізувати; звірити вигляд із дошками (скріншот Puck-панелі в e2e `native-shell.spec.ts` чи ручна перевірка з результатом у плані). Коміт: `Rebuild the editor panel around On click and style sections`.

## Стадія 0.11. Закриття фази

- [ ] Повна перевірка з `poc/`: `npx vitest run`, `npm run typecheck`, `npm run check:english`, `npm run build --workspace @msf/storefront`, e2e `npm run e2e --workspace @msf/storefront` (при наявному Playwright). Виписати результат у «Результати перевірок».
- [ ] Оновити розділи плану палітри: «Що є зараз» (спільні набори й токени вже в коді), контракт атрибутів (додано `data-msf-name`, `data-msf-price`), назва події `msf:cart` замість `msf:cart-changed` або навпаки код, табличку «UI-покриття» (тема: модель токенів готова, екран за [планом адмінки](2026-12-14-site-admin-v2.md) 3B), перехідне правило `submit` для фази 8 (прибрати `as: 'form'`, перенести правило в Form).
- [ ] Оновити `docs/data-model.md` (тема), якщо поля розійшлися з тим, що зроблено; `docs/README.md`: статус фази 0.
- [ ] Рев'ю за [CLAUDE.md](../../../CLAUDE.md): спершу пункти безпеки (таблиця вище, кожен рядок має тест), потім зручності (жодного технічного слова в панелі, повідомлення людські). Знахідки виправити до злиття.
- [ ] Коміт: `Record phase 0 results in the plans`.

## Залежності й порядок

| Стадія | Залежить від | Примітка |
|---|---|---|
| 0.1 | — | |
| 0.2 | 0.1 | пакети `data` і `storefront` червоні до 0.4 |
| 0.3 | — | можна паралельно з 0.1 |
| 0.4 | 0.2 | 0.2–0.4 одним PR |
| 0.5 | 0.3 | |
| 0.6 | 0.5 | |
| 0.7 | 0.2, 0.6 | |
| 0.8 | 0.7 | |
| 0.9 | 0.7 | можна паралельно з 0.8 |
| 0.10 | 0.6, 0.7 | |
| 0.11 | усі | |

## Рішення і відкриті питання до старту

Рішення 2026-12-14: шрифти це лише імена зі стеком запасних шрифтів, завантаження файлів поза фазою 0; wishlist у фазі 0 лише в `localStorage`, без екрана «обране».


1. **Тест диспетчера:** перевірено, jsdom у `packages/blocks` немає. Рішення плану: чиста `dispatch` у модульних тестах, DOM-прив'язка в e2e. Додавати jsdom окремо не пропонуємо.

## Результати перевірок

- Puck-поле бачить дерево сторінки (0.10): `createUsePuck()` у кастомному полі читає `appState.data.content`, а вміст слотів лежить вкладеними масивами в `props` (тест `packages/blocks/src/editor/puck-tree.test.tsx`, Puck змонтовано в happy-dom). Вибір блока за назвою працює без запасного текстового поля.
- Повний прогін 0.11 (2026-12-14, `poc/`): `npx vitest run` 104 файли, 2238 тестів зелені; `npm run typecheck` 0 помилок; `npm run check:english` 0 рядків; `npm run build --workspace @msf/storefront` успішний; e2e редактора (`packages/editor`, `PORT=3114`) 41 тест зелений. E2e вітрини (`apps/storefront`) не запускалось: порт 3100 зайнятий чужим `next-server`, зупиняти його не стали. Лишається прогнати на вільному порту.
- Рев'ю за CLAUDE.md: безпека. Усі 8 рядків таблиці мають тести (тема: `theme.test`, `parseTheme`; токени й `customCss`: `layout.test`, `custom-css.test`; `href` і дії: `href.test`, `actions.test`; `invoke`: `tree-rules.test`; підміна `data-msf-*`: `dispatch.test`, `dispatcher.test`; `displayName`: `props.test`; чужа тема: `theme-api.test`, 403). Зауваження без блокування: id блоків шапки й підвалу (шар сайту) та блоків сторінки перевіряються на унікальність лише всередині сторінки, тож якір `#id` може вказати на блок шару з тим самим id; ризик низький, бо `id` пише редактор.
- Рев'ю: зручність. У панелі немає слів `href`, `action`, `invoke`, `target`: перевіряють `on-click.test` і `messages.test`; кожне повідомлення схеми й правил дерева проходить `humanMessage`. Відкрито: пресети теми, вкладки, підписи з `.meta` (див. статус фази 0 у плані палітри).
