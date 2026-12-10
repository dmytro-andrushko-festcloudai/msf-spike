# ADR 0010: native Puck editor in the Meta4 remote or the iframe editor

Status: **Proposed — pending real-shell verification**, 2026-12-10. Draft. Extends [ADR 0001](0001-site-editor.md) (Puck in the Next.js front, embedded in Meta4 through an iframe). The decision moves to Accepted only after the checks in "What must be verified" are done in the real Meta4 shell.

Update, 2026-12-10: on the spike branches the iframe editor is removed from the code (the `/_editor` route, `themed-frame`, the `storefront:ready`/`storefront:auth` bridge, the `?user=` dev-token path, the remote's `?classic=1` page). The native editor is the only editor, and the low-code `edit` and `preview` pages embed it and a native page preview as remote blocks of `storefront-cms`. Both were opened in the real shell by the user; the blocking checks below are still open.

## Context

The editor is Puck running in the Next.js storefront (`/_editor`, an iframe inside Meta4). The Meta4 page talks to it through `FrameHost` and `postMessage` (`storefront:ready`, `storefront:auth`), and Puck itself renders the canvas in a second iframe. Consequences the team wants to remove: a token handed over by `postMessage`, no shared session, native Meta4 dialogs and toasts unavailable inside the frame, and two nested frames.

Variant D asks whether the same editor can run natively in the `storefront-cms` Meta4 remote (React 19 + MUI 7 + `@meta4/ui`, Webpack 5 and Module Federation), using the same `@msf/blocks` and `@msf/block-schema` code that renders the public site. The spike ran on branch `spike/native-editor-variant-d` in this repo and in a Meta4 worktree of the same name. Nothing was merged. Meta4 is on `@puckeditor/core` 0.23.0; the spike started on 0.24.2.

## Options

1. **Iframe editor (the starting point, removed from the code on 2026-12-10).** Next.js `/_editor` inside a Meta4 `Iframe` or `FrameHost`. Style isolation comes from the iframe. Costs: `postMessage` auth, no shared dialogs or session, `frame-ancestors` and CORS plumbing, the editor ships with the Next.js app.
2. **Native editor in the remote.** `PuckEditorShell` (`@msf/editor`) runs `<Puck iframe={{ enabled: false }}>` inside the remote page. The canvas shares the document with Meta4, so isolation is done by us (`@scope` reset, container queries instead of media queries). The session and the shell's toasts are native.
3. **Hybrid: native Puck chrome in the remote, Puck's own iframe canvas.** Removes `FrameHost`, `postMessage` and the Next.js editor route while keeping the iframe as the style-isolation boundary, so the two CSS limits below disappear. Not built in the remote. Puck's iframe mode with the same packages on 0.23.0 passed the 35 canvas tests in the Vite harness (Task 1b), but the remote was never run in that mode. It is the fallback if the real shell breaks the isolation criterion.

## Go/no-go criteria and results

Criteria are from the plan. "Stand-in" means the production build of the remote served with its own mock host (same `App`, `ThemeProvider` with `CssBaseline` and `styles.scss` as the shell) plus a copy of the storefront on a free port. The real shell was not started (no certificates in the worktree).

| # | Criterion | Result |
| --- | --- | --- |
| 1 | Canvas and site agree within 1 px at 1280, 768 and 390 in the native Meta4 shell | Partly. In the Vite harness with MUI 7 (native shell, 18 tests on 0.23.0) the top-level geometry is within 1 px of the site at 1280/768/390. In the stand-in remote, 33 canvas elements against the real `_preview` page of the same draft show 1 difference (footer `margin-top` 0 against 192 px, by design: the auto margin sits on Puck's wrapper). **Real shell: unverified.** |
| 2 | Meta4 global styles change no computed style of a block: 0 differences | Harness (MUI 7.3.7 `CssBaseline`, typography theme, emotion `GlobalStyles`): 135 block elements x 40 properties, **665 differences without the reset, 665 with the reset inside `@layer`, 0 with the unlayered `canvas-reset.css`**. Stand-in with Meta4's real `styles.scss`, `CssBaseline` and the `@meta4/ui` theme: 1 difference (the footer margin above). Hits against Meta4 global CSS for the two known limits (a class, id or attribute in the selector; `!important`): **0** (37 matching rules, all Puck's, the blocks' or the shell's own). The shell's own layout stylesheets: unverified. |
| 3 | No duplicate React or MUI, no console errors, shell dialogs and focus traps still work | Stand-in: one `react-dom` copy in the build (19.2.7), `@puckeditor/core` 0.23.0 and `react` 19.2.7 listed as shared in `mf-manifest.json`, 0 console errors or warnings, 0 page errors. **Unverified in the real shell:** shared scope at runtime, shell toasts, dialogs and focus traps (the mock host does not render them). |
| 4 | Meta4 works with the Puck version the spike needs | The editor runs on 0.23.0 unchanged: 35 of 35 canvas tests on 0.23.0 and on 0.24.2, 39 of 39 server-rendered trees byte-identical between versions, `tsc` clean against 0.23.0 types. No bump, so the `lowcode` criterion did not trigger and `nx build lowcode` / `nx test lowcode` were **not run**. `nx build storefront-cms` passes (0 webpack warnings from the spike); `nx test storefront-cms` passes 144 tests with `MSF_SPIKE_DIR` set (143 before the fix round; 136 passed and 8 skipped without it); lint 0 errors. Root `package.json` gained `@base-ui/react` 1.9.0 and `zod` ~4.6.0, `package-lock.json` was **not** regenerated, and `lowcode` was not rebuilt after that. |
| 5 | Save, Publish, theme, draft and preview links with `host.session`, no `postMessage` | In the stand-in: draft load, `PUT /api/stores/store-a/pages/home` 200, publish `POST` 200, theme and products requests succeed, nothing posted to `window.parent`. Note: `host.session` only exposes `principalId`; the token comes from the remote's existing storefront client (dev-token source, 401 refresh-retry), the same as the iframe editor, so a Meta4-issued token is not exercised. Preview links are not used by the native page. **Real shell and real CORS origin: unverified.** |
| 6 | Size and load time grow by an amount the team accepts | Production build, all JS and CSS: 14,445,274 to 15,453,066 bytes, **+1,007,792 bytes (+1.0 MB)**; 17 new lazy chunks, 1.32 MB raw, **382 KB gzip** (Puck core about 610 KB, `puck.css` 90 KB, blocks and shell 58 KB JS + 19 KB CSS). `main.js`, `remoteEntry.js` and the expose module grow by 1.1, 1.1 and 3.8 KB, and the classic pages load none of the new chunks. First-load time of the editor route was **not measured**, nor per-chunk attribution (the stats run ran out of memory). Acceptance is the team's call. |
| 7 | Public site unchanged | Spike unit tests: 76 files, **1759 tests** pass (plan baseline 1736); typecheck clean; `next build` of the storefront passes after the Puck pin. Site against canvas within 1 px at 1280/768/500/390 (container queries: 32 canvas tests, parity kept without hacks). SSR output identical across Puck versions. The project's own Playwright e2e was not run (its config uses port 3100). |

Supporting results: harness e2e 26 of 26 on Puck 0.23.0 and 26 of 26 on 0.24.2; Chromium probe of container queries at 1280/768/390 (direction row/column/column, hide and show, `customCss` padding 3/7/9 px, exactly one `msf` container per page).

Overall: no criterion failed; criteria 1 (shell part), 2 (shell layout part) and 3 (runtime part) are unverified, and criterion 5 is met only with the existing dev-token source.

## Known limits and risks

- **CSS leak limits (measured).** The reset cannot beat a host selector with specificity of (0,1,0) or more (class, id, attribute, or a pseudo-class such as `a:hover`, `input:focus`, `button:disabled`) or any `!important` host declaration: `.app-shell p { color }` gives 113 differences, `p, h1 { color: ... !important }` gives 110, and `:hover`/`:disabled` variants leak. The reset has to stay unlayered (wrapped in `@layer` it leaves all 665 differences, because emotion's global styles are unlayered). A host that layers its own CSS (MUI `enableCssLayer`, Tailwind `@layer base`) is not covered by any test. Closing these needs a Shadow DOM canvas or an iframe, which is option 3.
- **Lowcode root zone rule (seen in the shell, 2026-12-10).** `apps/lowcode` styles `[class*="DropZone--isRootZone"]` globally with `align-items: flex-start`, which reaches the nested canvas and shrank the top-level blocks to their content. `canvas.css` now states `align-items: stretch`, covered by a harness test. It is a real case of the class-selector limit above.
- **Remote blocks have no permission.** `page-editor` and `page-preview` are offered to every low-code author and render for every session; production needs a `permission` on each.
- **Shared document.** The editor's `<style>` for `customCss` and the block CSS become part of the host page while it is open; `position: fixed` inside a block is positioned against the viewport, not the canvas; Puck's `puck.css` is global.
- **Block tokens.** `tokens.css` on `:root` leaked into Camunda's `_tjs-container.scss` (`var(--color-text, ...)`), so the shell declares them on `.msf-canvas, .theme-root` (`canvas-tokens.css`, pinned to `tokens.css` by a test). `--color-text` is also read by the lowcode `edit.json`.
- **Font and CSP.** Puck 0.23.0's `index.css` does `@import "https://rsms.me/inter/inter.css"` (0.24.2 uses `cdn.puck.run`). Meta4's CSP must allow it, or `--puck-font-family` must be overridden.
- **Browser translation.** 0.23.0 lacks the `notranslate` class that 0.24.x sets; `translate="no"` is now set on `CanvasFrame` and on the shell's canvas wrapper.
- **Puck is a shared module.** Puck stays one copy only if the shell offers 0.23.0 from its shared scope; otherwise the remote downloads its own (about 610 KB). Not verified at runtime in the real shell.

### Spike-only hacks that must be productised

| Hack | Where | Production answer |
| --- | --- | --- |
| Absolute spike paths and the `MSF_SPIKE_DIR` gate (webpack `NormalModuleReplacementPlugin`, jest `moduleNameMapper`, `@msf/*` aliases, a committed stub `native-editor-entry.ts`) | Meta4 `apps/storefront-cms/spike-resolve.ts`, `spike-paths.js`, `src/spike/`, `tsconfig.spike.json` | Real workspace packages, no alias, no stub; delete the gate |
| `@msf/storefront-lib` alias reaching into the storefront app's `lib` | `theme.ts`, `color.ts`, `block-previews.ts`, `collection-ids.ts`, `format-issues.ts` | Move into `@msf/blocks` or a small `@msf/page` package, so packages never import from an app |
| Lib imports from the storefront app into the remote | same files | Same as above |
| `rootDir: "/"` and `lib: es2022` in `tsconfig.app.json` and `tsconfig.spec.json` | Meta4 `apps/storefront-cms` | Not needed once the packages are inside the workspace |
| `resolve.modules` prepends Meta4's `node_modules` so spike packages get Puck 0.23.0 and one React | `spike-resolve.ts` | Peer dependencies on `react`, `react-dom` and `@puckeditor/core` in the packages plus exact pins in both apps |
| `@base-ui/react` and `zod` added to the root `package.json` without a lockfile update; `@base-ui/react` not in the shared singletons (the only list, `SINGLETON_PACKAGES` in `tools/mf-config`, is workspace-wide and holds only `@meta4/ui`) | Meta4 root | Run `npm install` online and commit the lockfile; add `@base-ui/react` to the singletons if the shell or another remote starts using it |
| Puck pinned to 0.23.0 exactly in `apps/storefront`, `@msf/blocks`, `@msf/editor`, and a build-time guard (`assertSpikePuckVersion`) | both repos | Keep the exact pin in both repos and turn the guard into a CI check |
| `tokens.css` must be imported by the host app (not by the package) | `@msf/blocks` | The shell imports `canvas-tokens.css`; the site keeps `tokens.css` |
| Font `@import` from `rsms.me` | Puck 0.23.0 | Allow in CSP or override the font family |
| The e2e harness (Vite page, MUI host) and its specs run against a gitignored Puck install | `poc/packages/editor/e2e/harness` | Move to CI with the real remote build |

## Recommendation

Conditional go for the native editor, with the hybrid as the prepared fallback. Confidence: medium. Every measurement that can be taken outside the real shell is green (0 style differences, no Puck bump, one React, 1.0 MB of lazy code), but the three things that most often break such an embedding, the shell's own global CSS and dialogs, the shared Puck at runtime and the real session, have not been run.

The recommendation flips (to hybrid, or to staying on the iframe) if any of these turns out true in the real shell:

- A global shell rule with a class, id, attribute or pseudo-class selector, or an `!important` rule, changes a block on the canvas (a crossed-out block rule in DevTools). That moves the decision to option 3.
- The remote loads its own Puck copy, or React is duplicated, or the shell's dialogs and focus traps conflict with Puck's overlays or drag.
- Meta4 needs a Puck version other than 0.23.0, or `nx build lowcode` / `nx test lowcode` fail with the new root dependencies.
- The team does not accept the 1.0 MB (382 KB gzip) lazy chunk, or the first-load time of the editor, once measured, is unacceptable.
- The session cannot be obtained from Meta4 as a real token (the dev-token source is a PoC mechanism).

## Migration outline (proposal, for discussion)

1. **Where the packages live.** The block packages are the render contract of the public site: the canvas must render with the same version the site renders with. Options:
   - **A. Private npm packages.** The storefront repo builds `@msf/block-schema`, `@msf/blocks` and `@msf/editor` (ESM plus extracted CSS, today they ship TypeScript source and CSS modules) and publishes them to a private registry with exact versions; Meta4 depends on them. Clean boundary and a normal dependency, but every block change is a release and a Meta4 PR, and Meta4 can lag the site, so the canvas can show an older block than the site renders.
   - **B. Packages in the Meta4 monorepo.** Move them to Meta4 `shared/` (or move the Next.js app into the Nx workspace). One PR and one lockfile, but the storefront depends on Meta4's release cycle and on Meta4's single root `package.json`, which also pins Puck for `apps/lowcode`.
   - **C. A remote built from the storefront repo.** The storefront repo builds its own Module Federation remote (the editor and preview blocks, today in `storefront-cms`) against `@meta4/contracts`, and deploys it with the site. The canvas and the site always ship the same block version, and Meta4 needs no rebuild for a block change. It needs `@meta4/contracts` and `@meta4/sdk` as published packages, and it must follow the shell's shared singletons (`react`, `react-dom`, `@meta4/ui`, Puck).
   - Not for production: the spike's path aliases to a checkout (`MSF_SPIKE_DIR`) and git submodules.
   Proposal: C, because it keeps the canvas and the site in lockstep; A is the simpler first step if the Meta4 contracts cannot be published yet.
2. **Version pinning.** `@puckeditor/core` exact (0.23.0 today) in both apps, `react` and `react-dom` as peers, `@base-ui/react` and `zod` exact in both; a CI check that the two lockfiles agree on these. A Puck bump becomes a joint change because Meta4 has one root `package.json` and `apps/lowcode` imports Puck.
3. **`FrameHost` and the `postMessage` bridge.** Done on the spike branches: the editor bridge and `/_editor` are gone. `FrameHost` stays as a plain sandboxed frame for the remote's `/_preview` and `/_blocks` views, and `frame-ancestors` and CORS stay for them.
4. **Lowcode pages.** Done in the spike (2026-12-10): `storefront-cms` declares two remote blocks, `page-editor` and `page-preview`, and the lowcode `edit` and `preview` pages use them instead of `Iframe`. The preview renders the page natively too, reading the published version from the new `GET /api/stores/:storeId/pages/:slug/published`, so the isolation limits above apply to it as well. `/_live` is removed: “Open in a new tab” opens the draft through `/_preview` and the published page at its public address. `/_preview` also stays for template previews and the `storefront-cms` remote. Not yet checked in the running shell.
5. **MUI-6 `msf_pv` blocks.** Out of scope for this spike and untested natively. They must be checked on the canvas (MUI 6 against the shell's MUI 7) before the old blocks are offered in the native editor.
6. **Rollout order.** (1) Real-shell verification and the decision. (2) Productise the hacks above: packages, deps, lockfile, CI guards, no aliases. (3) Ship `?native=1` off by default to platform users. (4) Make native the default, keep the iframe editor behind a flag for one release. (5) Remove `FrameHost`, the editor bridge and `/_editor`. If the isolation check fails at step 1, take option 3 at step 3 instead.

## What must be verified in the real shell before Accepted

The full list is [task-5-user-checklist.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-5-user-checklist.md). The blocking items are: the shell mount with certificates and the real `META4_ORIGIN`; one React and one Puck copy with the shell's shared scope; no console errors; shell toasts and dialogs plus focus traps while the editor is open; canvas against `Preview` of the same draft with the shell's own layout CSS (DevTools check for class, id or `!important` rules); Save and Publish with the real token and CORS; other remotes' colours unchanged after leaving `/storefront`; and lazy loading of the chunks only after `?native=1`. Also measure the first-load time of the editor route, and run `nx build lowcode` and `nx test lowcode` with the new root dependencies.

## Sources

Under `.superpowers/sdd/2026-12-10-variant-d-native-editor/`:

- [task-1-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-1-report.md), [task-1-review.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-1-review.md): host-agnostic packages, import guard.
- [task-1b-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-1b-report.md): Puck 0.23.0 compatibility (35/35, 39/39 SSR).
- [task-2-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-2-report.md), [task-2-review.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-2-review.md): container queries.
- [task-3-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-3-report.md), [task-3-review.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-3-review.md): native shell, 18 tests.
- [task-4-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-4-report.md), [task-4-review.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-4-review.md): isolation, 665 to 0.
- [task-5-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-5-report.md), [task-5-review.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-5-review.md): the remote, bundle size, Meta4 CSS hits.
- [fix-round-spike-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/fix-round-spike-report.md), [fix-round-meta4-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/fix-round-meta4-report.md): harness, gating, dependencies, guards.
- [puck-align-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/puck-align-report.md), [rename-report.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/rename-report.md): Puck pin 0.23.0, rename to `@msf`.
- [task-5-user-checklist.md](../../.superpowers/sdd/2026-12-10-variant-d-native-editor/task-5-user-checklist.md): the real-shell checklist.
- [Spike findings](../superpowers/specs/2026-12-10-variant-d-spike-findings.md) and the [plan](../superpowers/plans/2026-12-10-variant-d-native-editor.md).
