# Базові блоки: результати spike (Task 1)

Статус: перевірено 2026-12-09. Spec: [primitive-blocks-design](2026-12-09-primitive-blocks-design.md). Продукційний код не змінювався.

Версії: `@puckeditor/core` 0.24.2, React 19.3.1, zod 4.6.7, `stylis` 4.2.0, Claude CLI 2.1.337, Vite 8.4.1 (лише для тимчасової сторінки).

## Підсумок рішень

| Припущення | Рішення | Запасний варіант |
| --- | --- | --- |
| A. `<style href precedence>` у iframe Puck | A: лишаємо `<style href precedence>` і на полотні | не потрібен |
| B. слоти з `inline: true` і `dragRef` | B: `puck.dragRef` ставимо на сам елемент слота; у RSC `dragRef` вже `null` | не потрібен |
| C. `id` дітей із `defaultProps` | C: Puck не перегенеровує задані `id`, але сам видає відсутні. У `defaultProps` секцій `id` не пишемо; `resolveData` на `insert` лишається страховкою | `resolveData` з `trigger === 'insert'` |
| D. рекурсивна JSON Schema | D: `$defs`/`$ref` як є, але без ключа `$schema` і однією кореневою схемою | інлайн до глибини, якщо API-шлях відхилить `$ref` |
| E. `stylis` | E: підходить, з трьома застереженнями (типи, `\f`, мовчазне обрізання) | розбір без `stylis`, ручний токенайзер |

## Як перевіряли браузерну частину (кроки 1 до 3)

Існуючий harness на 3101 імітує Meta4 і не містить сторінки з Puck, тож зібрано тимчасову сторінку Vite на `127.0.0.1:3102` (порт 3100 не чіпали, `poc/.data` не чіпали). Сторінка містила `<Puck>` із `overrides={{ iframe: CanvasFrame }}` (як `withCanvasFrame` у `themed-frame.tsx`), `viewports` 1024 і 360, компоненти:

- `StackS1`: `inline: true`, `<Children as="section" ref={puck.dragRef} className={direction} />`;
- `StackS2`: `inline: true`, власний `<section ref={puck.dragRef}>` з `<Children style="display:contents">` усередині;
- `StackS3`: без `inline`, `<Children as="section" />`;
- `Leaf`: `inline: true`, `<p ref={puck.dragRef} className="a-pad wFill">` із `<style href="a-pad" precedence="msf">`;
- секції з `defaultProps`-піддеревом (`SecWithIds`, `SecNoIds`, `SecResolve`, `SecRegen`);
- `layout.css` із `.row > .wFill { flex: 1 1 0; min-width: 0 }`.

Керування: Playwright (`@playwright/test` з `poc/apps/storefront`, Chromium), скрипти мишею перетягували елементи з панелі блоків і між стеками. Копія тимчасових файлів лежить у `/private/tmp/claude-501/s/755351464300/scratchpad/spike-primitive/src-copy`, у репозиторій вони не потрапили.

## A. `<style href precedence>` на полотні Puck

Що запускали: дві `Leaf` в одному `Stack` і ще чотири в інших, усі шість рендерять `<style href="a-pad" precedence="msf">.a-pad{padding-top:24px}</style>`.

Докази:

- У `<head>` iframe рівно один `<style data-href="a-pad" data-precedence="msf">`; у `document` хоста жодного. React піднімає тег через портал у `ownerDocument` iframe.
- Правило застосовується: `getComputedStyle(leaf).paddingTop === "24px"`.
- Лічильник правил `.a-pad{` в iframe лишався 1 після: правки поля, дублювання вузла, видалення вузла, перемикання вʼюпорта на 360, видалення всіх `Leaf` з дерева (тег не зникає і не дублюється), з `CanvasFrame` в `overrides.iframe` і без нього.
- Дублювання дзеркалюванням стилів AutoFrame немає: хост цього правила не містить, нічого дзеркалити.
- RSC: `renderToStaticMarkup(<Render …/>)` з тим самим компонентом дає один `<style data-precedence="msf" data-href="a-pad">` у `<head>`.

Рішення: A, `<style href precedence>` лишається і на полотні. Запасний варіант (звичайний `<style>` поруч) не спрацьовує.

