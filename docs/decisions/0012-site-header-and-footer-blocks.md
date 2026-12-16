# ADR 0012: ready site header and footer blocks on top of a free zone

Status: **Accepted** for the PoC, 2026-12-16. Partly supersedes [ADR 0011](0011-site-layout-and-editor-chrome.md): the header and footer are still one per site and language, but they are no longer made only of base blocks.

## Context

[ADR 0011](0011-site-layout-and-editor-chrome.md) moved the header and footer out of each page into the site layout, and the palette of blocks v2 said the header is "built of the same base blocks (Stack, Link, Image, Icon, Select), not special Header and Footer blocks". A shop owner without layout skills then had to assemble a menu, a language list, a cart and a phone menu from containers, and could not get a phone menu or a header that stays on screen at all: a burger menu needs state, and scrolling behaviour is not an allowed style.

## Decision

A hybrid. The zone stays a free canvas and two ready blocks are added on top of it.

- **The zone is unchanged.** The header is the top-level `Stack` with the id `site-header`, the footer the one with `site-footer` (`layout-parts.ts`). A zone built by hand from base blocks stays valid, and so does a zone that holds a ready block next to other blocks, such as a promo strip above it.
- **`SiteHeader` and `SiteFooter` are ready blocks** with a fixed set of props (`site-parts.ts`): a layout choice (`classic`, `centered`, `minimal` for the header; `columns`, `simple` for the footer), the logo from the media library, one list of menu links, a language switcher, an optional cart and one button for the header; columns of links, social links, contacts and a copyright line for the footer. Limits are in `SITE_HEADER_LIMITS` and `SITE_FOOTER_LIMITS` and are checked by the server, not only by the panel.
- **Each ready block lives only in its own zone.** The tree rules refuse `SiteHeader` anywhere but directly inside `site-header`, `SiteFooter` anywhere but directly inside `site-footer`, and a second one of either in a zone. The palette will also hide them outside the zone, but the rule on the server is the defence.
- **Scrolling behaviour belongs to the zone, not the block.** `headerScroll` (`static`, `sticky`, `autoHide`; absent means `sticky`) is a prop of the `site-header` container and is refused on any other block. A hand-built header gets the same behaviour as the ready one, and there is one field instead of two flags that could contradict each other.
- **No automatic migration.** Existing sites keep their headers; new sites and templates get the ready blocks, and an owner can add one by hand.

## Why a hybrid

- Pure base blocks (ADR 0011) keep the model small but leave the owner with the hardest job and cannot express a menu button or a header that hides on scroll.
- Ready blocks only (no free zone) would remove the owner's way out when the ready layouts do not fit, and would force every existing header to be replaced.
- The hybrid gives a working header with no setup, keeps the escape hatch, and puts the schema work in one place. A ready block cannot leak into a page, so the rest of the tree rules and the palette do not change.

## Consequences

- ADR 0011's statement that the header is made only of base blocks no longer holds; the rest of ADR 0011 (one layout per site and language, the editor controls, the 404 page) stands.
- Two more block types: the schema, the page JSON Schema the agent reads and the block list grow (the size budget of the JSON Schema went from 60 000 to 64 000 bytes).
- Both ready blocks are registered with a placeholder component that draws nothing until stages 11.2 and 11.4 of the phase 11 plan; they are kept out of the palette until then.
- The logo needs a description for screen readers when a picture is chosen, checked by the tree rules because a refined object schema would break the block's schema merging.
- Menu and footer links accept a page of the site or an `https://` address, never an anchor, because the header is on every page; social links are `https://` only and take icons from a closed list.
- The choice between a popover and a menu for the language list is made when the header is built (stage 11.2) and recorded here then.
