# Run Journal and Store Tiers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record every provisioning, publish, rollback and migration of a store as a run in one journal, add a store tier (shared or dedicated pool) chosen at creation and changed by a migration job, and show all of it on the low-code pages.

**Architecture:** A `runs` collection in the mock data state is the single source of a store's history: `publish.create` and `publish.rollback` append their run in the same write, and the jobs runner mirrors each job attempt into a run. `Store.tier` is data; a migration is a job of kind `migrate` whose `switch_routing` step flips the tier. The history endpoint returns journal runs plus the live version; the low-code pages read the new fields.

**Tech Stack:** Existing PoC stack (Next 16, Vitest, Playwright, `@poc/data` mock store); Meta4 low-code pages built with the `lowcode-page-json` skill. No new dependencies.

**Spec:** No separate spec. The decisions below come from the conversation of 2026-12-08 and [ADR 0004](../../decisions/0004-deployment-tiers.md); the UI contract is the one already built in `meta4-storefront-poc` commit after `92e161d0f` (create modal tier picker, store card tier badge, «Змінити розміщення» modal calling `POST /api/stores/:id/migrate`).

## Decisions

- One journal for all runs; history is no longer derived from versions plus jobs (`buildHistory` is removed).
- A job retry starts a new run (`attempt` + 1) for the same job; the failed attempt stays in the history. Steps already done are copied into the new run with their original times.
- The user chooses only `shared` or `dedicated`; the platform assigns the concrete dedicated pool (not modelled here).
- The tier switches atomically in the `switch_routing` step; `prepare_pool` and `release_pool` are no-ops in the mock.
- A rollback run carries the target version as `version` and the version it replaced as `fromVersion`.
- The deployment-tiers plan (`2026-12-07-deployment-tiers.md`, not implemented) keeps dedicated stores in a static `deploy/pools.json`. With tiers in data, that registry must later derive its dedicated store list from `Store.tier`. This plan does not touch pools, routing or env; it adds a note to ADR 0004 (Task 8).

## Global Constraints

- Spike repo `/Users/dmytroandrushko/fest/multi-storefront-spike`, branch `feat/poc`, code under `poc/`. Low-code pages in the worktree `/Users/dmytroandrushko/fest/meta4-storefront-poc` (branch `feat/storefront-poc`), `apps/storefront-cms/lowcode`. In `/Users/dmytroandrushko/fest/meta4` only copy built pages into `apps/shell/config/page-overrides/storefront/`; never commit there and never touch `config.dev.json`.
- Tier values are exactly `'shared' | 'dedicated'`; a store without a tier (old state files) is `'shared'`.
- Run kinds are exactly `'provision' | 'publish' | 'rollback' | 'migrate'`. Migrate step names, in order: `prepare_pool`, `switch_routing`, `release_pool`.
- Ukrainian UI copy, used verbatim: kinds `Створення магазину`, `Публікація`, `Відкат`, `Переведення`; done status per kind `Опубліковано` (provision, publish), `Відкочено` (rollback), `Переведено` (migrate); steps `Підготовка пулу`, `Перемикання доменів`, `Звільнення старого пулу`; tiers `Спільний пул`, `Виділений пул`; live marker `Поточна версія`; attempt `Спроба N`.
- All existing tests stay green: `npm test` and `npm run typecheck` in `poc/`; Playwright in `poc/apps/storefront`. Port 3100 is held by the user's `next dev`: run Playwright on a temporary copy with shifted ports and delete it after.
- Low-code: no comments in scripts; no blocked identifiers (`history`, `parent`, `top`, `location`, ...) as names; every page passes `tool.mjs validate`.
- Commit messages: short imperative sentence, no type/scope prefix, no attribution. Code comments only for a non-obvious reason. Never commit `approuches.md` or `apps/storefront/AGENTS.md`.

## Review Focus

- A migration requested while another job for the store is pending or running, or to the tier the store already has: 409 / 400, nothing written.
- Deleting a store while its migration runs: 409 (the existing job check must see `migrate` jobs).
- An old `.data/state.json` without `runs` or `tier` still loads: stores are `shared`, history shows publish runs rebuilt from versions.
- A rolled-back provision job removes the store and its runs; another tenant never sees or lists foreign runs (`runs.list` with a foreign store is 403).
- A failed migration leaves the tier unchanged when it failed before `switch_routing`, and changed when it failed after it; `migratingTo` is null once the run is no longer pending or running.

---

### Task 1: Journal in the data layer

**Files:**
- Create: `poc/packages/data/src/runs.ts`, `poc/packages/data/src/runs.test.ts`
- Modify: `poc/packages/data/src/types.ts`, `poc/packages/data/src/seed.ts` (`State`, seeded runs), `poc/packages/data/src/mock-data.ts`, `poc/packages/data/src/index.ts`

