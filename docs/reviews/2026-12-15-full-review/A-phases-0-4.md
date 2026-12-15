# Review A: phases 0-4, catalog, schema, architecture/data-model/requirements (blocks, tokens, media, layout)

Read-only review on branch feat/fsf-poc-v2. Paths are relative to the repo root; `poc/...` is code, `docs/...` is documentation. "Palette" = `docs/superpowers/plans/2026-12-14-blocks-palette-v2.md`.
Checked in code: block-schema (theme-rules, shades, props, actions, tree-rules, layout, custom-css, embed, media-url, form-blocks, layout-blocks, base-blocks, primitives), blocks (config, editor/on-click, style-fields, primitives, dispatch, i18n), data (media-local, shop-pages, locale), storefront (proxy, form-post, media routes), and the Meta4 theme script (read only). The generated schema JSON was re-generated in the scratchpad and is identical to the committed one.

## Security first

1. **CRITICAL: "metadata stripped" is a guarantee the code does not give.** `CLAUDE.md` (section 1, "media from the library (no user SVG, metadata stripped)"), `docs/product-requirements.md:16` ("з видаленням метаданих") and palette S1 (`palette:423`: `complete` removes EXIF/XMP and rejects images over 40 megapixels) all promise it. In code `complete()` only sniffs the header, checks the size and renames the file (`poc/packages/data/src/media-local.ts:135-144`). A grep for exif, xmp, strip and megapixel in `media*.ts`, the media routes and `media-url.ts` finds nothing. The phase 2 plan decided the opposite (`phase-2:30`, `:237`: no pixel limit, the file is never decoded), and its review table has no S1 row. A photo with GPS in its EXIF is therefore served as uploaded from `/media/...`. Fix: either implement stripping (and say how without decoding) or change the three documents to say it is not done. The statement must not stay in CLAUDE.md and the requirements.
2. **IMPORTANT: palette S2 (upload quota per tenant and a rate limit on the signing route) is not in code.** `palette:424` says tests exist. There is no quota and no rate limit in `apps/storefront/src/app/api/stores/[storeId]/media/**` or in `media-local.ts`. The phase 2 plan has no stage or test for it. The only limits are 5 MB per file and the one-time token. A tenant can fill the bucket. Fix the code, or move S2 to "not done" in the palette.
3. **IMPORTANT: `tokens` free-form CSS map in the data model.** `docs/data-model.md:103` and `docs/schema/gen_schema.py:169` (and so the generated JSON) keep `WebsiteTheme.tokens`, "other CSS custom properties ... sanitized before render". The implemented theme is closed (`parseTheme` in `poc/packages/block-schema/src/theme-rules.ts` rejects every extra key; groups, neutrals and a font list only). A free CSS-variable map in the target schema goes against "page data is data only" and against `phase-0:34`. Remove the column from the target model, or specify the allow-list.
4. Checked and correct: `newTab` gives `rel="noopener noreferrer"` (`blocks/src/primitives/click.tsx:27`, `checkbox.tsx:19`); the Iframe allow-list, `sandbox`, `referrerpolicy` and CSP `frame-src` (`embed.ts`, `proxy.ts:140`); the `displayName` limit of 80 with control characters rejected (`props.ts:5,54-64`); the form `Origin` check (`apps/storefront/src/lib/form-post.ts:29-37`, palette S5); `MediaUrl` rejects everything outside the library, built-in assets and the host list; the custom CSS variable allow-list (`custom-css.ts:168`); `ACTION_NAMES`, `GENERAL_METHODS` and the `methodRegistry` types (`actions.ts`).
5. Note on `MediaUrl`: it also accepts the built-in `/block-assets/<name>.svg` (`media-url.ts:11`). The palette ("only an https media host or a relative library path", `palette:73`, `:171`) and the requirement "no user SVG" are still true because tenants cannot upload there, but neither document mentions the third form. Only `docs/architecture.md:218` does.

## Usable by non-technical people

