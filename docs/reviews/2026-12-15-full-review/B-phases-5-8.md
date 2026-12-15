# Review B: phases 5-8 (shop blocks, cleanup, sections, forms) and the shop/orders/forms docs

Scope: plans `2026-12-10-shop-poc`, `2026-12-11-block-tabs-shop-blocks-price`, `2026-12-15-phase-5..8`, plus the shop, orders, sections and forms parts of `docs/architecture.md`, `data-model.md`, `product-requirements.md`, `catalog.md`, `roadmap.md`, `agent.md` and `docs/decisions`. Read-only; no tests were run. Paths are relative to the repository root; `poc/` is the code.

What was checked and agrees with the plans (no finding): `Form` schema and tree rules (`poc/packages/block-schema/src/form-blocks.ts`, `tree-rules.ts:90-175`: one Send button, 1-20 fields, 5 forms per page, no nesting, unique names, fixed `action`); `PagePath` allows only `/` or `/slug`; `forms.ts` retention 365 days, 2000/5000 limits, referrer without query, UA 200 chars, no IP; owner routes and their 400 on missing `confirm`; CSV formula guard (`forms-api.ts:27-34`); honeypot gives `SPAM` with empty content; order total and price come from the server; `quantityFrom` 1-99, `MAX_RECENT = 12`, `PRODUCT_LIST_MAX_CARDS = 200`; the section trees and padding values in phase 7; the removed block types are gone from code (only rejection tests remain).

## Security first

