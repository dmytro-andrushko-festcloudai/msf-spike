# Full review of all phases, 2026-12-15

A read-only review of the code, the plans and the documentation as of commit `1a5dac9` (branch `feat/fsf-poc-v2`). Five reviewers each took one scope and compared four pairs: plan and code, documentation and code, plan and documentation, documentation and documentation. The detailed reports, with file and line references on both sides, sit next to this file. The numbers below are counts per report, not a deduplicated total. The same defect can appear in two reports.

This is a backlog for later work. Nothing here has been fixed except item 1 below. The findings are unverified claims by the reviewers, except where noted. Check an item against the code before acting on it.

| Report | Scope | Critical | Important | Minor |
| --- | --- | --- | --- | --- |
| [A-phases-0-4.md](A-phases-0-4.md) | Palette, phases 0, 2, 3, 4, catalog, schema | 1 | 7 | 21 |
| [B-phases-5-8.md](B-phases-5-8.md) | Shop, phases 5 to 8 | 0 | 10 | 22 |
| [C-phase-9-admin-early.md](C-phase-9-admin-early.md) | Phase 9, site admin, early plans | 0 | 9 | 23 |
| [D-docs-consistency.md](D-docs-consistency.md) | Documentation against itself | 0 | 8 | about 10 |
| [E-phase-10.md](E-phase-10.md) | Phase 10 and its documents | 0 | 6 | 18 |

## Done

1. **Image metadata was promised but not stripped** (A, Security 1; the one Critical item). CLAUDE.md, the requirements and palette S1 promised removal of EXIF and similar data. The code only checked the format and size. Decision of 2026-12-15: strip at the byte level without decoding, keep the orientation, no pixel limit, no cleaning of files uploaded earlier. The fix and the documentation alignment are recorded in the commits that follow `1a5dac9` ("Strip image metadata…").

## Needs a decision

2. **Shop pages: custom blocks or primitives.** The events-off plan and the project notes say shop pages stay on custom product-aware blocks. The code and `architecture.md` build the product page from primitives (C item 9). Decide which is right, then change the other side.
3. **Pixel limit for images.** Phase 2 decided there is none. Revisit if a decompression-size attack becomes a concern (a 5 MB file can be tens of thousands of pixels wide). See A, Security 1.
4. **Quota and rate limit for uploads** (palette S2). The palette says it exists, the code has none. Build it, or move S2 to "not done" (A, Security 2).

## Security and privacy (Important)

- Form submissions limit: the per-IP limit keys on the first `X-Forwarded-For` value, which a client controls (B, Security 1).
- `POST /api/shop/orders`: no rate limit, no same-origin check, and a stored name and phone without a retention rule (B, Security 2).
- Page duplication keeps the form `id`, which is the form's identity on the server (B, Security 3).
- The canonical address takes its scheme from `x-forwarded-proto`, while a code comment and the docs say nothing but the host comes from the request (C, Security 1).
- Destructive language actions (remove, set default) and site deletion have no permission of their own (C, Security 2; plan phase 9 gap 3). Deleting a site by typed name is checked only in the Meta4 client.
- "Published versions are immutable" is stated in `architecture.md`, `data-model.md`, ADR 0007 and the roadmap, but removing a language rewrites older versions (C, item 12).
- `WebsiteTheme.tokens` (a free CSS-variable map) is still in `data-model.md` and the schema generator, while the implemented theme is closed (A, Security 3).

## Usability (Important)

- Checkout shows raw server codes such as `Invalid phone`, in English and not next to the field (B, Usability 1).
- The ready contact form's consent checkbox has no link to a privacy policy, which the phase 8 plan required (B, Security 4).
- The palette's rules for resilience, accessibility and speed (error boundary around blocks, "load first" and lazy images) are not built and no phase owns them (A, Usability 1).
- A new language can be added but its pages cannot be edited in the admin (known, recorded in the phase 9 plan; C, Usability 1).
- The maintenance card in the Meta4 Settings tab does not say that the change may take a few minutes to show, although the phase 10 plan says it does (E, U1).

## Documentation that disagrees with the code

- `architecture.md`, the Meta4 section: lists an "Orders" tab that does not exist, lacks "Languages", describes Settings as "Branding, SEO, Shop", and says Branding sends `merge: true` (C item 10, D items 4 and 5, E item 7).
- `architecture.md`: the `PATCH /api/stores/:id` row mentions only `seo`; no row for `settings-options` (E items 6 and 8).
- `architecture.md` lines about the theme (sanitizer, four theme keys, `Store.theme` as CSS variables) describe code that no longer exists (A items 14 and 15).
- `architecture.md` data-model table lacks `FormSubmission` and `ProductPrice`, omits `Order.token`, and misdescribes `StoreProduct` (B item 7).
- `data-model.md`: a "Submissions tab in the CMS" that does not exist; `legalEntityId` and `workgroupId` described as PoC fields although the PoC has none (C item 11, D item 7).
- `catalog.md` contradicts itself (line 3 against sections 7 and 8) and has stale statements on the e2e run and the product grid (B item 8).
- `roadmap.md` section 6: "image library: none", "no `alt` field", the old theme, the "Orders" tab (D item 3).

## Plans that disagree with the code or with each other

- The palette header says "not implemented, draft" and mentions uncommitted changes, while phases 0 to 10 are built; its Select, Switcher and Checkbox options differ from phase 3 and the code (A items 16 and 23).
- Phase 0 and phase 2 plans have 46 and 34 unticked boxes, while the README calls them done (D item 8).
- The primitive-blocks plan has only task 1 ticked, though most is built, and ADR 0009 (its task 12) was never written (C item 6).
- The block-tabs plan is all unticked with no "superseded" note (B Plan and Code item 1).
- Phase 6 ticks "e2e: link added by dragging into nav", but no such test exists (B Plan and Code item 2).
- Site-admin plan task 4 still says the General and Analytics sections are disabled, and task 6 names routes (`form-submissions*`) that the code does not have (`forms`, `forms/export`) (E item 19, C item 3).
- The phase 10 protection table cites `stores-api.test.ts` for site deletion, but those tests are in `history-api.test.ts` (E item 13).

## Documentation that disagrees with other documentation

- Stale status lines and branch names: `architecture.md` and `operations/local-dev.md` still say branch `shop-poc` and date 2026-12-11 (D item 1).
- `open-questions/raw-js-and-dynamics.md` still says "no decision", while later documents answered it (D item 6).
- `superpowers/specs/2026-12-11-lowcode-blocks-ssr-poc.md` waits for a plan that will never be completed as written (B item 15).

## Minor

About 94 minor items (wording, stale counts and names, small test gaps) are in the five reports. Triage them when touching the same documents.
