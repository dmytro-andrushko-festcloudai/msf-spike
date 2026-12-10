# English-only UI and development: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every piece of text a person sees in the platform is English (storefront server pages, block editor, sections and blocks, agent messages and generated content, low-code admin pages in Meta4, the standalone CMS app, seed data). From now on all new UI text, code identifiers, comments, commit messages and test names are English.

**Architecture:** No i18n framework. Strings change in place. The standalone CMS keeps its existing `en.json` as the only locale. A guard script fails when Cyrillic appears in UI source outside a small allowlist, so the migration cannot regress.

**Tech Stack:** TypeScript, Next.js 16 (`poc/apps/storefront`), zod block schema, Puck 0.24.2, Vitest, Playwright, Meta4 low-code page JSON built by `tool.mjs` (worktree `/private/tmp/claude-501/s/755351464300/scratchpad/wt-tabs`, branch `storefront-poc-sites`), React + i18next standalone CMS (`apps/storefront-cms`).

**Spec:** the user's request of 2026-12-10 («перевести все на eng і будемо використовувати лише eng у подальшій розробці»). Measured scope on the same day: lowcode and pages about 920 Cyrillic lines in 42 files; storefront and packages about 620 lines in 57 files; CMS app about 170 lines in 4 files; e2e and scripts about 50 lines.

## Global Constraints

