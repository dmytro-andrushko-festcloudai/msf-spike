# Variant D spike: native block editor in the Meta4 remote (no iframe)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find out, with working code and measurements, whether the Puck block editor can run natively inside the `storefront-cms` Meta4 remote (shared session, native dialogs, no `postMessage`, no iframe) using the same `@poc/blocks` and `@poc/block-schema` code that renders the public Next.js site, and produce a go/no-go report with a migration outline.

**Architecture:** Keep the Next.js storefront as it is (it imports the packages at build time through `transpilePackages`). Add the same packages to the Meta4 remote at build time (Webpack 5 + Module Federation, no Next.js). Replace the iframe `EditorPage` of the remote with an in-page Puck editor. Make the block styles viewport-independent: breakpoints become container queries so the editor canvas, which is no longer an iframe, reacts to the canvas width and not to the monitor width.

**Tech Stack:** TypeScript, React 19, Puck, `@base-ui/react`, CSS Modules, container queries; Meta4: Nx, Webpack 5, `@module-federation/enhanced`, MUI 7, `@meta4/ui`, `@meta4/sdk`.

**Branches:** spike repo `spike/native-editor-variant-d` (from `main` `c20542a`), Meta4 worktree `/private/tmp/claude-501/s/755351464300/scratchpad/wt-tabs` branch `spike/native-editor-variant-d` (from `storefront-poc-sites` `e468599b8`). Nothing here merges into `main` or `storefront-poc-sites` without an explicit decision.

## Findings before starting (checked 2026-12-10)

| Fact | Where | Consequence |
| --- | --- | --- |
| `storefront-cms` is already a Meta4 Module Federation remote (Webpack, `remote.descriptor.ts`, `module-federation.config.ts`, route `/storefront/*`) and `storefront-cms` is already in `RemoteName` | Meta4 `apps/storefront-cms`, `shared/contracts/src/runtime-config.ts` | The «register a remote in the shell» step of the pasted proposal is already done. The remote is a React + MUI + `@meta4/ui` app whose `EditorPage` mounts the iframe through `FrameHost`. |
| Meta4 has no `libs/`; shared code lives in `shared/*` and `tools/*` with `tsconfig.base.json` paths | Meta4 root | Where the block packages live is a decision (see Decisions). |
| `@poc/blocks` and `@poc/block-schema` import nothing from `next/*`; the only `@poc/data` import in `@poc/blocks` is a type (`Product`) | spike `poc/packages` | The Next.js isolation step of the proposal is almost free: drop the `@poc/data` dependency, keep the existing own `Link`. |
| Meta4 pins `react` 19.2.7, `react-dom` 19.2.7, `@mui/material` ^7.3.7, `@puckeditor/core` ^0.23.0 (installed 0.23.0), `stylis` 4.2.0; `@base-ui/react` is not installed. The spike pins React 19.3.1 and Puck 0.24.2 | package manifests | Puck 0.23 vs 0.24.2 is the main compatibility risk (slots, `inline`, `dragRef`, `overrides.iframe`, plugins are used). Meta4 `apps/lowcode` also imports Puck, so a bump affects it. `@base-ui/react` must be added to the remote. |
| 11 CSS Module files and the generated atoms use literal `@media (max-width: 1024px/640px)`; `styleOf` and the `customCss` emitter produce `@media` too | `poc/packages/blocks`, `block-schema/src/custom-css.ts` | Without an iframe the window width is the monitor width: the device switch in the editor would not change the layout. Container queries are required (Task 2). |
| Puck runs in an iframe today (`overrides.iframe`, `CanvasFrame`, mirrored host styles) | `themed-frame.tsx` | Without the iframe Puck renders the canvas in the same document: style isolation from MUI `CssBaseline` and the Meta4 global styles has to be done by us (Task 4). |
| The editor currently authenticates with a token passed by `postMessage` and talks to the storefront API (`/api/stores/:id/pages/:slug`, publish, theme, preview-links) | `editor-client.tsx`, `FrameHost` | In the remote the session comes from `host.session` (`@meta4/sdk`); the storefront API already allows the Meta4 origin through CORS. |

