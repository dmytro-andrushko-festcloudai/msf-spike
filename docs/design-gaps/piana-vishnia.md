# Blocks and features that the Piana Vishnia designs need

Source: five frames of the Figma file "Piana Vishnia | Website" (product list, product page, basket, checkout, account), reviewed on 2026-12-15 from downscaled screenshots. Small text was not legible, and layers and prototype interactions were not inspected. Treat every line as a candidate to confirm against the frame, not as a requirement.

Each item has a status: **Requirements to write** (agreed as a block, the requirements come later), **Candidate** (not yet agreed), or **Out of block scope**.

## New blocks

| Block | Status | What the designs show |
| --- | --- | --- |
| `Rating` | Deferred (2026-12-16, not implemented until the owner of the project decides) | Five stars with a half-filled fifth star and the number next to them ("4.5", see the product page). Observation only: it must show fractions, not whole stars. Where the value comes from (`product.rating`: platform catalog or entered by the owner) is not decided. |
| `Reviews` | Deferred (2026-12-16, not implemented until the owner of the project decides) | A **shop block**: custom and product-aware, in the commerce category like `ProductList` (it reads the reviews of the product on the page and is not assembled from simple blocks). Observed in the frame: a section heading; a summary card with the big score (4.5), stars with a half star, a count ("23 reviews") and a "Leave a review" button; a list where each review has the author name, a date (16.05.2023), its own star rating with the number, the text, a "Reply" button and a divider; page buttons under the list. Needs a data model, moderation and personal-data rules. |

## New abilities of existing blocks

| Block | Candidate ability |
| --- | --- |
| `ProductList` | Wishlist heart on a card; free-text card labels ("Hit", "New", not only "Sale"); crossed-out old price and a "from" price prefix; size and volume chips; sources `related`, `recommended` and `wishlist` |
| `Switcher` | Product variants (volume 0.5 / 0.7 / 1.0 l, sizes XS to XL) on the product page: the existing button-style Switcher with a product source for its options (`source: product.variants`, like the `product.*` sources of `Text`). The palette planned options from a source in phase 3 and the phase dropped it. The selected variant must also drive the price, old price, SKU, stock and gallery of the page and go into add-to-cart (product plus variant). Candidate, requirements to write. |
| `ProductList` card | The same variant chips on a card (the palette gap table names this `ProductVariants`) |
| `List` | A link on each item (the category strip with round icons) |
| `SiteHeader` | Active menu item; a `split` layout (logo in the middle, menu on both sides); an account icon |
| `SiteFooter` | A bottom row of legal links next to the copyright |
| Theme | A brand display font (the font list is closed today) |
| Form fields | Phone with a country prefix; multi-line text with a character counter; a one-digit-per-cell confirmation code |
| Banner | A close button on a dismissible promo banner |
| `Cart` | Today it is one block drawn by the storefront; the design has separate lines, a summary card with a promo code field and an empty state |

## Needs data first

Product variants (volume, size; the platform catalog has a `product-variant` with its own SKU, price, old price and stock, see `catalog.md`, but the PoC `Product` has none and cart lines carry only a product id), product attributes (the characteristics table), rating and reviews, promo codes.

## Out of block scope

- Checkout steps, delivery methods with a carrier API and a map, payment methods, code confirmation by SMS or Viber: store settings and integrations.
- Customer account (profile, orders, wishlist, coupons, addresses, login and registration) and the loyalty programme: the platform has no visitor accounts, and this is personal data under the project rules.

## Open questions

1. **What does "Reply" on a review do?** A reply from the shop owner (one per review), or a visitor thread. The answer decides the data model and moderation.
2. **Is the summary score the average of the reviews or a separate product field?** The frame does not say.
3. **Plural forms in the count** ("1 review", "23 reviews"): `uk` and `pl` need plural rules, and the block dictionary has none today.
4. **Rating inside a review and on a card:** `Rating` is reused in both places, so it must work with fractions (see its row above).
