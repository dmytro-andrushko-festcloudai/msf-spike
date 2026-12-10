# PoC: a Meta4 low-code page as the public storefront page, rendered on the server

Status: PoC done, 2026-12-10. Not a decision. Probe: Meta4 branch `spike/native-editor-variant-d`, `apps/lowcode/src/spike/ssr-probe.ssr.tsx`, run with `npx jest -c src/spike/jest.ssr.config.js` from `apps/lowcode` (Node environment, no jsdom).

## Question

Could tenants build their sites in the Meta4 low-code editor they already have, with the public page rendered on the server from the low-code page JSON and its events turned off? This would be a third way next to the iframe editor and the native `@msf` editor: one editor and one block set for the admin and for the sites.

## What the probe does

It builds a shop-like page from low-code blocks: a header row, a hero, and N product cards (`Image`, two `Text`, a `Button` with `onClick: {{ cart.add(i) }}`). Three scripts provide a shop name, a price formatter and a cart action. One REST query with `runOnPageLoad` loads the products. The page is rendered with `renderToString` the way `AppViewer` renders it, with the device fixed to `desktop` and `NO_HOST` as the host. The probe checks it in three modes:

1. **As the viewer renders it.** Nothing of the page's own code runs.
2. **Engine started before the render** (`startEngine`). The script bodies run, but the queries do not.
3. **Page load awaited before the render** (`runPageLoad`). The page-load queries also fetch, with `fetch` stubbed.

## Results

| Check | Result |
| --- | --- |
| Static blocks (Stack, Text, Image, Button) render in Node | Yes. The markup is MUI and emotion, with the CSS inline as `<style>` tags. |
| `AppViewer` as it is | No: `viewportDevice()` reads `window.matchMedia` during the render and throws. The probe passes a fixed device instead. |
| Bindings to script constants and functions | Empty in mode 1, because the script bodies start only in a layout effect after mount. They fill in mode 2. |
| Bindings to query data | Empty in modes 1 and 2. They fill in mode 3 (`3 products today`). A REST query needs every field of its config, including `body: ''`; with one missing it fails silently. |
| Events | The HTML carries no handler. An action is a React prop, so a button or form does nothing until the whole low-code runtime hydrates the page. "Events off" means a static page. |
| Size, 12 cards | 25,020 bytes of HTML, of which 8,851 bytes are inline CSS in 11 `<style>` tags. |
| Size and time, 60 cards | 82,620 bytes. About 450–670 ms per render under jest with Babel and React in development mode, so this is not a production figure. |
| Global styles | The page brings low-code's global rule for `[class*="DropZone--isRootZone"]`, the same rule that narrowed the native editor's canvas. |

## What production would need

- **Device from the request.** Low-code `adaptive` values are resolved in JavaScript from a device signal, not by CSS. The server has to choose a device (from client hints or the user agent), render one HTML per device, and vary the cache by device. The `@msf` blocks use container queries instead: one HTML fits every width.
- **Tenant code on the server.** Modes 2 and 3 run tenant scripts and expressions in the Node process that serves every site. The low-code compiler restricts globals but is not an isolation boundary. Production would need an isolate per render (`isolated-vm`, a worker with limits) or a rule that the site renders with mode 1 only.
- **A server host.** `NO_HOST` has no auth, environment or URLs. Queries need a server-side `EngineHost` with a service token per tenant, and every query becomes a server request on each uncached render.
- **CSS.** Emotion puts the CSS inline next to each element. A cached site would extract it (`@emotion/server`, not installed in Meta4) or accept about a third of the HTML being CSS.
- **Interactivity.** Making anything clickable means hydrating the low-code runtime (React, MUI, emotion, the engine and the expression compiler) on the public site. The `@msf` content blocks ship no JavaScript, and only their interactive islands hydrate.
- **Editor and blocks.** Low-code blocks are admin widgets (tables, forms, kanban) with the Meta4 theme. Sections, product grids, SEO fields and the tenant theme tokens of the storefront would have to be built as low-code blocks, and the page schema would lose the `@msf/block-schema` validation that the agent relies on.

## Verdict

It is technically possible: a low-code page renders on the server, and with the engine started before the render it even shows script and query data. As a way to serve public sites, it costs more than it saves: one HTML per device, tenant JavaScript running on the shared server, a full runtime to hydrate for any click, and inline CSS. It fits read-only, mostly static pages, such as a printable or SEO snapshot of a low-code page. The `@msf` blocks stay the better choice for storefronts.
