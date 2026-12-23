# Elak (إلك) v2 API contract — `server/`

**Status: implemented and tested (`server/npm test`, 33/33 green).** This file was originally written before the
server code (per JWA-46) so Mobile v2 (JWA-47 customer, JWA-48 merchant/courier) could start in parallel; it has
since been reconciled against the actual, tested implementation — a handful of error-code names and one field
exposure changed during implementation (see `TEAM_LOG.md` for the JWA-46 completion entry). This revision reflects
real server behavior, not the original draft.

Base rules unchanged from v1 (see `SPEC_PALESTINE.md`): JWT bearer auth (`Authorization: Bearer <token>`), all money
is **integer ILS agorot** (1/100 ₪) in `*_cents` fields, Arabic/English demo data, Palestinian phone format
(`+970` or `+972` then `5XXXXXXXX`), addresses validated against a Palestine bounding box. `GET /health`,
`GET /cities`, auth (`/auth/register`, `/auth/login`, `/me`, `DELETE /me`), `/addresses`, `/reports` are **unchanged**
from v1 (see old README) except any field renamed below.

## Rename summary (no compatibility layer — there are no released clients)

| v1 | v2 |
|---|---|
| `restaurants` table / `GET,PATCH /restaurants` | `stores` table / `GET,PATCH /stores` |
| `menu_items` table / `PATCH /menu-items/:id` | `products` table / `PATCH /products/:id` |
| `orders.restaurant_id` | `orders.store_id` |
| `order_items.menu_item_id` | `order_items.product_id` |
| role `restaurant` | role `merchant` |
| `users.restaurant_id` | `users.store_id` |
| error `invalid_item` (kept as-is; see note) | error `invalid_item` |
| error `item_unavailable` (kept as-is; see note) | error `item_unavailable` |

> Note: an earlier draft of this file renamed these two error codes to `invalid_product`/`product_unavailable` to
> match the `menu_items`→`products` table rename. The shipped server kept the v1 error strings (`invalid_item`,
> `item_unavailable`) unchanged — only the *table/field* names were renamed, not these two error codes. Build
> against `invalid_item` / `item_unavailable`.

## Categories

`GET /categories` → `{ categories: StoreCategory[] }` (public, no auth). Seeded, stable slugs:

`restaurant, grocery, pharmacy, mall, electronics, mobile_shop, bakery, butcher, greengrocer, flowers_gifts, other`

```ts
type StoreCategory = {
  slug: string; name_ar: string; name_en: string; icon: string; // emoji
  age_restricted: 0 | 1;           // category-level flag, informational (see Age confirmation below)
  cod_limit_cents: number | null;  // max cash-on-delivery order total; null = no limit
  requires_delivery_code: 0 | 1;   // courier must collect the 4-digit code to mark delivered
  allows_substitution: 0 | 1;      // checkout may offer "allow substitution" toggle
  default_prep_minutes: number;
};
```

`cod_limit_cents` is non-null only for `electronics` and `mobile_shop` (150000 = 1500 ₪). `requires_delivery_code`
is 1 for `pharmacy`, `electronics`, `mobile_shop`. `allows_substitution` is 1 for `grocery`, `greengrocer`, `butcher`.
`mall` stores are containers (see below) and never receive orders directly.

## Stores (public)

`GET /stores?category=&lat=&lng=&search=&mall_id=`
- `category`: filter by category slug.
- `lat`,`lng`: when given, every store gets `distance_km`, `eta_minutes`, `deliverable` (≤ `MAX_DELIVERY_KM` = 8 km),
  and the list is sorted by distance.
