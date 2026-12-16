# To do

Work that was postponed on purpose and must not be forgotten.

## Sanitise uploaded SVG

**Status: open. Temporary exception to the "no user SVG" rule.**

SVG uploads have been allowed since 2026-12-16 (product owner decision, mainly for the site logo in `SiteHeader` and `SiteFooter`, `logoSrc`). The media library is shared, so SVG is now a library type. Today the only protection is how the file is served and shown:

- the file must parse as a UTF-8 SVG root document (an optional XML prolog and doctype without an internal subset, then `<svg`, closed); BOMs, UTF-16, NUL bytes and entity definitions are refused; comments and `<metadata>` blocks are removed on upload;
- `/media/...` answers with `Content-Type: image/svg+xml`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `Content-Disposition: inline`, so a script in the file does not run even when the file is opened directly;
- blocks draw an uploaded picture only through `<img src>` or a CSS `url("...")`, never as inline markup, `<object>`, `<embed>` or a frame (a test scans the block sources).

The file itself is stored as sent (apart from comments and metadata): it can still hold `<script>`, event handlers, `<foreignObject>`, external references and editor-specific metadata attributes.

To do:

1. Sanitise on the server in `complete()` with a strict allow-list of tags and attributes: no `script`, `foreignObject`, event handlers (`on*`), external `href` or `xlink:href` (only `#fragment` references inside the file), no `<use>` to other files, no CSS `url()` to anything but the file itself, no `<style>` with `@import`. Or rasterise to PNG on upload instead.
2. Strip metadata completely (editor namespaces such as `sodipodi:` and `inkscape:`, `<title>` and `<desc>` that the owner did not write).
3. Add negative tests: `<script>`, `onload`, an external `<image>`, `<foreignObject>`, `xlink:href="javascript:..."`, `<use href="https://...">`, CSS `url(https://...)`.
4. Remove the interim notes: the `TODO(svg)` comments (`packages/data/src/media.ts`, `packages/data/src/media-local.ts`, `packages/blocks/src/primitives/uploaded-svg.test.tsx`) and the exception sentences in `CLAUDE.md`, `docs/product-requirements.md` and `docs/architecture.md`.
