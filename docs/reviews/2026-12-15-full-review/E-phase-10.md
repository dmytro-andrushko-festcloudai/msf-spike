# Review E: phase 10 "Site settings" (9974c9a..1a5dac9, plus uncommitted Meta4 files)

Read-only. Paths are relative to the repo unless they start with `meta4/`, which is `/Users/dmytroandrushko/fest/meta4/apps/storefront-cms/lowcode`. Not run: tests, the Meta4 build (my attempt to rebuild `store.json` failed, so I did not check that `pages/store.json` is current).

## 1. CLAUDE.md lists

### Security first
No violation found. What I checked and confirmed:
- Settings have no code field. `settings-rules.ts:160-185` allows listed keys at every level, and uses `Object.hasOwn` to reject `__proto__`.
- ID regexes match the plan (`block-schema/src/site-settings.ts`). The layout and `analyticsPlan` re-check the IDs. The IDs reach the browser as `data-msf-*` attributes (`analytics-templates.ts`), and the loader re-checks them.
- Third-party scripts load only after a stored `granted` (`analytics-loader.tsx:36-45`). Hosts are fixed.
- The proxy reads the live settings and answers 503 before any redirect (`proxy.ts:62-70`). `Retry-After` is 3600, `Cache-Control` is `no-store`, there is no `Cache-Tag`, and the CSP is the exact string from the plan. The outer proxy no longer overwrites the CSP.
- `form-post.ts`, `orders/route.ts` and `blocks/products/route.ts` refuse while the site is closed.
- Tenant comes from the token in `settings-options/route.ts`.
- The currency change is blocked once the site has orders (`mock-data.ts`).
- The CSV time zone goes through `isTimeZone` and falls back to UTC.

Security findings (all recorded as gaps, or minor):
- S1 (Minor). The "type the site name to delete" confirmation exists only in the Meta4 client (`meta4/src/scripts/settingsDanger.txt`). The server does not enforce it. `docs/product-requirements.md` §8.1 says so. The phase 10 plan does not (see P2 below), and its Security section reads as if the confirmation is a protection ("Видалення сайту: лише з підтвердженням назвою", plan line 70).
- S2 (Minor, known). No `script-src` (plan gap 6). But plan decision 10 (line 51) and the Security section (line 62) promise "тест вітрини рахує всі `<script>`", while gap 6 and 10.5 deviation 4 say that test does not exist. Only the layout markup is checked for `<script`.
- S3 (Minor). `settingsOrDefault` keeps `timeZone` and `currency` from stored state as any string (`settings-rules.ts:56-58`). CSV re-checks the zone, but a hand-edited currency string is not re-checked on read. Low risk.

