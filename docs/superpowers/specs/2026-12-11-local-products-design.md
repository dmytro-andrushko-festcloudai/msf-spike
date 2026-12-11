# Store products: import, own products and unlinking

Status: built, 2026-12-11. Extends the shop PoC ([catalog.md §8](../../catalog.md#8-обсяг-для-poc-спрощений-затверджений)).

## Intent

A shop works with its own list of products: it connects platform catalogs, adds single products, takes products from another site of the same tenant, edits their content, unlinks a product to make it its own, and creates or clones products the platform does not have.

## Goals

- One record per product per site, whatever its origin. A product belongs to a site, not to the tenant.
- Create a product by hand and clone any product.
- Unlink a linked product from the platform, and add that platform product again later.
- Add single platform products, not only whole catalogs.
- Copy products from another site of the tenant.

## Non-goals

Writing to OMS, handing orders for own products to OMS, variants, stock, bulk actions, file upload (images stay URLs), content shared between the sites of a tenant.

## Approaches

| Option | Gives | Costs |
| --- | --- | --- |
| Tenant product table plus per-site rows | One edit reaches every site | Two records to resolve; unlinking changes every site at once |
| **One product table per site, with an optional link to the platform** | One record and one stable id; every action touches one site | Content is not shared; the same text is edited on each site |
| Full copy of platform data on import | Simplest reads | Platform price and content changes never arrive |

Chosen: **per-site product table**. It replaces the earlier `ProductContent` and `ProductOverride`.

## Data

| StoreProduct | |
| --- | --- |
| `id`, `storeId` | The id never changes, also on unlink |
| `platformProductId` | Set while linked, unique per site |
| `originPlatformProductId` | Set by unlinking: where the product came from |
| `addedIndividually` | Added by hand or imported from another site, so removing a catalog does not remove it |
| `sku` | Linked: read from the platform. Own: `OWN-001` |
| `title`, `description`, `imageUrl` | Linked: empty means "take it from the platform". Own: the product's own values |
| `price` | Own only: above zero, at most two decimals. A linked product takes the platform price |
| `hidden` | Hidden on this site |

An own product is one without `platformProductId`. Its title has 1–120 characters, the description up to 2000, the image URL is optional. The product grid, product page and cart work without an image.

An own SKU is generated, numbered per site. It is unique, ignoring case, among the site's products and all platform catalogs. It can be set in the create form, not afterwards.

## Catalog sync and what a site sells

- A site sells the products of `collectionId`, of `extraCollectionIds`, and its own and individually added `StoreProduct` rows.
- Connecting a catalog creates the missing linked rows. Products the platform adds to a connected catalog appear without another import; products it removes stop being sold through it.
- Removing a catalog deletes its rows that were not added individually, with their edits.
- A SKU is shown once per site: main catalog, then extra catalogs, then individual products.
- A platform product with an unlinked copy on the site is not imported again by a catalog. It can be added by hand; the picker says that a copy exists.
- A site without `collectionId` is not a shop; it keeps its rows until the shop is turned on again.

"Category" in the admin UI means a catalog.

## Actions

All of them act on one site and revalidate that site.

| Action | Result |
| --- | --- |
| Create | An own product, `addedIndividually` |
| Clone | The create form filled with the current title, description, image, price and a new SKU. Nothing is saved until the form is saved. No origin |
| Add platform product | A linked row, `addedIndividually`. A product the site already sells (by platform id or SKU) is skipped |
| Import from another site | Same tenant only. A linked product stays linked and starts with the other site's title, description and image; it is refused if the site already sells it. An own product is copied and keeps its SKU if free, else gets a new one |
| Edit | A linked product: title, description, image. A value equal to the platform one, or empty, follows the platform again. An own product: those and the price |
| Hide / Show | Any product |
| Unlink from platform | Confirmed, cannot be undone: the current title, description, image and price are written into the row, it gets a new own SKU, `platformProductId` is cleared and `originPlatformProductId` keeps it |
| Remove from site | Linked products added by hand that no connected catalog would bring back |
| Delete | Own products, confirmed. Past orders keep the name and price. A cart that still holds it is rejected: "<name> is no longer available". Deleting an unlinked product whose catalog is still connected warns that the original appears again |

## Admin UI (Products tab)

- Toolbar in one row with the tabs: search (expands inline), sort, two-column filter (category, visibility, source: catalog, manual, own), divider, `+ Add products`.
- Source strip: the main catalog, extra catalogs (removable), `Individual & own (N)`.
- `+ Add products` modal with four tabs: `Categories`, `Platform products` (search, preview, `Included via category`, `Already on this site`, `Unlinked copy exists`), `From other sites` (choose a site, search, import; `Already on this site`), `Create new` (also used by Clone).
- Row actions: Edit, Clone, Hide or Show, Remove for individually added linked products. An own product is marked `Own`.
- Edit modal, one form. Linked: title, description, image URL with "Reset to platform default", read-only SKU and price, Unlink from platform. Own: title, description, image URL, price, read-only SKU, Delete.

The admin pages live in `fest/meta4`, `apps/storefront-cms/lowcode`.

## API

| Route | |
| --- | --- |
| `GET /api/stores/:id/products` | `{ products, nextSku }` |
| `POST /api/stores/:id/products` | Create |
| `PATCH`, `DELETE /api/stores/:id/products/:productId` | Edit; delete or remove |
| `POST /api/stores/:id/products/:productId/unlink` | Unlink |
| `GET`, `POST /api/stores/:id/products/platform` | The picker; add `{ productIds }` |
| `GET /api/stores/:id/products/import?from=`, `POST …/import` | Products of another site; import `{ sourceStoreId, productIds }` |

## Constraints

- Tenant isolation: another tenant's product cannot be read, added, imported or ordered.
- The server alone decides price and visibility of an order line.
- A `state.json` written before this change still loads: shared content and site overrides are merged into each site's rows, and a migrated linked product keeps `id = platformProductId`, so `/p/[id]` URLs and carts stay valid.
- UI strings and code are in English.

## Decided while building

- A new linked row takes the platform product's id; if that id is in use on the site (by an unlinked copy) or belonged to a deleted product, it gets a suffix. So an old cart never buys a different product than it holds.
- An own product of another site counts as `Already on this site` when SKU and title both match: SKUs are numbered per site, so equal SKUs alone are common.

## Open questions

1. Can a shop consist of own products only? As built it still needs a main catalog.
2. How will orders with own products reach OMS?
