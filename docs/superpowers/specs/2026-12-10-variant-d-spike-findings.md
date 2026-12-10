# Варіант D: знахідки спайка (Puck 0.23.0 проти 0.24.2)

Статус: Task 1b виконано, 2026-12-10. Документ накопичує знахідки спайка `spike/native-editor-variant-d`; зараз у ньому лише розділ про сумісність з Puck 0.23.0 (версія, яку має Meta4). Наступні задачі додають свої розділи.

## Вердикт

**Редактор працює на `@puckeditor/core` 0.23.0 як є, без змін коду і без підняття версії в Meta4.**

- Усі 35 canvas-тестів (32 у `primitives-canvas.spec.ts` і 3 у `editor-primitives.spec.ts`) проходять на 0.23.0, 0 падінь. На 0.24.2 (контроль, той самий harness, та сама машина) теж 35 з 35.
- Серверний рендер `Render` з `@puckeditor/core/rsc`: 39 дерев (32 сторінки сідів: 19 у 5 магазинах і 13 у 5 шаблонах; 6 секцій; одне дерево з вкладеними слотами) дають побайтово однаковий HTML на обох версіях.
- `tsc` по `packages/blocks/src`, `apps/storefront/src/lib` і сторінці редактора з типами 0.23.0 не дає жодної помилки (як і з 0.24.2).
- Рішення 2 з плану лишається в силі: Meta4 не піднімає `@puckeditor/core`, гілка-одноразовка з `nx build lowcode` не потрібна. Критерій go/no-go про `lowcode` для Puck не спрацьовує.

Межі висновку: перевірено canvas в iframe у Vite-harness, а не справжній `editor-client.tsx` у Next.js і не Meta4. Режим без iframe (`iframe: { enabled: false }`) цим тестом не перевірявся: це Task 3. Що саме ще лишається неперевіреним, див. «Що не покрито».

## Як перевіряли

| Що | Як |
| --- | --- |
| 0.23.0 | `npm install @puckeditor/core@0.23.0` у throwaway-теці; `dist/` побайтово збігається з копією в `node_modules` worktree Meta4 (`diff -rq` без різниць) |
| 0.24.2 | версія з `poc/node_modules`, яку використовує спайк |
| Canvas | Vite harness (React 19.3.1, один екземпляр React для обох версій через alias) і Playwright у справжньому Chromium; два harness-и з однаковим кодом, різниться лише alias `@puckeditor/core`, `@puckeditor/core/rsc`, `@puckeditor/core/puck.css` |
| Тести | закомічені `primitives-canvas.spec.ts` і `editor-primitives.spec.ts`, без змін |
| SSR | скрипт на Vite `ssrLoadModule` + `renderToString` із `Render` з `/rsc` і справжнім `buildPuckConfig` |
| Типи | `tsc --noEmit` з `paths`, що спрямовує `@puckeditor/core` на `.d.ts` потрібної версії; негативна перевірка (`type: 'checkbox'`) падає на 0.23.0 і проходить на 0.24.2, тож шляхи справді діють |

Пакет 0.23.0 не містить `CHANGELOG.md`, тому різницю між версіями взято з `CHANGELOG.md` 0.24.x (записи 0.24.0, 0.24.1, 0.24.2) і з прямого `diff` декларацій типів (`dist/*.d.ts`) та рантайм-коду (`dist/*.mjs`).

## Матриця API

«same» означає: декларація і (де перевірено) рантайм-код збігаються. «changed» означає відмінність у 0.24.x. «missing in 0.23.0» означає, що в 0.23.0 цього немає. Стовпець «Де наш код» показує, де API використано.

