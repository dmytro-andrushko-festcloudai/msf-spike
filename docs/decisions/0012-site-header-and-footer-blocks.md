# ADR 0012: ready site header and footer blocks on top of a free zone

Status: **Accepted** for the PoC, 2026-12-16. Partly supersedes [ADR 0011](0011-site-layout-and-editor-chrome.md): the header and footer are still one per site and language, but they are no longer made only of base blocks.

## Context

[ADR 0011](0011-site-layout-and-editor-chrome.md) moved the header and footer out of each page into the site layout, and the palette of blocks v2 said the header is "built of the same base blocks (Stack, Link, Image, Icon, Select), not special Header and Footer blocks". A shop owner without layout skills then had to assemble a menu, a language list, a cart and a phone menu from containers, and could not get a phone menu or a header that stays on screen at all: a burger menu needs state, and scrolling behaviour is not an allowed style.

## Decision

A hybrid. The zone stays a free canvas and two ready blocks are added on top of it.

- **The zone is unchanged.** The header is the top-level `Stack` with the id `site-header`, the footer the one with `site-footer` (`layout-parts.ts`). A zone built by hand from base blocks stays valid, and so does a zone that holds a ready block next to other blocks, such as a promo strip above it.
- **`SiteHeader` and `SiteFooter` are ready blocks** with a fixed set of props (`site-parts.ts`): a layout choice (`classic`, `centered`, `minimal` for the header; `columns`, `simple` for the footer), the logo from the media library, one list of menu links, a language switcher, an optional cart and one button for the header; columns of links, social links, contacts and a copyright line for the footer. Limits are in `SITE_HEADER_LIMITS` and `SITE_FOOTER_LIMITS` and are checked by the server, not only by the panel.
- **Each ready block lives only in its own zone.** The tree rules refuse `SiteHeader` anywhere but directly inside `site-header`, `SiteFooter` anywhere but directly inside `site-footer`, and a second one of either in a zone. The palette will also hide them outside the zone, but the rule on the server is the defence.
- **Scrolling behaviour belongs to the zone, not the block.** `headerScroll` (`static`, `sticky`, `autoHide`; absent means `static`, so sites that exist keep their look, while new sites and templates write `sticky` explicitly) is a prop of the `site-header` container and is refused on any other block. A hand-built header gets the same behaviour as the ready one, and there is one field instead of two flags that could contradict each other.
- **No automatic migration.** Existing sites keep their headers; new sites and templates get the ready blocks, and an owner can add one by hand.

## Why a hybrid

- Pure base blocks (ADR 0011) keep the model small but leave the owner with the hardest job and cannot express a menu button or a header that hides on scroll.
- Ready blocks only (no free zone) would remove the owner's way out when the ready layouts do not fit, and would force every existing header to be replaced.
- The hybrid gives a working header with no setup, keeps the escape hatch, and puts the schema work in one place. A ready block cannot leak into a page, so the rest of the tree rules and the palette do not change.

## Consequences

- ADR 0011's statement that the header is made only of base blocks no longer holds; the rest of ADR 0011 (one layout per site and language, the editor controls, the 404 page) stands.
- Two more block types: the schema, the page JSON Schema the agent reads and the block list grow. The size guard on the page JSON Schema went from 60 000 to 64 000 bytes. It is a self-imposed budget, not a limit of any model or API: it keeps what the agent reads each run small and makes a new block's cost visible. The two blocks cost about 3.5 KB (each block carries its own references to the shared style props); sharing the link schema saved only a little, so the budget was raised instead of the blocks cut down. The agent still sees both blocks because the page schema is also what validates a page; they can be hidden from the agent only by a separate agent-only schema, which is not worth it until the ready blocks are drawn in 11.2 and 11.4.
- Both ready blocks are registered with a placeholder component that draws nothing until stages 11.2 and 11.4 of the phase 11 plan; they are kept out of the palette until then.
- The logo needs a description for screen readers when a picture is chosen, checked by the tree rules because a refined object schema would break the block's schema merging.
- Menu and footer links accept a page of the site or an `https://` address, never an anchor, because the header is on every page; social links are `https://` only and take icons from a closed list.
- The header button is a plain link in this phase: `href` is required and there is no action. The header is on every page, so a button that opens a popup or scrolls to a block would name a target that exists on one page only and would break saving the others. A popup or go-to-block button needs a target inside the zone and is a later item.
- The logo is a media-library picture, so the owner check of the server (`foreignMediaIssues`) and the "file in use" check (`usesMedia`) include `logoSrc`; a logo of another tenant or site is refused and a used logo cannot be deleted.
- Social links take an `https://` address and any host; a look-alike address is an accepted risk, since only the owner can write it and the link is drawn from a closed icon list with `rel="noopener noreferrer"`.
- The language list is a popover (a button that discloses a list of links), not a menu. A menu gives its entries the role of a menu item, so a screen reader stops saying "link" and the keyboard model changes to arrow keys; the language entries are ordinary links to the same page in another language, and the disclosure pattern keeps them links. The popover is shared (`LanguageMenu`) so the footer uses the same one.
- Base UI draws popovers and dialogs in a portal that React does not render on the server, so a popup cannot carry the language links in the server HTML. `LanguageMenu` therefore draws the same button on the server and in the browser (nothing swaps or moves when the page goes live) and keeps the links in the server HTML in a `<nav>` that a style of the block does not display: a crawler reads it, a screen reader skips it. Without script the button does nothing, so a `<noscript>` style shows that list and hides the button. The `hidden` attribute is not used for it: the page stylesheet forces `[hidden]` with `!important`, which a no-script style could not undo. The burger panel is only drawn while open, as planned. The language popover mounts into the page container (`.theme-root`, else the document body) and the burger panel into the header itself, not into `body`, so the container sizes and theme variables reach them; the panel inside the header is placed `absolute; top: 100%` and follows a sticky header (a `fixed` element would be placed from the page container, which has layout containment).
- The header takes no `overflow` rule in its custom CSS (the header container and the `SiteHeader` block): a clipping ancestor would cut off the panel and break a sticky header, so the tree rules refuse it with a plain message.
- In the editor canvas the burger is a plain picture and the language list stays the plain list, so nothing opens a modal over the canvas; the panel is checked in the storefront only.
- Footer social links and column links open in the same tab by design: they have no `newTab` field. Social links carry `rel="noopener noreferrer"` without `target` on purpose; a new tab would need a schema field and its own decision. The header button is the only link with `newTab`.
- An address with a user name (`https://user@host`) is refused by the schema and again at render time (`isSiteHref` in the menu helpers), because the part before the `@` can disguise the real host. The shared `isSafeHrefValue` stays as it was for ordinary links.
