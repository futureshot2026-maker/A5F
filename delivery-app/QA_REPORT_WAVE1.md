# QA_REPORT_WAVE1.md — Elak (إلك) Wave 1 review

Author: Dany (agent 490b7bd3), issue JWA-68 (first sub-task). Date: 2026-12-25.
Scope: `WAVE1_BRIEF.md` — Rewan (server: trust badges, load-aware dispatch,
stale courier-location flag), Rose (mobile: saved addresses, reorder,
Arabic-dialect search), Pup (mobile: tracking screen honesty, WhatsApp
support), Scope (mobile: verified/price-match badges, Trust & Safety
screen). Read-only review — no application code was changed for this report
(fixes, if any, are logged separately below).

There is no git repository here (`git status` fails with "not a git
repository"), so this is a review of the current file contents against
`WAVE1_BRIEF.md`'s stated scope, not a line-by-line diff against a prior
commit — there is no prior commit to diff against. `TEAM_LOG.md` has no
wave-1 entries from Rewan/Rose/Pup/Scope yet (last entries are the earlier
v2 wave, JWA-40..JWA-52), so this report is itself the only record that
wave 1 was checked.

## Verdict: PASS, no blocking defect. One stale/misleading comment fixed (see §4).

## 1. Automated gates actually run

| Check | Result |
|---|---|
| `cd server && npm test` | **38/38 pass**, 0 fail |
| `cd mobile && npx tsc --noEmit` | clean, exit 0 |

## 2. Server (Rewan's scope) — verified against `server/src/app.js` + `domain.js` + `test/api.test.js`

- **Trust badges are admin-only, never merchant-settable**: `stores.verified`
  and `stores.price_match_pledge` default to 0 (`db.js:53-54`). The only
  write path is `PATCH /admin/stores/:id` (`app.js:527-535`, `auth('admin')`),
  whose body schema accepts only `{verified?, price_match_pledge?}`. The
  merchant-facing `PATCH /stores/:id` (`app.js:190-201`, `auth('merchant',
  'admin')`) accepts only `{is_open, prep_minutes, opening_hours, phone}` —
  a merchant literally cannot put either flag in that schema; zod strips/
  rejects unknown keys are irrelevant here since the two fields simply
  aren't in that object at all. Both flags are returned on `GET /stores`
  and `GET /stores/:id` (plain `SELECT *`). Covered by
  `test/api.test.js:473` ("store trust badges ... off by default,
  admin-settable only, exposed in /stores and /stores/:id").
- **Load-aware dispatch** (`GET /courier/available`, `app.js:467-485`):
  counts the courier's own non-terminal orders and, once that count exceeds
  `MAX_ACTIVE_ORDERS_PER_COURIER` (1), returns an empty order list rather
  than the brief's literal wording "sorted/penalised" (which reads as a soft
  demotion in ranking). What's shipped is a harder cutoff: full exclusion,
  not just a lower sort position. This is a legitimate reading of "load-aware
  dispatch" (the research note `domain.js:69-72` cites explicitly describes
  it as exclusion), the test name itself says "penalised (excluded)", and
  the behavior is honest and defensible — flagging only so the wording gap
  is a known, reviewed choice rather than an unreviewed drift from the brief.
  Among orders actually shown, sorting is by `to_store_km` ascending, as
  specified. Covered by `test/api.test.js:511`.
- **Stale courier-location flag**: `domain.js:76-84` `isLocationStale()`,
  threshold `COURIER_LOCATION_STALE_MINUTES = 2`, applied in `orderView()`
  (`app.js:282`) so every order response carries `courier.location.stale`.
  Covered by `test/api.test.js:555`. One maintainability note: the mobile
  client duplicates this same "2 minutes" threshold as a literal default
  (`mobile/src/lib/api.ts:126`, `isStale(iso, maxAgeMs = 2*60*1000)`)
  instead of reading it from the server. Today the two numbers agree; if
  either side's threshold is ever changed without updating the other, the
  client and server would silently disagree about what counts as stale.
  Not a defect in what's shipped, just a drift risk worth a future ticket
  (e.g. return the threshold itself from the API, or a shared constant),
  not worth blocking wave 1 on.
- No cross-store or cross-role leakage found in the three endpoints touched
  by this wave (`/stores`, `/stores/:id`, `PATCH /admin/stores/:id`,
  `GET /courier/available`) — all either public read-only reference data or
  gated by `auth('admin')` / `auth('courier')` and scoped to `req.user.id`.

## 3. Mobile (Rose/Pup/Scope's scope) — verified against the actual `mobile/src` files