## Decisions needed before Task 1 (defaults proposed)

1. **Where do the shared packages live?** Proposal for the spike: keep them in the spike repo and consume them from the Meta4 remote through `tsconfig` paths and a Webpack alias to the spike checkout (no copy, no publish). For production: move `block-schema`, `styles` and `blocks` into Meta4 `shared/` (or a new `libs/`) and let the Next.js app consume them. Decide the production placement after the spike.
2. **Puck version (decided 2026-12-10).** Do NOT bump Meta4's `@puckeditor/core` (0.23.0) by default: Meta4 has one root `package.json`, so a bump changes the version for `apps/lowcode` too (it imports Puck in `static-render.tsx` and the runtime). The spike first proves whether our editor runs on 0.23.0 (Task 1b). Only if it cannot, the bump happens in a throwaway branch of the Meta4 worktree with `nx build lowcode` and `nx test lowcode` run immediately; a `lowcode` failure on 0.24.2 is a critical factor in the go/no-go (production would then need a lowcode migration or the spike code would have to be lowered to 0.23.0).
3. **Old MUI blocks.** The storefront `msf_pv` blocks (MUI 6) are out of scope for the spike.
4. **Container-query breakpoints.** Proposal: container name `msf`, tablet `max-width: 1024px`, mobile `max-width: 640px` (same numbers as now).

## Go / no-go criteria

The variant is a GO only if every item holds in a real browser:

- Canvas and the Next.js site agree within 1 px for the section and layout probes from the earlier tasks at the 1280, 768 and 390 px device widths, with the editor running natively in the Meta4 shell (not in a Vite stand-in).
- Meta4 global styles (`CssBaseline`, MUI typography, `@meta4/ui` resets) do not change the computed style of any block on the canvas: a list of block elements and properties compared against the same blocks on the public site, 0 differences.
- No duplicate React or MUI, no hydration or runtime errors in the console, the shell's own dialogs and focus traps still work while the editor is open.
- Meta4 keeps working with the Puck version the spike needs: `nx build lowcode` and `nx test lowcode` (and `nx build storefront-cms`, `nx test storefront-cms`) pass on the final dependency set. If the spike needs a Puck bump that breaks `lowcode`, the result is NO-GO until a migration plan for `lowcode` exists.
- Save, Publish, theme load, draft load and preview links work with the `host.session` token (no `postMessage`).
- The remote's size and load time grow by an amount the team accepts (measure and report; no fixed threshold, the report gives a recommendation).
- The public site renders as before: the existing 1736 unit tests stay green and the site-vs-canvas measurements stay within 1 px.

---

### Task 1: Make the block packages host-agnostic and consumable by the Meta4 remote

**Files (spike repo):**
- Modify: `poc/packages/blocks/package.json` (drop `@poc/data`; keep `react` and `react-dom` as `peerDependencies`; add `sideEffects: ["*.css"]` if needed), `poc/packages/blocks/src/{config.tsx,product-grid/product-grid.tsx}` (a local `ProductCardData` type instead of `@poc/data` `Product`), `poc/packages/block-schema/package.json`, `poc/packages/*/tsconfig.json`
- Create: `poc/packages/blocks/src/platform.tsx` (`PlatformPrimitivesContext` with `Link` and `Image` defaults to `<a>` and `<img>`; the storefront provides nothing special today because there is no `next/*` use: keep the context only if a block needs it; otherwise record that it is not needed), `poc/packages/blocks/eslint` rule or a vitest guard test that fails if `next/` or `@meta4/ui` is imported from the packages
- Test: new guard test `poc/packages/blocks/src/no-host-imports.test.ts`