- `search`: case-insensitive substring match on store name.
- `mall_id`: **required to see a mall's children.** By default (no `mall_id`), the listing excludes any store whose
  `mall_id` is set — a mall's child stores only appear when you explicitly pass `?mall_id=<mall's id>`. This mirrors
  the app flow: category grid → store list → (if store.category === 'mall') mall screen → `?mall_id=` → child stores.

```ts
type Store = {
  id: number; name: string; category: string; description: string | null;
  city_id: string; lat: number; lng: number; address: string;
  min_order_cents: number; prep_minutes: number; is_open: 0 | 1;
  mall_id: number | null; phone: string | null;
  opening_hours: Record<string, [string, string]> | null; // parsed JSON, e.g. {"sun":["09:00","22:00"]}
  // present only when lat/lng were supplied:
  distance_km?: number; eta_minutes?: number; deliverable?: boolean;
};
```

`GET /stores/:id` → `{ store: Store & { category_info: StoreCategory }, products: Product[], children?: Store[] }`
- `children` is present (possibly empty) only when `store.category === 'mall'`; `products` is `[]` for a mall.
- `products` are ordered by in-store `category` (free-text section name, e.g. "أطباق"/"مشروبات" — NOT a
  `store_categories` slug) then `id`, each with nested `option_groups`.

```ts
type Product = {
  id: number; store_id: number; category: string; name: string; description: string | null;
  price_cents: number; available: 0 | 1; sku: string | null;
  unit: 'piece' | 'kg' | 'g' | 'l' | 'ml'; stock_qty: number | null; // null = not stock-tracked
  image_emoji: string | null; requires_prescription: 0 | 1; age_restricted: 0 | 1; brand: string | null;
  options: OptionGroup[];
};
type OptionGroup = {
  id: number; name: string; min_choices: number; max_choices: number;
  choices: { id: number; label: string; price_delta_cents: number }[];
};
```

**Quantity unit design decision**: `stock_qty` is an integer column, so only `piece`-unit products are stock-tracked
in this version; `kg`/`l`/`g`/`ml` products are seeded with `stock_qty: null` (not tracked) since partial-unit
decrement isn't well-defined over an integer column. `kg`/`l` order quantities may be fractional in 0.5 steps (max
50); `piece` quantities are whole numbers (max 20); `g`/`ml` quantities are whole numbers (max 20000). Order line
quantity is accepted/returned as a JS number (`REAL` column server-side), not milli-units.

## Search (public)

`GET /search?q=&lat=&lng=` → `{ stores: StoreMatch[], products: ProductMatch[] }`
- `q` (required, 1–50 chars) matches store name/category or product name/brand (case-insensitive substring).
- `products[].store_id` and `products[].store_name` are always included so the client can route to the right store.
- `lat`/`lng` optional, same distance annotation as `GET /stores` applied to `stores[]` only.

## Orders (customer)

`POST /orders` (auth: customer, rate-limited 20/min/IP)
```ts
{
  store_id: number;
  items: { product_id: number; quantity: number; options?: number[] /* choice ids */ }[]; // 1..50 lines
  address: { line: string; lat: number; lng: number };
  payment_method: 'cash' | 'card';
  card_token?: string;
  notes?: string;
  allow_substitution?: boolean;   // only meaningful if store's category.allows_substitution
  substitution_notes?: string;
  confirm_age?: boolean;          // required true if any line item is age_restricted
}
```

Validation order (first failing rule wins):
1. `address` inside Palestine → 422 `address_outside_palestine`.
2. Store exists → 404 `store_not_found`. Store is a mall → 422 `cannot_order_from_mall` (malls never receive orders).
3. Store open → 409 `store_closed`.
4. Distance from address to store ≤ `MAX_DELIVERY_KM` → else 422 `out_of_delivery_range`.
5. Lines are **not** merged server-side: each entry in `items[]` is validated and priced independently, in array
   order, and becomes its own `order_items` row (even if two entries share the same `product_id`). Send one line
   per distinct product+options combination and sum quantities client-side if you want them merged.
6. Each product belongs to the store → else 422 `invalid_item` (`product_id` in body).
7. Product `available` → else 409 `item_unavailable` (`product_id`).
8. Product `requires_prescription` → 422 `prescription_required` (`product_id`) — prescription items are **never**
   orderable through the app in this version, they are listed (disabled) for information only.
9. Any line `age_restricted` and `confirm_age !== true` → 422 `age_confirmation_required`.
10. Chosen `options` validated against the product's option groups (unknown choice id → 422 `invalid_options`;
    violates a group's `min_choices`/`max_choices` → 422 `invalid_options`, `product_id` + `option` name included).
11. Quantity shape valid for the product's `unit` (see above) → else 422 `invalid_quantity` (`product_id`, `unit`).
12. Server computes `unit_price_cents = product.price_cents + sum(chosen option price_delta_cents)`; line total is
    `round(unit_price_cents * quantity)`. **Prices and option deltas are always read from the database — client-sent
    prices are ignored.**
13. `subtotal_cents` (sum of line totals) ≥ store `min_order_cents` → else 422 `below_minimum_order`.
14. Category `cod_limit_cents` enforced **regardless of `payment_method`** (card is off by default, so in practice
    this applies to every order): if `total_cents` exceeds it → 422 `cod_limit_exceeded` (`cod_limit_cents`, plus
    an Arabic `message` telling the customer to visit/call the store).
15. Payment charge (`payments.js`, unchanged: cash always succeeds, card gated by `CARD_PAYMENTS_ENABLED`).
16. **Atomic stock decrement + insert, one transaction**: inside a single `BEGIN`/`COMMIT`, for each line whose
    product has a non-null `stock_qty`, the server re-reads the current `stock_qty` and either decrements it or
    throws (rolling back the *whole* order) if the now-current quantity is insufficient — returning 409
    `out_of_stock` (`product_id`). The DB driver (`node:sqlite` `DatabaseSync`) is synchronous and this loop has no
    `await` inside it, so no other request's transaction can interleave between the re-check and the decrement —
    two concurrent orders racing for the last unit cannot both succeed (covered by a dedicated concurrent-request
    test in `test/api.test.js`).
17. A 4-digit `delivery_code` (string, zero-padded, e.g. `"0493"`) is generated server-side only for categories with
    `requires_delivery_code = 1` (`null` otherwise — see the restaurant example above) and stored. It is only ever
    included in the response/`GET` for the **customer who placed the order** or an **admin** — courier and merchant
    views of the same order omit the field entirely (`undefined`, i.e. absent from the JSON).

Response: `201 { order: Order, eta_minutes: number }`. `Order.items[]` include the chosen-options snapshot under
**`options_snapshot`** (not `options` — an earlier draft of this file used that name):
`options_snapshot: [{option_id, option_name, choice_id, label, price_delta_cents}]`, plus `unit` at order time,
independent of later product edits.
`Order.delivery_code_locked` (boolean) and `Order.failure_reason` (string | null, set when status is
`delivery_failed`) are visible to customer/merchant/admin views. `Order.customer` (`{name, phone} | null`) is
included only for `merchant`/`admin` viewers (the merchant app's "call customer" button); absent for
`customer`/`courier` viewers of the same order.

## Delivery code + failed delivery (courier)

`POST /orders/:id/status` body `{ status, delivery_code?, reason? }` (auth: any role allowed to make that
transition — unchanged mechanism from v1's state machine, `domain.js` `TRANSITIONS`).

- New terminal status `delivery_failed`: courier (or admin) may move `picked_up` → `delivery_failed` with an
  optional `reason` string instead of `delivered`. **Stock is NOT restocked automatically** — a merchant/admin
  reconciles inventory manually if the returned goods go back on the shelf.
- Moving `picked_up` → `delivered` when the store's category has `requires_delivery_code = 1`:
  - Role `admin` always bypasses the code check (this is also how a locked order gets resolved).
  - Role `courier` must supply the matching `delivery_code` in the body.
    - Wrong/missing code → `orders.bad_delivery_code_attempts` is incremented; response is 409
      `{ error: 'bad_delivery_code', attempts_remaining: <n>, locked: false }`.
    - On the 5th wrong attempt, `orders.delivery_code_locked` is set to 1 and the response is 409
      `{ error: 'bad_delivery_code', attempts_remaining: 0, locked: true }`.
    - Once locked, **every** further courier attempt (even with the correct code) returns 409
      `{ error: 'locked_pending_admin' }` — only an admin can complete (or otherwise resolve) the order from then
      on. The order's `delivery_code_locked` field (exposed on every `Order` view, not just the courier's) flips to
      `true` as soon as the lock happens, so a merchant/admin can see it needs attention without waiting for the
      courier to try again.
  - Categories with `requires_delivery_code = 0` ignore `delivery_code` entirely (courier marks delivered with no
    code, same as v1).

## Merchant (role `merchant`, own store only — `users.store_id`; `admin` can act on any store)

- `PATCH /stores/:id` — `{ is_open?, prep_minutes?, opening_hours?, phone? }`. `opening_hours` is stored as JSON
  text, shape is the client's choice (documented above as `Record<string,[string,string]>` for the demo seed).
- `POST /stores/:id/products` — create a product. Body is the `Product` shape minus `id`/`store_id`, plus optional
  `options: { name, min_choices, max_choices, choices: { label, price_delta_cents }[] }[]`. Target store is a
  mall → 422 `mall_cannot_have_products` (malls are containers, not sellers).
- `PATCH /products/:id` — any of `name, description, price_cents, stock_qty, available, unit, brand, sku,
  requires_prescription, age_restricted, category, image_emoji`. If `options` is included, it **replaces**
  the product's existing option groups/choices entirely (delete + recreate in one transaction).
- `DELETE /products/:id` — if the product is referenced by any `order_items`, it is soft-deleted (`available = 0`)
  to preserve order history; otherwise the row is hard-deleted. Response: `{ ok: true, soft_deleted: boolean }`.
- `GET /merchant/orders?status=` — merchant: always their own store's orders; admin: all orders across all stores
  (most recent 200) — there is no per-store filter on this endpoint for admin (same shape as `GET /orders` for an
  admin caller, just route-aliased for merchant-app parity). `status` is an optional exact-match filter for both.
- Order status transitions for the merchant are unchanged from v1 (accept/reject/preparing/ready via
  `POST /orders/:id/status`).
- Order responses returned to `merchant`/`admin` (both `GET /merchant/orders` and `GET /orders/:id`) include
  `customer: { name, phone } | null` — the customer's contact info, for the mobile merchant orders inbox's call
  button (SPEC_MULTISTORE.md "زر اتصال"). This field is omitted/`undefined` for `customer` and `courier` viewers
  of the same order (added 2026-12-23, previously missing — `orderView` only passed through the raw
  `customer_id` integer).
- `POST /merchant/products/bulk` — `{ store_id?, products: Product[] }`, max 500, **all-or-nothing**: the whole
  array is schema-validated before any row is inserted, so one invalid product (400 `validation`, standard Zod
  `details[]`) blocks the entire batch. Merchant's own `store_id` is used automatically and `store_id` in the body
  is ignored for merchants; admin **must** include `store_id` (omitted → 400 `store_id_required`). Response:
  `201 { created: number }`.

## Admin (role `admin`)

- `POST /admin/stores` — create a store or a mall. Body: `Store` shape minus `id`, plus `category` (must be a known
  slug → else 422 `unknown_category`). If `category === 'mall'` and `mall_id` is also given → 422
  `mall_cannot_be_nested`. If `mall_id` is given and does not reference an existing store with `category === 'mall'`
  → 422 `invalid_mall_id`.
- `POST /admin/merchants` — `{ email, password, name, phone, store_id }` → creates a `role: 'merchant'` user tied to
  an existing store (`store_id` not found → 422 `store_not_found`; merchants never self-register, unchanged from
  v1's restaurant-account rule). Note: unlike `/admin/stores`, this endpoint does **not** currently reject a
  `store_id` that points at a `mall` — a merchant account can technically be attached to a mall container (treated
  as a non-blocking edge case, not a validation error).
- `GET /admin/stats?category=` — `{ orders: {status,n}[], revenue_cents, users: {role,n}[], by_category:
  { category, store_count, order_count, revenue_cents }[] }`. `category` optionally filters `by_category` to one slug.

## Rate limits (new in v2)

In addition to the existing `/auth/register`, `/auth/login` (10/min), `/reports` (20/min):
- `POST /orders`: 20/min per IP.
- All `/courier/*` routes (`state`, `available`, `orders/:id/claim`, `location`): 60/min per IP (courier apps poll
  frequently; this is generous headroom over normal polling intervals, not a tight budget).

## Error code reference (new/changed in v2)

`store_not_found`, `cannot_order_from_mall`, `store_closed`, `out_of_delivery_range`, `invalid_item`,
`item_unavailable`, `invalid_quantity`, `out_of_stock`, `prescription_required`, `age_confirmation_required`,
`invalid_options`, `below_minimum_order`, `cod_limit_exceeded`, `bad_delivery_code`, `locked_pending_admin`,
`unknown_category`, `mall_cannot_be_nested`, `invalid_mall_id`, `mall_cannot_have_products`, `store_id_required`,
`reason_required`, plus unchanged v1 codes (`validation`, `unauthorized`, `forbidden`, `not_found`, `email_taken`,
`invalid_credentials`, `address_outside_palestine`, `payment_failed`, `go_online_first`,
`already_taken_or_unavailable`, `invalid_transition`, `not_your_order`, `order_not_found`,
`contact_email_required_when_anonymous`).

Note: `invalid_item`/`item_unavailable` keep their v1 names even though the underlying table is now `products` (see
the rename-summary note above) — don't rename them client-side to `invalid_product`/`product_unavailable`, an
earlier draft of this file used those names but the shipped server does not.

## Seed data (demo only, `npm run seed`)

At least: 3 restaurants, 2 groceries (one with `kg`-unit items), 2 pharmacies (OTC items + one
`requires_prescription` item), 1 mall in Ramallah with 3 child stores, 2 mobile shops (phones with
colour/storage `option_groups`, plus accessories), 1 electronics store, 1 bakery. New demo accounts (see
`server/src/seed.js`): `customer@demo.local`, `courier@demo.local`, `admin@demo.local` (unchanged), plus one
`merchant@demo.local` per seeded non-mall store category used in tests — exact list is in `seed.js`, password for
all is `demo-password-1` as before. **Never used in production** (`seed.js` refuses to run when
`NODE_ENV=production`, unchanged from v1).