Примітка: перевірено на статичному правилі. Вміст `<style>` з одним `href` React не оновлює, тож `href` мусить містити хеш правила (спека це й вимагає: `a-${hash}`).

## B. Слоти з `inline: true` і `dragRef`

Докази:

- `dist/actions-0EHeGita.d.ts:424`: `puck.dragRef: ((element: Element | null) => void) | null`. `dist/chunk-EZWWOJVC.mjs:6694-6707` (`DropZoneChild`): для `inline` компонента Puck не огортає його в `div` і передає `puck.dragRef` у `render`; для не-inline огортає `<div ref={dragRef}>`. `chunk-EZWWOJVC.mjs:6636` і `dist/rsc.mjs:53,130`: поза редактором `dragRef` це `null`.
- Слот-компонент приймає `ref`: `chunk-EZWWOJVC.mjs:6730-6890` (`DropZoneEditInternal` складає `assignRefs([ref, dropRef, userRef])`). Тож `<Children as="section" ref={puck.dragRef} className="row" />` робить сам елемент слота кореневим елементом Stack.
- `StackS1` (так) у DOM полотна: `SECTION.row` з прямими нащадками `P.a-pad.wFill`, без обгорток. `.row > .wFill` працює: ширини двох дітей 504 і 504 px при полотні 1024. `StackS3` (не inline) поводиться так само для дітей, але сам огорнутий у `div` Puck.
- `StackS2` (власний `<section>` і слот-`div` усередині, навіть із `display: contents`): діти не прямі нащадки, `.row > .wFill` не спрацьовує, ширини 32 і 27 px. Цей варіант відкинуто.
- Виділення, панель дій (Select parent, Duplicate, Delete), перетягування листка з одного `Stack` в інший (`s1 -> s3`) працюють з `dragRef` на корені. Лише під час перетягування з панелі блоків Puck показує превʼю в обгортці `div` (`isInserting`, `chunk-EZWWOJVC.mjs:6678,6707`), на збережені дані це не впливає.

Рішення: B. Окремого коду для редактора й RSC не потрібно: `dragRef` приходить від Puck як функція в редакторі й як `null` у RSC. `buildPuckConfig` для базових блоків реєструє `inline: true` і в `render` передає компоненту `dragRef={puck?.dragRef ?? null}`; компонент ставить його як `ref` на кореневий елемент (`Stack`: на слот `<Children as={as} ref={dragRef} …>`, листки: на свій елемент). Через межу RSC іде `null`, функція не перетинає її: у RSC `puck.dragRef` ще й не існує.

Вплив на Task 5 і 6: `Stack` у редакторі мусить рендерити слот як сам елемент (`as`, `className`, `style` пересилаються на слот), а не вкладати його в свій `<section>`. Тип `as` обмежений шістьма тегами, `form` теж проходить через `as`.

## C. `id` дітей слота, вставлених із `defaultProps`

Докази:

- Код: `dist/chunk-ALUNE2GY.mjs:108-125` (`populateIds`, `override = false`): для кожного вузла слота `props: { id: <новий>, ...item.props }`, тобто `id`, уже задані в `defaultProps`, перемагають і НЕ перегенеровуються; відсутні отримують `<Type>-<uuid>`. `insertAction` (`:129`) викликає саме так; `duplicate` (`:184`, `:266`, `:284`) перегенеровує `id` усього піддерева.
- Експеримент (перетягування з панелі блоків у корінь): секція з `id: 'fixed-1'` і `'fixed-2'` у `defaultProps`, вставлена двічі, дала у вузлів однакові `fixed-1`, `fixed-2` (дублікати). Секція без `id` у дітях вставлена двічі дала `Leaf-<uuid>` різні для кожної вставки, у вкладеннях теж.
- `resolveData` викликається після вставки (`chunk-EZWWOJVC.mjs:4583-4607`, `insertComponent`) з `trigger: 'insert'`, `changed: ['children', 'id']`; при відкритті збережених даних із `resolveData` приходить `trigger: 'load'`; `trigger` дозволяє відрізнити вставку від редагування (значення: `insert`, `replace`, `load`, `force`, `move`, `dist/actions-0EHeGita.d.ts` `ResolveDataTrigger`). `resolveData`, що при `trigger === 'insert'` рекурсивно міняє `id` дітей (включно з вкладеним `Stack`) і повертає `{ …data, props: { …data.props, children } }`, працює: після двох вставок усі `id` різні, на `load` дані не змінювалися.
- Вставлені `id` мають вигляд `HeroSection-<36 символів>` (до 48), що відповідає `^[A-Za-z0-9_-]{1,64}$`.