**Interfaces:**
- Produces: `@poc/blocks` and `@poc/block-schema` that import only `react`, `react-dom`, `zod`, `stylis`, `@base-ui/react`, `@puckeditor/core` and each other.

- [ ] **Step 1: tests first.** The guard test scans both packages for `next/`, `@poc/data`, `@meta4/`, `@mui/` imports and fails on any; run it, see it fail on the `@poc/data` type import.
- [ ] **Step 2:** remove the dependency by introducing `ProductCardData` in `@poc/blocks` (same fields as the `Product` type used by `ProductGrid`), keep `@poc/data` `Product` assignable to it (a type test).
- [ ] **Step 3:** `npm test`, `npm run typecheck`, `check:english`, link check green. Commit `Make the block packages independent of the data package`.

### Task 1b: Puck 0.23.0 compatibility of the editor code

**Files (spike repo, throwaway):** a scratch install of `@puckeditor/core@0.23.0` in `/private/tmp/claude-501/s/755351464300/scratchpad/puck023/` (never change `poc/package.json` or `package-lock.json` in this task), the existing Vite canvas harnesses from the earlier tasks (scratchpad `prim-canvas`, `t6/canvas`, `r9`, `t9b`), `docs/superpowers/specs/2026-12-10-variant-d-spike-findings.md` (new, findings).

- [ ] **Step 1: API matrix.** Read the `@puckeditor/core` CHANGELOG and type declarations of 0.23.0 and 0.24.2 and tabulate every API the editor code uses: `slot` fields (`allow`, `minEmptyHeight`), `inline: true` and `puck.dragRef`, `overrides` (`iframe`, `headerActions`, `drawerItem`), `plugins` (`blocksPlugin`, `outlinePlugin`, name ordering), config `categories` with `visible: false`, `viewports`, `resolveData` and its `trigger`, `useGetPuck`, `usePuck`, `fieldTransforms`, `iframe: { enabled }`, `Drawer`/`Drawer.Item`, `Render` from `@puckeditor/core/rsc`. Mark each as «same», «changed» or «missing in 0.23.0».
- [ ] **Step 2: run it.** Point the Vite canvas harnesses at the 0.23.0 install (alias in the throwaway Vite config) and run the existing canvas specs (`primitives-canvas`, `editor-primitives`, sections tab, device switch, style panel). Record each failure with the cause.
- [ ] **Step 3: decide.** Either «our editor runs on 0.23.0 as is» (no bump), «needs these N small changes» (list them; the spike code is adapted to work on BOTH versions where possible), or «needs 0.24.2» (then Task 5 step 1 follows the throwaway-branch rule from Decision 2). Commit the findings document only: `Record the Puck 0.23 compatibility findings`.

### Task 2: Container queries instead of media queries

**Files:** `poc/packages/blocks/src/style/{style-of.ts,node-styles.tsx,layout.module.css}`, `poc/packages/block-schema/src/custom-css.ts`, the 11 CSS Module files listed by `grep -rn "@media" poc/packages/blocks/src --include=*.css`, `poc/packages/blocks/src/tokens.css`, `poc/apps/storefront/src/lib/{theme.ts,render-page.tsx,themed-frame.tsx}`, tests and the e2e measurement specs.

**Interfaces:**
- Produces: one source of truth `BREAKPOINTS` (tablet 1024, mobile 640, container name `msf`); atoms and static classes use `@container msf (max-width: …)`; the `customCss` emitter turns `@tablet {}` and `@mobile {}` into `@container msf (max-width: …)`; the page root (`main.theme-root`, and the canvas wrapper in the remote) has `container-type: inline-size; container-name: msf`.