**Interfaces:**
- Produces in `types.ts`:
  - `type Tier = 'shared' | 'dedicated'`; `type RunKind = 'provision' | 'publish' | 'rollback' | 'migrate'`; `type RunStepName = StepName | 'prepare_pool' | 'switch_routing' | 'release_pool'`.
  - `interface RunRecord { id: string; tenantId: string; storeId?: string; kind: RunKind; status: 'pending' | 'running' | 'done' | 'failed' | 'rolled_back'; attempt: number; jobId?: string; versionId?: string; fromVersionId?: string; tier?: { from: Tier; to: Tier }; createdAt: string; createdBy: string; finishedAt?: string; steps: { name: RunStepName; status: StepStatus; startedAt?: string; finishedAt?: string; error?: string }[] }`.
  - `DataStore.runs`: `start(tenantId: string, run: Omit<RunRecord, 'id' | 'tenantId' | 'createdAt' | 'status'> & { status?: RunRecord['status'] }): Promise<RunRecord>`; `update(tenantId: string, runId: string, patch: Partial<Pick<RunRecord, 'storeId' | 'status' | 'finishedAt' | 'versionId' | 'steps'>>): Promise<RunRecord>`; `list(tenantId: string, storeId: string): Promise<RunRecord[]>` (newest `createdAt` first, `assertOwner`).
  - `publish.create(tenantId, storeId, actor?, opts?: { inRun?: string })`: without `inRun` appends a `publish` run (`status 'done'`, one step `publish` done, `versionId`); with `inRun` sets `versionId` on that run instead.
  - `publish.rollback` appends a `rollback` run: `versionId` = target, `fromVersionId` = previous `currentId`, one step `publish` done.
- `State` gains `runs: Record<string, RunRecord>`; `stores.remove` deletes the store's runs; `normalize()` adds `runs = {}` and, when it was missing, one `publish` run per existing version (`createdBy` and `createdAt` of the version).
- `runs.ts` holds the pure helpers used by `mock-data.ts`: `newRun(...)`, `runsOf(state, storeId)`.
- `seedState(now)` fills `state.runs` from the same timeline as `seedJobs(now)`: one `provision` run per store (id `seed-run-<storeId>-1`, `jobId` `seed-job-<storeId>`, `versionId` of version 1 unless failed), one `publish` run per later version, a `rollback` run for store-b2 at 1 day ago from v2 to v1 by `user-b`, and store-b3's failed attempt-1 `provision` run with the step error `DNS не відповів вчасно`. Seeded jobs (`SeedJob`) gain `runId`.

- [ ] **Step 1: Write failing tests** in `runs.test.ts`: the seed gives store-b2 runs `['rollback', 'publish', 'provision']` newest first and store-b3 one failed `provision` run; a publish appends one done `publish` run with the new `versionId` and the actor; a rollback appends a `rollback` run with `versionId` = target and `fromVersionId` = the replaced live version; `publish.create(..., { inRun })` appends nothing and sets `versionId` on that run; `runs.list` is newest first and 403 (`ForbiddenError`) for another tenant; `runs.update` of an unknown id is `NotFoundError` and of a foreign run `ForbiddenError`; `stores.remove` removes the store's runs; a state file without `runs` loads with one publish run per version.
- [ ] **Step 2: Run** `npx vitest run src/runs.test.ts` in `poc/packages/data`. Expected: FAIL.
- [ ] **Step 3: Implement** as in Interfaces. Run ids `crypto.randomUUID()`; `runs.start` defaults `status` to `'running'`.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `poc/`. Expected: all pass.
- [ ] **Step 5: Commit** `Record publish and rollback runs in a journal`.

### Task 2: Jobs write their attempts to the journal

**Files:**
- Modify: `poc/packages/data/src/jobs.ts`, `poc/packages/data/src/jobs.test.ts`

