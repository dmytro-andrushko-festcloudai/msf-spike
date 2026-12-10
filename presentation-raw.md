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
* **Puck editor inside Meta4:** the editor runs natively in the Meta4 `storefront-cms` remote with the same React blocks as the public site (WYSIWYG). **PoC.**
* **Where content lives:** page trees in Hasura/Postgres (**target**; the PoC uses a JSON mock store), products and orders in the Meta4 OMS; Strapi is optional for editorial content such as a blog.

---

### Slide 6. Component base

**Title:** Headless Base UI plus `@msf/blocks`

* **Why not MUI or AntD on public sites:** large JS bundles, weak fit with server components, and their own styles that fight tenant branding.
* **Our choice: Base UI and design tokens (`tokens.css`):**
  * **No JS** for content and layout blocks: the primitives `Stack`, `Text`, `Button`, `Input`, `Image`, the six sections (`HeroSection`, `FeaturesSection`, `SplitSection`, `CtaSection`, `TextSection`, `FormSection`), and `Header`, `Footer`, `Banner`, `RichText`, `ProductGrid`.
  * **Accessible interactive blocks** on Base UI: `Faq`, `ContactForm`.
  * **Shared packages** (`@msf/block-schema`, `@msf/blocks`, `@msf/editor`) used by the site and the editor, with no forks.
* **Why not the Meta4 low-code runtime for sites:** see slide 14. It can render on the server, but it pays for that with tenant JS on the server, one HTML per device and a full runtime to hydrate.

---

### Slide 7. Three serving profiles

**Title:** Three serving profiles for different business needs

* **1. `static-edge`:** business cards, landings and promo pages without a cart or live stock.
* **2. `dynamic-shared`:** standard stores with a catalog, a cart and frequent price changes, on a shared multi-tenant pool.
* **3. `dynamic-dedicated`:** large stores with high traffic, sales peaks or strict isolation needs, on their own instance.
* **Seamless upgrade:** a tenant can start with a static landing and switch store features on later, without moving data. **PoC:** the switch and the move between pools run as jobs.

---

### Slide 8. Under the hood of serving

**Title:** Routing, cache and database isolation

* **`static-edge` (target):** publishing writes an immutable HTML/CSS bundle to a bucket (`/sites/<site_id>/<version_id>/`) behind a CDN (`Cache-Control: immutable`), with no load on Node.js. **PoC:** the profile and its CDN headers only.
* **`dynamic-shared`:** an edge router finds the site by `Host` and sends the request to a shared Next.js pool; the cache is tagged (`Cache-Tag: store:<id>`) and invalidated on publish. **PoC:** `Host` routing and the tag headers.
* **`dynamic-dedicated`:** the same Next.js image runs as its own pod (one store or a VIP group) with its own CPU, memory and cache limits.
* **Database isolation (target):** a shared database with Row-Level Security by `tenant_id` and `store_id`, so a store moves between pools by routing only; optionally a separate database for an enterprise pod.

---

### Slide 9. Responsibilities: `storefront`, Meta4, OMS

**Title:** Who owns what

* **`storefront` (delivery and rendering plane):**
  * Resolves the domain or subdomain and picks the live version (`PublishVersion`), or the draft for `/_preview`.
  * Reads page trees and themes from its store, products and prices from the Meta4 OMS (**target**).
  * Renders HTML and atomic CSS, manages the cache, and serves the REST API the editor and admin use.
* **Meta4 (control plane):**
  * Sites, domains, theme, rights and version history live in **Meta4 low-code pages**.
  * The page editor and the page preview are **Meta4 remote blocks** on those low-code pages; they run in the Meta4 document, with no iframe (slides 10–12).
* **What `storefront` does not do:** it keeps no orders or stock (the OMS does) and does not manage platform user accounts.

---

### Slide 10. Editor option 1: Puck in an iframe (where we started)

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

### Slide 11. Editor option 2: native editor from the `@msf` packages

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

### Slide 12. Production: how Meta4 gets the `@msf` packages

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

### Slide 13. Version and dependency rules for any option

**Title:** What must stay pinned

* `@puckeditor/core` exactly the same version in the storefront and Meta4 (0.23.0 today), with a CI check; a Puck upgrade is a joint change because Meta4 low-code uses Puck too.
* `react` and `react-dom` as peer dependencies of the packages; one copy at runtime (module federation singletons).
* Packages never import an app: the theme helpers that the spike still reads from the Next.js app move into a package.
* Real Meta4 session tokens instead of the PoC's dev tokens.

---

### Slide 14. Option 3 (PoC): Meta4 low-code pages as public sites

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

### Slide 15. Interactivity without raw JS

**Title:** Declarative triggers instead of tenant JavaScript (target)

* **Why no raw tenant JS:** XSS (stolen buyer sessions, a hijacked checkout), broken server rendering, and no safe way for the AI agent to generate it.
* **The model (target, not built):** a block prop binds a **trigger** (`onClick`, `onSubmit`) to an **action** from a closed list: `navigate`, `scrollTo`, `openModal`, `submitForm`, `addToCart`, `contactExternal`, `trackEvent`. The server renders plain HTML; a small client dispatcher runs only allowed actions, with no `eval()`.
* **Third parties (target):** analytics (GA4, GTM, Meta Pixel) by ID in the site settings; embeds (maps, video) through a `MediaEmbed` block with a domain allow-list.

---

### Slide 16. Styles for the block tree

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

### Slide 17. Versions, publishing and the AI agent

**Title:** Drafts, releases and an agent under control

* **Two levels of versions:**
  * **Page (`PageRevision`):** every editor save or agent run is a new draft revision; the live site does not change.
  * **Site (`PublishVersion`):** Publish makes an immutable snapshot of the chosen pages, theme and settings. Rollback moves a pointer to an older version. **PoC.**
* **AI agent:**
  * A collapsible panel on the right; it updates a page or creates a new site from a template and a theme. **PoC.**
  * It writes JSON in the same `@msf/block-schema`. During development it runs on the local Claude Code CLI, with no API token costs.
  * **No auto-publish:** the agent writes only drafts (`source: 'agent_generated'`) and proposes a release; only the user's click publishes.

---

### Slide 18. Summary

**Title:** What the platform gains

* **Business and tenants:** a site or store in minutes instead of weeks, a visual editor inside Meta4 and AI generation, without fear of breaking production.
* **Infrastructure:** savings from `static-edge` and the shared pool, with a dedicated server when a store grows.
* **Engineering and security:** one React/Next.js block set for the site, the editor and the preview; server rendering for SEO; no tenant JavaScript; predictable atomic CSS.
* **Next decisions:** how to ship the packages to Meta4 (slide 12), the remaining real-shell checks of the native editor, and the Meta4 token.
