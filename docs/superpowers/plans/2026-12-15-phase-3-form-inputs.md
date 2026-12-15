# Фаза 3: поля форм. План виконання

> **Для виконавця:** використовуй superpowers:executing-plans (одна сесія) або superpowers:subagent-driven-development. Кроки з чекбоксами `- [ ]`. Тести пишемо до коду й дивимося, як вони падають.

**Мета:** довести категорію Form Inputs до складу плану палітри: Input з багаторядковим режимом і числовим полем, нові блоки Select, Checkbox і Switcher.

**Архітектура:** схеми збираються через `blockSchema(own, use)` у `block-schema` (`primitives.ts`, нові `form-blocks.ts`), рендер у `blocks/src/primitives/` (CSS Modules, як Input). Поля лишаються нативними елементами форми; жодного React-стану на кожне натискання (значення читає `FormData`), малий клієнтський острівець є лише в числового поля з кнопками «−» і «+». Блок Form і надсилання приходять у фазі 8: до того поля працюють як самостійні елементи й нічого не надсилають.

**Стек:** TypeScript, zod 4.6, Next.js 16, Puck 0.23, vitest, Playwright.

**Специфікація:** [палітра блоків v2, фаза 3](2026-12-14-blocks-palette-v2.md); попередня фаза: [фаза 2](2026-12-15-phase-2-base-elements-and-media.md).

## Глобальні обмеження

- Робочий каталог `poc/`, гілка `feat/fsf-poc-v2`. UI, код, коментарі й коміти англійською; коміти без префіксів типу й без рядків атрибуції; коментар лише там, де причина неочевидна.
- Зворотної сумісності немає: `Input.type: 'textarea'` прибираємо, seed і секції (`form-section.ts`) переписуємо.
- Перевірка кожної стадії з `poc/`: `npx vitest run <каталог>`, у кінці стадії `npx vitest run`, `npm run typecheck`, `npm run check:english`. Перед закриттям фази `npm run build --workspace @msf/storefront` і `PORT=3114 npm run e2e` у `packages/editor`.
- Лише закриті списки: жодного HTML, виразів чи CSS від тенанта. Поля пароля, завантаження файлу, `hidden` і довільних атрибутів (`pattern`, `autocomplete`, `on*`) немає.
- Нові блоки з'являються в категорії Form Inputs; підписи панелі англійські, без слів `name`, `value`, `regex`.

## Рішення, прийняті в плані (прошу підтвердити або змінити)

1. **`Input.type`** це `text`, `email`, `tel`, `number`; багаторядковість окреме поле `multiline` з `rows` (2–12, типово 4). `textarea` як тип зникає.
2. **Варіанти Select і Switcher** це список підписів (рядки 1–80 символів), а не пари «підпис і значення»: надсилається сам підпис. Дублікати відхиляються схемою. Так менеджер не бачить технічного поля `value`.
3. **Посилання в підписі Checkbox** це не markdown `[текст](href)` з плану палітри, а три поля: `label`, необовʼязкові `linkLabel` і `href` (той самий вибір сторінки чи `https`, що в Link). Рендер: «label <a>linkLabel</a>». Менеджер не вчить синтаксис, нема розбору тексту, нема шляху для HTML.
4. **`source` для Switcher** з плану палітри не робимо: у моделі товару немає варіантів чи характеристик, джерела немає. Повернемося, коли з'являться варіанти.
5. **Дії `stepUp` і `stepDown`** додаємо в `methodRegistry` для Input з `type: number`, бо реєстр дій уже передбачає методи блока; кнопки «−» і «+» користуються тим самим кодом.

## Review Focus

