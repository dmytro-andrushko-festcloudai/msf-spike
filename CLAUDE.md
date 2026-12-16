# Multi-storefront: rules for every change

Two requirements come before everything else, in this order, whenever a feature is discussed, designed, planned, implemented or reviewed. The full text is in [docs/product-requirements.md §0](docs/product-requirements.md#0-головні-вимоги). When they conflict, security wins and usability is found in another design.

## 1. Security first

- Page data is data only: tenants and the agent pick from closed lists (blocks, actions, fields, values). No tenant JS, HTML, expressions, CSS outside the allow-list, or "paste code" fields. The server validates every prop against the schema.
- Tenant isolation on the server for every request; never trust an id from the browser. Keep negative tests for swapped `tenant_id` and `website_fcp_id`.
- Least privilege: the public role sees only the site's published content; form submissions, settings and the run journal are visible to the site's workgroup only; destructive actions need a confirmation and their own permission.
- Safe links, media and embeds only: `isSafeHref`, media from the library (user SVG is a temporary exception since 2026-12-16, served sandboxed and shown only through `<img>` until it is sanitised, see [docs/todo.md](docs/todo.md#sanitise-uploaded-svg); metadata stripped), iframe hosts from the allow-list, redirects after a form only to a page of the same site.
- Personal data (form submissions, orders): collect only what is needed, never log it, gate viewing and export, define deletion and retention before launch.
- Third parties only through verified IDs and after visitor consent; outgoing requests (webhooks) only to `https` and never to private networks.

## 2. Usable by non-technical people

- No technical terms in the UI (`href`, `id`, CSS variables, JSON, database field names). The editor turns a human choice into the stored format.
- Works by default: a new block, form or page works and looks decent without setup.
- One obvious place for each thing; no hidden modes or duplicates.
- Offer only the options that work here, and explain what is missing.
- Errors in plain language next to the field, with how to fix them; nothing is rejected silently.
- Safe to try: drafts, preview, undo, revision restore, publish rollback; destructive actions explain the consequences.

## How to apply

- **Designs and plans** have a "Security" part (who can attack: tenant, agent, visitor, bot; what stops them; the test for each defence) and a "Usability" part (who the user is, how they find the feature without instructions, what they see on an error; the artifact board or render that shows it). A plan without both is not ready.
- **Implementation:** every defence has a test; every user-facing string is checked against the rules above.
- **Review:** check both lists explicitly and report findings under these two headings first.

## Other project rules

- UI, code, comments, commit messages and new docs in English; implementation plans in `docs/superpowers/plans` are written in Ukrainian (identifiers and UI strings stay English).
- Commit messages: a short imperative sentence, no type or scope prefix, no attribution lines.
- Comments only for a non-obvious reason.
