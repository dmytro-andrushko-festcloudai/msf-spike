# PoC: storefront blocks as Meta4 low-code blocks, rendered on the server without JavaScript

Status: stub, 2026-12-11. Not started, not a decision. Follows [the first low-code SSR probe](2026-12-10-lowcode-ssr-poc.md), whose verdict was that serving public sites from the existing low-code runtime costs more than it saves.

## Question

Can the storefront's blocks (the primitives `Stack`, `Text`, `Button`, `Input`, `Image`, the product-bound blocks, the sections) be built as **low-code blocks of our own**, so that one editor and one page JSON serve the admin and the public site, while the public page is plain server-rendered HTML and CSS with no JavaScript from the blocks?

## Idea

- A small set of low-code blocks with no engine dependency: no signals, no `{{ }}` expressions, no scripts, no events. Their props are the same data as the `@msf/block-schema` nodes.
- Layout and style come from the same generators as today (`layout-style`, container queries for `adaptive`), so one HTML fits every width and the cache does not vary by device.
- Product data is bound by a fixed `source` field, resolved on the server before render, not by a runtime query.
- Interactivity (add to cart, quantity) stays in a few islands, as in the `@msf` blocks.

## To find out

- Whether low-code's block registry can take blocks that bypass the runtime (MUI and emotion) and still show in the Meta4 editor.
- Whether the page JSON can be validated by `@msf/block-schema` on save, so the agent keeps one schema.
- The cost of dropping the native `@msf` editor's canvas and shell in favour of the Meta4 editor: undo, layers, device switch, per-device styles.
- HTML and CSS size per page compared with the `@msf` render, and server time under a production build.

## Not now

Nothing is built. This stub only keeps the idea and the questions. Start after the block tabs, shop blocks and price work ([plan](../plans/2026-12-11-block-tabs-shop-blocks-price.md)) are done and reviewed.
