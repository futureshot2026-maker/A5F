# Elak (إلك) — multi-category delivery for Palestine

Monorepo: `server/` (REST API, Node 22, Fastify, SQLite) and `mobile/` (Expo / React Native app for customers,
couriers and merchants, EN + AR).

## Status — be clear about what exists

| Area | State |
|---|---|
| API v2: auth (JWT, bcrypt), stores/categories/products with options and atomic stock, orders with server-side pricing, delivery codes + lockout, cash-on-delivery limit, age confirmation, prescription gating, mall containers, merchant/admin management (incl. bulk import), search, status state machine, courier claim (atomic), courier tracking, admin stats, rate limiting | Built, **34 automated tests pass** (`cd server && npm test`) — see `API.md` for the full contract |
| Mobile app: login/register, browse, cart, checkout (cash / test card), live order tracking (5 s polling), courier online toggle, claim, pickup, deliver, merchant orders inbox + product management | Built and type-checked for Android, including v2 customer-side screens (category grid, search, mall screen, product options/units/stock, per-store cart with substitution/age-confirmation/COD-limit, delivery code on tracking) — see JWA-47 in `TEAM_LOG.md` for what was verified against the live server. Not yet run on a real phone or emulator. |
| Card payments | **Mock only.** `server/src/payments.js` has a provider interface; a local payment gateway must be integrated and tested (Stripe is not generally available to Palestinian merchants); card is off by default. In production the server refuses card orders until `PAYMENT_PROVIDER` is set. |
| Map view / route / push notifications | Not built. Tracking shows coordinates; add `react-native-maps` + `expo-notifications`. |
| Admin web panel | Not built. Admins can use the API (`admin` role, see `server/scripts/create-merchant.js` for bootstrapping merchant accounts); needs a UI. |
| Store release | Needs your Apple/Google developer accounts. Not done. |

## Run locally
```bash
cd server && npm install && npm run seed && npm start      # http://localhost:3000
cd mobile && cp .env.example .env && npm install && npx expo start
```
On a physical phone set `EXPO_PUBLIC_API_URL` to your computer's LAN IP, not `localhost`.
Demo accounts (seed only, never in production): `customer@`, `courier@`, `admin@demo.local`, plus one
`<category>1@demo.local` merchant account per seeded store (see `server/src/seed.js`), password `demo-password-1`.

## Before real launch (checklist)
1. Host the API (Fly.io / Railway / a VPS) with `NODE_ENV=production`, a long random `JWT_SECRET`, HTTPS, and a persistent `DB_PATH` volume with backups. SQLite is fine for a pilot; move to PostgreSQL before scale.
2. Implement and test the Stripe provider; add webhooks and refunds.
3. Run `npx expo install --fix` (dependency versions were pinned without access to Expo's compatibility service), then test on iOS and Android devices.
4. Add maps, push notifications, address autocomplete/geocoding.
5. Legal (Palestine): the privacy policy and terms in `store/legal/` are DRAFTS; have a licensed Palestinian lawyer review them, plus courier contracts, local food-delivery rules, and the category-specific compliance notes in `store/compliance/` (pharmacy, electronics, age-restricted items).
6. Create merchant and admin accounts via `server/scripts/create-merchant.js` or `POST /admin/merchants` (public registration only allows customer/courier on purpose).

## v2 — multi-category marketplace (see JWA-45)

`SPEC_MULTISTORE.md` (this directory) expands the app beyond restaurants to grocery, pharmacy, mall, electronics,
mobile_shop, bakery, butcher, greengrocer, flowers_gifts, other. **Backend (JWA-46) and both mobile surfaces
(JWA-47 customer, JWA-48 merchant/courier) are implemented** — see the table above and `API.md` for the full
server contract. `store/compliance/` (JWA-49) has the licensing, returns, merchant-onboarding, and
merchant-agreement research drafts for v2 (lawyer/owner review required, same as `store/legal/`); it does not
change any code. Full npm/tsc/export verification status across the whole v2 surface is tracked in `TEAM_LOG.md`
and `QA_REPORT.md` (JWA-51) — check there before treating any single area as release-ready.