- **Saved addresses** (`mobile/src/lib/addresses.ts`): device-local only
  (`SecureStore`, or `localStorage` on web), capped at `MAX_SAVED_ADDRESSES =
  5`, `addSavedAddress` returns `null` instead of evicting the oldest once
  full — `settings/addresses.tsx` and `cart.tsx` both handle that `null` by
  showing `savedAddressLimitReached` rather than silently dropping the save.
  Picking a saved address (`cart.tsx:37`) just copies its `line/lat/lng`
  into the normal `POST /orders` address payload — no new server concept,
  nothing synced off-device until the user places an order with it.
- **Reorder** (`orders.tsx:23-54`): re-checks every line against the
  store's *current* product list (`available`, `stock_qty`) before adding
  anything to the cart; items that are gone are named explicitly in an
  alert rather than silently dropped, and if nothing is available it tells
  the user that instead of adding an empty cart. Matches the brief's
  "honestly still there... tell the user by name which ones were skipped"
  requirement exactly.
- **Arabic-dialect search** (`mobile/src/lib/search.ts`, used from
  `index.tsx`): `stripDiacritics` (safe to send to the server's raw
  substring search) is kept separate from `normalizeArabic` (lossy
  hamza/alef-maqsura/taa-marbuta folding, explicitly documented as unsafe
  to send to the server and only used client-side against already-loaded
  `nearby` stores). Checked the actual call sites
  (`index.tsx:60,70-72`): `stripDiacritics` goes into the `/search` query
  string; `normalizeArabic` is only ever used to compare two
  already-normalized local strings. No misuse found. 300ms debounce via
  `useDebounced` before the query even fires.
- **Tracking screen honesty** (`order/[id].tsx`): manual status steps come
  straight from the real `FLOW` array / order status, no invented states;
  the "location not updating" notice (`t('locationStale')`) only shows when
  `isStale(...)` is true *and* the order isn't already `delivered` (so a
  completed order doesn't show a scary stale warning for a courier who's
  long since gone offline). WhatsApp button only renders when
  `SUPPORT_WHATSAPP_NUMBER` is non-empty, both here and on the support
  screen and `.env.example` documents the "hidden if unset" contract
  (`support.ts:1-12`, `order/[id].tsx:71-73`, `settings/support.tsx:34-40`).
- **Trust & Safety screen** (`settings/trust-safety.tsx`): every bullet
  (delivery code, COD limit, age/prescription rules, account deletion,
  reports) corresponds to a real, shipped, tested server behavior; nothing
  else is claimed. No "price match" or "verified" claims leak into this
  screen beyond what the API flags actually say.
- **Store card/detail badges** (`index.tsx:32-37`, `store/[id].tsx:85-90`):
  render `verifiedBadge`/`priceMatchPledgeBadge` iff `store.verified === 1`
  / `store.price_match_pledge === 1` from the API response — exactly the
  flags, no inference or guessing on the client side.
- **i18n coverage**: compared every `t('...')` call site across
  `mobile/src` (155 distinct literal keys found) against both the `en` and
  `ar` dictionaries in `mobile/src/lib/i18n.tsx` — every key used resolves
  in both languages (the one apparent gap, `locationStale`, turned out to
  be a false positive from my own grep: it's defined with double quotes in
  `en` since its English string contains an apostrophe, single quotes in
  `ar`). `t()` itself falls back to the key name instead of crashing on a
  truly missing key (`i18n.tsx:215`), so even a future miss would be a
  visible mistranslation, not a runtime error.

## 4. Fixed: stale comment in `mobile/src/app/(customer)/store/[id].tsx`

Found a factually wrong comment (lines 34-36, before this fix): it claimed
*"GET /stores/:id is documented (API.md) to embed category_info on the
store, but the live server does not currently send it"*. That's not true of
the code as it stands today — `app.js:172-173` does attach `category_info`
to the store object, and `test/api.test.js:102` asserts exactly that
(`r.body.store.category_info.slug === 'restaurant'`), with a test comment
noting mobile needs it "without a second request." The mobile code's
fallback (`category_info ?? categories?.find(...)`) is harmless either way
and I did not need to change that logic — only the comment was wrong, and a
wrong "the server doesn't actually do X" comment is exactly the kind of
thing that causes a future reader to add unneeded defensive code or miss a
real regression if the server behavior ever did change. Reworded it to
state the fallback exists for robustness against a future server change,
not because of a current gap. No behavior change; `npx tsc --noEmit` still
clean after the edit.

## 5. What I did not check

No device/simulator run (this is a static review only, same limitation
every prior QA pass in `TEAM_LOG.md` has logged); no load-testing of the
dispatch exclusion under real concurrent courier traffic; Rewan's
in-progress Wave 2 work (`order_items.substitution_state`,
`orders.dest_landmark` — already partially visible in `db.js`/`app.js` as
of this review) is out of this report's scope, since it belongs to a
different brief (`WAVE2_BRIEF.md`) and a different, still-open task.
