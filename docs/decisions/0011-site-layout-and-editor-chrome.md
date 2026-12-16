# ADR 0011: one header and footer per site, and where the editor's controls live

Status: **Accepted** for the PoC, 2026-12-11. Extends [ADR 0010](0010-native-editor-vs-iframe.md). Partly superseded by [ADR 0012](0012-site-header-and-footer-blocks.md): the header and footer are no longer made only of base blocks; ready `SiteHeader` and `SiteFooter` blocks sit in the same zones.

## Header and footer

Each page used to store its own `Header` and `Footer` blocks, so a change had to be repeated on every page.

They are now stored once per site (`Store.layout`) and a page stores only its own blocks. `DataStore` puts them around the page when it is read and takes them off when it is saved, so the editor and the storefront still get ordinary Puck `Data`. A published version keeps its own copy of the layout. A page can hide either one for itself (`hideHeader`, `hideFooter`).

Consequences: saving the header on any page changes every page; a page cannot have a different header; the target schema in [data-model.md](../data-model.md) has no place for the layout yet.

## Editor controls

The admin is built of low-code pages, while the editor is a React remote block.

- Low-code blocks above the editor hold what belongs to the site and the page: breadcrumbs, “Add page”, “Preview”, “Save”, “Publish” and the modals.
- The remote keeps what acts on the canvas: the page switcher, “Add”, zoom, undo and redo, devices, the rail and the inspector.

The two talk through the block's inputs: `command` goes in, `onState` and `onAddPage` come out. `PuckEditorShell` takes `controller` in place of its own action bar and `onAdd` in place of its blocks panel.

Considered and rejected: the whole editor as one remote screen (the controls could not be changed in low-code), and the canvas toolbar in low-code too (every canvas action would need its own command through the block).

## The 404 page

A site's 404 page is an ordinary page with the slug `404`, created from a template and published like any other. The storefront shows it from `not-found.tsx`; there is no separate setting.