| API | Де наш код | Статус | Підстава |
| --- | --- | --- | --- |
| `<Puck config data onPublish onChange headerTitle>` | `editor-client.tsx` | same | `index.d.ts` обох версій: `onChange`, `onPublish`, `headerTitle` на тих самих місцях |
| `Puck` `overrides.iframe` | `themed-frame.tsx` (`CanvasFrame`) | same | `Overrides.iframe: RenderFunc<{children, document?}>` у `actions-*.d.ts` без змін; harness і probe підтверджують: canvas у `#preview-frame` |
| `overrides.headerActions` | `editor-client.tsx`, harness | same | ключ є в `overrideKeys` обох версій |
| `overrides.drawerItem` | `sections-plugin.tsx` (`DrawerCard`) | same | ключ є в `overrideKeys` обох версій |
| Інші `overrides` (`fields`) | не використовуємо | changed | у 0.24.0 `fields` override отримує `fields` (rendered), «provide rendered `fields` to fields override» |
| `plugins` + порядок | `EDITOR_PLUGINS` | same | рантайм-код `defaultPlugins = [blocksPlugin, outlinePlugin]`, потім наші, потім `fieldsPlugin`; дублікат імені видаляється і додається в кінець. Код збігається рядок у рядок у `chunk-55V3NZVF.mjs` (0.23.0) і `chunk-EZWWOJVC.mjs` (0.24.2); тест «the rail shows Blocks, Sections, Outline in this order» зелений на обох |
| `blocksPlugin()`, `outlinePlugin()` | `sections-plugin.tsx` | same | експорти і `BlocksPluginProps`/`OutlinePluginProps` без змін |
| `Plugin` (`name`, `label`, `icon`, `render`) | `sectionsPlugin` | same | тип без змін |
| `Drawer`, `Drawer.Item` (`name`, `label`, `children` як рендер-функція) | `sectionsPlugin` | same | `Drawer` у `index.d.ts` без змін; тест «Sections tab lists six section cards» зелений |
| `viewports` | `VIEWPORTS` у `device.ts`, `editor-client.tsx` | same | `Viewports`/`Viewport` без змін |
| `ui` (`UiState.viewports.current/controlsVisible/options`) | `EDITOR_UI` у `device-switch.tsx` | same | `UiState` без змін; зміна `viewports.current` через `dispatch({type:'setUi'})` працює на обох |
| `iframe: { enabled }` (проп) | ще не використовуємо (Task 3) | same | `IframeConfig` без змін |
| `permissions` | не використовуємо | same | `Permissions` без змін |
| `dnd` (`DndConfig`, `enableDragHandle`) | не використовуємо | changed | у 0.24.0 «add opt-in drag handle to action bar»: `enableDragHandle`, `DragHandle`, `dragHandle`/`dragHandleRef` в overrides |
| Config `categories` з `visible: false` | `buildPuckConfig` (категорія `sections`) | same | `visible?: boolean` у `categories` в обох; тест «Blocks tab lists elements and blocks but no section» зелений |
| `components[*].inline: true` | примітиви і секції | same | поле є, поведінка збігається (тести «Stack children are direct DOM children, no Puck wrapper» зелені) |
| `render` отримує `puck.dragRef`, `puck.isEditing` | `config.tsx` (`dragRef`) | same | `PuckContext`: `isEditing: boolean`, `dragRef: ((el) => void) | null` в обох; перетягування працює (тести drag зелені) |
| `defaultProps` | усі компоненти | same | без змін |
| `resolveData` (`trigger`) | не використовуємо | same | `ResolveDataTrigger = "insert" | "replace" | "load" | "force" | "move"` в обох. У 0.24.0 виправлено «resolve each node once in resolveAllData» (нас не зачіпає) |
| `fields`: `slot` з `allow` | `fieldsFor` (`{ type: 'slot', allow: [...] }`) | same | `SlotField` без змін |
| Слот-компонент з `minEmptyHeight`, `className`, `as`, `ref` | `stack.tsx` | same | у 0.23.0 `SlotComponent = (props?: Omit<DropZoneProps,"zone">)`, а `DropZoneProps` має `allow, disallow, style, minEmptyHeight, className, collisionAxis, as, ref`; ми передаємо лише ці пропси |
| Слот: довільні додаткові пропси до `as` | не використовуємо | missing in 0.23.0 | у 0.24.0 «forward additional props to slot `as` component». Якщо Task 3 захоче `data-*`/`style` через слот, на 0.23.0 це не спрацює |
| `fields`: `custom` | `groupedFields` (кожна група панелі стилів) | same | `CustomField` без змін |
| `fields`: `text`, `textarea`, `select`, `radio`, `number`, `array`, `object` | `fieldFor` | same | без змін |
| `fields`: `checkbox` | не використовуємо | missing in 0.23.0 | у 0.24.0 «add support for checkbox fields»; на 0.23.0 `type: 'checkbox'` не компілюється (перевірено `tsc`) |
| `fields`: `object` з `variant`, `collapsible`, `defaultExpanded`; `FieldGroup`, `FieldTab`, `renderFields`, `InlineTextField` | не використовуємо | missing in 0.23.0 | записи 0.24.0 про групування, таби, expandable object fields |
| `AutoField` | `adaptive-field.tsx` (`Control`) | same | експорт і `FieldProps` без змін |
| `useGetPuck` | `adaptive-field.tsx`, `editor-client.tsx` | same | `useGetPuck(): () => UsePuckStore` без змін |
| `createUsePuck` | `adaptive-field.tsx`, `device-switch.tsx` | same | сигнатура без змін |
| `usePuck` | harness (`window.__api`) | same | без змін; обидві версії попереджають у консолі про `usePuck` без селектора, це лише наш harness |
| `registerOverlayPortal` | не використовуємо | same | експорт і сигнатура без змін |
| `Render` з `@puckeditor/core/rsc` (`config`, `data`) | `render-page.tsx` | same | `rsc.d.ts`: те саме, плюс у 0.24.0 необов'язковий `fieldTransforms` (нам не потрібен) |
| `fieldTransforms` (проп `Puck`) | не використовуємо | same | `FieldTransforms` без змін. Проп `fieldTransforms` у `Render` з'явився лише у 0.24.0: «support field transforms in `<Render />`» |
| Типи `Config`, `Field`, `Fields`, `Data`, `Overrides`, `Plugin`, `UiState`, `Viewports` | `config.tsx`, `device.ts`, `themed-frame.tsx` | same, окрім `Field` | `Field` у 0.24.x має ще `CheckboxField` і `FieldTypes`; ми їх не вживаємо |
| Залежності пакета | | changed | peer `react ^18 \|\| ^19` в обох. 0.24.2 тягне `@tiptap/* ^3.30.4`, `happy-dom ^21`, `@puckeditor/cli`, `@vercel/detect-agent`; 0.23.0 `@tiptap/* ^3.11.1`, `happy-dom ^20`, `deep-diff` |

