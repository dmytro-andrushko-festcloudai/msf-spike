# ADR 0013: one portal host for every popup of a site page

Status: **Proposed**, 2026-12-16. It becomes Accepted when the owner confirms decisions 1, 4 and 5 of [the phase 14 plan](../superpowers/plans/2026-12-16-phase-14-base-ui-blocks.md). The phase is built (stage 14.11, 2026-12-17) and the status is left Proposed: acceptance awaits the owner's confirmation. Extends [ADR 0012](0012-site-header-and-footer-blocks.md) (the header drawer and the language list) and [ADR 0001, Q14](0001-site-editor.md) (Base UI for the interactive blocks).

## Context

- The burger drawer of the header and the language list are Base UI popups portalled into the header and into `.theme-root`. Phase 11 recorded a gap: Tab leaves the drawer. Stage 14.8 found the cause (see "Stage 14.8 finding" below): a timing artifact of the focus guards, not the place of the popup.
- The page wrapper has `container-type: inline-size` (`PAGE_LAYOUT`). The phase 14 plan assumed this makes the wrapper the reference of `position: fixed`. The spike (`apps/storefront/e2e/popups.spec.ts`, Chromium) did not reproduce it: a fixed element inside the wrapper is centered by the window on a long page too. The host does not depend on that assumption, and the test would show a browser that behaves differently.
- `*.Portal` with `container={null}` renders nothing, and portals are not rendered on the server at all, so a popup needs an explicit container that exists only in the browser.
- `tokens.css` forces `[hidden] { display: none !important }`, so a component cannot rely on `hidden="until-found"` or on a block `display` winning over `hidden`.
- Several blocks (Modal, Select, the drawer, the language list) need the same thing: a layer over the page that sees the theme and the `msf` container sizes. The consent banner is non-modal and draws into its own container next to the gate, not into the host.

## Decision

1. **One host.** `PortalHost` (a client island mounted once, in `render-page.tsx`, which serves the live site, the preview and the block gallery, and never in the editor) creates one `<div id="msf-portal">` in the `body`. It is `position: fixed; inset: 0; pointer-events: none` and its children get `pointer-events: auto`, so an empty host never takes a click and a layer in it is placed by the window. It is a container named `msf`, so the breakpoint rules of the blocks work inside popups by window width.
2. **A mirror of the theme.** The host gets the class `theme-root` and a copy of the custom properties (`--*`) of the page wrapper's inline style, kept in step by a `MutationObserver`. Nothing else is copied: not the other attributes, not the wrapper's own properties (flex, height, background would cover the window), not its children. The values already passed the theme validation; no tenant markup reaches the host and `innerHTML` is not used.
3. **`usePortalContainer()`** gives the host to `*.Portal` as `container`; it is `null` on the server, in the editor and until the host exists, and then the popup is simply not rendered. The host also carries `--msf-header-bottom` (measured from `[data-site-header]` by `updateHeaderBottom()` when a popup opens), so the burger drawer can sit under the header without being inside it.
4. **Modal by default.** Popups that decide something for the visitor use the Base UI `Dialog` with `modal` (focus trap, inert page, scroll lock, focus back to the opener). The consent banner is `modal={false}` and ignores Esc and outside clicks, because the visitor decides with a button.
5. **Native first, Base UI after hydration.** A field that a form submits is drawn as the native element on the server and in the first client frame, and `useLive()` (`useSyncExternalStore`: `false` on the server and while hydrating, `true` after) swaps it for the Base UI widget with the same name and value. The form works without script as before.
6. **A registry for `invoke`.** `actions/controls.ts` keeps `Map`s from id to the dialog handle and to the step function of a number field. An id that the action could not name (`^[A-Za-z0-9_-]{1,64}$`) is not registered, an unknown id does nothing, and `__proto__` or `constructor` find nothing because the storage is a `Map`. The registry remembers the focused element when a dialog is opened by an action, so focus can go back to it.
7. **Without script,** the accordion answers stay readable through a `<noscript>` style with a rule stronger than `[hidden]` (`[data-x][data-x] { display: block !important }`; both are `!important`, the higher specificity wins; checked in a real browser by `apps/storefront/e2e/popups.spec.ts`).

## Alternatives rejected

- **Portal into the header (today's drawer).** The popup keeps the header's containment, stacking and scroll behaviour, and the page behind it cannot be made inert and trapped from there.
- **`modal='trap-focus'` inside the header.** It keeps the popup in the header with all of the above and only adds a trap.
- **A trap of our own** (a focus loop written in the blocks package): the behaviour Base UI already provides and tests; the owner asked for no hand-made traps, dialogs and menus.
- **Dropping the container type of the page.** The blocks size themselves by the `msf` container (ADR 0011), so it stays.
- **A portal per popup.** Every popup would repeat the theme mirror and the containment problem.

## Consequences

- The content of a `Modal` is not in the server HTML any more (a portal renders only in the browser), and `openAtStart` shows nothing without script. A popup is not content for search; [architecture.md](../architecture.md) (section 6, "Popups and live fields") says so.
- Without script the accordion shows its answers through the `<noscript>` rule, like the language list shows its links.
- The base adds a small client island (`PortalHost`) to every page, about 360 bytes gzip measured on the same build with and without it; it imports no Base UI code, so a page without interactive blocks does not receive any.
- A theme change reaches the host through the observer; the host is outside the block tree, so a tenant's custom CSS cannot change its `position` or `z-index`.
- The editor never gets a host, so nothing opens over the canvas.

## Security

- The host is built from fixed code; the only values taken from the page are custom properties set with `setProperty`. Test: `popup/portal-host.test.tsx` (other attributes, other style properties and child nodes are not copied; no host in the editor).
- `invoke` can open only a registered dialog and step only a registered number field. Test: `actions/controls.test.ts`.
- A fixed layer in the host is placed by the window. Test: e2e `popups.spec.ts`.

## Usability

- The visitor sees a popup centered in the window on any page length, with the theme's colours and fonts, and without script nothing is left dead on the page (no host, no dead buttons). The owner changes nothing: no new props, fields or words in the editor.

## Stage 14.8 finding: the Tab escape was timing, not location

- Setup: a 390 px page, the burger drawer open, `Tab` pressed in a real Chromium (Playwright), the focused element read after every press.
- Old drawer (portal into the header, the code before stage 14.8), keys pressed back to back: focus went Shop, About, a Base UI focus guard, then the page behind (`OUT`). This is the symptom the phase 11 fixme recorded.
- Old drawer, two animation frames after every key: Tab and Shift+Tab visit Shop, About, Close in a loop and never leave the panel.
- New drawer (portal into `#msf-portal`), keys back to back: the same escape (guard, then the page). So moving the popup did not change it. The guard hands focus back one animation frame after it received it, and a second Tab inside that frame goes on from the guard to the page. Real typing is slower than a frame; only a script or a held key can outrun it.
- Negative control: the settled test, run on the old drawer with `modal={false}` (no trap), fails at the third Tab (focus lands on a page link). So the test can fail, and its pass on the modal drawer is not vacuous.
- Decision: the drawer, the language list and the Modal stay on Base UI `Dialog`/`Popover` with no trap of our own. The e2e `site-header.spec.ts` presses more keys than there are stops, Tab and Shift+Tab, settles two frames after each, and requires every stop to be visited. The portal host is still what places the layer by the window and under the header (`--msf-header-bottom`), and what makes the page behind inert, but it was not the fix for Tab.
- Not fixed, accepted: a script or a held key that outruns one frame can move focus to the page behind the popup; a person typing cannot.