1. Number з `min` більшим за `max`, `step: 0`, відʼємним, `1e309`, `NaN`: відхилено схемою з людським повідомленням, сторінка не ламається (3.1).
2. Select і Switcher з 0, 1 і 500 варіантами, з порожнім чи 10 000-символьним підписом, з двома однаковими, з підписом `<script>`: межі схеми, текст екранується Reactʼом, ніщо не стає HTML (3.2, 3.4).
3. Checkbox з `href: javascript:...`, `data:`, `//host`, `linkLabel` без `href` і навпаки: відхилено чи не показано, `isSafeHref` (3.3).
4. Switcher з `defaultValue`, якого немає серед варіантів: відхилено схемою, а не мовчки ігноровано (3.4).
5. Два поля з однаковим `name` на одній сторінці: у фазі 3 дозволено (форми ще немає), правило унікальності в межах Form додає фаза 8; тест фіксує, що фаза 3 його не вводить.

## Безпека (хто атакує, що зупиняє, який тест)

| Хто | Атака | Що зупиняє | Тест |
|---|---|---|---|
| Тенант, агент | HTML чи скрипт у підписі, варіанті, плейсхолдері | усе виводиться як текст Reactʼом; схеми з лімітами довжини; жодного `dangerouslySetInnerHTML` | 3.1–3.4: рендер `<script>` дає текст, у розмітці немає тегів |
| Тенант, агент | `javascript:` чи `data:` у посиланні Checkbox | `href` проходить `Href`/`AnchorHref`, рендер ще раз перевіряє `isSafeHref`; `rel="noopener noreferrer"` для `newTab` | 3.3 |
| Тенант, агент | поле пароля, файлу чи прихований збір даних | `type` закритий список з чотирьох значень; Select, Checkbox, Switcher не мають довільних атрибутів | 3.1, 3.5 |
| Тенант, агент | перевантаження сторінки величезними списками й числами | ліміти: варіантів Select до 100, Switcher до 8; `rows` до 12; `min`, `max`, `step` у межах ±1e9 | 3.1, 3.2, 3.4 |
| Відвідувач | клієнтська перевірка як єдиний захист | `required`, `min`, `max`, `type` нативні лише для швидкого UX; остаточна перевірка на сервері в фазі 8 (записано в схемі як вимога) | 3.5: тест-нагадування у фазі 8 |
| Агент | `invoke` з `stepUp` на блок, що не Input number | метод проходить `methodRegistry` для типу цілі; інші цілі дають повідомлення «This block cannot do that» | 3.1 |

## Зручність (хто користувач, як знаходить, що бачить при помилці)

Користувач: менеджер магазину без технічної підготовки, який збирає форму.
- Усі чотири блоки в одній категорії **Form Inputs**; кожен виглядає пристойно відразу після перетягування (Select з трьома прикладами варіантів, Switcher «Yes, No» зі стилем кнопок, Checkbox із підписом, Input із підписом).
- Підписи полів панелі: «Label», «Placeholder», «Required», «Options» (список із кнопкою «Add option», перетягування для порядку), «Multi-line», «Rows», «Number buttons» (для `stepper`), «Smallest», «Largest», «Step». Слів `type`, `min`, `max`, `name`, `value` немає: `name` лишається в Advanced під підписом «Field name».
- Назву поля `name` ще вводить користувач (до фази 8, коли редактор виводитиме її з підпису). У фазі 3 типове значення виводиться з підпису при створенні, а не `field`.
- Помилки біля поля простою мовою: «Smallest must not be larger than Largest», «Add at least two options», «Each option must be different», «Default must be one of the options».
- Числові опції показуються лише для `Number`; `Rows` лише при «Multi-line»; кнопки «−» і «+» лише для `Number` (інакше пункту немає).
- Дошка в артефакті «Editor: Form Inputs» належить окремому кроку документації (відкрито, як для медіа).

## Файли