**Interfaces:**
- Consumes: `data.runs.start/update`, `publish.create(..., { inRun })`, seeded runs and `SeedJob.runId` (Task 1).
- `JobRecord` gains `runId: string`. `start` creates the run (`kind: 'provision'`, `attempt: 1`, `jobId`, steps pending) before executing; after `create_store` the run gets `storeId`. Every job status or step change is mirrored with `runs.update` (status, steps, finishedAt, versionId). `retry` starts a new run with `attempt` + 1 whose done steps keep their times. `rollback` marks the current run `rolled_back` (the store removal then deletes it with the store's runs; that is expected).
- The publish step calls `publish.create(tenantId, storeId, createdBy, { inRun: runId })`.

- [ ] **Step 1: Write failing tests:** a successful job leaves exactly one `provision` run for the store, `done`, four done steps with times, `versionId` of version 1, and no separate `publish` run; a job failing at `assign_subdomain` then retried leaves two runs, attempt 1 `failed` with the step `error`, attempt 2 `done`, whose first two steps carry attempt 1's times.
- [ ] **Step 2: Run** `npx vitest run src/jobs.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Mirror in one helper called wherever `save()` follows a job change.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `poc/`. Expected: all pass (history is still derived by `buildHistory` until Task 3).
- [ ] **Step 5: Commit** `Record each provisioning attempt as a run`.

### Task 3: History from the journal

**Files:**
- Modify: `poc/packages/data/src/history.ts`, `poc/packages/data/src/history.test.ts`, `poc/apps/storefront/src/app/api/stores/[storeId]/history/route.ts`, `poc/apps/storefront/src/app/api/stores/history-api.test.ts`

**Interfaces:**
- Consumes: `RunRecord`, `data.runs.list`, `data.publish.list` (Task 1); provision runs written by jobs (Task 2).
- Produces in `history.ts`: `interface Run { id; kind: RunKind; status: RunRecord['status']; attempt: number; startedAt: string; finishedAt: string | null; by: string; version: string | null; fromVersion: string | null; tier: { from: Tier; to: Tier } | null; live: boolean; steps: RunRecord['steps'] }` and `toHistory(runs: RunRecord[], versions: PublishVersion[], currentId: string | null): { runs: Run[]; liveVersion: string | null }`. `live` is true only on the newest `done` run whose `versionId` equals `currentId`. `buildHistory` is deleted.
- `GET /api/stores/:id/history` → `{ runs, liveVersion }`.

- [ ] **Step 1: Write failing tests:** `toHistory` marks only the rollback run live after publish v1, publish v2, rollback to v1; formats `version`/`fromVersion` as `0.0.N`; a run with no version has `version: null, live: false`; step `error` is passed through. API test: after a publish and a rollback the endpoint returns `liveVersion: '0.0.1'` and kinds newest first `['rollback', 'publish', ...]`.
- [ ] **Step 2: Run** the two test files. Expected: FAIL.
- [ ] **Step 3: Implement** `toHistory` and switch the route to `runs.list` + `publish.list` (the list is newest first; take `currentId` from the store's versions record via a new `publish.current(tenantId, storeId): Promise<string | null>` or by extending `publish.list` to return it; pick `publish.current`).
- [ ] **Step 4: Rewrite** the seed-history test in `history.test.ts` («seeds the provisioning job of each store…») against `runs.list` + `toHistory`, then run `npm test` and `npm run typecheck` in `poc/`. Expected: all pass.
- [ ] **Step 5: Commit** `Serve store history from the run journal`.

### Task 4: Store tier at creation

**Files:**
- Modify: `poc/packages/data/src/types.ts`, `poc/packages/data/src/mock-data.ts`, `poc/packages/data/src/jobs.ts`, `poc/apps/storefront/src/app/api/provision/route.ts`, tests next to each

**Interfaces:**
- `Store.tier: Tier` (normalize: missing → `'shared'`); `stores.create(tenantId, { ..., tier?: Tier })` (default `'shared'`); `JobInput.tier?: Tier`, passed to `create_store`; `POST /api/provision` accepts optional `tier`, anything other than the two values is 400 `Invalid tier`.
- `StoreSummary` gains `tier: Tier` and `migratingTo: Tier | null` (always null until Task 5).

- [ ] **Step 1: Write failing tests:** provision with `tier: 'dedicated'` creates a dedicated store; without it a shared one; `tier: 'gold'` is 400 and starts no job; `GET /api/stores` shows `tier` on the store and in `summary`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `poc/`. Expected: pass.
- [ ] **Step 5: Commit** `Choose the store tier at creation`.

### Task 5: Migration job and endpoint

**Files:**
- Create: `poc/apps/storefront/src/app/api/stores/[storeId]/migrate/route.ts`, `.../migrate/migrate-api.test.ts`
- Modify: `poc/packages/data/src/jobs.ts`, `poc/packages/data/src/types.ts` (`stores.setTier`), `poc/packages/data/src/mock-data.ts`, `poc/packages/data/src/history.ts` (`summarizeStore`), `poc/apps/storefront/src/lib/jobs-http.ts`, tests

**Interfaces:**
- `Job` gains `kind: 'provision' | 'migrate'` (old jobs normalize to `'provision'`) and its `steps` use `RunStepName`. `JobsApi.migrate(tenantId: string, storeId: string, i: { tier: Tier; createdBy?: string; failAt?: 'prepare_pool' | 'switch_routing' | 'release_pool' }): Promise<Job>` runs `prepare_pool` (no-op), `switch_routing` (`data.stores.setTier(tenantId, storeId, tier, actor)`), `release_pool` (no-op), mirrored into a `migrate` run with `tier: { from, to }`.
- `stores.setTier(tenantId, storeId, tier, actor?)`: `touch(store, actor, false)`.
- Rejections, all before any write: same tier → `ValidationError('Store is already on <tier>')`; template store → `ValidationError`; a pending or running job for the store → `ConflictError`.
- `summarizeStore(store, versions, runs)`: `migratingTo` = `tier.to` of a `migrate` run that is `pending` or `running`, else null. `stores.summaries` passes the store's runs.
- `POST /api/stores/:storeId/migrate` body `{ tier }` → 202 with the job (same shape as provision), 400/403/404/409 via `handle`; revalidates `store:<id>` after the job (reuse `revalidateJobStore`). `failAt` accepted under the same dev-only rule as provision.
- Retry and rollback of a migrate job: retry as in Task 2; rollback of a migrate job is `ConflictError('Migration jobs cannot be rolled back')` (moving back is a new migration).

- [ ] **Step 1: Write failing tests:** migrate shared → dedicated: 202, job `done`, store `tier: 'dedicated'`, history newest run `kind 'migrate'`, `tier {from:'shared', to:'dedicated'}`, three done steps; same tier 400; another tenant 403; while a provision job of that store is running 409; `failAt: 'prepare_pool'` leaves tier shared and the run failed, `failAt: 'release_pool'` leaves tier dedicated; `migratingTo` is `'dedicated'` while the job is running (start without awaiting, check summary, then await) and null after; `DELETE /api/stores/:id` during a running migration is 409; rollback of a migrate job is 409.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Generalise the runner over a per-kind step table instead of duplicating it.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `poc/`. Expected: pass.
- [ ] **Step 5: Commit** `Move a store between tiers with a migration job`.

### Task 6: Seed tiers and a migration

**Files:**
- Modify: `poc/packages/data/src/seed.ts`, `poc/packages/data/src/history.test.ts`

**Interfaces:**
- Store-b1 is `dedicated` through a seeded `migrate` run (`seed-run-store-b1-migrate`) and done job (`seed-job-store-b1-migrate`, `kind 'migrate'`, three done steps), 2.5 days ago (between versions 0.0.2 and 0.0.3), by `user-b`; all other seeded stores are `shared`.

- [ ] **Step 1: Write failing tests:** store-b1 history contains one `migrate` run with `tier {from:'shared', to:'dedicated'}` between publishes 0.0.2 and 0.0.3; its summary has `tier 'dedicated'`, `migratingTo null`; `jobs.list('tenant-b')` includes the migrate job with `kind 'migrate'`; retrying `seed-job-store-b3` adds a done attempt-2 run.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `poc/`. Expected: pass.
- [ ] **Step 5: Commit** `Seed store tiers and a migration`.

### Task 7: End-to-end

**Files:**
- Modify: `poc/apps/storefront/e2e/provision.spec.ts`

- [ ] **Step 1: Add tests:** provision with `tier: 'dedicated'` → `GET /api/stores` shows the tier; migrate it back to shared → job done, history newest run is `migrate` with `tier {from:'dedicated', to:'shared'}`; publish then rollback on that store → history newest run `rollback`, `live: true`, and the public host serves the rolled-back version.
- [ ] **Step 2: Run** Playwright on a temporary copy of `poc/` with ports shifted to 3110–3113 (rename the copy's workspace package to avoid the duplicate-name clash), then delete the copy. Expected: all specs pass.
- [ ] **Step 3: Commit** `Cover tiers, migration and rollback history end to end`.

### Task 8: Low-code pages and docs

**Files:**
- Modify (worktree `meta4-storefront-poc`, under `apps/storefront-cms/`): `src/api/types.ts`, `lowcode/src/scripts/history.txt`, `lowcode/src/history.ts`, `lowcode/src/scripts/stores.txt`, `lowcode/src/scripts/jobs.txt`, `lowcode/src/jobs.ts`, `lowcode/pages/*.json`, `lowcode/README.md`
- Modify (spike): `docs/decisions/0004-deployment-tiers.md` (note), `docs/architecture.md` (history and tiers line)

**Interfaces:**
- Consumes: `GET /api/stores/:id/history` → `{ runs: Run[], liveVersion }` (Task 3), `Store.tier`, `summary.tier`, `summary.migratingTo` (Tasks 4–5), job `kind` (Task 5).
- `types.ts` mirrors `Run`, `Tier`, `RunKind`, `RunStepName`, `StoreSummary.tier/migratingTo`, `Job.kind`.

- [ ] **Step 1: History page:** card title is the kind label; status label per kind (Global Constraints); `Поточна версія` badge on the live run; rollback shows `fromVersion → version`; migrate shows `<from tier> → <to tier>`; `Спроба N` when `attempt > 1`; a failed step shows its `error` under the step; labels for the three migrate steps; the step strip `qty` stays `currentItem.steps.length`.
- [ ] **Step 2: Stores page:** read `summary.migratingTo` instead of `store.migratingTo` (tier from `store.tier`, fallback `summary.tier`).
- [ ] **Step 3: Jobs page:** show the kind label per job and the migrate step labels.
- [ ] **Step 4: Build and validate** all six pages with `tool.mjs build`/`validate`; render history, stores and jobs against a mock that returns the seed shapes of Tasks 1 and 6; compare with the design. Expected: `no problems`, no console errors.
- [ ] **Step 5: Install** the built pages into `/Users/dmytroandrushko/fest/meta4/apps/shell/config/page-overrides/storefront/` (copy only).
- [ ] **Step 6: Docs:** ADR 0004 gets a short «Розміщення в даних» note: the tier is `Store.tier`, changed only by a migration job; the pool registry must derive dedicated stores from it. `architecture.md` mentions the run journal.
- [ ] **Step 7: Commit** in the worktree `Show the run journal and store tiers on the low-code pages`; in the spike `Note store tiers in data in ADR 0004`.

### Task 9: Page version and status

The store page lists pages without telling which of them are live, edited since the last publish, new or removed, and since which version a page has been as it is.

**Files:**
- Modify: `poc/packages/data/src/types.ts`, `poc/packages/data/src/mock-data.ts`, `poc/packages/data/src/seed.ts`, the `pages.list` tests in `poc/packages/data/src/mock-data.test.ts`, `poc/apps/storefront/src/app/api/stores/[storeId]/pages/route.ts` (only if the response shape needs it)
- Modify (worktree `meta4-storefront-poc`, under `apps/storefront-cms/`): `src/api/types.ts`, `lowcode/src/store.ts`, `lowcode/src/scripts/store.txt`, `lowcode/pages/store.json`; install `store.json` into `/Users/dmytroandrushko/fest/meta4/apps/shell/config/page-overrides/storefront/` (copy only)

**Interfaces:**
- Consumes: `PublishVersion.pages`, `publish.current` (Task 3), revisions in `state.pages`.
- Produces: `Revision.createdBy?: string` (written by every call that adds a revision; seed and template revisions use the store owner); `PageSummary` in `types.ts`:
  `{ slug, locale, title, status: PageStatus, version: number | null, updatedAt: string, updatedBy?: string }` with `PageStatus = 'published' | 'changed' | 'new' | 'removed'`. `pages.list(tenantId, storeId)` returns `PageSummary[]`, removed pages included, sorted as today with removed pages last.

**Rules:**
- Status compares the latest revision's `data` with the live version's page (`publish.current`) by deep equality: same → `published`, different → `changed`, page absent from the live version → `new`, page in the live version but deleted from the draft → `removed`. No live version → every page is `new`.
- `version`: the number of the oldest version in the chain of versions up to the live one in which the page's data equals its data in the live version (that is, the version where the page last changed); `null` for `new`. A rollback makes the live version an older number, so `version` never exceeds the live number. A removed page carries its live version's value, `updatedAt` of the deletion is not tracked: use the live version's `createdAt`.
- `updatedAt`/`updatedBy`: the latest revision's `createdAt`/`createdBy`.
- Ruling (deviates from the first proposal): no `revisionId` in `PublishVersion.pages`; data equality gives the same answer without a migration of old state files.

- [ ] **Step 1: Write failing tests** in `mock-data.test.ts`: a fresh store before any publish lists every page `new`, `version: null`; after publish all `published` with `version` = that number; edit one page → that page `changed`, the others `published`; publish again → edited page `version` 2, untouched page still `version` 1; add a page → `new`; delete a published page → listed `removed`; rollback to v1 → the edited page `version` 1 and `changed`; `updatedBy` equals the user who saved the revision. Seed: store-b1 (draft 5 min ago) has at least one `changed` page.
- [ ] **Step 2: Run** `npm test -w @poc/data`. Expected: FAIL.
- [ ] **Step 3: Implement** in `mock-data.ts`; `normalize` leaves old revisions without `createdBy`.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` in `poc/`. Expected: pass. Check every caller of `pages.list` (routes, harness, e2e) still compiles and the e2e specs that read `pages` still hold.
- [ ] **Step 5: Commit** in the spike `Report page status and version in the page list`.
- [ ] **Step 6: Low-code store page:** each page row shows a status badge (`Опубліковано` / `Змінено` / `Нова` / `Видалена`) and `v<version>` when not null; a removed page row is muted and has no edit action; the row's secondary line is `Оновлено <date> · <updatedBy>`. Build, validate, render with a mock of the seed shape. Expected: `no problems`.
- [ ] **Step 7: Install** `store.json` into the shell overrides, then commit in the worktree `Show page status and version on the store page`.
- [ ] **Controller step (after the task review):** add the same badges to the design artifact's «Магазин: сторінки» artboard.

### Task 10: Every run on the jobs tab

The «Завдання» tab lists only provisioning and migration jobs, so a publish or a rollback is visible only inside one store's history. The tab shows the whole tenant's run journal instead; job actions stay on the runs that belong to a job.

**Files:**
- Modify: `poc/packages/data/src/types.ts`, `poc/packages/data/src/runs.ts` (or wherever `runs.list` lives), `poc/packages/data/src/history.ts` (or wherever `toHistory` lives), their tests
- Create: `poc/apps/storefront/src/app/api/runs/route.ts` and its test next to the other API tests
- Modify (worktree `meta4-storefront-poc`, under `apps/storefront-cms/`): `src/api/types.ts`, `lowcode/src/jobs.ts`, `lowcode/src/scripts/jobs.txt`, `lowcode/pages/jobs.json`; install `jobs.json` into the shell overrides (copy only)

**Interfaces:**
- Consumes: `runs.list`, `toHistory(runs, versions, currentId)`, `publish.current` (Task 3), jobs list `GET /api/jobs`.
- Produces: `runs.list(tenantId, storeId?)` — without `storeId`, every run of the tenant, newest first. `GET /api/runs` → `{ runs: (HistoryRun & { storeId: string; jobId: string | null })[] }`, newest first by `startedAt`, where `HistoryRun` is one element of `toHistory(...).runs` computed per store (so `version`, `fromVersion`, `live` mean the same as on the history page). Runs without a `storeId` are left out.

- [ ] **Step 1: Failing tests:** `runs.list(tenant)` returns runs of all the tenant's stores and none of another tenant's; `GET /api/runs` as user-b on the seed returns runs of store-b1, store-b2 and store-b3 and none of store-a, newest first, each with `storeId`; the store-b2 rollback run carries `fromVersion` and `version`; a provision run carries its `jobId`; 401 without a token.
- [ ] **Step 2: Implement**, then run `npm test` and `npm run typecheck` in `poc/`. Expected: pass.
- [ ] **Step 3: Commit** in the spike `List the tenant run journal`.
- [ ] **Step 4: Low-code jobs page** reads `GET /api/runs` for the cards and keeps `GET /api/jobs` for actions:
  - one card per run: `Магазин <storeId>`, the kind badge, the status badge (the page's existing status labels), the step strip with the existing step labels (publish runs have the single `publish` step);
  - publish card shows `Версія <version>`, rollback card shows `<fromVersion> → <version>`, migrate card shows `<from tier> → <to tier>` (tier labels from Global Constraints); every card shows `<by> · <startedAt>` and `Поточна версія` when `live`;
  - `Спроба N` when `attempt > 1`; a failed step shows its `error`;
  - «Повторити» / «Відкотити» only on the newest run of a job whose job (matched by `jobId`) is `failed`, with the same rules as today (no «Відкотити» for migrate);
  - polling stays as it is today.
- [ ] **Step 5: Build, validate, render** against the seed mock (extend the scratch mock with `/api/runs`). Expected: `no problems`; the render shows the store-b1 publishes and the store-b2 rollback next to the provisioning cards.
- [ ] **Step 6: Install** `jobs.json`, commit in the worktree `Show the whole run journal on the jobs tab`.

### Task 11: Open the site from the store page

The store page can open a single page's draft preview from its row, but has no way to open the whole site. Both open in a new tab; nothing is embedded.

**Files (worktree `meta4-storefront-poc`, under `apps/storefront-cms/lowcode/`):** `src/store.ts`, `src/scripts/store.txt`, `pages/store.json`; install `store.json` into the shell overrides (copy only).

**Interfaces:**
- Consumes: `session.siteUrl(subdomain)` (`src/scripts/session.txt`, unused so far), the store's `subdomain` and `summary.publishedVersion` from the store the page already loads, the existing `store.preview(item)`.

- [ ] **Step 1:** In the page header, before «Зберегти як шаблон», add two secondary buttons:
  - `Відкрити сайт` (icon ExternalLink or the closest the icon set has): `app.navigate(session.siteUrl(subdomain), { newTab: true })`; disabled with tooltip `Сайт ще не опубліковано` when there is no published version or no subdomain.
  - `Переглянути чернетку` (icon Eye): opens the draft preview of the first page that is not `removed` (prefer `home`) in a new tab through the existing `preview(item)`; disabled when no such page exists.
- [ ] **Step 2:** Build, validate, render against the scratch mock. Expected: `no problems`; both buttons visible; `Відкрити сайт` disabled on a store without a published version.
- [ ] **Step 3:** Install `store.json`, commit in the worktree `Open the site and the draft from the store page`.

### Task 12: Rename a store and change its subdomain

A store's subdomain is set once at creation and cannot change; a store whose provisioning failed at `assign_subdomain` (seed store-b3) stays without an address. The name cannot change either.

**Files:**
- Modify: `poc/packages/data/src/types.ts`, `poc/packages/data/src/mock-data.ts`, `poc/packages/data/src/jobs.ts`, the history/`toHistory` module, their tests; `poc/apps/storefront/src/app/api/stores/[storeId]/route.ts` (add `PATCH`)
- Create: `poc/apps/storefront/src/app/api/stores/[storeId]/subdomain/route.ts` and its test (mirror `migrate/`)

**Interfaces:**
- `stores.rename(tenantId, storeId, name, actor)`: trimmed, 1–100 chars, else `ValidationError`; templates allowed only for the platform tenant as today's ownership rules say. `PATCH /api/stores/:storeId` body `{ name }` → 200 store.
- `JobKind` and `RunKind` gain `'subdomain'`. Steps, in order: `assign_subdomain` (reuses the existing step name and label), `release_subdomain`. `release_subdomain` has no data effect in the mock (the registry resolves by the current `Store.subdomain`), it exists so the journal shows the old address being let go.
- `jobs.changeSubdomain(tenantId, storeId, { subdomain, failAt? })`: 400 `Invalid subdomain` (same regex as create); 409 when the subdomain is taken by another store, equals the current one, or the store has a job in progress (same busy check and per-store lock as migrate); 400 for a template. The job and its run carry `subdomain: { from: string; to: string }` (`from` is `''` for a store without one). Rollback of a subdomain job → 409, like migrate.
- `POST /api/stores/:storeId/subdomain` body `{ subdomain, failAt? }` → 202 job; `failAt` allowed only where `failAtAllowed` allows it today.
- History runs (`toHistory`, hence `/api/stores/:id/history` and `/api/runs`) carry `subdomain: { from, to } | null`.
- After the job finishes, the store tag is revalidated (the jobs HTTP helper already does this for every job; check it covers this route) and the public host `<old>.localhost` stops resolving while `<new>.localhost` serves the live version.

- [ ] **Step 1: Failing tests:** rename trims, rejects empty/101 chars, other tenant 404; change subdomain on store-b3 (no subdomain) → job done, store resolves at the new host, run `{kind:'subdomain', subdomain:{from:'', to:…}}`; change on store-b1 → old host resolves to null, new host to store-b1; taken → 409; same → 409; invalid → 400; busy (migration running) → 409; template → 400; `failAt: 'release_subdomain'` → job failed, retry → done; rollback → 409; other tenant → 404; 401 without a token.
- [ ] **Step 2: Implement**, then `npm test` and `npm run typecheck` in `poc/`. Expected: pass. Playwright only if e2e-read shapes change (shifted-port copy, as before).
- [ ] **Step 3: Commit** `Rename a store and change its subdomain with a job`.

### Task 13: Store page tabs

The store page becomes three tabs, in this order: `Основна інформація`, `Сторінки`, `Історія`. The header (name, subdomain, «Відкрити сайт», «Переглянути чернетку», «Опублікувати») stays above the tabs on every tab.

**Files (worktree `meta4-storefront-poc`, under `apps/storefront-cms/`):** `src/api/types.ts`; `lowcode/src/shared.ts`, `lowcode/src/store.ts`, `lowcode/src/history.ts`, new `lowcode/src/info.ts`, their scripts, `lowcode/src/stores.ts` and `lowcode/src/jobs.ts` (labels), `lowcode/overrides.json`, `lowcode/pages/*.json`, `lowcode/README.md`; install the built pages and `overrides.json` entries into the shell overrides (copy only).

**Interfaces:** consumes Task 12 (`PATCH /api/stores/:id`, `POST /api/stores/:id/subdomain`, history/runs `subdomain`), `POST /api/stores/:id/migrate`.

- [ ] **Step 1: Routes:** `storefront/:storeId/info` (new `info.json`), `storefront/:storeId` stays «Сторінки», `storefront/:storeId/history` stays «Історія»; a tab strip like the stores section's `navTabs` switches between them. The store card's ✎ opens «Сторінки», ⓘ opens «Історія» as today; the store card gets no new button.
- [ ] **Step 2: «Основна інформація»:** rows `Назва` (input + `Зберегти`, disabled when unchanged or empty), `Піддомен` (input with suffix `.localhost` + `Змінити`, helper `Стара адреса перестане працювати`; for a store without a subdomain the helper is `Магазину не призначено піддомен` and the button is `Призначити`; while the subdomain job runs the row shows its steps and the button is disabled; a failed job shows its error and `Повторити`), `Розміщення` (tier badge + `Перевести`, the same move modal as on the stores page — move the modal builder into `shared.ts` so both pages use one), `Шаблон`, `Поточна версія`, `Створено`, `Оновлено`.
- [ ] **Step 3: Labels everywhere:** kind `Зміна піддомену`, done status `Змінено`, step `Звільнення старої адреси` (`assign_subdomain` keeps `Призначення піддомену`); history and jobs cards show `<from or —> → <to>` for subdomain runs.
- [ ] **Step 4: Build, validate, render** all pages against the scratch mock extended with the new endpoints. Expected: `no problems`; info tab renders for store-b1 and store-b3.
- [ ] **Step 5: Install** pages and the new override entry, update the README rows, commit in the worktree `Split the store page into tabs and edit its name and subdomain`.

### Task 15: One page for the storefront section

The section tabs «Магазини / Завдання / Блоки / Агент» are three separate pages (`storefront`, `storefront/jobs`, `storefront/blocks`), so the whole page redraws on every switch. They become one page with the active tab kept in `?tab=`, like the store page.

**Files (worktree `meta4-storefront-poc`, under `apps/storefront-cms/lowcode/`):** `src/stores.ts`, `src/jobs.ts`, `src/blocks.ts`, their scripts, `src/shared.ts`, `overrides.json`, `pages/*.json`, `README.md`; install into the shell overrides (copy only).

- [ ] **Step 1:** One page `storefront` → `pages/stores.json` with the shared header (title `Вітрина`, «Створити магазин» visible on the stores tab only), the section tab strip and three tab bodies: `?tab=stores` (default for a missing or unknown value), `?tab=jobs`, `?tab=blocks`. `Агент` stays a tab entry that opens the React remote in a new tab, as today, and never becomes the active tab. Switching writes `tab` with `app.setSearchParams({ tab }, { replace: true })`, keeps `user`, and does not navigate.
- [ ] **Step 2:** Each tab's data loads when the tab is first opened; polling (jobs) runs only while its tab is visible and survives `'aborted'` results; stores and jobs reload after a create, migrate, retry or rollback as today.
- [ ] **Step 3:** Remove the routes `storefront/jobs` and `storefront/blocks` and the pages `jobs.json`, `blocks.json` (also in the shell overrides). Every link that pointed at them now uses `storefront?tab=jobs|blocks` (store page, create flow, README).
- [ ] **Step 4:** Build, validate, render each tab for user-b; check switching keeps `user` and writes `tab`, a reload opens the same tab. Install and commit `Show the storefront section as one page with tabs`.

## Part 2: Websites, not only stores

Source: three design notes pasted by the user (rename «Магазини» to «Сайти»; template categories; a deployment profile per template: static-edge for landings, Next.js shared or dedicated for stores). Recommended path of the notes: start with cache policy per profile on the shared Next.js pool, move static sites to an exported bucket later. The PoC already caches the public pages with `unstable_cache` and the tag `store:<id>`, purged on publish, so the first step is mostly a profile in the data and an HTTP cache policy; no static export is built here.

**Decisions (rulings, provisional):**
- Data and API keep `stores` / `storeId`; only UI copy says «сайт». Cost if wrong: a later rename of the API.
- `Store.serveType: 'dynamic' | 'static'`, default `'dynamic'` for old state files (every seeded store stays dynamic). A template carries a `serveType`; a provisioned store inherits it. `Store.tier` stays; a `static` site is always `'shared'` (it has no pool of its own).
- `DeploymentProfile = 'static-edge' | 'dynamic-shared' | 'dynamic-dedicated'`, derived: static → `static-edge`; dynamic + shared → `dynamic-shared`; dynamic + dedicated → `dynamic-dedicated`. Not stored. (Ruling: profile names follow the serve type instead of «commerce» — one vocabulary; cost if wrong: a rename.)
- Upgrade only one way: a static site becomes dynamic (`Увімкнути функції магазину`); a dynamic one never becomes static (409).
- Out of scope: static export to a bucket, the Puck editor, the AI agent and voice input, auto-detecting commerce blocks in an empty site, the React `storefront-cms` remote copy (it keeps saying «магазин»), the design artifact (offered afterwards).

### Task 16: Serve type and deployment profile in the PoC

**Files:** `poc/packages/data/src/types.ts`, `seed.ts`, `mock-data.ts`, `jobs.ts` (provision), history module if run kinds change, tests; `poc/apps/storefront/src/app/api/provision/route.ts`, `.../api/templates` route, `.../api/stores/[storeId]/route.ts` (PATCH), `.../migrate/route.ts`, `src/proxy.ts` (cache headers) and their tests.

**Interfaces:**
- Produces: `ServeType`, `DeploymentProfile`, `profileOf(store): DeploymentProfile`; `Store.serveType`; `StoreSummary.serveType` and `StoreSummary.profile`; template list items `{ id, name, serveType }` (add to the current shape); run kind `'convert'` (single step `convert`, done at once) with label data only, no job.
- `POST /api/provision` accepts the same body; `serveType` comes from the template; `tier: 'dedicated'` with a `static` template → 400 `A static site has no dedicated pool`.
- `POST /api/stores/:id/migrate` on a `static` store → 409 `A static site runs on the static edge`.
- `PATCH /api/stores/:id` body `{ serveType: 'dynamic' }` upgrades a static site (409 for one that is already dynamic, 400 for any other value; may be combined with `name` in one body); it writes a `convert` run (`by`, `startedAt`, status `done`) and revalidates `store:<id>`.
- Seed: three new templates `tpl-business` «Бізнес та послуги», `tpl-landing` «Лендінг», `tpl-empty` «Порожній сайт», all `serveType: 'static'`, with 1–3 pages each built from existing blocks (`tpl-empty`: one `home` page with a single text/banner block); the existing two stay `dynamic`. One seeded static site for tenant B: `site-b4` «Сайт-візитка» from `tpl-business`, published once (2 versions is fine), tier shared. Keep seeded store-b1..b3 as they are.
- Public pages (`/sites/<host>/…`): add a `Cache-Control` by profile of the store the host resolves to — `static-edge`: `public, s-maxage=31536000, stale-while-revalidate=86400`; `dynamic-*`: `public, s-maxage=60, stale-while-revalidate=300`; plus `Cache-Tag: store:<id>` for CDN purging. Preview/editor/blocks paths keep `no-store`. If Next cannot set it where the host is resolved, set it in `src/proxy.ts` after the resolution it already does, and say so in the report.

- [ ] **Step 1: Failing tests:** profile derivation for all three cases; old state files normalize `serveType: 'dynamic'`; provision from a static template gives a `static` store with tier shared and rejects `dedicated`; migrate on a static site → 409; PATCH upgrade → dynamic, one `convert` run in history/`/api/runs`, store tag revalidated, second upgrade → 409, other tenant 403, 401 without a token; template list carries `serveType`; seed has the three static templates and `site-b4`; cache headers per profile on a resolved host and `no-store` on preview paths.
- [ ] **Step 2: Implement**, `npm test` and `npm run typecheck` in `poc/` pass; Playwright only if e2e-read shapes change (shifted-port copy).
- [ ] **Step 3: Commit** `Add site type and deployment profile`.

### Task 17: Sites in the low-code UI

**Files (worktree copy `wt-tabs`, under `apps/storefront-cms/`):** `src/api/types.ts`; `lowcode/src/stores.ts`, `store.ts`, `info.ts`, `history.ts`, `jobs.ts`, `shared.ts` and their scripts, `lowcode/README.md`; install built pages (copy only).

**Interfaces:** consumes Task 16 (`serveType`, `profile` on summaries and templates, `PATCH /api/stores/:id { serveType: 'dynamic' }`, run kind `convert`).

- [ ] **Step 1: Copy.** UI says «сайт» everywhere on the low-code pages: tab `Сайти`, button `Створити сайт`, modal `Новий сайт`, `Назва сайту`, `Видалити сайт?`, empty/search texts, breadcrumbs, jobs/history card titles (`Сайт <id>`), the move modal and the info rows; the kind `Створення магазину` becomes `Створення сайту`. Page title stays `Вітрина`. Keep a copy table in the report.
- [ ] **Step 2: Create modal.** Template gallery grouped by tabs `Усі | Інтернет-магазини | Лендінги та сайти`; each template card shows a micro-badge (`Кошик і каталог` for `dynamic`, `Статична сторінка` for `static`); under the gallery a summary line for the chosen template: dynamic → `Режим роботи: динамічний магазин (Next.js • Спільний пул). Підтримує кошик, фільтри та живі залишки.` with the existing tier picker as `Змінити на виділений сервер`; static → `Режим роботи: швидка статика (Static CDN). Миттєве завантаження з кешу без окремого сервера.` and no tier picker (tier sent as `shared`).
- [ ] **Step 3: Cards, info tab, history.** Card row `Режим хостингу`: `Static CDN` (neutral badge) or `Next.js • Спільний пул` / `Next.js • Виділений пул`; the move (swap) button is hidden for static sites. Info tab row `Розміщення` for a static site: badge `Static CDN` and button `Увімкнути функції магазину` (confirm dialog: `Сайт стане магазином і працюватиме на Next.js у спільному пулі. Повернути назад не можна.`, then PATCH, reload); for a dynamic one as today. History and jobs cards for `convert` runs: kind `Увімкнення функцій магазину`, status `Увімкнено`, step `Перемикання режиму`.
- [ ] **Step 4: Build, validate, render** stores, store (each tab) and jobs for a dynamic store, a static site and the create modal against the scratch mock extended with `serveType`/`profile`, the new templates and `site-b4`; look at the screenshots. Expected: `no problems`.
- [ ] **Step 5: Install and commit** (copy into the meta4 page-overrides; commit in the scratch worktree on top of its HEAD) `Show websites and their hosting mode on the low-code pages`.

### Local run (controller)

After Tasks 16 and 17: back up and regenerate `poc/.data/state.json` from the new seed, check the running `next dev` on 3100 serves the new templates, the site `site-b4` and the cache headers (`curl -I` on `site-b4.localhost:3100`), and tell the user which pages to open.
