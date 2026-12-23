# Wasal (وصل) — food delivery for Palestine

Monorepo: `server/` (REST API, Node 22, Fastify, SQLite) and `mobile/` (Expo / React Native app for customers and couriers, EN + AR).

## Status — be clear about what exists

| Area | State |
|---|---|
| API: auth (JWT, bcrypt), restaurants/menu, orders with server-side pricing, status state machine, courier claim (atomic), courier tracking, admin stats | Built, **19 automated tests pass** (`cd server && npm test`) |
| Mobile app: login/register, browse, cart, checkout (cash / test card), live order tracking (5 s polling), courier online toggle, claim, pickup, deliver | Built, **type-checks and bundles for Android**. **Not yet run on a real phone or emulator.** |
| Card payments | **Mock only.** `server/src/payments.js` has a provider interface; a local payment gateway must be integrated and tested (Stripe is not generally available to Palestinian merchants); card is off by default. In production the server refuses card orders until `PAYMENT_PROVIDER` is set. |
| Map view / route / push notifications | Not built. Tracking shows coordinates; add `react-native-maps` + `expo-notifications`. |
| Restaurant tablet app / admin web panel | Not built. Restaurants can use the API (`restaurant` role); needs a UI. |
| Store release | Needs your Apple/Google developer accounts. Not done. |

## Run locally
```bash
cd server && npm install && npm run seed && npm start      # http://localhost:3000
cd mobile && cp .env.example .env && npm install && npx expo start
```
On a physical phone set `EXPO_PUBLIC_API_URL` to your computer's LAN IP, not `localhost`.
Demo accounts (seed only, never in production): `customer@`, `courier@`, `restaurant1@`, `admin@demo.local`, password `demo-password-1`.

## Before real launch (checklist)
1. Host the API (Fly.io / Railway / a VPS) with `NODE_ENV=production`, a long random `JWT_SECRET`, HTTPS, and a persistent `DB_PATH` volume with backups. SQLite is fine for a pilot; move to PostgreSQL before scale.
2. Implement and test the Stripe provider; add webhooks and refunds.
3. Run `npx expo install --fix` (dependency versions were pinned without access to Expo's compatibility service), then test on iOS and Android devices.
4. Add maps, push notifications, address autocomplete/geocoding.
5. Legal (Palestine): the privacy policy and terms in `store/legal/` are DRAFTS; have a licensed Palestinian lawyer review them, plus courier contracts and local food-delivery rules.
6. Create restaurant and admin accounts through the database or an admin tool (public registration only allows customer/courier on purpose).