| Файл | Дія | Для чого |
|---|---|---|
| `block-schema/src/primitives.ts` | змінити | `InputSchema`: `type`, `multiline`, `rows`, `min`, `max`, `step`, `stepper` |
| `block-schema/src/form-blocks.ts` | створити | `SelectSchema`, `CheckboxSchema`, `SwitcherSchema`, спільні `OptionList`, `FieldName` |
| `block-schema/src/blocks.ts`, `actions.ts`, `index.ts` | змінити | реєстрація типів, `methodRegistry` для Input number |
| `blocks/src/primitives/{input,select,checkbox,switcher}.tsx` (+css) | змінити, створити | рендер |
| `blocks/src/primitives/number-stepper.tsx` | створити | клієнтський острівець «−»/«+» |
| `blocks/src/{components,config}.tsx`, `editor/style-fields.tsx` | змінити | реєстрація, категорія, підписи, видимість полів за станом |
| `blocks/src/sections/form-section.ts` | змінити | `multiline: true` замість `type: 'textarea'` |

## Стадія 3.1. Input

- [x] Тести схеми: `type` приймає text, email, tel, number і відхиляє `password`, `file`, `hidden`, `textarea`; `multiline` з `rows` 2–12; `rows` поза межами відхилено; для `number` `min` ≤ `max`, `step` > 0, значення в ±1e9, скінченні; `min`/`max`/`step` без `type: number` відхилено («Number settings need the Number type»).
- [x] Тести рендера: `multiline` дає `<textarea rows>`; `number` дає `<input type="number" min max step>`; без `stepper` кнопок немає; зі `stepper` дві кнопки з `aria-label` «Decrease» і «Increase» поруч із полем; без JS поле лишається нативним числовим.
- [x] Тест реєстру: `invoke` з `target` Input number і методом `stepUp`/`stepDown` проходить; на Input без `number` чи на інший блок відхиляється з повідомленням.
- [x] Реалізація: `number-stepper.tsx` (`'use client'`, кнопки викликають `stepUp()`/`stepDown()` нативного поля й подію `input`), стилі, панель: поля умовно видимі.
- [x] `form-section.ts` і seed: `multiline: true`.

**Результат 3.1 (2026-12-15) і відхилення від тексту вище:**
- Правила з кількох полів (`min` ≤ `max`, налаштування числа без `type: number`, `rows` без `multiline`, `multiline` не для email, tel, number) живуть у `validateTree` (`tree-rules.ts`, `inputIssues`), а не в zod-схемі: так само, як правила фази 0; схема тримає лише межі окремих полів.
- `canDo` у `tree-rules.ts` тепер бачить пропси цілі: `stepUp` і `stepDown` проходять лише для Input з `type: number`. Виконання: `DispatchDeps.stepNumber(id, direction)`, `dispatcher.tsx` шукає числове поле всередині блока й викликає `stepNumber` (`primitives/number-step.ts`), яке ще й шле подію `input`.
- Кнопки «−» і «+» зʼявляються лише після завантаження сторінки (`NumberStepper`, `useEffect`): у розмітці сервера їх немає, тож без JS лишається нативне числове поле, а не мертві кнопки. У редакторі кнопки видно, але вони нічого не роблять. Мітка називає поле явно (`htmlFor`), бо інакше клік по підпису потрапляв би на першу кнопку.
- Поле `name` перенесено в Advanced під підписом «Field name» (`PLUMBING_KEYS` у `style-fields.tsx`); виведення типового імені з підпису при створенні не робилось: Puck не вміє обчислювати значення за замовчуванням з інших полів, це лишається для фази 8.
- Панель: `isFieldShown` ховає Rows поза «Multi-line», Smallest/Largest/Step/Number buttons поза Number, а «Multi-line» для email, tel і number. Тести: `primitives.test`, `tree-rules.test`, `dispatch.test`, `dispatcher.test`, `input.test`, `style-fields.test`, e2e `form-inputs.spec.ts`.
- Справжню поведінку кроку в браузері не перевірено: `happy-dom` реалізує `stepUp` через `stepDown`, тож тест перевіряє виклики, а межі `min`/`max` вирішує браузер.