Підсумок матриці: жодного API, який використовує наш код, немає «missing in 0.23.0» і жоден не «changed» у спосіб, що зачепив би нас. Відсутнє в 0.23.0 нове (checkbox, forwarded slot props, field groups/tabs, drag handle) наш код не вживає.

## Результати тестів

Один і той самий Playwright harness, Chromium, `workers: 1`, порт 3112 (0.23.0) і 3113 (0.24.2).

| Spec | Тестів | 0.23.0 | 0.24.2 (контроль) |
| --- | --- | --- | --- |
| `primitives-canvas.spec.ts`: primitives on the editor canvas (7 тестів: прямі діти Stack, `widthMode` fill, вибір блока, drag з drawer у порожній Stack, atom проти module CSS, `customCss`, прихований `<style>`) | 7 | 7 passed | 7 passed |
| `primitives-canvas.spec.ts`: hug-width Stacks (геометрія 1280 і 500 px, порожній Stack >= 48 px) | 3 | 3 passed | 3 passed |
| `primitives-canvas.spec.ts`: top-level nodes lay out as on the site (4 сценарії на 4 ширини, 1280/768/500/390, в межах 1 px від сайту) | 16 | 16 passed | 16 passed |
| `primitives-canvas.spec.ts`: the sections tab (порядок rail Blocks, Sections, Outline; Blocks без секцій; шість карток; два HeroSection з різними id і Outline; секція на порожню сторінку; перемикач пристрою і панель стилів після вставки) | 6 | 6 passed | 6 passed |
| `editor-primitives.spec.ts` (3 тести: вставка секції з drawer, fill і mobile padding; панель стилів, `customCss`-помилки, перемикач переживає редагування; відхилене значення, один undo-крок, radio) | 3 | 3 passed | 3 passed |
| Разом | 35 | 35 passed, 0 failed | 35 passed, 0 failed |

Різниці немає в жодному тесті (відрізняється лише тривалість).

Додаткові перевірки поза закоміченими специфікаціями (одноразові probe-тести, не закомічені):

| Перевірка | 0.23.0 | 0.24.2 |
| --- | --- | --- |
| Вибраний елемент після перемикання пристрою (select, потім desktop → tablet → mobile → desktop; для вкладеного `Text` і верхнього `Stack`) | лишається вибраним, ширини 768/390/1280 | так само |
| Консоль canvas: помилки і попередження крім `usePuck` без селектора | порожньо | порожньо |
| `<head>` iframe: дзеркалення стилів хоста | 20 `<style>` (19 стилів хоста + наш), атрибути `data-puck-style-mirror`, `data-puck-style-source`, `data-puck-style-id` | ті самі |
| Усі атрибути `data-puck-*` у canvas | `component, dnd, dropzone, entry, preview-mode, style-id, style-mirror, style-source` | ті самі |
| DOM Stack у слоті (клас, `data-testid`, відсутність обгортки) | збігається | збігається |
| `<body>` iframe | `class=""` | `class="notranslate"` |

## SSR: `Render` з `@puckeditor/core/rsc`