1. **IMPORTANT: the cross-cutting "resilience, accessibility, speed" rules (`palette:157-161`) are mostly not built, and no phase owns them.**
   - There is no error boundary around blocks (no `ErrorBoundary`, `getDerivedStateFromError` or `componentDidCatch` in `poc/`).
   - `Image` has no `priority` / "Load first (above the fold)" and no default `loading="lazy"` (`blocks/src/primitives/image.tsx`; `lazy` appears only in `iframe.tsx:24`).
   - There is no warning for a second `priority` on a page.
   - Done: the Button without a label or `ariaLabel` issue (`tree-rules.ts:59`) and the Icon `ariaLabel` rule (`:67`).
   - The section is not in "Що робимо" (steps 0-8) and not in phases 1-10, so it cannot be scheduled or closed.
2. **MINOR: On click labels differ from the documents.** Code (`blocks/src/editor/on-click.ts:19-30`) has "Open a link", "Scroll to a section", "Open a popup", "Close a popup", "Send the form". The palette (`:122-130`, `:138`) and `docs/product-requirements.md:25` use "Open link", "Scroll to section", "Open popup", "Send form". Fix the documents.
3. **MINOR: the agent-facing Breadcrumbs description is wrong.** `poc/packages/block-schema/src/base-blocks.ts:118` says `product.trail` is "Home, the collection and the product name". The phase 2 plan (`phase-2:113`, `:258`) says the collection step was removed, and the code now has only Home and the product name.
4. Checked: no `href`/`invoke`/`target` words in the On click labels. Panel labels "Field name", "Number buttons", "Multi-line" and "Kind of field" match `phase-3:52`.

## Mismatches

### Plan <-> Code

1. **IMPORTANT.** `phase-2` S1/S2: see Security 1 and 2. Fix side: code or documents (decision needed).
2. **MINOR.** Phase 0 plan 0.9 (`phase-0:264`) says `Store.defaultLocale` is added (seed `'uk'`) and `BlockContext.currency` is added. Code: `defaultLocaleOf(store)` = `locales[0]` (`data/src/locale.ts:4`), no `defaultLocale` in `types.ts`, and `ProductContext.currency` defaults to `'UAH'` (`blocks/src/product/context.ts:28,42`). The palette status (`palette:237`) records the deviation, but the step plan still states the opposite. Fix the plan.
3. **MINOR.** Phase 0 plan 0.10 (`phase-0:279`): labels come from `.meta({ label })`, and annotation sits next to the prop (palette `:215`). No `.meta({label})` or `section`/`control` annotations exist in block-schema. Labels are `FIELD_LABELS` in `blocks/src/editor/style-fields.tsx:57-112`. The palette itself says "not done" at `:243`, but contradicts itself at `:215`.
4. **MINOR.** Phase 0 plan 0.3 (`phase-0:139`): `ColorValue` accepts `var(--color-border)`. Code (`layout.ts:30`) accepts bg, surface, text, muted, on-<group> and group-step, but not `border`.
5. **MINOR.** Phase 0 plan 0.8 lists seven `data-msf-*` attributes. Code reads eight (`actions/dispatch.ts:4`, adds `quantityfrom`). The palette contract (`palette:114`) still says "no other attributes" and lists seven. Also `msf:setpage` (list pager) and `msf:recent` are events, and `palette:113` names only `msf:cart`.
6. **MINOR.** Phase 2 plan 2.4 (`phase-2:126`, `:133`): only Google Maps is path-limited. Code (`embed.ts:7-12`) limits every host: `/embed/` for YouTube, `/video/` for Vimeo, `/maps/embed` for Google. It is stricter (safe), but the plan and palette do not say so.
7. **MINOR.** Phase 2 plan 2.6 file list (`app/api/media/uploads`, `[assetId]/complete`, `app/api/media/route.ts`) differs from the code, where the routes are `api/stores/[storeId]/media/**` plus `api/media/upload/[token]` and `media/[...key]`. `docs/architecture.md:163-168` is correct. The plan's file map is stale.
8. **MINOR.** Phase 2 result (`phase-2:256`) "all 34 blocks (`ALL_BLOCK_TYPES`)" and `ProductSection`: now 31 (`blocks.test.ts:22`).
9. **MINOR.** Phase 2, 3 and 4 plans claim PNG previews for Select, Checkbox, Switcher, Accordion, Modal, Carousel and List, and that `BLOCK_PREVIEWS` matches the folder (`phase-3:96,129`, `phase-4:169`). Today `BLOCK_PREVIEWS = SECTION_TYPES` only (`blocks/src/block-previews.ts:6`). The folder holds six section PNGs and 25 icons. `architecture.md:162,206` is right. Dated results are not annotated as superseded.
10. **MINOR.** Phase 2 result (`phase-2:259`): the Meta4 theme card "sends flat data" (a `tsc` error). Palette `:240` and the Meta4 file `lowcode/src/scripts/settingsTheme.txt:191-205,418-421` show it sends the grouped theme. One of the notes is stale (the phase 2 one).
11. **MINOR.** Checkbox state. Phase 0 plan: 46 steps `- [ ]` and 0 `- [x]`. Phase 2 plan: 34 open, 7 done (2.1-2.7 open, last step "Record phase 2 results" open even though commit 548e3a6 exists). Phases 3 and 4 are fully ticked. The "Результат" blocks claim done, so the boxes are not kept.
12. **MINOR.** Palette `:188` (each new block declares which inner elements its `customCss` selectors reach and a test checks it, e.g. "Accordion: `& h3`, `& p`"). No such per-block declaration exists (`custom-css.ts` has one global `ALLOWED_TAGS`), and the Accordion markup has `summary` and `p`, not `h3` (`blocks/src/layout/accordion.tsx:27-28`).
13. **MINOR.** Palette `:405`, `:413` and phase 2 item 4 (`:264`): `Link.href` from `source`, and List `item.key` / `item.value`. Not in code: Link has no `source` (`base-blocks.ts`), `ListItem` has only title, text, image, href (`layout-blocks.ts:77`). Not recorded as dropped.

