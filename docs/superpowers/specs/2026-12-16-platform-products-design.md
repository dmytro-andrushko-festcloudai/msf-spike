# Shop products read from the platform

Status: draft, 2026-12-16. **Step 1 is built (see "Step 1"); the service user, the event and the removal of own products are not.** If accepted, replaces [2026-12-11-local-products-design.md](2026-12-11-local-products-design.md): there the site owns a copy of its products and takes the platform price once; here the site owns no product copies and always reads products and prices from the platform (OMS).

## Intent

When a shop is created, or the online shop is turned on for an existing site, the user picks a **workgroup** and then a **product collection** of that workgroup. The shop is built from that collection. From then on the server reads the products, their SKUs and their prices from the platform whenever the page is built, so a price changed on the platform reaches the shop after a cache drop, with no action on the site.

## Goals

- The workgroup and collection are chosen once and stored on the site; a site has one collection.
- No product copies on the site. Platform data is the only source of title, SKU and price.
- A price change on the platform reaches the shop without a person touching the site.
- The server reads the platform without a user session, with a service user of the tenant that has read rights only.

## Non-goals

Writing to OMS, own products created on the site, cloning, unlinking, import from another site, editing title, description or image on the site, stock, variants, several collections per site. Product images and descriptions: OMS has none ([catalog.md](../../catalog.md), gap 2); until a content layer exists the storefront shows products without them. Migration of existing sites with imported or own products is an open question.

## Flow

1. **Choose (user token).** The "New site" and "Enable online shop" dialogs read workgroups and the collections of the chosen workgroup with the user's Meta4 token. Hasura applies the user's own tenant and rights. The server checks again that the collection belongs to the workgroup, before any site is created.
2. **Store.** The site keeps `workgroupId` and `collectionId`. The tenant is the site's own `tenantId`.
3. **Read (service user).** Storefront pages, the cart, checkout and order prices read the platform with the tenant's service user, for the stored pair only: collection → `product_collection_items` → nomenclatures → products and prices. The result is cached under the tag `store:<id>`.
4. **Price change.** A Hasura event trigger on `oms_price_v0_prices` calls a webhook on the server. The server finds the sites whose collection holds the nomenclature and drops `store:<id>` for each. The webhook is signed with its own secret; it is not the service user's token.

Without the event, a shop site's CDN copy lasts at most about 6 minutes (`s-maxage=60`, `stale-while-revalidate=300`); the Next cache of published pages has no lifetime and holds the old price until its tag is dropped (`lib/cache.ts`).

## Service user and tokens

- **One service user per tenant**, so Hasura enforces `tenant_id = X-Hasura-Tenant-Id` itself instead of trusting one shared token and the server's `where`.
- The token does not expire, so it can be revoked only by disabling the user or changing the key. There must be a rotation procedure: two tokens valid at once, then the old one is switched off.
- It lives in the server's secret store, never in the repository, logs, HTML, the browser or a page JSON.
- The server never takes the tenant, workgroup or collection from the request; it reads them from the site record.

### Permissions of the service user

Select only; no insert, update or delete. Row rule on every table: `tenant_id = X-Hasura-Tenant-Id`. Aggregations off; a row limit per query (for example 500).

| Table | Columns | Used for |
| --- | --- | --- |
| `oms_product_collection_v1_product_collections` | `fcp_id`, `name`, `type`, `workgroup_fcp_id`, `tenant_id` | the collection check; `product_collection_fcp_id` only if nested collections are used |
| `oms_product_collection_v1_product_collection_items` | `fcp_id`, `product_collection_fcp_id`, `nomenclature_fcp_id` | the content of the collection |
| `oms_nomenclature_v0_nomenclatures` | `fcp_id`, `name`, `sku`, `product_fcp_id`, `unit_of_measure_fcp_id` | a product row of the shop |
| `oms_product_v1_products` | `fcp_id`, `name`, `type` | product name, grouping of sizes |
| `oms_price_v0_prices` | `fcp_id`, `nomenclature_fcp_id`, `price_type_fcp_id`, `price_value_decimal`, `currency_fcp_id`, `effective_date`, `workgroup_fcp_id` | the price |
| `oms_price_type_v0_price_types` | `fcp_id`, `name` | choosing the price type |
| `oms_uom_v0_units_of_measure` | `fcp_id`, `name`, `code` | "pcs", "g" beside the price |

Added only if the open questions below need them: `oms_product_v1_product_categories` and `…_product_category_items` (categories on the storefront), `sales_channels` and `sales_channel_catalogs` (collection and price list through the sales channel, as in [data-model.md](../../data-model.md)).

No access on purpose: orders and operations, workgroups and organizations, suppliers, tax fields of a nomenclature (`vat_*`, `tax_*`, `code_uktzed_fcp_id`), `manufacturer_name`, `responsible_manager`, `audit_*` and `external`. Workgroups are read only by the user's token in the admin dialogs.