- [ ] **Step 1: tests first.** `styleOf` unit tests assert `@container msf (max-width: 1024px)` for tablet and `(max-width: 640px)` for mobile atoms; the custom-css tests assert the same for `@tablet`/`@mobile`; a guard test fails on any `@media` left in `packages/blocks` (module CSS included) except print or reduced-motion if ever needed; the safe-character-set tests still pass.
- [ ] **Step 2:** a browser check (Chromium via Playwright, throwaway page on a free port, never 3100): the cascade layers (desktop ×2, tablet ×3, mobile ×4, custom ×5 specificity) still behave identically; hidden at tablet and visible again at mobile; the parent direction flip; sizes in rows and columns. Container queries match on the nearest ancestor container: verify nested containers do not appear (only one `msf` container per page) and that block `position: absolute/relative` inside works (layout containment makes the container a containing block for fixed descendants: the sanitizer already forbids `position: fixed`).
- [ ] **Step 3:** the public Next.js site wraps the page in the container (`main.theme-root` or `body`: choose by measuring; full-width pages must give the same breakpoints as the old media queries at 1280/768/390 viewport widths, which equal container widths when the container is full width). Re-run the site vs canvas measurement scripts of the previous tasks; update the Vite canvas harness to drive the canvas width through a wrapper instead of an iframe viewport.
- [ ] **Step 4:** green unit tests; commit `Use container queries for block breakpoints`.

### Task 3: A native canvas inside the page (no iframe)

**Files (spike repo, prototype in Vite first):** a new `poc/packages/editor` package (or `poc/packages/blocks/src/editor/` split) exposing `PuckEditorShell`: wraps `<Puck>` without `overrides.iframe`, with `iframe: { enabled: false }`, the canvas wrapper (`container-type`, `container-name`, width from the viewport switch), the scope class and `tokens.css` variables, the sections plugin and the style panel already built. Stand-in harness: a Vite page that mimics a host with MUI 7 `CssBaseline` loaded.

**Interfaces:**
- Consumes: Task 1 and 2 results.
- Produces: `PuckEditorShell({ config, data, theme, onChange, headerActions, viewports })` that works in a plain React 19 page.

- [ ] **Step 1: verify against Puck.** Read `@puckeditor/core` for the non-iframe mode (`iframe: { enabled: false }`), what it does with the mirrored host styles, drag-and-drop, `dragRef`, overlay portals and the viewports switch without an iframe; record in the findings document.
- [ ] **Step 2: tests first (Playwright in the Vite harness):** direct children of a Stack, `wFill`, selection, drag from the drawer and between stacks, the device switch changes the canvas width and the container queries respond (a padding set at mobile appears only at 390), atoms beat module CSS, edited `customCss` applies and old rules disappear, the stray `<style>` is hidden.
- [ ] **Step 3: implement** the shell, port `CANVAS_CSS` rules that were iframe-specific (root dropzone flex, hug width neutralisation, footer rule) and decide what remains needed without an iframe; commit `Add a native Puck editor shell`.

### Task 4: Isolate the canvas from the host application's styles

**Files:** the shell from Task 3, a `canvas-reset.css`, the Vite harness page with MUI 7 `CssBaseline` and a typical `@meta4/ui` theme.

- [ ] **Step 1: tests first.** A Playwright test renders the same page (all sections, primitives, legacy blocks) on the public-site render and on the canvas inside a host with `CssBaseline`, and compares computed style (font family/size/weight, line-height, margin, padding, colour, background, border, box-sizing, display) for every block element: 0 differences.
- [ ] **Step 2: implement** the scope wrapper `.msf-canvas` with `all: revert-layer` or an explicit reset and the theme variables; document which host rules leak (`body` font, `h1..h6`, `p`, `ul`, `a`, `button`, `input`) and how each is neutralised; keep the editor chrome (Puck panels) outside the reset.
- [ ] **Step 3:** commit `Isolate the editor canvas from host styles`.

### Task 5: Mount the editor in the Meta4 remote