### Docs <-> Code

14. **IMPORTANT.** `docs/architecture.md:197-198` describes the old theme: a sanitizer with `isSafeThemeValue`, keys `--[a-z0-9-]+`, "blocks read four theme keys `primary`, `secondary`, `text`, `bg`", derived states `-hover` 88%, `-pressed`, `-disabled`. Code: `parseTheme` (grouped, 11 steps), `themeStyle` (`--color-<group>-<step>`), and `isSafeThemeValue`/`sanitizeTheme` no longer exist (`phase-0:131`). `architecture.md:119` is correct; the same file contradicts itself. Fix `:197-198`.
15. **IMPORTANT.** `docs/architecture.md:37` (`Store.theme` "(CSS-змінні)") and `:11` ("тема (`themedPage`, санітайзер, кольори)") are stale for the same reason. `:37` also describes `settings` as only `{ seo: ... }` (phase 10 added more; outside this scope but the same row).
16. **IMPORTANT.** Palette header (`palette:3`): "Не реалізовано", "попередня чернетка". Yet `:41-45`, `:234-244` and `:146-151` describe phases 0, 2, 3, 4, 9 and 10 as built. `:47` says there are uncommitted draft changes in `config.tsx` and `blocks.test.tsx`, but `git status` is clean and phase 1 is done (`f9af888`; `config.tsx:241-249` has the five categories). Fix the header and remove `:47`.
17. **MINOR.** Palette category table (`palette:21-27`) vs `blocks/src/config.tsx:241-249`:
    - ShopBlocks is `ProductList` plus `ProductGallery` and `ProductMeta` (only on the product page). `Cart` is in the hidden `System` category.
    - `LanguageSwitcher` is in Layout but not in the table row (it is in `palette:44`).
    - Sections has six types (`ContactSection`), the table lists five.
    - `architecture.md:206` says "Basic" but the title is "Basic Elements".
18. **MINOR.** Shared prop sets, palette `:56-70`:
    - `fieldProps`, `optionsProps` and `sourceProps` do not exist in `poc/` (grep is empty). `name`, `label` and `required` are declared per block.
    - `backgroundImage` and `overlay` are a separate `backgroundProps` (`props.ts:45`), not part of `lookProps`.
    - `textStyleProps` has `color` and `align` but no `variant` (`props.ts:67`).
    - `quantityFrom` is in `actionProps` (`actions.ts:29`) but not in the table.
    - Button has no `source`.
19. **MINOR.** `docs/catalog.md`:
    - `:3` says the product page, cart and admin screens "do not exist yet", but `:176-182` and the code have them.
    - `:94`, `:179` use "Product grid", but the block is `ProductList`.
    - `:171` says the e2e was "not run".
    - `:3` and `:171` carry the date 2026-12-11.