## Стадія 3.2. Select

- [x] Тести схеми: `options` 2–100 рядків по 1–80 символів без розривів рядка, без дублікатів; `placeholder` до 80; `name` як у Input; `required`.
- [x] Тести рендера: `<label><span>…</span><select name>` з першим порожнім `<option value="" disabled selected>` лише при `placeholder`; кожен варіант `<option>` з текстом; `<script>` у варіанті дає екранований текст; обовʼязкове поле має `required`.
- [x] Реалізація й панель «Options» (список із «Add option», перетягування).

**Результат 3.2 (2026-12-15) і відхилення від тексту вище:**
- Список варіантів — власний контрол `OptionListField` (`editor/option-list-field.tsx`): Puck не вміє масив рядків, а `fieldFor` зробив би з нього одне текстове поле. Замість перетягування кожен рядок має кнопки «Move option up/down» і «Remove option»: так працює з клавіатури й без бібліотеки перетягування.
- У збережені пропси потрапляє лише валідний список. Порожні рядки лишаються чернеткою в полі; дублікат чи менше двох варіантів показують причину з схеми («Each option must be different», «Add at least two options») біля списку, а збережене значення не змінюється.
- `FieldName` і `optionList` винесено в `form-blocks.ts`, `Input` використовує той самий `FieldName`. Спільну розмітку полів (`field-style.ts`) винесено з `input.tsx`: підпис отримує розкладку, контрол — вигляд.
- Превʼю `Select.png` додано в `BLOCK_PREVIEWS`. Тести: `form-blocks.test`, `select.test`, `option-list-field.test`, e2e `form-inputs.spec.ts`.

## Стадія 3.3. Checkbox

- [x] Тести схеми: `label` 1–200; `linkLabel` без `href` і `href` без `linkLabel` відхилено з поясненням; `href` через `Href`/`AnchorHref`; `required`, `defaultChecked`.
- [x] Тести рендера: `<label><input type="checkbox" name required> label <a href>linkLabel</a></label>`; небезпечний `href` у вже збереженому JSON не рендериться як посилання (захист у глибину); `newTab` дає `rel="noopener noreferrer"`.
- [x] Реалізація; клік на посилання не перемикає прапорець (посилання поза `label`-кліком не обовʼязково: тест на структуру).

**Результат 3.3 (2026-12-15) і відхилення від тексту вище:**
- Правило «`linkLabel` без `href` і навпаки» живе в `validateTree` (повідомлення «Add the link address too» / «Add the link text too»), а не в zod-схемі, з тієї самої причини, що й правила Input.
- Посилання стоїть поруч із підписом, поза `<label>`, у зовнішньому `<div>`: клік по ньому не перемикає прапорець. `href` у збереженому JSON перевіряється ще раз у рендері (`isSafeHref`): небезпечне посилання не малюється, лишається лише підпис.
- Панель: `href` і `newTab` раніше ховались як «поля кліку» для всіх блоків; тепер лише для блоків із `action`, тож Checkbox показує «Link text», «Link», «Open in a new tab». Помилка небезпечного посилання видна біля поля, поки воно в фокусі.
- Знайдено й виправлено пропуск 3.2: `Select` (і `Checkbox`) не рахувались інтерактивними, тож їх можна було покласти в клікабельний контейнер. Тест у `tree-rules.test.ts`.
- Тести: `form-blocks.test`, `checkbox.test`, `tree-rules.test`, `style-fields.test`, e2e `form-inputs.spec.ts`; превʼю `Checkbox.png`.

## Стадія 3.4. Switcher

- [x] Тести схеми: `options` 2–8 підписів, унікальні; `defaultValue` серед `options`; `appearance` `buttons` чи `radio`; `direction` з адаптивністю (`adaptive`); `name`, `label`, `required`.
- [x] Тести рендера: `<fieldset><legend>` із нативними `input type="radio"` з однаковим `name`; `buttons` стилізує мітки як сегменти без JS; перший варіант вибрано, якщо `defaultValue` немає й поле обовʼязкове; клавіатура працює нативно.
- [x] Реалізація, панель, підписи.

