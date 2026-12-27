# Elak (إلك) v2 — from restaurants to ALL kinds of shops (Palestine)

Read SPEC_PALESTINE.md first; its hard rules still apply (work only in /home/jwan/delivery-workspace, no deploys/accounts/external requests/secrets; tests + tsc must stay green; log in TEAM_LOG.md; legal text = drafts).
There are no released clients and no production data, so we RENAME freely (no compatibility layer).

## Concept
One marketplace app. A **store** belongs to a **category**. Customers browse categories, then stores, then products, and order from ONE store per order. Couriers and the order state machine are unchanged.

## Categories (table `store_categories`, seeded; ids are stable slugs)
restaurant, grocery (بقالة/سوبرماركت), pharmacy (صيدلية), mall (مول), electronics (إلكترونيات), mobile_shop (محلات الخلويات), bakery, butcher (لحام), greengrocer (خضار وفواكه), flowers_gifts, other.
Each category row has: slug, name_ar, name_en, icon (emoji), `age_restricted` (0/1), `cod_limit_cents` (max cash-on-delivery order total, NULL = no limit; electronics/mobile_shop = 150000 i.e. 1500 ILS), `requires_delivery_code` (0/1; 1 for pharmacy, electronics, mobile_shop), `allows_substitution` (grocery, greengrocer, butcher), `default_prep_minutes`.

## Data model changes (SQLite, server/src/db.js)
- `restaurants` -> `stores` (+ `category` TEXT FK slug, `mall_id` INTEGER NULL referencing stores.id, `phone`, `opening_hours` JSON text NULL). A store with category `mall` is a container: it has child stores (mall_id). Malls cannot receive orders themselves.
- `menu_items` -> `products` (+ `sku`, `unit` in piece|kg|g|l|ml default piece, `stock_qty` INTEGER NULL (NULL = not tracked), `image_emoji`, `requires_prescription` 0/1, `age_restricted` 0/1, `brand`).
- Optional `product_options`/`product_option_choices` for restaurants and phones (size, extras, colour/storage): option groups with min/max choices and price deltas; the order stores a snapshot of chosen options and the server recomputes price.
- `orders.restaurant_id` -> `store_id`; `order_items` keeps name/price snapshot + chosen options snapshot + unit.
- Orders get: `delivery_code` (4 digits, generated server-side, shown to the customer only), `allow_substitution` 0/1, `substitution_notes`.
- Role `restaurant` -> `merchant`; users.restaurant_id -> users.store_id. A merchant manages exactly one store.

## API contract (rename + new). All money is integer minor units (agorot) as before.
Public: `GET /categories`; `GET /stores?category=&lat=&lng=&search=&mall_id=` (distance/eta/deliverable as before, plus `category`); `GET /stores/:id` -> store + products grouped by category-in-store (+ children if mall); `GET /search?q=&lat=&lng=` -> matching stores and products (products return their store id and name).
Customer: `POST /orders` body `{store_id, items:[{product_id, quantity, options?:[choice_id]}], address, payment_method, notes?, allow_substitution?}`. Rules: reject malls; reject unavailable/out-of-stock (409 `out_of_stock` with product id) and decrement stock atomically inside the same transaction as the order insert; reject `requires_prescription` products (422 `prescription_required`, they are listed but not orderable in-app in v1); quantity for kg/l units may be fractional in 0.5 steps (store quantity as milli-units integer internally or REAL with validation, your call, document it); enforce category `cod_limit_cents` (422 `cod_limit_exceeded`; since card is OFF this means big electronics orders are refused online and the app should say so, i.e. "visit the store / contact it"); age-restricted items need `confirm_age: true` in the body (422 `age_confirmation_required`); respond with `delivery_code` only to the customer.
Courier: finishing delivery (`status: delivered`) requires `delivery_code` in the body when the category has `requires_delivery_code` (422/409 `bad_delivery_code`; limit attempts to 5 then lock to admin). Courier can also report `failed_delivery` -> order goes to a new terminal status `delivery_failed` (stock is NOT restocked automatically).
Merchant (role merchant, own store only; admin can do all): `PATCH /stores/:id` (is_open, prep_minutes, opening_hours, phone); `POST /stores/:id/products`, `PATCH /products/:id` (name, description, price, stock_qty, available, unit, brand, sku...), `DELETE /products/:id` (soft delete via available=0 if referenced by orders); `GET /merchant/orders?status=`; status transitions as before for the merchant (accept/reject/preparing/ready). `POST /merchant/products/bulk` accepting up to 500 products (validated, all-or-nothing) so a grocery can import its catalogue.
Admin: create stores/malls/merchant accounts: `POST /admin/stores`, `POST /admin/merchants` (so merchants never self-register), `GET /admin/stats` by category.
Keep: auth, DELETE /me, /reports, courier endpoints, phone validation, Palestinian bbox checks, rate limits (also add a rate limit to POST /orders and /courier/*).

## Seed data (Palestinian, demo only)
At least: 3 restaurants, 2 groceries (one with kg items), 2 pharmacies (OTC items such as paracetamol, vitamin C, baby wipes + one prescription-only item flagged), 1 mall in Ramallah with 3 child stores (clothes/shoes/accessories use category other or electronics), 2 mobile shops (phones with colour/storage options, accessories), 1 electronics store, 1 bakery. Realistic ILS prices, demo coordinates, Arabic names, English names where the store has them.

## Mobile app (Expo) changes
- Home becomes a category grid (icons + AR/EN names) + search bar (stores AND products) + "nearby" list; category screen lists stores; mall screen lists its stores; store screen supports products with units (kg stepper 0.5), options sheet (size/colour/storage), stock badge ("only N left"), out-of-stock disabled, prescription items shown disabled with an explanatory note ("Requires a prescription — please visit or call the pharmacy").
- Cart is per store; switching store asks for confirmation before clearing. Checkout shows substitution toggle for categories that allow it, age confirmation checkbox when needed, COD-limit message, and after ordering shows the delivery code prominently on the tracking screen.
- Courier app: asks for the delivery code before "Delivered" when required; "Could not deliver" button with reason.
- New role `merchant` in the same app (route group `(merchant)`): orders inbox with accept/reject/preparing/ready and a sound-less visual alert on new orders (polling 8 s), product list with availability toggle, stock edit, price edit, store open/closed switch, phone call button. Registration screen NEVER offers merchant/admin.
- All new strings in AR + EN. RTL must stay correct. `npx tsc --noEmit` clean and `npx expo export --platform android` must succeed (offline: EXPO_OFFLINE=1 CI=1).