20. **MINOR.** `docs/architecture.md:3` says branch `shop-poc` (the branch is `feat/fsf-poc-v2`) and has a 2026-12-11 status, while the file describes the 12-15 state elsewhere.
21. **MINOR.** `docs/schema/gen_schema.py:323` (and the JSON): FormSubmission is "Submission of a ContactForm block". `ContactForm` was removed; the block is `Form`. The `colors` example (`gen_schema.py:164`) nests `{ groups, neutrals }` inside `colors`, while `SiteTheme` keeps `colors` (groups), `neutrals` and `fonts` side by side (`theme-rules.ts:26-32`) and `data-model.md:99,421` say the same. Make the example match.
22. **MINOR.** Palette `:139` (Layout in table), `:292-293` (phase 4 text) says Modal has a `content` slot and can be collapsed in the editor. Code: slot `children` (`layout-blocks.ts:40`) and no collapse (`phase-4:113`). The phase 4 plan records it; the palette phase text does not.

### Plan <-> Docs

23. **IMPORTANT.** Palette `:56-70`, `:282-283`: Select and Switcher options are "label and value" pairs, Checkbox label has a `[text](href)` link, Switcher takes `options` from `source`. Phase 3 plan (`phase-3:23-27`) and code (`form-blocks.ts:52-93`): a list of labels only, three Checkbox fields (`label`, `linkLabel`, `href`), no `source` for Switcher. The palette `:413` extension list still lists `source` for `options`. Fix the palette; the decision is in the phase plan and the code.
24. **MINOR.** Palette item 5 says `item.*`, and the phase 4 plan says `bindSource` (`phase-4:28`), but 4.5 built React context (`item-context.tsx`) and kept `bindProduct`. The result block records it; decision 6 above it is not corrected.
25. **MINOR.** Phase 0 plan 0.6 gives the interim `submit` rule (a Button under `Stack as=form`); palette `:239` says the rule is "Form only" and `as: 'form'` is gone. This is a recorded supersession, fine, but the plan text is not annotated.

### Docs <-> Docs

26. **IMPORTANT.** `docs/architecture.md:119` (grouped theme, closed fonts, merge rejected) vs `:197-198` and `:37` (old theme): see items 14 and 15.
27. **IMPORTANT.** `docs/data-model.md:103` and the schema generator (`tokens` map "sanitized") vs `data-model.md:421`, `palette:97` and `architecture.md:119` (closed model, no free tokens). See Security 3.
28. **MINOR.** Palette S4 (`palette:426`: deletion and CSV export only by the site owner) vs `docs/product-requirements.md:123` ("no separate owner role"). Phase 8 detail, outside this scope; reported so the other reviewer can check.
29. **MINOR.** `docs/product-requirements.md:16` and `CLAUDE.md` (metadata stripped) vs `docs/architecture.md:218` ("no pixel limit"; no mention of stripping) vs `palette:423` (S1: 40 MP, strip). The three documents disagree. See Security 1.

## Declined to judge

- Palette S4/S5 content (form deletion, owner role, Origin check outside what was read) and phases 5-10 text: they belong to other review scopes. I only confirmed the `Origin` code exists.
- Browser behaviour of the number stepper, the `Media` window, carousel arrows and `showModal` (unit and e2e claims in plans 3 and 4): needs a browser, not run.
- The e2e result counts in the "Результати" blocks (2762 tests, 46 e2e, and so on): no full run, by the rules.
- Meta4 screens other than the theme script (media, layout, Design tab): outside my files; read only `settingsTheme.txt`.
- The Hasura/OMS statements in `docs/catalog.md` sections 1-6: they need QA access, and the document itself marks them "check pending".
- `docs/schema/storefront.data-component.json` against Meta4 platform conventions: can only be compared with the generator, which matches.

## Summary

- Critical: 1 (metadata stripping and the 40 MP rule are claimed in `CLAUDE.md`, requirements and palette S1, absent in code).
- Important: 7 (S2 quota missing; resilience rules not built or scheduled; `architecture.md:197-198`; `architecture.md:37` and `:11`; palette header status stale; `tokens` free-CSS column; palette options/Checkbox/Switcher format vs phase 3 and code). The full list is Security 2, 3; Usability 1; Mismatches 1, 14, 15, 16, 23, 26, 27, which repeat the same defects. The distinct count is 7.
- Minor: 21 distinct (Mismatches 2-13, 17-22, 24, 25, 28, 29; Usability 2, 3).