**Результат 3.4 (2026-12-15) і відхилення від тексту вище:**
- Правило «`defaultValue` серед `options`» живе в `validateTree` («Choose one of the options»). У панелі «Picked at the start» — це список із самих варіантів (`DefaultOptionField`), тож неіснуючий варіант вибрати не можна; змінюючи або видаляючи варіанти, панель скидає `defaultValue`, якщо його вже немає в списку.
- `direction` — адаптивне поле, як у Stack: для планшета й телефона зберігається в `adaptive`, у розмітці всі три точки зупину завжди мають клас, щоб пізніший медіа-блок перекривав раніший (`adaptiveClasses`). `appearance`: `buttons` (за замовчуванням, сегменти на нативних радіо-кнопках, радіо візуально сховано, клавіатура працює нативно) або `radio`.
- Перший варіант вибрано без `defaultValue` лише в обовʼязковому полі. Радіо-кнопки перемонтуються, коли змінюється вибраний за замовчуванням варіант, бо `defaultChecked` діє лише при монтуванні (так само для Checkbox).
- Бюджет JSON Schema підняв із 60 000 до 66 000 байт (`json-schema.test`, `sections.test`): три нові блоки форм (кожен із повним спільним набором стилів) не вміщались. Розмір агентського опису — відкрите питання для фаз 4–7: спільні стилі можна винести в `$defs`.
- Контейнер, що клікається, не може містити Switcher. Тести: `form-blocks.test`, `switcher.test`, `default-option-field.test`, `tree-rules.test`, e2e `form-inputs.spec.ts`; превʼю `Switcher.png`.

## Стадія 3.5. Палітра, JSON Schema, документація

- [x] Категорія Form Inputs: Input, Select, Checkbox, Switcher (`blocks.test.tsx`: рівно одна категорія для кожного, порядок); `json-schema.test` покриває нові схеми, агент отримує їх опис.
- [x] Перевірка слів у панелі: у підписах немає `type`, `min`, `max`, `value`, `regex` (як `messages.test`).
- [x] Тест-нагадування для фази 8: поля поза Form нічого не надсилають; дублі `name` у фазі 3 дозволені.
- [x] Каталог блоків `/_blocks` і PNG-превʼю: `npm run capture-previews` з `ONLY=Input,Select,Checkbox,Switcher`; список `BLOCK_PREVIEWS` збігається з текою.
- [x] Документи: розділ «Що є зараз» палітри, `architecture.md` (блоки форм), результати перевірок цього плану.
- [x] Повний прогін: vitest, typecheck, `check:english`, збірка вітрини, e2e редактора (новий `form-inputs.spec.ts`: додати Select із трьома варіантами, змінити порядок варіантів, побачити помилку про дублікат біля поля).

## Результати перевірок

Фазу 3 виконано (2026-12-15). Останній повний прогін:
- vitest: 131 файл, 2923 тести, усі пройшли; `npm run typecheck` і `npm run check:english` без помилок.
- збірка вітрини пройшла; e2e редактора 53/53; e2e вітрини 46/46 (на зсунутих портах, бо 3100 зайнятий чужим процесом).
- Додано в 3.5: тест слів у підписах полів форм (підпис `type` став «Kind of field»), тест-нагадування для фази 8 (`primitives/form-fields.test.tsx`), перевірка меж полів у JSON Schema для агента.
- Справжню поведінку кроку числового поля в браузері не перевірено (див. 3.1).

## Відкриті питання

- Назва поля `name`: у фазі 8 редактор виводитиме її з підпису; до того користувач бачить «Field name» в Advanced.
- Дошка артефакта «Editor: Form Inputs».