Скрипт рендерить `renderToString(<main {...themedPage({})}><Render config={buildPuckConfig({products: () => []})} data={tree} /></main>)` для 39 дерев: остання ревізія кожної сторінки з `seedState()` (32 сторінки), шість `sectionTree(type)` і дерево з вкладеними слотами (`Stack` у `Stack`, порожній слот, `Text`, `Button`). Результат: 0 помилок на обох версіях, 59 326 байт HTML сумарно, **39 з 39 рядків HTML збігаються побайтово** між 0.23.0 і 0.24.2.

Застереження методу: у SSR-прогоні react `@puckeditor/core` береться зі scratch-копії, а блоки з `poc/node_modules` (одна версія 19.3.1, але два екземпляри). Це безпечно для `Render`, бо він не використовує хуки; у браузерному harness екземпляр React один.

## Що розходиться між версіями, хоча тести зелені

| Різниця | Вплив на нас |
| --- | --- |
| Порядок плагінів, дзеркалення стилів хоста в iframe, DOM слота, `dragRef` | немає різниці (код і результат збігаються); редактор покладається на ці речі і вони однакові |
| `notranslate` на `<body>` canvas-iframe у 0.24.x (0.24.0: «don't crash when using Chrome translate») | на 0.23.0 Chrome-переклад сторінки може зламати canvas; для адмінки це прийнятний ризик, обхід: `translate="no"` на `<html>` iframe у `CanvasFrame` (лише описано) |
| `index.css` 0.23.0 містить `@import "https://rsms.me/inter/inter.css"`; 0.24.2 вантажить Inter з `cdn.puck.run` | обидві версії ходять на зовнішній хост за шрифтом; у Meta4 з CSP це треба дозволити або перебити `--puck-font-family`. На 0.23.0 це `rsms.me`, на 0.24.2 `cdn.puck.run` |
| 0.24.2: «retain selected item when switching viewports» | у наших двох сценаріях (вкладений `Text`, верхній `Stack`) вибір зберігається і на 0.23.0. Виправлення могло стосуватися інших випадків; панель стилів читає `selectedItem`, тож за потреби варто додати тест на вибір у слоті секції |
| 0.24.1/0.24.2: виправлення `array` з вкладеними слотами однакової назви | наш код не має `array`-полів з вкладеними слотами: `isFreeFormList` дає слот, а масиви записів лишаються `array`; не зачіпає |
| 0.24.0: `resolveAllData` викликає кожен вузол один раз; `don't remount root slots when props change` (0.23.0, вже є) | не використовуємо `resolveData`; не зачіпає |
| Додаткові залежності 0.24.2 (`@puckeditor/cli`, `@vercel/detect-agent`; при запуску друкується `[Puck] AI agent detected` у Node-скриптах) | лише шум у консолі SSR-скриптів; на 0.23.0 цього повідомлення немає |

## Падіння та найменша зміна для обох версій

Падінь немає, тож змін коду не потрібно. Щоб код лишався сумісним з обома версіями, достатньо не вживати нове з 0.24.x:

- не використовувати `type: 'checkbox'` (замість нього `radio` з двома опціями, як зараз для булевих полів);
- не покладатися на додаткові пропси слота (`data-*`, `style`) крім `minEmptyHeight`, `className`, `as`, `ref`;
- не використовувати `FieldGroup`, `FieldTab`, `renderFields`, `InlineTextField`, `enableDragHandle`, `fieldTransforms` у `Render`;
- перед Task 5 додати в `CanvasFrame` `translate="no"` (необов'язково), якщо перекладачі браузера вважаються ризиком.

## Що не покрито

- Справжній `editor-client.tsx` у Next.js (токен з `postMessage`, збереження, публікація): його проп `onPublish`/`onChange`/`headerTitle` перевірено лише за типами, у harness їх нема.
- Режим без iframe (`iframe: { enabled: false }`) і поведінка дзеркальних стилів хоста без iframe: Task 3.
- Webpack 5 і Module Federation у Meta4: Task 5. Puck 0.23.0 `dist` у worktree Meta4 ідентичний перевіреному.
- `nx build lowcode`/`nx test lowcode`: не потрібні, бо версія не змінюється.
- Harness-и `t6`, `r9`, `r9b`, `r9m` не запускалися: їхні сценарії покриті закоміченими специфікаціями (`primitives-canvas`, `editor-primitives`), які і є регресійним набором.

## Як повторити

Див. `.superpowers/sdd/2026-12-10-variant-d-native-editor/task-1b-report.md`: команди встановлення 0.23.0, запуску обох harness-ів, SSR-скрипта і `tsc`.
