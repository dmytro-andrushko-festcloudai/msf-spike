# Store products: shop mode, one-time import, own products

Status: built, 2026-12-11. Extends the shop PoC ([catalog.md §8](../../catalog.md#8-обсяг-для-poc-спрощений-затверджений)). Replaces the earlier catalog sync model (`collectionId`, `extraCollectionIds`).

## Intent

A site is a shop when `shopEnabled` is on. A shop owns its list of products: it imports platform catalogs or single products once, takes products from another site of the same tenant, edits their content, unlinks a product to make it its own, and creates or clones products the platform does not have.

## Goals

- A shop switch that is independent of the catalogs, for any template.
- One record per product per site, whatever its origin. A product belongs to a site, not to the tenant.
- One-time import: a later change of a platform catalog neither adds nor removes products of a site.
- Create a product by hand; clone from this site, the platform or another site.
- Unlink a linked product from the platform; remove or delete any product.

## Non-goals

Writing to OMS, handing orders for own products to OMS, variants, stock, bulk actions, file upload (images stay URLs), content shared between the sites of a tenant.

## Approaches

| Option | Gives | Costs |
| --- | --- | --- |
| Tenant product table plus per-site rows | One edit reaches every site | Two records to resolve; unlinking changes every site at once |
| **One product table per site, with an optional link to the platform** | One record and one stable id; every action touches one site | Content is not shared; the same text is edited on each site |
| Full copy of platform data on import | Simplest reads | Platform price and content changes never arrive |

Chosen: **per-site product table**. It replaces the earlier `ProductContent` and `ProductOverride`.

## Shop mode

| | `shopEnabled: true` | `shopEnabled: false` |
| --- | --- | --- |
| New site | `serveType: dynamic`, shared or dedicated pool, a starting catalog or an empty shop | `serveType: static`, `shared`, no products |
| `/products`, `/products/<id>`, `/cart`, `/checkout`, `/order/<token>`, `POST /api/shop/orders` | Work | 404 |
| Admin | `Shop` badge, Products and Orders | Products, pages and order history are kept |

The "New site" switch is on by default for templates that support a shop. `PATCH /api/stores/:id { shopEnabled: true, catalogId? }` makes the site dynamic, adds the missing `ProductGrid`, the system pages and `/delivery`, `/contact`, `/terms`, `/privacy`, `/returns` (a page the owner removed stays removed) and imports the catalog; `{ shopEnabled: false }` only closes the shop routes. The page slugs `products`, `product`, `cart`, `checkout`, `order` and `p` are always refused. The system pages (`system: true`) keep their slug and their `ShopContent` block and cannot be removed.

## Data

| StoreProduct | |
| --- | --- |
| `id`, `storeId` | The id never changes, also on unlink |
| `platformProductId` | Set while linked, unique per site |
| `sku` | Linked: read from the platform. Own: `OWN-001` |
| `title`, `description`, `imageUrl` | Linked: empty means "take it from the platform". Own: the product's own values |
| price | Not a column of the row: a `ProductPrice` record per site, product and type (`SALE`, `COMPARE_AT`) with `{ amount, currency }`. Amount above zero, at most two decimals. An own product always has a `SALE` record. A linked product gets its `SALE` (and a higher `COMPARE_AT`) record from the platform once, at import, and a copy to another site carries the records; later platform price changes never reach the site, and a price cannot be cleared. The currency is the record's, else `settings.currency` of the site, else `UAH`. A `COMPARE_AT` amount that is not above the price is not shown |
| `hidden` | Hidden on this site |

An own product is one without `platformProductId`. Its title has 1–120 characters, the description up to 2000, the image URL is optional. The product grid, product page and cart work without an image.

An own SKU is generated, numbered per site. It is unique, ignoring case, among the site's products and all platform catalogs. It can be set in the create and clone form, not afterwards.

## Imports

Importing a catalog, single platform products or products of another site skips what the site already has by `platformProductId` or SKU (ignoring case). Nothing is imported again by itself.

## Actions

All of them act on one site and revalidate that site.

| Action | Result |
| --- | --- |
| Create | An own product |
| Clone | The create form filled with the source's title, description, image, price and a new SKU. The source may be on this site already. Nothing is saved until the form is saved |
| Import from another site | Same tenant only. A linked product stays linked and starts with the other site's title, description and image. An own product is copied and keeps its SKU if free, else gets a new one |
| Edit | A linked product: title, description, image. A value equal to the platform one, or empty, follows the platform again. An own product: those and the price. Either kind can set the site's own price and compare-at price |
| Hide / Show | Any product |
| Unlink from platform | Confirmed, cannot be undone: the current title, description, image and price are written into the row, it gets a new own SKU, `platformProductId` is cleared |
| Remove / Delete | Any product, confirmed. Past orders keep the name and price. A cart that still holds it is rejected: "<name> is no longer available" |

## Admin UI

- Site list: a compact `Shop` badge beside the publish status. Template cards have the `Shop` badge only.
- Products tab: search, sort (date added, name, price), two-column filter (`Visibility: Shown / Hidden`, `Type: Platform-linked / Own`), divider, `+ Add products`; applied filters show as chips with `Clear filters`.
- `Add products` modal with four tabs: `Categories` (new products per catalog, or `All N already on site`), `Platform products` (search, catalog), `From other sites`, `Create new`. In the two middle tabs a product already on the site has a green check in a circle (tooltip `Already on this site`), the price has a fixed right-aligned column, and every row has an icon-only `Clone` button, which switches to `Create new` prefilled, with the note `Cloned from "<Title>" — adjust any fields and save`.
- Row actions, icons with tooltips: Edit, Clone, Hide or Show, Remove (linked) or Delete (own). An own product is marked `Own`.
- Edit modal, one form. Linked: title, description, image URL with "Reset to platform default", read-only SKU and price, Unlink from platform, Remove from site. Own: title, description, image URL, price, read-only SKU, Delete.
- The Products tab turns the shop on and off: a "Shop" card above the product list, with a confirmation before turning it off; while the shop is off the tab shows only that card with the starting catalog to import when it is turned on. (Moved from Settings on 2026-12-14, see the screen design artifact.)

The admin pages live in `fest/meta4`, `apps/storefront-cms/lowcode`.

## API

| Route | |
| --- | --- |
| `GET /api/stores/:id/products` | `{ products, nextSku }` |
| `POST /api/stores/:id/products` | Create |
| `POST /api/stores/:id/products/catalogs` | Import `{ catalogIds }` |
| `PATCH`, `DELETE /api/stores/:id/products/:productId` | Edit; delete or remove |
| `POST /api/stores/:id/products/:productId/unlink` | Unlink |
| `GET`, `POST /api/stores/:id/products/platform` | The picker; add `{ productIds }` |
| `GET /api/stores/:id/products/import?from=`, `POST …/import` | Products of another site; import `{ sourceStoreId, productIds }` |

## Constraints

- Tenant isolation: another tenant's site or product cannot be read, imported, cloned or ordered.
- The server alone decides price and visibility of an order line.
- A `state.json` written before this change still loads: `shopEnabled = Boolean(collectionId)`, the products of the old catalogs become rows with the shared content and site overrides merged in, and a migrated linked product keeps `id = platformProductId`, so `/p/[id]` URLs and carts stay valid. A shop that was served statically becomes dynamic.
- UI strings and code are in English.

## Decided while building

- A new linked row takes the platform product's id; if that id is in use on the site (by an unlinked copy) or belonged to a deleted own product, it gets a suffix. So an old cart never buys a different product than it holds.
- An own product of another site counts as `Already on this site` when SKU and title both match: SKUs are numbered per site, so equal SKUs alone are common, and without the title check no own product could be imported.
- The agent gives a new shop the catalog its template shows.

## Open questions

1. How will orders with own products reach OMS?