**Files (Meta4 worktree, branch `spike/native-editor-variant-d`):** `apps/storefront-cms/package.json` or root `package.json` (`@base-ui/react`, align `@puckeditor/core`), `tsconfig.base.json` `paths` for `@poc/*` (spike alias to the spike checkout), `apps/storefront-cms/webpack.config.ts` (alias, CSS Modules, `@layer` support), `apps/storefront-cms/module-federation.config.ts` (shared singletons: `react`, `react-dom`, `@base-ui/react`), `apps/storefront-cms/src/app/pages/editor.tsx` (the native editor next to the iframe one behind a query flag `?native=1`), `apps/storefront-cms/src/app/components/native-editor.tsx`, new tests.

**Interfaces:**
- Consumes: `PuckEditorShell` and the block packages.
- Produces: route `/storefront/stores/:storeId/edit/:slug?native=1` that opens the native editor with data loaded from the storefront API using the host session token (no `postMessage`), Save/Publish/theme/previews through the same storefront endpoints, header actions as `@meta4/ui` buttons, errors in `@meta4/ui` snackbars/dialogs, breadcrumbs as on the existing editor page.

- [ ] **Step 1:** use the Puck version Task 1b decided (default: the installed 0.23.0, no bump); if a bump is unavoidable do it ONLY in a throwaway commit/branch and immediately run `nx build lowcode`, `nx test lowcode`, `nx build storefront-cms` and `nx test storefront-cms` and record the result as a go/no-go factor; add `@base-ui/react`, configure the alias; get a minimal page to render a `Stack` + `Text` inside the remote (`nx serve storefront-cms`, the shell on its dev port); record webpack warnings and fixes (CSS Modules for `.module.css` from outside the app root, `@layer`, `?inline`, TypeScript path resolution, `babel` transform of the packages).
- [ ] **Step 2:** the session: how `host.session` exposes the token (read `shared/sdk` and the existing `FrameHost` flow), the storefront API calls (load draft, save, publish, theme, products, preview links) behind one small client; CORS with the shell origin; error handling with `failText`-style messages.
- [ ] **Step 3:** the editor page: loading and error states, header actions, the device switch as a Puck override or a header control, the sections tab, the style panel, save feedback; keep the iframe editor reachable.
- [ ] **Step 4: real-shell verification** (needs the user's environment: the shell on its dev port with certificates, the storefront on 3100): the controller prepares a checklist; if the dev environment cannot be started by an agent, a Vite stand-in is used for automated checks and the checklist is run by the user.
- [ ] **Step 5:** commits in the Meta4 worktree: `Add the native editor to the storefront remote behind a flag`.

### Task 6: Evaluation and recommendation

- [ ] **Step 1:** run the go/no-go checks above, record every result with numbers (measurements, bundle sizes before/after with `webpack-bundle-analyzer` or the build stats, first-load time of the editor route, console errors).
- [ ] **Step 2:** write `docs/decisions/0010-native-editor-vs-iframe.md` (Ukrainian like the other ADRs) with the options (iframe vs native), the measured facts, the recommendation and the migration outline: where the packages live in production, how versions are pinned between the Next.js app and the remote, what happens to `FrameHost` and the `postMessage` bridge, what happens to the lowcode pages that link to the editor, the MUI-6 `msf_pv` blocks, rollout order.
- [ ] **Step 3:** update `docs/architecture.md` (editor section) only with facts, not with the recommendation; link check; commit `Record the native editor decision`.

---

## Order and cost

Task 1 is small and unblocks everything; Task 1b (Puck 0.23.0 compatibility) comes right after and decides whether Meta4 dependencies change at all. Task 2 touches the whole styling layer and is the most important technical risk: do it before any Meta4 work and stop (report) if site-vs-canvas parity cannot be kept. Tasks 3 and 4 run in a Vite stand-in (fast feedback). Task 5 is the real integration and the largest unknown (Puck version, Webpack and CSS Modules, session). Task 6 is the report. Review each task with a reviewer subagent as before; the real-shell checks in Task 5 need the user.