### Usable by non-technical people
- U1 (Important, overclaim). Plan gap 3 (line 255) says "CMS каже «may take a few minutes»", and 10.2 gap (б) says the CMS "мусить сказати" it. No such text exists in `meta4/src/settings.ts` or `settingsTechnical.txt` (grep "minute" finds nothing). The maintenance card says only "Visitors see this message after you publish". So after switching maintenance on, the owner is not told about the cache delay. Fix: add the sentence in the CMS, or correct the plan.
- U2 (Minor). The CMS hint "If you leave it empty, visitors see: “We are updating the site. Please come back a little later.”" (`meta4/src/settings.ts` ~1040) and the placeholder are always English. The code shows a `uk` or `pl` default text for sites whose default language is uk or pl (`maintenance-texts.ts`, plan 10.2 deviation 1). The hint is wrong for those sites.
- U3 (Minor). The maintenance message is a textarea (`type: 'textarea'`), but a line break is rejected ("must be one line of plain text"; the server's `CONTROL` regex includes `\n`). The CSS `white-space: pre-line` in `maintenance.ts` therefore never takes effect. Pick one: allow `\n` in the message, or use a single-line input.
- U4 (Minor, known, gap 13). Errors show in the card row and in an alert, not next to the field (the plan's usability bullet promises "біля поля"). Maintenance mode saves without a confirmation. Nothing was clicked in a browser.
- U5 (Minor). `docs/product-requirements.md` §8.2 lists Settings sections as "General, SEO, Analytics, Localization, Maintenance and 404, Danger zone". The code also has Branding, Shop and Domains (`meta4/src/scripts/settings.txt:1-11`).
- U6 (Minor). The Time zone hint is `{{ settingsGeneral.zoneNote }}`. I did not read its text, so I cannot confirm that plan line 45 "Used for dates in exported files" is shown.

## 2. Mismatches

### Plan <-> Code
1. (Minor) The plan's "Files" list (line 95) names `tree-rules.ts`, `lib/cache-policy.ts`, `lib/seo.ts`, `lib/consent.ts`, `app/api/stores/[storeId]/route.ts` and `lib/render-page.tsx`. `tree-rules.ts`, `cache-policy.ts`, `seo.ts` and `stores/[storeId]/route.ts` are not in the diff. The `consent.ts` move to `blocks/src/consent/` is recorded in 10.4 deviation 1. The others have no record. The behavior still holds: `site.*` is accepted by the schema, and `layout-blocks.test.ts:292-295` shows the tree rules accept it. Fix the plan: say the schema covers it.
2. (Minor) The plan's "Files" list says `Text.source` handling goes into the `BlockContext` as `site`. The code passes `site` as a prop of `Text` (`text.tsx`). The result block says "передається лише в Text". No real mismatch.
3. (Minor) The CSV deviation is recorded. For a site with a zone UTC set explicitly, the code adds a second "Received (UTC)" column that duplicates the first (`forms-api.ts`). This is not mentioned in the plan or the docs.
4. (Minor) Plan decision 4 says "відсутнє означає «UTC»". The code adds no column when the zone is unset. Recorded in 10.3 deviation 2. Decision 4 itself was not updated.
5. Everything else I compared matches exactly: Retry-After 3600; `Max-Age` 15552000 (180 days); cookie `msf_consent` with `Path=/`, `SameSite=Lax`, `Secure` on https; CSP `default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'`; 53 zones; `MAINTENANCE_TEXT_MAX` 300; the four ID regexes; the 409 text for currency; route `GET /api/stores/:id/settings-options` returning `{timeZones, currencies}`; `Unknown settings.analytics key "__proto__"`.

### Docs <-> Code
6. (Important) `docs/architecture.md:119` (the `PATCH /api/stores/:id` row) still says `{ settings: { seo: {...} } }` and "хоча б одне поле обов'язкове". The code accepts `currency`, `timeZone`, `contact`, `analytics` and `maintenance` (`settings-rules.ts:160-185`). `architecture.md:192`, added by this phase, contradicts it. Change the row.
7. (Important) `docs/architecture.md:227` describes the Meta4 Settings tab as "Брендинг, SEO, Shop; інші розділи ... ще не збудовані". Phase 10 built General, Domains, Analytics, Localization, Maintenance and 404, and Danger zone. The Languages tab is also missing from this line, though `architecture.md:190` describes it.
8. (Important) No row for `GET /api/stores/:id/settings-options` in the `docs/architecture.md` route table. It is mentioned only in prose at line 192.
9. (Minor) `docs/architecture.md:37` (the `Store` row) says `settings` is `{ seo }`. `docs/data-model.md:165` says `PublishVersion.settings` is `{ seo }`. `docs/data-model.md:420` lists only `seo`. Update all three to the new shape.
10. (Minor) `docs/data-model.md:556` says `timeZone` is "`UTC` when unset". The code adds no time-zone column when it is unset (`forms-api.ts`). `docs/architecture.md:196` says "a second column" without that condition.
11. (Minor) `docs/architecture.md:193` and `docs/product-requirements.md:117` say a closed site answers "every path" or "every address". `/media`, `/_next`, `/_preview` and `/_blocks` pass through, and `/api/*` is token-guarded. `architecture.md` says this; `product-requirements.md` does not.
12. (Minor) `meta4/README.md:8` ("six tabs ... settings: branding colours, SEO and the shop switch") and `meta4/README.md:137` ("Only these sections are built") are stale. The plan records this (10.6 result, gap 13).

### Plan <-> Docs
13. (Important) The protection table cites `stores-api.test.ts` for site deletion by the owner's tenant only (plan line 239) and for tenant isolation (line 227). `app/api/stores/stores-api.test.ts` tests only pages (DELETE of pages, PUT of pages). The real DELETE-site tests are in `app/api/stores/history-api.test.ts:103-125`. Fix the plan.
14. (Minor) The table row "Контакти ..." (line 233) cites `block-schema/src/tree-rules.test.ts`. That file has no `site.*` test. The relevant tests are in `primitives.test.ts:328-330` and `layout-blocks.test.ts:292-295`.
15. (Minor) Plan gap 3 (line 255) says the CMS shows "may take a few minutes" (see U1).
16. (Minor) The plan states the typed-name confirmation as a protection (line 70). `product-requirements.md:122` says it is client-only and not verified. Add that to the plan's known gaps (same as S1).
17. (Minor) Plan gap 13 and `product-requirements.md` §8.1 agree on the unclicked Meta4 tab. Plan decision 10 ("тест вітрини рахує всі `<script>`") disagrees with plan gap 6 (see S2).
18. Counts I checked: test files cited all exist except the corrections above; test count 3943 and 186 files are consistent across 10.5, 10.7 and "Результати перевірок"; the 8 e2e tests match (4 in each spec). 10.1 "3770" and 10.2 "було 3807" are consistent.

### Docs <-> Docs
19. (Important) `docs/superpowers/plans/2026-12-14-site-admin-v2.md` task 4 (lines ~119-127): the checkboxes stay `[ ]`, and the text still says General fields are "disabled з «Coming with site settings»" and Analytics/Localization/Maintenance are "disabled з «Coming later»". The phase 10 note a few lines above, and the code, say they are built and enabled. The same task's Security bullet requires a 403 for a non-owner, while the phase 10 note says that test is impossible. Change `site-admin-v2.md`: mark the task as partly done and rewrite the bullets.
20. (Minor) `site-admin-v2.md` "Global constraints" line 25 lists sections "General, SEO and social, Domains, Analytics, Localization, Maintenance and 404, Danger zone" with `?section=` values. The code has Branding and Shop as sections as well and no `?section=`. `docs/product-requirements.md` §8.2 uses "SEO", not "SEO and social". Use one list; the plan 10 (decision 12) is the source of truth for what exists.
21. (Minor) `docs/product-requirements.md` §5 row "SEO на магазин" still lists "GTM, валюта" as needed. §8 says these are done.
22. (Minor) `docs/roadmap.md:24` still lists "розділи Settings за планом адмінки v2" as future work, without saying what phase 10 built.
23. (Minor) The plan's decision 11 refers to "прогалина 3" of 9.7 and its gap 1 refers to "відкрите питання 6". Phase 9 numbers it as gap 3 (`phase-9-languages.md:256`, 279), so the plan's gap list should say gap 3, not question 6, or mention both.
24. (Minor) `docs/README.md:9` describes `product-requirements.md` without the new §7 and §8.

## 3. Other issues
- Critical: none.
- Important: items 6, 7, 8, 13, 19 and U1 above.
- Minor: the rest.

## 4. Strengths
- Closed lists, exact patterns, an allow-list at every level and re-checking at the point of use; every defence has a named test.
- The 503 sits before the locale redirect and covers the public POST routes.
- Consent is read in the browser, so the HTML stays the same for everyone and cacheable.
- The plan lists its deviations and known gaps candidly (client-only delete confirmation excepted).

## 5. Declined to judge
- Exact correctness of the Pixel stub against Meta's real `fbevents.js`: not loadable here; the plan says it was compared with the standard snippet.
- Whether `unstable_cache` in the layout resets on `revalidateTag` in a real deployment: needs a running build.
- Visual quality of the banner and the Meta4 screens: no browser run (the plan admits this).
- Whether `meta4/pages/store.json` matches the source: my rebuild failed to run, so unverified.
- Time zone label text (`Kyiv (Europe)`) as a good label: a taste call.
- Contrast and focus ring of the banner: needs rendering (plan gap 12).
- Test counts (3943, 128 jest): not re-run per the instructions.
- Whether the CDN purges by tag: outside the repo.

## 6. Assessment
Ready to merge? With fixes. The code matches the plan on every exact value I checked and the defences hold. The docs have stale statements in `architecture.md` (PATCH row, Meta4 tab row, route table), the site-admin plan task 4 contradicts the built state, and the plan's protection table cites two wrong test files and one CMS sentence that does not exist.
