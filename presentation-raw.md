Slide text for the deck: each slide is a title plus structured bullets, ready to move into Figma, Google Slides or Notion. **PoC** marks what the spike has built and measured; **target** marks what is designed but not built.

---

### Slide 1. Title

**Title:** Multi-Storefront Meta4: from one-off projects to one storefront platform

* **Subtitle:** How Meta4 tenants launch landing pages and online stores quickly.
* **Pillars:** one Next.js runtime · 3 serving profiles · a visual editor inside Meta4 plus an AI agent · safe release and rollback.

---

### Slide 2. Today: every site is a separate project

**Title:** Today, every site is a manual project for developers

* **Separate stack per site:** its own frontend repository, CMS instance and infrastructure configuration.
* **One Strapi per project:** each site deploys and maintains its own Strapi, so updates and schema changes have to be repeated per site.
* **Slow and expensive launch:** a new site needs developers and DevOps for domains, builds and deployment.
* **Hard to scale:** a fix to a shared block has to be rolled out by hand to every project.

---

### Slide 3. What the business needs

**Title:** What a Meta4 tenant expects from the platform

* **Launch without developers:** create and publish a site in minutes, in one flow.
* **Different formats:** light business-card sites and promo landings (`static`) as well as full stores with a catalog and a cart (`dynamic`).
* **Content and design control:** edit pages visually, set branding, domain and SEO without code.
* **AI help:** generate a site structure or a single page from a text description.
* **Safe publishing:** test changes in a draft, and roll a bad release back in one click.

---

### Slide 4. The target platform

**Title:** One multi-tenant platform instead of a zoo of projects

* **One render image:** one app serves every site and picks the tenant by the domain (`Host`).
* **Two planes:** Meta4 is the control plane (sites, rights, editor); the `storefront` runtime is the delivery plane (public render and cache).
* **Typed block tree:** a page is a JSON tree of blocks validated by one Zod schema (`@msf/block-schema`).
* **Serving per need:** the hosting mode follows the site type and traffic, with no change to the storefront code.

---

### Slide 5. Delivery and editing stack

**Title:** Next.js App Router for delivery, Puck for editing, one block set for both

* **Server rendering:** public pages render on the server to plain HTML (`Render` from `@puckeditor/core/rsc`): fast first paint and full indexing.
* **Interactive islands (`'use client'`):** client JS loads only for interactive blocks (FAQ, forms).
* **Puck editor inside Meta4:** the editor runs natively in the Meta4 `storefront-cms` remote with the same React blocks as the public site (WYSIWYG). **PoC.** It is the whole page with one top bar (breadcrumbs, Preview, Save, Publish), an "Add Page" modal and a "Settings & SEO" drawer (slide 13).
* **Where content lives:** page trees in Hasura/Postgres (**target**; the PoC uses a JSON mock store), products and orders in the Meta4 OMS; Strapi is optional for editorial content such as a blog.

---

### Slide 6. Component base

**Title:** Headless Base UI plus `@msf/blocks`

* **Why not MUI or AntD on public sites:** large JS bundles, weak fit with server components, and their own styles that fight tenant branding.
* **Our choice: Base UI and design tokens (`tokens.css`):**
  * **No JS** for content and layout blocks: the primitives `Stack`, `Text`, `Button`, `Input`, `Image`, the six sections (`HeroSection`, `FeaturesSection`, `SplitSection`, `CtaSection`, `TextSection`, `FormSection`), and `Header`, `Footer`, `Banner`, `RichText`, `ProductGrid`.
  * **Accessible interactive blocks** on Base UI: `Faq`, `ContactForm`.
  * **Shared packages** (`@msf/block-schema`, `@msf/blocks`, `@msf/editor`) used by the site and the editor, with no forks.
* **Why not the Meta4 low-code runtime for sites:** see slide 19. It can render on the server, but it pays for that with tenant JS on the server, one HTML per device and a full runtime to hydrate.

---

### Slide 7. Three serving profiles

**Title:** Three serving profiles for different business needs

* **1. `static-edge`:** business cards, landings and promo pages without a cart or live stock.
* **2. `dynamic-shared`:** standard stores with a catalog, a cart and frequent price changes, on a shared multi-tenant pool.
* **3. `dynamic-dedicated`:** large stores with high traffic, sales peaks or strict isolation needs, on their own instance.
* **Visible in Meta4:** each site shows its mode as `Static`, `Server · Shared` or `Server · Dedicated` (details on slides 9–12).
* **Seamless upgrade:** a tenant can start with a static landing and switch store features on later, without moving data. **PoC:** the switch and the move between pools run as jobs.