Рішення: C. Основний шлях: у `defaultProps` секцій піддерево пишемо без `props.id`, Puck видає унікальні `id`. Якщо дерево секції в коді мусить мати `id` (спільний шаблон для агента чи тестів), `resolveData` секції на `trigger === 'insert'` рекурсивно замінює `id` у слотах. Окремо визначати вставку від редагування не треба: потрібний лише `trigger`.

Вплив на Task 7 (секції): шаблони дерев у коді зручно тримати з `id` (вони валідні за суворою схемою для тестів і агента), тоді `resolveData` секції на `trigger === 'insert'` обовʼязковий. Без нього дві вставлені секції дають дублікати `id` (відтворено).

## D. Рекурсивна JSON Schema (`$ref`) у шляхах агента

Що запускали:

- `z.toJSONSchema` (zod 4.6.7) для `z.lazy` + `discriminatedUnion` дерева (`Stack.children: Node[]`, `Text`): виходить `{ "$schema": "…/2020-12/schema", …, "$defs": { "__schema0": { "oneOf": [...] } } }` із `items: { "$ref": "#/$defs/__schema0" }` усередині самого визначення.
- Claude CLI 2.1.337, один справжній виклик: `claude -p <тривіальний промпт> --output-format json --json-schema <схема> --max-turns 3` у порожньому тимчасовому каталозі (як `claude-cli-model.ts`), вартість близько 0.30 USD, 2 ходи.

Докази:

- Схема з `$schema` відхилена до будь-якого виклику моделі: `Error: --json-schema is not a valid JSON Schema: no schema with key or ref "https://json-schema.org/draft/2020-12/schema"`. CLI валідує схему як draft-07 (ajv за замовчуванням) і не знає мета-схему 2020-12.
- Та сама схема без `$schema` (з `$defs` і рекурсивним `$ref`) прийнята: `is_error: false`, `structured_output` містить правильне вкладене дерево (`Stack` з `Text` і вкладеним `Stack`), відповідь валідна за схемою.
- Шлях API: `claude-model.ts:43` передає `pageJsonSchema()` як `input_schema` примусового інструмента `submit_page`. Живого запиту (з ключем) не робили і не мали робити; стаб приймає будь-що, тож це нічого не доводить. З документації відомо лише, що `input_schema` це JSON Schema; щодо `$defs`/`$ref` для нестрогого інструмента підтвердження не знайдено. НЕ ПЕРЕВІРЕНО.

