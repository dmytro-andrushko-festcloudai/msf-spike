# Blocks and features that the Piana Vishnia designs need

Source: five frames of the Figma file "Piana Vishnia | Website" (product list, product page, basket, checkout, account), reviewed on 2026-12-15 from downscaled screenshots. Small text was not legible, and layers and prototype interactions were not inspected. Treat every line as a candidate to confirm against the frame, not as a requirement.

Each item has a status: **Requirements to write** (agreed as a block, the requirements come later), **Candidate** (not yet agreed), or **Out of block scope**.

## New blocks

| Block | Status | What the designs show |
| --- | --- | --- |
| `Rating` | Requirements to write | Five stars with a half-filled fifth star and the number next to them ("4.5", see the product page). Observation only: it must show fractions, not whole stars. Where the value comes from (`product.rating`: platform catalog or entered by the owner) is not decided. |
| `Reviews` | Candidate | Summary score, list of reviews, replies, pagination, "Leave a review". Needs a data model, moderation and personal-data rules. |

## New abilities of existing blocks

| Block | Candidate ability |
| --- | --- |
| `ProductList` | Wishlist heart on a card; free-text card labels ("Hit", "New", not only "Sale"); crossed-out old price and a "from" price prefix; size and volume chips; sources `related`, `recommended` and `wishlist` |
| `List` | A link on each item (the category strip with round icons) |
| `SiteHeader` | Active menu item; a `split` layout (logo in the middle, menu on both sides); an account icon |
| `SiteFooter` | A bottom row of legal links next to the copyright |
| Theme | A brand display font (the font list is closed today) |
| Form fields | Phone with a country prefix; multi-line text with a character counter; a one-digit-per-cell confirmation code |
| Banner | A close button on a dismissible promo banner |
| `Cart` | Today it is one block drawn by the storefront; the design has separate lines, a summary card with a promo code field and an empty state |

## Needs data first

Product variants (volume, size), product attributes (the characteristics table), rating and reviews, promo codes.

## Out of block scope

- Checkout steps, delivery methods with a carrier API and a map, payment methods, code confirmation by SMS or Viber: store settings and integrations.
- Customer account (profile, orders, wishlist, coupons, addresses, login and registration) and the loyalty programme: the platform has no visitor accounts, and this is personal data under the project rules.