---

### Slide 8. Under the hood of serving

**Title:** Routing, cache and database isolation

* **`static-edge` (target):** publishing writes an immutable HTML/CSS bundle to a bucket (`/sites/<site_id>/<version_id>/`) behind a CDN (`Cache-Control: immutable`), with no load on Node.js. **PoC:** the profile and its CDN headers only.
* **`dynamic-shared`:** an edge router finds the site by `Host` and sends the request to a shared Next.js pool; the cache is tagged (`Cache-Tag: store:<id>`) and invalidated on publish. **PoC:** `Host` routing and the tag headers.
* **`dynamic-dedicated`:** the same Next.js image runs as its own pod (one store or a VIP group) with its own CPU, memory and cache limits.
* **Database isolation (target):** a shared database with Row-Level Security by `tenant_id` and `store_id`, so a store moves between pools by routing only; optionally a separate database for an enterprise pod.

---

### Slide 9. Hosting 1: `static-edge`

**Title:** Static hosting: a light site served from the CDN

* **For whom:** business cards, landings and promo pages with no cart, no products and no live stock. Meta4 shows it as the badge `Static`.
* **How a request is served:** the proxy normalises `Host`, finds the site by its domain and returns the live published page as plain HTML; client JS loads only for interactive blocks (FAQ, forms). **PoC:** the same Next.js renders it. **Target:** an immutable HTML/CSS bundle in a bucket (`/sites/<site_id>/<version_id>/`) behind the CDN, with no Node.js on the request path.
* **Caching:** `Cache-Control: public, s-maxage=31536000, stale-while-revalidate=86400` and `Cache-Tag: store:<id>`. The CDN may keep a page for a year; publishing or a rollback purges the tag. **PoC:** the headers (visible under `next start`) and the tag invalidation inside one process.
* **Publish and rollback:** Publish makes an immutable `PublishVersion` of the chosen pages, theme and settings, and the site reads that snapshot. Rollback moves the pointer to an older version. Unpublished edits stay drafts and show only in the draft preview. **PoC.**
* **Rules:** always the shared tier; a dedicated static site is rejected (400 on create, 409 on move), so there is no Move button.
* **Trade-offs:** the cheapest and fastest option, but nothing dynamic on the page. The year-long cache also covers a 404 on a known host, so a page published later relies on the tag purge.
* **Upgrade path:** "Enable online shop" turns it into a store without moving data (slide 12).

---

### Slide 10. Hosting 2: `dynamic-shared`

**Title:** Shared server hosting: a store on a common pool

* **For whom:** standard stores with a catalog, a cart, a checkout and frequent price changes. Meta4 shows the badge `Server · Shared`.
* **How a request is served:** one Next.js pool serves many sites. The proxy rewrites the request by `Host`; the server reads the published snapshot of the site and renders the page. **PoC:** `Host` routing, with the products read from mock data on every render.
* **Caching:** the published page is read through a cache keyed `published / storeId / slug / locale` and tagged `store:<id>` and `page:<storeId>:<slug>`. The CDN headers are `s-maxage=60, stale-while-revalidate=300`, so a change shows within about a minute even if a purge is missed. Publish, rollback, deleting the site, switching store features on and every job drop the `store:<id>` tag. **PoC:** inside one process.
* **What stays dynamic:** the cart, the checkout and the profile are never cached. **Target:** prices and stock are client islands outside the cached HTML, so a price change invalidates nothing; the islands and the catalog event are not built.
* **Shop pages:** a shop gets the system pages `/products`, `/products/[productId]`, `/cart`, `/checkout` and `/order/[token]`, plus `/delivery`, `/contact`, `/terms`, `/privacy` and `/returns`, created when the shop is enabled. **PoC.**
* **Data isolation (target):** a shared database with Row-Level Security by `tenant_id` and `store_id`.
* **Trade-offs:** cheap, one deployment for everyone; but a noisy neighbour is possible and the cache is shared. With several pods a shared `cacheHandler` or a broadcast of `revalidateTag` is required (target).

---

### Slide 11. Hosting 3: `dynamic-dedicated`

**Title:** Dedicated server hosting: the same image on its own pool