Рішення: D. Використовуємо `$defs`/`$ref` як є, але: (1) `pageJsonSchema` будується одним викликом `z.toJSONSchema` для всієї сторінки (посилання `#/$defs/...` відносні до кореня документа, вкладати окремі схеми блоків у більшу схему не можна: `$ref` зламаються), (2) ключ `$schema` вилучається (зараз `pageJsonSchema` складає об'єкт вручну без нього, нова версія мусить зберегти це), (3) перед відправкою тест перевіряє, що в схемі немає `$schema`. Запасний варіант (інлайн до фіксованої глибини) лишається за умови, що живий API відхилить `$ref`; його писати наперед не треба. Ліміти глибини 12 і вузлів 600 схема не виражає, їх тримає `validatePage` і повертає агенту зворотний звʼязок.

## E. `stylis` 4.2.0 для підмножини `customCss`

Що запускали: `compile()` з `stylis` 4.2.0 під `tsx` на корпусі: декларації верхнього рівня, `&:hover`, `& > *`, `& p`, `@media`-блоки (після заміни `@tablet`/`@mobile` на `@media tablet`/`@media mobile`, як у `parse-css.ts` Meta4), і на ворожих входах.

Докази:

- Ліцензія MIT (`node_modules/stylis/LICENSE`, `package.json`); `npm view stylis@4.2.0 license` теж MIT. Зараз у `poc/` це лише транзитивна залежність `@emotion/*`, `packages/block-schema/package.json` її не декларує.
- AST придатний без повторної серіалізації вхідного тексту: вузли `{ type: 'decl' | 'rule' | '@media' | 'comm' | '@import' | '@font-face', value, props, children }`. `decl`: `props` це назва властивості, `children` значення (рядок). `rule`: `value` це селектор, `children` вузли. `@media`: `props` це `['tablet']`. Коментарі окремі вузли `comm`, їх можна просто не емітувати.
- Селектор у `rule.value` має символ `\f` (form feed) після `&`: `&\f:hover`, `&\f>*`, `&\f p`; його треба прибирати перед порівнянням із білим списком (Meta4 робить `replace(/\f/g, '')`).
- Селектор-список `&, body` дає `value: "&\f,body"`, а `:is(body *)` проходить як є, тож білий список порівнює весь селектор цілком, а не префікс `&`.
- `compile` не кидає на зламаному вході: `color:red } body{color:blue` повертає лише `color:red`, решту мовчки відкидає, `@import url(x)` і `@font-face { src: url(y) }` розбираються у вузли `@import`/`@font-face` (тож їх можна відхилити з повідомленням). Вкладене `& { & p {…} }` розгортається у пласкі правила.
- Швидкість і глибина: 2000 вкладених `&{` розбирається за 1.6 мс без помилки, 2000 символів у рядку за 0.1 мс.
- Типів немає: `stylis@4.2.0` не постачає `.d.ts`, `@types/stylis` у `poc/` нема, `tsc --noEmit` у `packages/block-schema` на `import { compile } from 'stylis'` падає з `TS7016`.

Рішення: E, `stylis` підходить як розбірник, вивід будуємо з дерева. Умови для Task 3: (1) додати `stylis` `~4.2.0` у `dependencies` і `@types/stylis` `~4.2.0` у `devDependencies` пакета `block-schema` (у цьому коміті не додавалося, бо Task 1 не змінює код; пакет Task 3 це вже планує), (2) перед `compile` перевіряти баланс `{`/`}` і відсутність незакритого рядка чи коментаря, бо `stylis` мовчки обрізає, а `validatePage` має повернути помилку, а не «прийняти частину», (3) прибирати `\f`, відхиляти кому в селекторі й будь-який селектор поза білим списком, відхиляти вузли `@import`, `@font-face` і невідомі `@`-правила, (4) `try/catch` навколо `compile`, як у Meta4. Запасний варіант (ручний токенайзер) не потрібен.

## Нові ризики для наступних завдань

1. Task 4 (`pageJsonSchema`): `$ref` відносні до кореня. Нова схема не може збирати `blocksJsonSchema()` по блоках і вкладати їх у спільний документ: кожен блок із `z.lazy` матиме власні `$defs` і зламані посилання. Генерувати одним `z.toJSONSchema` над усією схемою сторінки (і секціями), потім вилучити `$schema`. Тест: у результаті немає `$schema`, усі `$ref` резолвляться в кореневі `$defs`.
2. Task 4: API-шлях із `$ref` не перевірений (немає ключа). Зафіксувати в коді, що це припущення; якщо при першому реальному запуску API відхилить схему, замінити на інлайн до глибини.
3. Task 6: `Stack` у редакторі мусить повертати слот як кореневий елемент (`<Children as={as} ref={dragRef} className … />`); обгортка зі слотом усередині ламає `.row > .wFill`. Для `hidden`, `customCss` і класів `b-<id>` це означає, що вони ставляться на пропси слота, а не на зовнішній елемент.
4. Task 7: Puck не перегенерує задані `id`; шаблони секцій з `id` мусять мати `resolveData` на `trigger === 'insert'` або писатися без `id`. Дві вставлені секції без цього дають дублікати `id` (відтворено).
5. Task 3: `stylis` без типів (`TS7016`) і мовчазне обрізання зламаного входу: потрібні `@types/stylis` і попередня перевірка балансу дужок.
6. `resolveData` на вставку дає другий запис в історії (`insertComponent` пише `recordHistory: true`, а потім `replace`), а до його завершення в дереві на мить є дублікати `id`, якщо вони були задані. Валідація тут не запускається (вона на збереженні), але не варто ставити перевірку унікальності `id` в `onChange`.