- Scope of «UI»: every string rendered to a person (labels, buttons, tabs, headings, placeholders, tooltips, hints, validation and error messages, empty states, dialog copy, block labels and descriptions, default block copy, seed names and taglines, agent replies, questions, warnings and plan text, generated page text).
- Scope of «from now on»: new code, identifiers, comments, commit messages, test names and new docs are English.
- Ukrainian stays where it is input understanding (keyword recognition in `mock-model.ts`, test fixtures that deliberately contain a Ukrainian request) and in seed sample data (decision 2). Each occurrence is marked `// uk-input` or listed in the guard allowlist.
- Keep every id, key, route, enum value (`draft`, `failed`, `skipped`, `dynamic`, `static`, `theme`, `settings`), data-component name and API field unchanged. Only visible strings and comments change.
- Dates and numbers: `en-GB` formatting instead of `uk-UA`; collation `en` instead of `uk`.
- The Meta4 shell route prefix (`/uk/low-code/...`, the `'uk'` fallback in `session.txt`) is the shell's own routing and does not change.
- Breadcrumb and section labels already use «Storefront» (renamed from «Вітрина»); keep that.
- Code comments: only for non-obvious reasons (the user's rule), in English.
- Commit messages: short imperative English sentence, no type prefix, no attribution lines.
- `docs/**` is not UI and stays as it is (decided 2026-12-10: no translation of existing documents).

## Decisions (answered 2026-12-10)

1. **Docs:** existing `docs/**` stays Ukrainian; no translation task.
2. **Seed and demo names:** stay as they are (Ukrainian sample data is kept; no `poc/.data` reset for this reason).
3. **Romanization:** answered «ні». Interpreted as: no transliteration of Ukrainian site names into subdomains; a subdomain is entered in Latin characters by the user (the subdomain field already validates the Latin format). To confirm.
4. **Agent language:** answered «ні» to «always English». Interpreted as: the agent answers in the language of the user's request; UI labels and messages stay English. To confirm; this changes Task 4.

## Review Focus

- Strings that no test reads (error-mapping tables in lowcode scripts, `step.error` fallbacks, confirm texts): the guard in Task 1 must find them.
- Persisted state: `poc/.data` and any stored store names keep Ukrainian seed names until reset; the reset must be documented.
- Agent output language: the planner and page prompts must instruct English output, and the mock model must produce English defaults.
- Puck and style panel labels, option texts (`fill/hug/fixed`, `column/row`), root «Page» label: English.
- Layout with longer English strings: buttons, tabs, table headers, the sites list cards.

---

### Task 1: Guard against non-English UI text

**Files:**
- Create: `poc/scripts/check-english-ui.mjs`, `poc/scripts/check-english-ui.test.mjs`
- Modify: `poc/package.json` (script `check:english`)
- Create (Meta4 worktree): `apps/storefront-cms/lowcode/scripts/check-english.mjs` (same logic, run from the worktree)

**Interfaces:**
- Produces: `node scripts/check-english-ui.mjs` exits 1 and prints `file:line` for each Cyrillic line under the UI roots (`poc/apps/storefront/src`, `poc/packages/*/src`, `poc/apps/storefront/e2e`, the lowcode `src` and `pages`, `apps/storefront-cms/src`), except the allowlist: `slug.ts` and `slug.spec.ts` (romanization), lines marked `// uk-input` or in files listed by name in the allowlist constant.

- [ ] **Step 1: failing test.** A temp file with `Привіт` is reported; the same line with `// uk-input` is not; `slug.ts` is skipped; a `.md` file is skipped (docs are out of scope until Task 9).
- [ ] **Step 2:** implement; run it on both repos; the output lists the baseline (expected about 1,800 lines). Commit `Add a guard against non-English UI text`.

### Task 2: Storefront runtime texts (server pages, block editor, block schema)

**Files (measured):** `packages/block-schema/src/{blocks.ts (33), primitives.ts (19), custom-css.ts (34), layout.ts, validate.ts, href.ts}`, `packages/blocks/src/editor/style-fields.tsx (48)`, `packages/blocks/src/config.tsx`, `packages/blocks/src/sections/*`, `poc/apps/storefront/src/app/%5Feditor/[storeId]/[slug]/editor-client.tsx (16)`, `poc/apps/storefront/src/app/%5Fpreview/*`, `%5Flive/*`, `%5Fblocks/*`, `lib/theme.ts`, `lib/seo.ts`, `lib/color.ts`, `lib/themed-frame.tsx`, `lib/block-previews.ts`, `app/api/**` error messages.

**Interfaces:**
- Produces: all validation messages in English (zod messages, `Href` message, custom-css messages, layout size/spacing/colour messages), the Ukrainian label map of the style panel replaced by English labels (the map from the Task 9 fix round becomes the English map; no duplicate), section and block labels/descriptions/defaults in English (`Header` → «Header», `Шапка` → «Header»), editor error texts and the `formatIssues` output in English («Block 2 (Stack) → Block 1 (Text): …», «and N more»), API error bodies in English.

- [ ] **Step 1: tests first.** Update the existing tests that assert Ukrainian messages to the English ones (grep test files for the Cyrillic lines listed by the guard).
- [ ] **Step 2:** translate in place; keys and types unchanged.
- [ ] **Step 3:** `npm test`, `npm run typecheck`, the guard (must be clean for these roots), link check.
- [ ] **Step 4:** commit in two parts: `Translate block schema messages to English` and `Translate the block editor and API messages to English`.

### Task 3: Agent texts (prompts, mock replies, plan and site-run messages)

**Files:** `poc/apps/storefront/src/lib/agent/{mock-model.ts (21), site-plan.ts (18), site-run.ts, claude-cli-model.ts, claude-model.ts, page-schema.ts, run-site-plan.ts, index.ts}` and their tests (`site-run.test.ts` 97, `claude-cli-model.test.ts` 16, `agent.test.ts`).

**Interfaces:**
- Consumes: Task 2 messages.
- Produces: prompts that instruct the model to write UI-facing system text (step labels, warnings, questions) in English and to answer in the language of the user's request (decision 4, to confirm); names the user stated are kept exactly as written. Canned mock plan and page text in English. Keyword recognition still accepts Ukrainian and English site words (lines marked `// uk-input`). Warnings and step labels in English.

- [ ] **Step 1: tests first.** A Ukrainian request («сайт для кав'ярні «Зерно»») through the mock keeps the stated name `Зерно`, produces English plan text and English page copy.
- [ ] **Step 2:** translate; prompt text changed in both model implementations (mock is not a prompt, the CLI and API ones are).
- [ ] **Step 3:** green tests; commit `Make agent output and messages English`.

### Task 4: Storefront CMS app (`apps/storefront-cms`)

**Files:** `src/i18n/uk.json` (123), `src/i18n/i18n.ts`, `src/api/slug.ts` (romanization stays, messages English), `src/api/slug.spec.ts` (6), `src/app/app.spec.tsx` (1).

- [ ] **Step 1:** make `en.json` the only locale (`uk.json` deleted, `i18n.ts` loads English only); keep the romanization table with its `uk-input` marker.
- [ ] **Step 2:** tests green; `npx nx test storefront-cms` (or the repo equivalent) and typecheck.
- [ ] **Step 3:** commit in the Meta4 worktree `Make English the only language of the CMS app`.

### Task 5: Lowcode admin pages (Meta4 worktree)

**Files:** `apps/storefront-cms/lowcode/src/*.ts` (`store.ts` 42, `stores.ts` 39, `settings.ts` 50, `shared.ts` 27, `info.ts`, `history.ts`, `jobs.ts`, `agent.ts` 14, `edit.ts`, `preview.ts`, `section.ts`), `src/scripts/*.txt` (`agentSites.txt` 52, `agentSite.txt` 33, `history.txt` 36, `jobs.txt` 29, `settingsTheme.txt` 30, `settingsSeo.txt`, `publishDialog.txt`, `storeHead.txt`, `store.txt`, `stores.txt`, `info.txt`, `revisions.txt`, `siteVersions.txt`, `moveStore.txt`, `addPage.txt`, `createStore.txt`, `restorePage.txt`, `deletePage.txt`, `templateNew.txt`, `saveTemplate.txt`, `session.txt`, `viewer.txt`, `pageSeo.txt`, `settings.txt`, `editor.txt`), `lowcode/README.md` (29), `lowcode/pages/*.json` (rebuilt, not hand-edited).

**Interfaces:**
- Produces: every visible label, tab, status text (`Draft`, `Published`, `Failed`, `Skipped`, `Done`), dialog copy, empty state, error mapping (`failText` tables), confirm text, tooltip and hint in English; date formatting `en-GB`; `localeCompare(…, 'en')`. Ids, query names and route params unchanged. No script comments.
- The English `failText` map is shared (one helper, not copies), as recorded in the Task 12 review.

- [ ] **Step 1: per page, one commit each in this order:** `stores`, `store` (site page with tabs), `edit`, `preview`, `settings` (Branding and SEO cards), `agent` (panel and sites flow), `publish dialog and history`, then `jobs`, `info`, `create/move/add/restore/delete/template` dialogs, `session` and shared helpers last.
- [ ] **Step 2 for each page:** translate the sources, `node tool.mjs build` + `validate` for every page, render screenshots (`render` harness) and check no label overflows its button or column (English is longer: the sites list cards, tab bar with the toolbar, the settings sub-navigation).
- [ ] **Step 3:** copy the rebuilt JSON to `/Users/dmytroandrushko/fest/meta4/apps/shell/config/page-overrides/storefront/` (only these files) and byte-compare; do not touch anything else in that checkout.
- [ ] **Step 4:** the guard script (Lowcode version) is clean for `src` and `pages`.
- Commits in the Meta4 worktree, messages as `Translate the storefront stores page to English` and so on.

### Task 6: Tests, e2e and fixtures

**Files:** `poc/apps/storefront/e2e/*.spec.ts` (`primitives-canvas` 25, `editor.spec.ts` 9, `provision.spec.ts` 6, `cache.spec.ts` 5, `editor-primitives` 4), `poc/packages/**/*.test.*`, `poc/apps/storefront/src/**/*.test.*`.

- [ ] **Step 1:** every test name and expectation written in English; the guard test file is excluded from the check's allowlist rule.
- [ ] **Step 2:** `npm test`, `npm run typecheck`; the Playwright specs that can run in the Vite harness are run; the project harness is run only if the user agrees to a `next build` on port 3100.
- [ ] **Step 3:** commit `Write tests and e2e specs in English`.

### Task 7: Real-app check (manual, with the user)

- [ ] **Step 1:** the user restarts `next dev` and hard-reloads the Meta4 shell (Cmd+Shift+R).
- [ ] **Step 2:** the agent walks the sites list, a site's four tabs (Basic information, Pages, History, Settings), the editor (breadcrumbs, primitives, sections tab, style panel), the preview page (both modes, all five states), the agent panel (plan, clarify, result, error texts) and the publish dialog. Each screen is compared with the English boards.
- [ ] **Step 3:** findings go to a short fix list; no new feature work in this task.

---

## Order and cost

Task 1 first (it defines what is left). Tasks 2 and 3 are in the storefront repo and can be done in order. Task 4 (CMS app) is independent. Task 5 is the largest (about 920 lines; split into the commits listed) and runs in the Meta4 worktree. Task 6 follows the code changes. Task 7 is a manual pass with the user. Expect Task 6 to be the heavy one; each commit is reviewed by a sonnet reviewer before the next, as before.