* **For whom:** large stores with high traffic, sales peaks, an SLA or strict isolation needs. Meta4 shows `Server · Dedicated`, and "Moving: <pool>" while a move runs.
* **How it works:** it is the same image as the shared pool; only the list of sites differs. `Store.tier` (`shared` or `dedicated`) in the data is the single source of truth, and the pool registry is derived from it. There is no separate "enterprise" code.
* **Target:** a dedicated pod serves only its allow-list and answers 404 for any other site, on public hosts and on `/api/stores/:storeId/*`, on top of the tokens; the shared pool excludes the dedicated sites. An edge router is generated from the registry. The pod has its own CPU, memory and cache limits. Cache invalidation between instances is a broadcast of `revalidateTag` or a shared `cacheHandler` (Redis or GCS).
* **PoC:** only the data and the job. `migrate` runs `prepare_pool` → `switch_routing` → `release_pool`; `switch_routing` flips `Store.tier` atomically, the other two steps are empty. Real pools, routing, limits and the cross-instance invalidation are not built, and no cluster was tested.
* **Rules:** a move cannot be rolled back (409); a retry continues from the step that failed; the run is written to the site's journal.
* **Data and versions:** a dedicated pool is not a dedicated database; isolation stays on Row-Level Security, and a separate database is a separate decision. All pools run one image; pinning a client to an old version is not supported.
* **Trade-offs:** isolation and predictable performance, at a higher cost and operational load. Risks: the broadcast is best-effort, so an unreachable pool serves a stale page until the next publish, and the registry may drift from the real routing (the proxy config is generated from `Store.tier`, never written by hand).

---

### Slide 12. Choosing and changing the hosting mode

**Title:** Start small, grow without moving data

* **At creation:** the "New site" form groups templates as All, With shop and Without shop. The switch "Enable online shop" is on for a shop template. On: a `dynamic` shop with a starting catalog (imported once, or empty) and a pool. Off: a `static`, `shared` site with no products. **PoC.**
* **Static to store:** "Enable online shop" on the info tab sends `shopEnabled: true` (with an optional catalog). The site becomes `dynamic` (this cannot be undone), the catalog is imported once and the missing shop pages are added. Turning the shop off keeps products, pages and orders. The journal shows it as a run. **PoC.**
* **Shared to dedicated:** the `migrate` job from the info tab (slide 11).
* **Every change is a job:** the Jobs tab shows the tenant's whole run journal (create, publish, rollback, move, subdomain change, upgrade to a store, revision restore) with step timings and errors, polled every second while a run is active. A failed run can be retried; rollback is offered for everything except moves and subdomain changes. **PoC.**

---

### Slide 13. Managing a site in Meta4

**Title:** What the tenant sees today: low-code pages and a native editor (PoC)

