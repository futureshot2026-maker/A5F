# Elak (إلك) v2 API contract — `server/`

**Status: implemented and tested (`server/npm test`, 54/54 green as of 2026-12-25).** This file was originally
written before the server code (per JWA-46) so Mobile v2 (JWA-47 customer, JWA-48 merchant/courier) could start in
parallel; it has since been reconciled against the actual, tested implementation — a handful of error-code names and
one field exposure changed during implementation (see `TEAM_LOG.md` for the JWA-46 completion entry). This revision
reflects real server behavior, not the original draft.

> **Wave 2 (JWA-67/68) is now reflected below.** Per-line substitution and the `dest_landmark` field (Rewan/JWA-67)
> and the courier cash ledger (Dany/JWA-68) are implemented in `app.js`/`db.js` and covered by tests — see
> [Per-line substitution](#per-line-substitution-wave-2), [Landmark](#orders-customer), and
> [Courier cash ledger](#courier-cash-ledger-wave-2) below. As of this writing JWA-68's board status was still
> `in_progress` while the code itself was already merged and green; re-verify with
> `grep -n "courier_cash\|substitution_state\|dest_landmark" server/src/app.js` if anything here looks stale.

> **Wave 3 #1/#2 (JWA-72) is now reflected below.** Road reports (`road_reports` table, honest `eta_reason` on
> store listing/order creation) and the merchant-funded stamp card (`stamps` table, `stores.stamp_goal` /
> `stamp_reward_cents`, `orders.loyalty_discount_cents`) — see [Road reports](#road-reports-wave-3) and
> [Stamp card](#stamp-card-wave-3) below. Re-verify with `grep -n "road_reports\|stamps\|stamp_goal" server/src/app.js`
> if anything here looks stale.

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
- `lat`,`lng`: when given, every store gets `distance_km`, `eta_minutes`, `eta_reason`, `deliverable`
  (≤ `MAX_DELIVERY_KM` = 8 km), and the list is sorted by distance. `eta_minutes` already includes any active
  [road report](#road-reports-wave-3)'s `extra_minutes`; `eta_reason` is the matching report's `kind` (e.g.
  `"checkpoint_delay"`) or `null` — see that section for how the match is computed.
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
  stamp_goal: number | null; stamp_reward_cents: number; // see Stamp card (Wave 3) below
  // present only when lat/lng were supplied:
  distance_km?: number; eta_minutes?: number; eta_reason?: string | null; deliverable?: boolean;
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
  dest_landmark?: string;         // optional, max 120 chars — nearest recognizable landmark (mosque,
                                   // pharmacy, school...), shown to merchant/courier alongside dest_line
                                   // since official street addressing is often unreliable (Wave 2, JWA-67)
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
14. **Stamp card reward (Wave 3 #2)**, applied right here, before the COD check: if the store has a `stamp_goal`
    and the customer's `stamps.count` for this store is already `>= stamp_goal` (reached on a *prior* delivered
    order — see [Stamp card](#stamp-card-wave-3)), a discount of `min(store.stamp_reward_cents, subtotal_cents)`
    is subtracted from `total_cents` and recorded as `loyalty_discount_cents` on the order; the customer's
    `stamps.count` is reset to 0 atomically with order creation (the reward is consumed by this order, not
    re-applied to the next one).
15. Category `cod_limit_cents` enforced **regardless of `payment_method`** (card is off by default, so in practice
    this applies to every order): if the **post-discount** `total_cents` exceeds it → 422 `cod_limit_exceeded`
    (`cod_limit_cents`, plus an Arabic `message` telling the customer to visit/call the store).
16. Payment charge (`payments.js`, unchanged: cash always succeeds, card gated by `CARD_PAYMENTS_ENABLED`) — charged
    on the post-discount `total_cents`.
17. **Atomic stock decrement + insert, one transaction**: inside a single `BEGIN`/`COMMIT`, for each line whose
    product has a non-null `stock_qty`, the server re-reads the current `stock_qty` and either decrements it or
    throws (rolling back the *whole* order) if the now-current quantity is insufficient — returning 409
    `out_of_stock` (`product_id`). The DB driver (`node:sqlite` `DatabaseSync`) is synchronous and this loop has no
    `await` inside it, so no other request's transaction can interleave between the re-check and the decrement —
    two concurrent orders racing for the last unit cannot both succeed (covered by a dedicated concurrent-request
    test in `test/api.test.js`).
18. A 4-digit `delivery_code` (string, zero-padded, e.g. `"0493"`) is generated server-side only for categories with
    `requires_delivery_code = 1` (`null` otherwise — see the restaurant example above) and stored. It is only ever
    included in the response/`GET` for the **customer who placed the order** or an **admin** — courier and merchant
    views of the same order omit the field entirely (`undefined`, i.e. absent from the JSON).

Response: `201 { order: Order, eta_minutes: number, eta_reason: string | null }`. `eta_minutes`/`eta_reason` are
computed the same way as `GET /stores` (see [Road reports](#road-reports-wave-3)) using the order's own
`address`/store coordinates — they are **not** stored on the order row, so a later active/expired report never
retroactively changes a past order's recorded `delivery_fee_cents`/`total_cents`, only this one-shot response.
`Order.loyalty_discount_cents` (integer, `0` when no reward was redeemed) is always present on every `Order` view.
`Order.items[]` include the chosen-options snapshot under
**`options_snapshot`** (not `options` — an earlier draft of this file used that name):
`options_snapshot: [{option_id, option_name, choice_id, label, price_delta_cents}]`, plus `unit` at order time,
independent of later product edits.
`Order.delivery_code_locked` (boolean) and `Order.failure_reason` (string | null, set when status is
`delivery_failed`) are visible to customer/merchant/admin views. `Order.customer` (`{name, phone} | null`) is
included only for `merchant`/`admin` viewers (the merchant app's "call customer" button); absent for
`customer`/`courier` viewers of the same order.

## Per-line substitution (Wave 2)

Only possible when the order's `allow_substitution` is true, which in turn requires the store's
`category.allows_substitution` to be 1 (`grocery`, `greengrocer`, `butcher`) **and** the customer opted in with
`allow_substitution: true` at checkout. Two endpoints, merchant proposes then customer decides; stock and totals
are only ever touched on acceptance, never on proposal.

`POST /orders/:id/items/:itemId/propose-substitution` (auth: merchant — own store only via `ownsStore`, or admin)
```ts
{ substitute_product_id: number } // must be a product in the SAME store, never trusted across stores
```
- Order not found or not your store → 404 `not_found`. `allow_substitution` false → 422
  `substitution_not_allowed`. Order status not in `['accepted', 'preparing']` → 409 `invalid_order_status`
  (`status`) — nothing left to substitute once `ready`/`picked_up`, nothing to substitute before the merchant has
  started (`accepted`).
- Item not found on this order → 404 `item_not_found`. Item already `substitution_state === 'accepted'` → 409
  `already_accepted` (can't re-propose on a line already resolved).
- `substitute_product_id === item.product_id` → 422 `substitute_same_as_original`.
- Substitute must exist in the **same store** → else 422 `invalid_substitute_product`. Substitute `available`
  → else 409 `substitute_unavailable`. Substitute's unit must accept the line's existing quantity (same
  `isValidQuantity` rule as checkout) → else 422 `invalid_quantity` (`unit`).
- On success: `order_items.substitution_state = 'proposed'`, `substitute_product_id`, `substitute_name`, and
  `substitute_price_delta_cents` (= `substitute.price_cents - item.unit_price_cents`, **always computed
  server-side from the substitute's own current price**, never accepted from the client) are set. Stock is
  **not** touched yet. Response: `{ order: Order }` with the item's new substitution fields visible.

`POST /orders/:id/items/:itemId/substitution-response` (auth: the customer who placed the order, or admin — 404
`not_found` for anyone else, including the owning merchant, to avoid leaking order existence)
```ts
{ decision: 'accept' | 'reject' }
```
- Order/item not found → 404 (`not_found` / `item_not_found`). Item not currently `substitution_state ===
  'proposed'` → 409 `no_pending_proposal`.
- `reject`: sets `substitution_state = 'rejected'` and returns the order unchanged otherwise (no stock/total
  changes — the original line stands).
- `accept`, inside one atomic transaction:
  1. Re-checks the substitute's current `stock_qty` and decrements it (409 `out_of_stock` + rollback if it has
     since run out) — stock is decremented **only on accept**, never at proposal time.
  2. Restocks the *original* product's `stock_qty` by the line quantity (the original line's stock was
     decremented at order placement; it's given back now that it's no longer being fulfilled).
  3. Overwrites the `order_items` row's `product_id`/`name`/`unit`/`unit_price_cents` with the substitute's
     values, clears `options_snapshot` (the original product's options don't carry over), sets
     `substitution_state = 'accepted'`.
  4. Recomputes `orders.subtotal_cents`/`total_cents` from the now-updated line prices across **all** of the
     order's lines (delivery fee is distance-based and untouched by substitution).
- Every `Order.items[]` entry always includes `substitution_state` (`'none' | 'proposed' | 'accepted' |
  'rejected'`), `substitute_product_id`, `substitute_name`, `substitute_price_delta_cents` (the latter three
  `null` until a proposal exists), visible to every viewer of the order (customer/merchant/courier/admin) — there
  is no role-based hiding on these fields, unlike `delivery_code`.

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

- `PATCH /stores/:id` — `{ is_open?, prep_minutes?, opening_hours?, phone?, stamp_goal?, stamp_reward_cents? }`.
  `opening_hours` is stored as JSON text, shape is the client's choice (documented above as
  `Record<string,[string,string]>` for the demo seed). `stamp_goal`: integer 3–15, or explicit `null` to disable
  the stamp card entirely — see [Stamp card](#stamp-card-wave-3). `stamp_reward_cents`: integer ≥ 0 (no upper
  business rule beyond the generic money-field bound), defaults to `0` until set.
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

## Courier cash ledger (Wave 2)

A `courier_cash` row (`order_id` UNIQUE, `amount_cents`, `collected_at`, `remitted_at`, `remitted_by_admin`) is
created automatically — not via a dedicated endpoint — the moment a **cash** order reaches `delivered` **and**
already has a `courier_id` (`POST /orders/:id/status`, see above). If an admin force-delivers an order that was
never claimed by any courier (`courier_id` still `NULL`), no ledger row is created — there is no one to log it
against. `INSERT OR IGNORE` guards the UNIQUE `order_id` as defense in depth; it isn't otherwise reachable since
`delivered` is a terminal status with no outgoing transition.

`GET /courier/cash` (auth: courier) → `{ outstanding_cents: number, entries: { id, order_id, amount_cents,
collected_at }[] }` — the calling courier's own unremitted cash only (`remitted_at IS NULL`), scoped by
`orders.courier_id`; a courier can never see another courier's balance.

`GET /admin/courier-cash` (auth: admin) → `{ couriers: { courier_id, name, phone, outstanding_cents, entries:
{ id, order_id, amount_cents, collected_at }[] }[] }` — every courier with at least one unremitted entry, each
with their full outstanding list, for an admin's cash-collection screen.

`POST /admin/courier-cash/remit` (auth: admin)
```ts
{ courier_id: number; order_ids?: number[] } // omit order_ids to remit the courier's ENTIRE outstanding balance
```
- `courier_id` must reference an existing `role: 'courier'` user → else 422 `courier_not_found`.
- If `order_ids` is given, every id must already be one of that courier's own outstanding (`remitted_at IS NULL`)
  orders → else 422 `not_outstanding_for_courier` (`order_ids`: the unknown ones) and **nothing** is remitted
  (all-or-nothing on the request, not partial).
- On success, matching rows get `remitted_at = now()` and `remitted_by_admin = <admin's user id>`. Response:
  `{ remitted_count: number, remitted_cents: number }` (both `0` if the courier had nothing outstanding).

## Road reports (Wave 3)

Courier/merchant/admin-reported closures, checkpoint delays, or power outages near a location, so ETA degrades
honestly instead of a straight-line guess (research/rewan.md #10 — no road-graph/routing engine exists in this
codebase; this is a cheap, explicitly-approximate substitute, not a replacement for one). Self-expiring: there is
no cron job anywhere in this codebase, so "active" is computed as `expires_at > now()` at **read time**, every time.

`POST /road-reports` (auth: `courier`, `merchant`, or `admin` — **not** `customer`; rate-limited 10/min/IP)
```ts
{
  city_id: string;                 // free text, same convention as stores.city_id (not FK-checked)
  lat: number; lng: number;        // must be inside Palestine → else 422 location_outside_palestine
  radius_m: number;                // 1..3000
  kind: 'closure' | 'checkpoint_delay' | 'power_outage';
  extra_minutes: number;           // 1..90, added to eta_minutes for any route whose midpoint falls in radius_m
  ttl_minutes: number;             // 1..240; expires_at = now() + ttl_minutes, computed server-side
}
```
Response: `201 { road_report: RoadReport }` where `RoadReport` is the row as stored (`id, reporter_id, city_id,
lat, lng, radius_m, kind, extra_minutes, ttl_minutes, expires_at, created_at`).

`GET /road-reports?city_id=` (public, no auth) → `{ road_reports: RoadReport[] }` — only **active**
(non-expired) reports, optionally filtered to one `city_id`.

`DELETE /road-reports/:id` (auth: `admin` only — not even the original reporter) → `{ ok: true }` or 404
`not_found` if already gone/never existed.

**How the match works** (`domain.js` `matchRoadReport`/`routeMidpoint`, pure + unit-tested): for a given
customer-location ↔ store-location pair, compute the straight-line midpoint (simple lat/lng average — not a real
route), then haversine-check it against every active report's `(lat, lng, radius_m)` circle. If more than one
report covers the midpoint, the one with the **largest `extra_minutes` wins** (worst case, not first-match or
most-recent) — this is used in two places, identically:
- `GET /stores?lat=&lng=` — each store's `eta_minutes` already includes the match's `extra_minutes`;
  `eta_reason` is the match's `kind` string or `null`.
- `POST /orders` response — same computation using the order's own `address` vs. the store, returned as
  top-level `eta_minutes`/`eta_reason` (not persisted on the order row — see the `POST /orders` note above).

`eta_reason` is returned as the raw `kind` slug (e.g. `"checkpoint_delay"`), not a localized string — same
convention as `store.category`/`store_categories.slug` elsewhere in this API. Client-side i18n (e.g. "تأخير بسبب
حاجز") is a mobile concern, not a server one.

Abuse note (fake reports, ETA manipulation): this implementation ships only the mechanism described in
`WAVE3_BRIEF.md` (role restriction, bounded fields, rate limit, admin delete, read-time expiry). It does **not**
add report-count thresholds, reputation, or auto-moderation — see `QA_REPORT_WAVE3.md` (Dany) for the abuse
review of this diff.

Privacy note: `GET /road-reports` is unauthenticated and returns `reporter_id` as stored — i.e. the reporting
courier/merchant/admin's account id is visible to anyone who calls this endpoint, not just to Elak or to the
customer whose ETA it affects. This is now disclosed in `store/legal/privacy-policy-{en,ar}.md` (Location data
section) as a known, flagged gap rather than something narrowed server-side; see `QA_REPORT_WAVE3.md` (Dany) for
whether this should be tightened (e.g. omitting `reporter_id` from the public response) before this ships beyond
a draft/demo stage.

## Stamp card (Wave 3)

Merchant-funded loyalty program, opt-in per store via two new nullable/defaulted `stores` columns:
`stamp_goal` (integer, 3–15, `null` = feature off for this store) and `stamp_reward_cents` (integer ≥ 0, default
`0`). Set via `PATCH /stores/:id` (see Merchant section above). A `stamps` row (`customer_id`, `store_id`,
`count`, `updated_at`) tracks a customer's **current cycle** progress at one store — it is not a lifetime total;
it resets to `0` every time a reward is redeemed.

- **Earning a stamp**: `POST /orders/:id/status` with `status: 'delivered'` — for **any** store that has a
  `stamp_goal` set, `stamps.count` for that `(customer_id, store_id)` pair is incremented by 1 (upsert). This
  happens regardless of `payment_method` and regardless of whether the transition was performed by the courier
  or an admin.
- **Redeeming the reward**: checked at the **start** of the *next* `POST /orders` for that store (see the
  numbered validation list above) — if `stamps.count >= stores.stamp_goal`, that order's `total_cents` is
  discounted by `min(stores.stamp_reward_cents, subtotal_cents)` (never pushes the order below its own delivery
  fee), recorded on the order as `loyalty_discount_cents`, and `stamps.count` is reset to `0` atomically with the
  order insert — so the reward applies to exactly one order, not every order from then on.
- A `stamp_reward_cents` of `0` (goal set, reward never configured) still consumes the cycle on redemption (reset
  to `0`) with a `loyalty_discount_cents` of `0` — this is intentional: the merchant may be fulfilling the reward
  as a physical free item tracked outside the app, not a monetary discount.

`GET /me/stamps` (auth: customer) → `{ stamps: { store_id, store_name, count, stamp_goal, stamp_reward_cents }[]
}` — every store the customer has any stamp history with, ordered by store name.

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
- `POST /road-reports`: 10/min per IP (Wave 3).

## Error code reference (new/changed in v2)

`store_not_found`, `cannot_order_from_mall`, `store_closed`, `out_of_delivery_range`, `invalid_item`,
`item_unavailable`, `invalid_quantity`, `out_of_stock`, `prescription_required`, `age_confirmation_required`,
`invalid_options`, `below_minimum_order`, `cod_limit_exceeded`, `bad_delivery_code`, `locked_pending_admin`,
`unknown_category`, `mall_cannot_be_nested`, `invalid_mall_id`, `mall_cannot_have_products`, `store_id_required`,
`reason_required`, plus unchanged v1 codes (`validation`, `unauthorized`, `forbidden`, `not_found`, `email_taken`,
`invalid_credentials`, `address_outside_palestine`, `payment_failed`, `go_online_first`,
`already_taken_or_unavailable`, `invalid_transition`, `not_your_order`, `order_not_found`,
`contact_email_required_when_anonymous`).

Wave 2 additions: `substitution_not_allowed`, `invalid_order_status`, `item_not_found`, `already_accepted`,
`substitute_same_as_original`, `invalid_substitute_product`, `substitute_unavailable`, `no_pending_proposal`
(per-line substitution, see above); `courier_not_found`, `not_outstanding_for_courier` (courier cash ledger,
see above).

Wave 3 additions: `location_outside_palestine` (`POST /road-reports`, see above). The stamp card reuses existing
codes only (`below_minimum_order`, `cod_limit_exceeded`, `validation` for out-of-range `stamp_goal`) — no new
error codes.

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
