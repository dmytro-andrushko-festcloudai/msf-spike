# Варіант D: знахідки спайка (Puck 0.23.0 проти 0.24.2)

> Note (2026-12-10, later): the iframe editor this document compares against (`editor-client.tsx`, `themed-frame.tsx`, the storefront canvas e2e specs) has been removed from the code; see ADR 0010.

> Note (2026-12-10): the spike now pins `@puckeditor/core` to exactly 0.23.0, the same as Meta4. The 0.24.2 comparison below is kept as it was recorded; the canvas wrappers carry `translate="no"`, and the e2e harness runs on the workspace install (`PUCK=024` provisions 0.24.2 for comparison).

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

## Task 3: Puck without an iframe (`iframe: { enabled: false }`)

Verified against the installed source of 0.23.0 (`dist/chunk-55V3NZVF.mjs`) and 0.24.2 (`dist/chunk-EZWWOJVC.mjs`); the code paths are the same in both. Then exercised by `PuckEditorShell` (`poc/packages/editor`) in a plain React 19 Vite page with MUI 7.3.7 `CssBaseline` loaded: 18 Playwright tests, 18 passed on 0.23.0 and 18 passed on 0.24.2.

### What Puck does without an iframe

| Area | Behaviour |
| --- | --- |
| Preview DOM | `Preview` renders `div#puck-preview[data-puck-preview] > div#preview-frame[data-puck-entry]` with the page content inside. There is no `AutoFrame`. |
| `overrides.iframe` | Ignored: `Frame` is only used in the iframe branch. The canvas wrapper has to come from `overrides.preview`, which wraps the whole `Preview` inside `#puck-canvas-root`. |
| Host styles | `syncHostStyles`, the style mirroring (`data-puck-style-*`) and `waitForStyles` are iframe-only. Status becomes `READY` immediately. The host's stylesheets and inherited text styles apply to the canvas directly, and `puck.css` is global. |
| Canvas size | `#puck-canvas-root` gets `width: 100%` and `overflow: auto`; `viewports.current.width`, `transform: scale(zoom)` and the width transition apply only with an iframe. The viewport controls bar is not rendered (`controlsVisible && iframe.enabled`). |
| Viewports state | `ui.viewports.current` is still stored and `setUi` still works (so our `DeviceSwitch` and `useDevice` keep working), but the "snap to the closest viewport on mount" effect runs only with an iframe: the initial viewport must come from the `ui` prop. |
| Overlays | The overlay portal target is `closest('[data-puck-preview]')` instead of the iframe body. Positions are the element rect minus the portal container rect plus scroll, so overlays follow a scrolling canvas and a resized wrapper (tested across a device switch). |
| Drag and drop | Same `@dnd-kit` setup in the host document; `dragRef`, drawer items (`data-testid="drawer-item:<Type>"`) and slot drop zones behave as in the iframe. Drag from the drawer into an empty Stack and between two Stacks both work with the same pointer path as the iframe tests. |
| Hotkeys and events | `monitorHotkeys(frameDoc)` and `useBubbleIframeEvents` are iframe-only and need nothing in the document case. |
| Selection | A click on the canvas selects; a click outside any `[data-puck-component]` or dropzone deselects (same handler on `#puck-preview`). |

Verdict: not broken. Drag and drop, selection, overlays and the viewport switch all work; no patching of Puck was needed.

### What had to be rebuilt in our code

- The viewport width: `overrides.preview` renders the page wrapper (`themedPage` class and style, so the `msf` inline-size container) with `width` taken from `ui.viewports.current.width`. A viewport wider than the canvas scrolls horizontally instead of shrinking, so the container (and the container queries) see the real device width.
- `CANVAS_CSS` rules of the iframe version, in `poc/packages/editor/src/canvas.css`. Each rule was removed on its own to check it is still needed:

| Rule | Still needed | Evidence when removed |
| --- | --- | --- |
| hide `.msf-canvas style` | yes | the stray `<style>` test fails |
| neutralise `._DropZone { width: 100%; height: 100% }` on Stacks (hug width) | yes | the three geometry tests fail |
| root dropzone as a flex column | yes | the three geometry tests and the footer test fail |
| `[data-puck-preview]` and `[data-puck-entry]` as flex columns | new (the iframe had no such wrappers) | the footer test fails |
| `margin-top: auto` on the footer's wrapper | yes | the footer test fails |
| `all: initial` on the wrapper | new, only without an iframe | font, line-height and letter-spacing of Text and Button differ from the site (CssBaseline's `body` letter-spacing leaks through inheritance) |

- Also new: `puck.css` is imported by the shell, so it loads before `canvas.css` and the hug-width rule wins by order.

### Caveats

- Host CSS that targets elements rather than inheriting (a `* { box-sizing }`, `a { color }`, `p { margin }` in the host) is not stopped by `all: initial` on the wrapper; it applies to the blocks in the canvas. MUI 7 `CssBaseline` only set inherited properties and `box-sizing: inherit`, which the layout tests tolerate. Task 4 closes this for type-selector rules (next section); Meta4's own global rules are still a Task 5 check.
- Because the canvas shares the document, the editor's `<style>` for `customCss` and the block CSS become part of the host page while the editor is open.
- Puck's own chrome and the canvas now share one stacking and scrolling context: `position: fixed` content inside blocks is positioned against the viewport, not the canvas.

### How to rerun

`cd poc/packages/editor/e2e/harness && ./run.sh` (0.23.0, port 3114) and `PUCK=024 ./run.sh` (0.24.2). The harness (Vite page, MUI host, Playwright config) is committed in that folder; see its README.md. `provision.sh` installs Puck 0.23.0 into a gitignored folder.

## Task 4: isolating the canvas from host styles

The canvas shares the document with the host application, so host rules that target elements reach the blocks. Measured in the harness with MUI 7.3.7 `CssBaseline` plus a Meta4-style host (`ThemeProvider` typography, emotion `GlobalStyles`): 135 block elements (all six sections, every Text/Button variant and size, Input types, Image, every Stack `as`, all seven legacy blocks) are compared with the public-site render (no host) on 40 computed properties (font, line-height, letter-spacing, margin, padding, colour, background, border, radius, box-sizing, display, text-align/transform/decoration, list-style, opacity).

| State | Differences |
| --- | --- |
| Task 3 (`all: initial` on the wrapper only) | 665 |
| Reset inside `@layer` | 665 (the layer has no effect) |
| `canvas-reset.css` | 0 |

### Host rules that leaked and how each is neutralised

| Host rule | Effect on the canvas | Neutralised by |
| --- | --- | --- |
| `body` font, line-height, letter-spacing, colour (CssBaseline, theme `body1`) | inherited into every block | `all: initial` on `.msf-canvas` (Task 3); the page's own inline style and `themedPage` then set what the site has |
| `*, *::before, *::after { letter-spacing; word-spacing }` | applies to every element directly, not inherited | the scoped reset below |
| `h1..h6` (family, size, weight, margin, case), `p` (margin, align, line-height), `small` | typography and margins on Text | scoped reset |
| `a` (colour, underline, weight); `a:hover` is not neutralised (see Limits) | Button links, Header, Footer, Banner CTA | scoped reset |
| `ul, ol, li` | padding, list style | scoped reset |
| `button` (background, border, radius, padding, case), `input, textarea` (border, padding, width, background), `label` | Button submit, Input | scoped reset |
| `section, header, footer, form, div, span` (padding, margin, line-height), `img` | Stack, legacy blocks, Image | scoped reset |

The scoped reset (`poc/packages/editor/src/canvas-reset.css`):

```css
@scope (.msf-canvas) {
  :is(a, abbr, ..., ul, var, video):is(...):is(...):is(...) { all: revert-layer; }
}
```

- It is unlayered, and wins against host type selectors by specificity: the tag list repeated four times is (0,0,4), above `ul ul li a`. `@scope` adds no specificity but wins a tie against a rule outside the scope, so plain `h1 { }` (0,0,1) loses even without the repetition.
- Block rules: unlayered ones (CSS modules such as `.button`) beat the reset by specificity, so they must not use `:where()` (`poc/packages/blocks/src/unlayered-css.test.ts` guards this). Layered ones (`@layer msf-layout`) lose to the reset, but `all: revert-layer` returns the element to that layer, so they still apply.
- `revert-layer`, not `revert`: the blocks' layout classes (`display`, flex, alignment) are in `@layer msf-layout`; `all: revert` made 164 differences by wiping them (Stacks became block, Buttons inline-flex). `revert-layer` rolls back to that layer, then to the UA styles, which is what the site has.
- Puck's chrome is outside the reset: the scope is `.msf-canvas`, and Puck's panels, header and drawer are siblings of it. Puck's overlay elements sit inside it, but their rules are single-class selectors and win over the reset; all 23 e2e tests (selection, overlays, drag) pass on 0.23.0 and 0.24.2.

### Other changes the comparison forced

- `button.module.css` reset the UA border with `:where(.button) { border: 0 }` (zero specificity). The scoped reset beats a zero-specificity rule, so a button got the UA outset border. It is now a plain `.button { border: 0 }`; the `.bordered.bordered` atom (two classes) still wins.
- Puck wraps each legacy block in a `div` the site does not have, so a block with `margin: auto` filled the wrapper instead of hugging its content (`margin-inline` differed by 100 to 250px on RichText, Faq and ContactForm). The wrapper is now a flex column in `canvas.css`, as the page is on the site.
- `canvas-tokens.css` declares the derived tokens (`--color-primary-hover` and the rest) on `.msf-canvas, .theme-root`, like `tokens.css`. `canvas-tokens.test.ts` compares the selector groups, and an e2e test opens the editor without `tokens.css` at `:root` and with a non-default primary colour: 0 differences from the site.
- `cursor` is not compared: Puck sets `cursor: grab` on draggable nodes in the editor by design.

### Cascade layer ordering risk (measured)

Unlayered host CSS beats layered CSS regardless of specificity and order. The same reset wrapped in `@layer msf-reset { ... }` leaves all 665 differences: emotion's global styles are unlayered, so they win. The reset therefore has to stay unlayered, and what it can beat is bounded by specificity. The same applies the other way round: a host that puts its own styles in layers (MUI `enableCssLayer`, Tailwind `@layer base`) loses to the unlayered reset, but `revert-layer` then rolls back to the highest layer below, which is the host's layer, not the UA. That case is not covered by the tests.

### Limits (measured, tests mark them as known)

| Host rule | Differences | Why |
| --- | --- | --- |
| `.app-shell p { color }` (class in the selector, host wrapped in `.app-shell`) | 113 | (0,1,1) beats the reset (0,0,4) |
| `button:disabled { background }`, `a:hover { color }` (pseudo-class) | leaks (the disabled button and the hovered link differ from the site) | (0,1,1) beats the reset (0,0,4) |
| `p, h1 { color: ... !important }` | 110 | an important host declaration beats any normal one |

The limit is therefore any host selector with a specificity of (0,1,0) or more: a class, an attribute (`input[type=text]`, `[class*=Mui]`), an id or a pseudo-class (`a:hover`, `input:focus`, `button:disabled`), plus `!important`. Plain `a`, `h1`, `button`, `input` (the rows in the table above) are neutralised only in their resting state; their `:hover`, `:focus` and `:disabled` variants are not. A complete fix for these needs a Shadow DOM canvas or an iframe, which Task 3 removed on purpose. Check Meta4's global CSS for class- or id-scoped element rules and `!important` before Task 5.

### How to rerun

`cd poc/packages/editor/e2e/harness && ./run.sh canvas-isolation` (add `PUCK=024` for 0.24.2). The harness page (`main.tsx`, `host.tsx`) builds the `'all'` tree itself and adds the host; `ISOLATION_DUMP=1` prints every difference. The committed spec is `poc/packages/editor/e2e/canvas-isolation.spec.ts`.

## Canvas zoom (native shell)

Checked in the installed Puck 0.23.0 (`dist/chunk-55V3NZVF.mjs`, `dist/chunk-K2LNXU54.mjs`) and then in `PuckEditorShell` with Playwright (`e2e/canvas-zoom.spec.ts`, 14 tests; the whole editor suite is 40 tests).

### What Puck offers without an iframe

| Piece | Without an iframe |
| --- | --- |
| `ViewportControls` (zoom -/+, "56% (Auto)") | Not rendered: `controlsVisible && iframe.enabled`. Cannot be reused. |
| `ui.viewports.current.zoom` | Stored by `onViewportChange` only; nothing reads it. It does not scale anything. |
| `transform: scale(zoom)` on `#puck-canvas-root` | Applied only with an iframe. |
| Auto zoom computation (`getZoomConfig`, `useResetAutoZoom`) | Still runs on mount, resize, sidebar and viewport changes and writes `zoomConfig`, but there is no public way to read or set it. It has two side effects: `#puck-canvas-root` gets `height = frameHeight / zoom` (taller than the panel, so its bottom and scrollbar were cut off before this change), and the selected block's action bar is counter-scaled by `1 / zoom` (about 36% too large at Desktop in a 944px panel). |
| Overlays (selection, hover) | Positioned from `getBoundingClientRect()` minus the portal container's rect, inside `[data-puck-preview]`. They are correct for a scaled element as long as the overlay container itself is not scaled. |
| dnd-kit drag and drop | Uses `getBoundingClientRect()` too and works on a scaled canvas (drawer to an empty Stack and between Stacks, tested at 50% and at the auto scale). |

### What the shell does

- `.msf-canvas` keeps its layout width (the device width) and is the `msf` container, so container queries are unchanged. Only `[data-puck-entry]` inside it gets `transform: scale(var(--msf-zoom)); transform-origin: top left` (not the non-standard CSS `zoom`, and not the container itself: the overlay portal lives in `[data-puck-preview]`, and a scaled portal would apply the scale to the overlay positions a second time).
- An outer box (`data-testid="canvas-zoom"`, `data-scale`) is sized to `deviceWidth * scale` by `layoutHeight * scale`, centred, with `overflow: clip` so the unscaled layout box does not create a horizontal scrollbar.
- Auto scale = `min(1, panelClientWidth / deviceWidth)` (rounded down), recomputed by a `ResizeObserver` on the panel (`#puck-canvas-root`) and on the page. A device switch resets to Auto (as Puck does). A manual scale survives a panel resize.
- The zoom control (-, percentage, +, Auto) is a small shell component added to the header actions next to the host's own. Steps: 25, 33, 50, 67, 75, 80, 90, 100, 125, 150, 200%.
- CSS overrides in `canvas.css`: `#puck-canvas-root { height: auto !important; scrollbar-gutter: stable }` (the stable gutter keeps the fit from oscillating when a vertical scrollbar appears) and the action bar's transform and offsets are reset to Puck's zoom-1 values (`top: 52px` and `-44px`, from `space * 6.5` in the Puck source).

### Behaviour that differs at zoom

- `position: fixed` content inside blocks is positioned against the scaled entry, not the viewport (a transformed ancestor), as already noted for the canvas.
- The action bar of a block at the very top of the page is clipped by the panel's top edge (as before; Puck only shifts it when the block is above the window).
- The action bar offsets depend on two constants copied from Puck 0.23.0; a Puck upgrade needs the CSS rechecked (the selection test at 50% compares overlay and element boxes within 2px, but does not look at the bar).
- `100vh` in the page's `min-height` is the real window height, so at 50% a short page is half as tall as the visible area.
- Manual zoom above 100% (up to 200%) is allowed and scrolls horizontally.