* **Sites list:** cards with status, version and the hosting badge (`Static`, `Server · Shared`, `Server · Dedicated`), a `Shop` badge on shops, search, sort and filter. Create from a template chosen by category; publish, move, delete.
* **Site page:** the header has the name, the subdomain, "Open site", "Preview draft" and "Publish". "Open site" opens the live site in a new tab and explains why when the site cannot be opened yet. Tabs:
  * **Basic information:** rename, change the subdomain (with the job's steps and retry), hosting and pool, template, live version, site versions and rollback.
  * **Pages:** status and version badges, add from page templates (including a 404 page), set as home, duplicate, revision history with restore, restore a deleted page, save as template. A shop lists its system pages apart.
  * **History:** the site's run journal and the live version.
  * **Products** (shops): the site's own product list; "Add products" imports a category once, takes platform products or products from other sites, or creates a new one. A row can be edited (prices too), cloned, hidden or removed; a product linked to the platform can reset to the platform default or be unlinked. Products come from mock data in the PoC.
  * **Settings:** branding colours, SEO defaults and the shop switch.
* **Selective publish:** the "What to publish?" dialog picks pages, theme and settings; unselected pages stay drafts. The result is a new site version, and the site can be rolled back to an earlier one after a diff is shown.
* **Editor:** the native editor takes the whole page, with one top bar: breadcrumbs `Sites / site / Pages / page`, "Preview" (saves, then opens the draft in a new tab), "Save" and "Publish". The toolbar "Add" opens the "Add Page" modal; "Settings & SEO" opens a drawer with the page title, address, header and footer, SEO title and meta description. Leaving with unsaved changes asks first. A product page can preview a chosen product.

---

### Slide 14. Responsibilities: `storefront`, Meta4, OMS

**Title:** Who owns what

* **`storefront` (delivery and rendering plane):**
  * Resolves the domain or subdomain and picks the live version (`PublishVersion`), or the draft for `/_preview`.
  * Reads page trees and themes from its store, products and prices from the Meta4 OMS (**target**).
  * Renders HTML and atomic CSS, manages the cache, and serves the REST API the editor and admin use.
* **Meta4 (control plane):**
  * Sites, domains, theme, rights and version history live in **Meta4 low-code pages**.
  * The page editor and the page preview are **Meta4 remote blocks** on those low-code pages; they run in the Meta4 document, with no iframe (slides 15–17).
* **What `storefront` does not do:** it keeps no orders or stock (the OMS does) and does not manage platform user accounts.

---

### Slide 15. Editor option 1: Puck in an iframe (where we started)

**Title:** The iframe editor: isolated, but a second app inside Meta4

* **How it worked:** the Next.js storefront served the editor at `/_editor`; Meta4 framed it and handed it a token through `postMessage` (`storefront:ready` → `storefront:auth`); Puck drew its canvas in a second, nested iframe.
* **Pros:**
  * Full style isolation from Meta4 for free.
  * The editor ships with the storefront, so the canvas always matches the site's block version.
* **Cons:**
  * A token passed between windows, no shared session, `frame-ancestors` and CORS plumbing.
  * No native Meta4 dialogs, toasts or navigation inside the frame; two nested iframes.
  * A low-code `Iframe` block cannot `postMessage`, so the PoC needed a dev-token workaround.
* **Status:** removed from the code on 2026-12-10, replaced by option 2.

---

### Slide 16. Editor option 2: native editor from the `@msf` packages

**Title:** The native editor: the same blocks, inside the Meta4 page

* **How it works:** the `storefront-cms` remote bundles `@msf/block-schema`, `@msf/blocks` and `@msf/editor` and renders `<Puck iframe={{ enabled: false }}>` in the Meta4 document. Two remote blocks, `page-editor` and `page-preview`, drop it into the low-code pages.
* **What made it possible:**
  * Breakpoints are **container queries** (`@container msf`), so the blocks react to the canvas width, not the window.
  * The canvas is isolated by our own CSS: an unlayered `@scope (.msf-canvas)` reset, tokens on `.msf-canvas` instead of `:root`.
  * Puck pinned to 0.23.0, the same version as Meta4 low-code: no upgrade needed.
* **Measured (PoC):** canvas against site within 1 px at 1280, 768 and 390 px; 0 style differences under MUI `CssBaseline`; one React copy; +1.0 MB of lazy code (382 KB gzip), loaded only when the editor opens.
* **Limits:**
  * Host CSS with a class, id or attribute selector, or with `!important`, can still reach the blocks. We already hit one case: a global low-code rule narrowed the canvas, and a one-line fix solved it.
  * `position: fixed` inside a block is placed against the browser window.
  * Fallback: Puck's own iframe for the canvas only (hybrid).
* **Status:** works in the real Meta4 shell (opened by the team); the real Meta4 token, shell dialogs and the first-load time are still to check.

---

### Slide 17. Production: how Meta4 gets the `@msf` packages

**Title:** Three ways to ship the blocks and the editor to Meta4

* **A. Private npm packages:** the storefront repo builds and publishes `@msf/*` with exact versions; Meta4 depends on them.
  * Pros: an ordinary dependency, a clear boundary.
  * Cons: every block change is a release plus a Meta4 PR; Meta4 can lag, so the canvas may show an older block than the site.
* **B. Packages in the Meta4 monorepo** (`shared/`), consumed by the Next.js app.
  * Pros: one PR, one lockfile.
  * Cons: the storefront follows Meta4's release cycle; Meta4's single root `package.json` also pins Puck for low-code.
* **C. A Meta4 remote built from the storefront repo:** the editor and preview blocks become their own Module Federation remote, deployed together with the site.
  * Pros: canvas and site always on the same block version; no Meta4 rebuild for a block change.
  * Cons: needs `@meta4/contracts` and `@meta4/sdk` published, and must respect the shell's shared singletons (React, `@meta4/ui`, Puck).
* **Recommendation:** C for lockstep between editor and site. A is the simpler first step if the Meta4 contracts cannot be published yet. Not for production: the spike's path aliases to a checkout.

---

### Slide 18. Version and dependency rules for any option

**Title:** What must stay pinned

* `@puckeditor/core` exactly the same version in the storefront and Meta4 (0.23.0 today), with a CI check; a Puck upgrade is a joint change because Meta4 low-code uses Puck too.
* `react` and `react-dom` as peer dependencies of the packages; one copy at runtime (module federation singletons).
* Packages never import an app: the theme helpers that the spike still reads from the Next.js app move into a package.
* Real Meta4 session tokens instead of the PoC's dev tokens.

---

### Slide 19. Option 3 (PoC): Meta4 low-code pages as public sites

**Title:** Could tenants build sites in the Meta4 low-code editor, rendered on the server?

* **The idea:** one editor and one block set for admin and sites; the public page is the low-code page JSON rendered on the server with events turned off.
* **What the PoC showed:**
  * A low-code page **does render in Node** (`renderToString`), once the device is fixed: the viewer reads `window.matchMedia` while rendering.
  * Script and query bindings are **empty** unless the server starts the engine and awaits the page-load queries before rendering; then they fill.
  * "Events off" means **a static page**: no handler is in the HTML, so buttons and forms need the whole low-code runtime hydrated.
  * Size: 25 KB HTML for 12 product cards, a third of it inline CSS in 11 `<style>` tags.
* **Production costs:**
  * One HTML per device (adaptive values are resolved in JS, not CSS).
  * Tenant scripts running on the shared server need an isolate.
  * A server-side host and tokens are needed for queries.
  * The full runtime has to load for any click.
  * Storefront sections, SEO and theme tokens would have to be rebuilt as low-code blocks.
* **Verdict:** possible for mostly static snapshots; for storefronts the `@msf` blocks stay the better choice.

---

### Slide 20. Interactivity without raw JS

**Title:** Declarative triggers instead of tenant JavaScript (target)

* **Why no raw tenant JS:** XSS (stolen buyer sessions, a hijacked checkout), broken server rendering, and no safe way for the AI agent to generate it.
* **The model (target, not built):** a block prop binds a **trigger** (`onClick`, `onSubmit`) to an **action** from a closed list: `navigate`, `scrollTo`, `openModal`, `submitForm`, `addToCart`, `contactExternal`, `trackEvent`. The server renders plain HTML; a small client dispatcher runs only allowed actions, with no `eval()`.
* **Third parties (target):** analytics (GA4, GTM, Meta Pixel) by ID in the site settings; embeds (maps, video) through a `MediaEmbed` block with a domain allow-list.

---

### Slide 21. Styles for the block tree

**Title:** Atomic CSS in React 19: predictable priority without bloated HTML

* **Tree:** sections are trees of `Stack` containers with slots; every node has layout and visual fields, `adaptive` overrides and an optional `customCss`.
* **Atomic classes:** each property, value and breakpoint becomes one class (`.a-3f2c { padding-top: 16px }`), shared by every node that uses it.
* **Priority by specificity, not by order:** React 19 hoists and deduplicates `<style href precedence="msf">`; the class is repeated to set the level:
  1. Base atoms: ×2.
  2. Tablet, `@container msf (max-width: 1024px)`: ×3.
  3. Mobile, `@container msf (max-width: 640px)`: ×4.
  4. A node's sanitised `customCss` (`.b-<id>`): ×5.
* **Container queries instead of `@media`:** the page is the `msf` container, so the blocks look the same on the site, in the native editor canvas and in the page preview. Base block layout lives in `@layer msf-layout`.
* **Release CSS (target):** the CSS of a published version goes to a static `/_css/<publishVersionId>.css` (`immutable`), allowing a strict CSP (`style-src 'self'`).

---

### Slide 22. Versions, publishing and the AI agent

**Title:** Drafts, releases and an agent under control

* **Two levels of versions:**
  * **Page (`PageRevision`):** every editor save or agent run is a new draft revision; the live site does not change.
  * **Site (`PublishVersion`):** Publish makes an immutable snapshot of the chosen pages, theme and settings. Rollback moves a pointer to an older version. **PoC.**
* **AI agent:**
  * A collapsible panel on the right; it updates a page or creates a new site from a template and a theme. **PoC.**
  * It writes JSON in the same `@msf/block-schema`. During development it runs on the local Claude Code CLI, with no API token costs.
  * **No auto-publish:** the agent writes only drafts (`source: 'agent_generated'`) and proposes a release; only the user's click publishes.

---

### Slide 23. Summary

**Title:** What the platform gains

* **Business and tenants:** a site or store in minutes instead of weeks, a visual editor inside Meta4 and AI generation, without fear of breaking production.
* **Infrastructure:** savings from `static-edge` and the shared pool, with a dedicated server when a store grows.
* **Engineering and security:** one React/Next.js block set for the site, the editor and the preview; server rendering for SEO; no tenant JavaScript; predictable atomic CSS.
* **Next decisions:** how to ship the packages to Meta4 (slide 17), the remaining real-shell checks of the native editor, and the Meta4 token.