In terms of the data components of `oms_permission_v1_permissions` this is level `view` for `product_collection`, `nomenclature`, `product`, `price`, `price_type` and `uom`. How a component maps to a Hasura select rule is not known from the repository; it must be checked in the metadata.

## Security

Who can attack and what stops them:

| Attacker | Attack | Defence | Test |
| --- | --- | --- | --- |
| Tenant | Chooses a collection of another workgroup or tenant when creating a site | The collection is read with the user's token and the server asks for `fcp_id` and `workgroup_fcp_id` together; a mismatch is refused before the site exists | Swapped `workgroupId`, swapped `collectionId`, foreign `tenant_id` |
| Tenant | Changes the collection of a site after the check | The pair is written only by the shop switch and site creation, both checked; nothing in the browser sets it afterwards | PATCH with a foreign collection is 400 |
| Visitor | Asks the shop for another tenant's products | The server reads with the service user of the site's own tenant and the stored pair; no id of the request reaches OMS | Request with another store id gets that store's data only |
| Bot | Floods the shop to drive load on OMS | Reads are cached under `store:<id>`; the platform is read when the tag is dropped | Many requests, one OMS read |
| Outsider | Sends fake price events to drop caches or learn state | Webhook signed with a shared secret, compared in constant time; the body is not trusted, the sites come from the server's data | Missing or wrong secret is 401; a body naming a foreign site changes nothing |
| Leak | The service token reaches a log or the browser | Only in the secret store; not in errors, logs or HTML | Error paths do not contain the token |

The outgoing OMS address is `https`, or loopback in development; no redirects are followed; a timeout is set. Personal data is not involved: the shop reads catalogue data only.

## Usability

The user is a member of the site's workgroup who is not technical.

- In the dialogs the user first sees "Workgroup", then "Product collection", which stays disabled with "Choose a workgroup first" until a workgroup is chosen and lists only that workgroup's collections with the number of products.
- A workgroup without collections says so in words: "This workgroup has no collections yet. The shop will start empty."
- An unreachable platform says "The product list is unavailable right now. Try again in a moment" next to the field and the dialog stays open; nothing is rejected silently.
- Products are not edited on the site. The Products tab shows what the platform sends, with a clear line: "Prices and names come from the platform and change there." The only action on a product is hide or show on this site (to be confirmed).
- A price changed on the platform shows on the shop within about a minute. The platform's price dialog says so ("Sites that use this collection update automatically").
- A collection that disappears or is emptied on the platform leaves the shop empty with an explanation for the owner; carts that hold a product that is gone are rejected with "<name> is no longer available", as now.

Artifact for review: the two dialogs in the low-code pages `stores.json` and `store.json` (already built with workgroup and collection against the mock); the rest has no screen yet.

## Step 1: without a token, refresh by lifetime

Built as a first step against the mock OMS, with no token and no event:

- The site stores `platformSource { workgroupId, collectionId }`. Creating a site or turning the shop on checks the pair, binds it and reads the products once.
- The products stay as linked rows of the site (`oms-<nomenclature id>`), but they are a copy that the server refreshes: when the shop is read (pages, product page, admin list, sitemap) and the last read is older than `PLATFORM_PRODUCTS_TTL_SECONDS` (default 30), the server reads the collection again and adds, renames, re-prices or removes rows. An order always reads first, so the price paid is the platform's.
- A platform that does not answer leaves the shop as it is and is asked again after 5 seconds. A collection that no longer matches its workgroup is not emptied.
- Time from a price change to the shop: up to the lifetime, plus the CDN copy (`s-maxage=60`, `stale-while-revalidate=300`).
- Still different from the target: own products, clone, unlink and site-set prices exist, and a price set on the site is overwritten by the next refresh for a platform-sourced product; the OMS client sends no credentials.

## Open questions

1. **Source.** The OMS product collection (content: nomenclatures) or the product catalogue (content: products). The low-code pages use catalogues at the moment; this spec assumes collections, as in [data-model.md](../../data-model.md).
2. **Price.** Which `price_type`, whether `workgroup_fcp_id` and `effective_date` select the price, whether the price comes through `sales_channel_catalogs.price_list_fcp_id` ([catalog.md](../../catalog.md), gaps 4 and 7).
3. **Images and descriptions.** Where they come from.
4. **Hide on the site.** Keep a per-site `hidden` flag, or none.
5. **Existing sites.** Sites with imported or own products: convert to the collection, or keep working as they are.
6. **Orders.** An order must keep name and price at the time of purchase, since the platform data changes.
7. **Event trigger.** Who sets it up on Hasura, and the retry policy when the server is down.
8. **Token handling.** Where the per-tenant service tokens are stored and who rotates them.

## What changes if accepted

`StoreProduct`, `ProductPrice` and `Catalog` leave the data layer; `/api/stores/:id/products*` and `/api/catalogs` are replaced by reads through the platform client; the admin Products tab becomes read-only; [architecture.md](../../architecture.md) and [data-model.md](../../data-model.md) are updated in the same change as the code. Nothing of this is built yet.