1. **Important. The form IP limit can be bypassed.** `poc/apps/storefront/src/lib/form-post.ts:104-106` keys the 5-per-10-minutes limit on the first value of `X-Forwarded-For`. That value is client-supplied (a proxy that appends leaves the client's own entry first). A bot that sends a new header on every request gets unlimited submissions up to the per-form cap of 200 per day. That cap can then be used up by one bot, which blocks real visitors for the rest of the day. The plan notes the proxy caveat (phase-8 plan line 180), but `docs/architecture.md:160` and `:184` say only "limits live in process memory" and do not say the IP is trusted from the header.
2. **Important. `POST /api/shop/orders` has no rate limit and no same-origin check; it stores a name and a phone number with no stated retention or deletion.**
   - Code: `poc/apps/storefront/src/app/api/shop/orders/route.ts:10-24` has no limiter and no `Sec-Fetch-Site` or `Origin` check.
   - Docs: `docs/architecture.md:185` says "Same-origin POST ... passes proxy". The phase-8 plan (line 53) assumed the order route had an Origin check in `proxy.ts`; the 8.3 result (line 126) admits it has none. `docs/product-requirements.md:96` (§6) lists "rate limit, CSRF for checkout" as a requirement. `docs/product-requirements.md` §0.1 and `CLAUDE.md` require retention and deletion of personal data (orders included) to be defined before launch. Only form submissions have this (12 months, `FORM_RETENTION_DAYS`); the `Order` rows keep `customer.name` and `customer.phone` forever (`poc/packages/data/src/mock-data.ts:1577-1589`, no purge).
   - Fix: add a limiter and the same-origin check to the orders route, or record both as open gaps in `architecture.md`; define order retention in `product-requirements.md`.
3. **Important. Page duplication keeps the form `id`, which is the form's identity on the server.**
   - Code: `pages.duplicate` (`poc/packages/data/src/mock-data.ts:1189-1203`) does `clone(source.data)` with the same block ids. Both pages then have a `Form` with the same id. `findForm` (`mock-data.ts:610-621`) takes `found[0]` for that key.
   - Effect: the second page's form is validated against the first page's field list, the visitor is sent back to the first page, and submissions of the two forms are mixed in one list.
   - Plan: phase-8 plan line 194 (review focus 6) says "ids of new blocks are issued by the editor on insert" and only admits there is no test. That does not cover server-side duplication. Fix the code (new ids on duplicate, or reject two forms with one key at publish) and the plan text.
4. **Important. The ready contact form's consent checkbox has no link to a privacy policy.** Phase-8 plan decision 5 (line 37) says "consent checkbox (with a link to the policy, required)". `poc/packages/blocks/src/sections/contact-section.ts` and `poc/packages/data/src/content-blocks.ts:95` produce a checkbox with `label` and `required` only; `linkLabel` and `href`, which `Checkbox` supports (`form-blocks.ts:145-148`), are not set. For a block that collects personal data, the consent text has nothing to read. The 8.5 result does not record this as a deviation.
5. **Minor. The Sec-Fetch-Site check accepts `none` too.** `form-post.ts:34` accepts `same-origin` and `none`. The plan (line 154) and `architecture.md:160` say only `same-origin` is accepted. `none` is harmless for a POST (a cross-site form post is `cross-site`), so fix the docs.
6. **Minor. The body is read in full before the 32 KB check when there is no `Content-Length`.** `form-post.ts:43-48` does `await req.text()` first and checks the size afterwards. The plan says "rejected before parsing"; that holds, but the memory is already spent for a chunked request.
7. **Minor. The stored `referrer` is practically always empty.** The site sends `Referrer-Policy: no-referrer` (`poc/apps/storefront/src/proxy.ts:145`; the phase-8 plan says the same at line 154), so the browser sends no `Referer` on the form post. The `referrer` metadata that the docs and plan list (`data-model.md:265`, `architecture.md:184`) will not be filled by browsers. Say so in the docs or drop the field.
8. **Minor. Export and delete are not journalled.** Phase-8 plan decision 8 (line 40) promises that export and delete go to a journal without values; 8.4 (line 142) and the review (line 186) record that no journal exists. `product-requirements.md` §0.1 does not mention the journal, so it is only the plan. Recorded, still open.
9. **Minor. The Meta4 Submissions tab is not built (8.6 skipped).** Owners see submissions only through the API. This is recorded in the plan (8.6, 8.7 and the review), and `roadmap.md:24` lists "Design and Submissions tabs" as open, so the claims agree.

## Usable by non-technical people

1. **Important. A visitor at checkout sees raw server codes.** `poc/apps/storefront/src/app/sites/[host]/checkout/checkout-view.tsx:44` shows `body.error` as is. The server answers `Invalid name`, `Invalid phone`, `Invalid lines`, `Invalid productId` (`poc/packages/data/src/shop.ts:170-178`). They are English, not localized, not next to the field, and do not say how to fix it (`product-requirements.md` §0.2: errors in plain language next to the field). The form route does this properly (`Enter an email like name@example.com`).
2. **Minor. The hint "The form sends messages only on the published site" appears only on the editor canvas.** `poc/packages/editor/src/canvas.css:73-88` targets `[data-puck-preview] [data-form]`, and `data-form` is set only when `editor` is true (`blocks/src/form/form.tsx:35`). `PagePreview` (`packages/editor/src/page-preview.tsx:17-45`) renders a normal form with no hint and blocks the submit silently. The phase-8 plan (line 62) promises the hint "in the editor and the preview".
3. **Minor. The empty header menu has no "Add a link here" label.** Phase-6 plan usability (line 45) promises it for an empty `nav`; no such string exists in `poc/`. The button is also called "Hide header on this page" in the plan (lines 44, 97 and 103), while the code has the toggle "Show header" (`poc/packages/blocks/src/config.tsx:263`) and the architecture doc says "Show header / Show footer" (`architecture.md:188`).
4. **Minor. Redirect page is typed, not chosen.** "After sending go to" is a text field with `/thanks`. Recorded in 8.5 (line 157) and in the review. A non-technical owner has to know the address.
5. **Minor. Section names for the owner are inconsistent.** The 8.5 result calls the new section "Contact form section" while the plan calls it "Contact form" (decision 5). The type is `ContactSection`. Only a naming gap.

## Mismatches

### Plan <-> Code

1. **Important.** `docs/superpowers/plans/2026-12-11-block-tabs-shop-blocks-price.md`: every checkbox is `[ ]` and the plan has no "superseded" note, but part of it was built and part replaced.
   - Built, differently: Task 2 (price as a record). `poc/packages/data/src/prices.ts:49-58` has no platform fallback and no `priceSource`; the platform price is copied once at import. The plan (lines 74-77, 91, 93) specifies an override over the platform price and `price: null` to reset to the platform price. The code throws `A product needs a price` (`prices.ts:76`). `seed.ts:44` and `types.ts:217` still carry the old comment "without one a linked product shows the platform's".
   - Replaced by palette v2: Tasks 4-8 (`blockPanels`, three tabs, `ProductList` as `Stack` with slot, `SHOP_SECTION_TYPES`). No `block-panels.tsx` exists in `poc/packages/editor/src`.
   - Fix: mark the plan as partly done and partly superseded, with the deviation in Task 2.
2. **Important.** `docs/superpowers/plans/2026-12-15-phase-6-cleanup.md:97` marks `[x]` "e2e: the link is added by dragging into `nav`", while the 6.3 result (line 104) says it is not covered. `poc/packages/editor/e2e/site-layout.spec.ts` has three tests and none drags a link. Uncheck the item or add the test.
3. **Minor.** `docs/superpowers/plans/2026-12-10-shop-poc.md`: Tasks 1-5 are `[x]` but name files and behaviour that no longer exist: `app/sites/[host]/p/[productId]/page.tsx` (the route is `products/[productId]`), `ProductGrid`, `Store.collectionId === ''` as "not a shop" (now `shopEnabled`), a shared content layer, `catalogId` on the site. Step 5 of Task 5 and Tasks 6-8 are `[ ]` although the docs of Task 8 were updated and the Meta4 Orders tab was removed (`catalog.md:187`). The plan has no superseded note. `docs/catalog.md:167` still links to it as "the implementation plan".
4. **Minor.** `docs/superpowers/plans/2026-12-15-phase-8-forms.md:47` says the seventh submission within 10 minutes is refused; the limit is 5 (line 38; `app/api/forms/[formId]/route.ts:9`), so the sixth.
5. **Minor.** Phase-7 plan says "five sections" and "no new sections" (lines 5, 33); phase 8 adds `ContactSection` (`sections.ts:5`, six). Recorded in phase 8 (line 155) and `blocks.test.ts:22` and `sections.spec.ts:6` say six, but phase-7 line 89 ("Add offers five sections") is now false and the plan has no note. Same for the counts in the phase-8 result at line 92 ("29 blocks") against 31 now (`blocks-palette-v2.md:44`); these are dated snapshots, so only informational.
6. **Minor.** Phase-8 plan decision 3 says `redirectTo` is checked for existence "on save" and 8.1 postpones it to 8.2; 8.2 does it (`mock-data.ts:585-587`). Consistent; no action. The "Form name" label and the page chooser for `redirectTo` were not built (8.5, line 157). Recorded.

### Docs <-> Code

7. **Important.** `docs/architecture.md` data model table (lines 36-47) has no `FormSubmission` and no `ProductPrice` rows; the `StoreProduct` row (line 46) says own products have `price` (it is a `ProductPrice` record, `types.ts:200-218`); the `Order` row (line 47) omits `token` (used by `/order/<token>`, `mock-data.ts:1566`); line 57 lists `State` without `productPrices` and `deletedPages` (`seed.ts:32-49`). Fix the doc.
8. **Important.** `docs/catalog.md:3` says "Product and cart pages and admin screens are not there yet"; §7 (line 159) and §8 (lines 165-187) say they exist. `catalog.md:165` says the e2e "was not run" (stale); `catalog.md:177` ("Product grid ... Deferred: carousel") is stale: `ProductList` is the block name and has `layout: carousel` and `source: recent` (`shop-blocks.ts`). `catalog.md:127` (the `StoreProduct` table) lists `price` as a field, same as item 7.
9. **Minor.** `docs/data-model.md:265` lists `metadata` as "(referrer, utm, userAgent)" and then says only `referrer` and `userAgent`; `utm` is not stored (`forms.ts:136-141`). The same line says `page` (null), while the PoC stores the page slug (`FormSubmission.pageSlug`, `types.ts:324`), and the PoC-to-schema mapping table (around lines 423-429) has no `FormSubmission` row.
10. **Minor.** `docs/agent.md:63` still mentions "the `Header` and `Footer` blocks of other pages"; those types were removed in 6.3 (the layout is now the `site-header` and `site-footer` ids, `architecture.md:188`).
11. **Minor.** `docs/architecture.md:3` and `docs/roadmap.md:3` are dated 2026-12-11 although they contain 12-15 content (forms, settings, languages). `roadmap.md` phase 0 still says "7 blocks" and phase 3 says "grid with per-site visibility"; the forms work is not recorded in the roadmap phase table at all (only the open Submissions tab at line 24).
12. **Minor.** `docs/architecture.md:160` states "`Sec-Fetch-Site` must be `same-origin`"; the code also accepts `none` (see Security 5). `architecture.md:184` and `data-model.md:265` list `referrer` as stored (see Security 7).

### Plan <-> Docs

13. **Minor.** Phase-8 plan line 20 and 8.4 say the Meta4 tab consumes the contract; `product-requirements.md` §0.1 says only "members of the site's workgroup" see submissions, `data-model.md:265` says the same. The PoC lets any member of the tenant read, export and delete (`mock-data.ts:1717`: `assertOwner` is by tenant only). The plan (decision 7, line 39) records this; the two docs do not say that the PoC differs. Add one sentence.
14. **Minor.** The phase-8 plan (line 142, review 186) records the missing journal as open; `architecture.md` does not list it among the gaps.

### Docs <-> Docs

15. **Important.** `docs/superpowers/specs/2026-12-11-lowcode-blocks-ssr-poc.md:25` says "Start after the block tabs, shop blocks and price work ([plan]) are done and reviewed", pointing to the plan in item 1, which will never be completed as written (three tabs and `blockPanels` were replaced by palette v2). The gate can never open. Rewrite it to point at the palette plan.
16. **Minor.** `docs/decisions/0002-content-store.md:24` names the tables `form` / `form_response`; `data-model.md` and the code use `form_submissions` / `FormSubmission`. `docs/decisions/0001-site-editor.md:75` says the `use client` blocks "Faq, ContactForm" work; neither type exists now (a decision record, so mostly history, but the second is not marked as removed).
17. **Minor.** `docs/superpowers/plans/2026-12-15-phase-5-shop-blocks.md:142` (5.5) lists 34 icon files including icons for types removed in phase 6; the repository has 25 (`poc/apps/storefront/public/block-icons`). Dated snapshot, recorded by phase 6; no action unless the plan is meant as current.

## Declined to judge

- Meta4 admin (`fest/meta4/apps/storefront-cms`): the Submissions tab, Products price editing (Task 3 of the 12-11 plan) and the Shop PoC Tasks 6-7. Out of the repository and read-only reading of those files was not part of this scope.
- Test counts in the plan "Результат" blocks (3251, 3316, 3348 ...): later phases changed them and I did not run the suite.
- Whether the e2e runs (editor 69/69, storefront 54/54) happened: not re-run.
- Visual claims (previews checked by eye, the board screenshots): not viewable here.
- `redirectTo` validation in agent-written pages: the schema rejects it, but I did not run an agent flow.

## Summary

- Critical: 0
- Important: 10 (Security 1-4; Usability 1; Plan<->Code 1, 2; Docs<->Code 7, 8; Docs<->Docs 15)
- Minor: 22

Minor = Security 5-9, Usability 2-5, Plan<->Code 3-6, Docs<->Code 9-12, Plan<->Docs 13-14, Docs<->Docs 16-17 (Security 5-9, Usability 2-5, Plan<->Code 3-6, Docs<->Code 9-12, Plan<->Docs 13-14, Docs<->Docs 16-17 = 22).
