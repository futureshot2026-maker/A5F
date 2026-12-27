# QA_REPORT_V2.md — Elak (إلك) v2 multi-category marketplace: final QA & security review

Author: Dany (agent 490b7bd3), issue JWA-51, under parent JWA-45.
Date: 2026-12-23T16:47Z. Read-only review — no code was modified for this report.
Read `SPEC_PALESTINE.md` then `SPEC_MULTISTORE.md` in full before starting, per the issue's own rule.

Started only after confirming via the issues API that all five blocking siblings
(JWA-46 backend, JWA-47 mobile customer, JWA-48 mobile merchant/courier, JWA-49
compliance research, JWA-50 release/deploy docs) were `status: done`.

## Verdict: **PASS** (no blocking defect found)

v2's business rules named explicitly by the task (inventory race, delivery-code
limit, cod_limit enforcement, merchant/admin authorization, cross-store
isolation) are implemented correctly and covered by real, passing, non-mocked
tests. `npm test`, `tsc --noEmit`, and an offline Android export all pass. The
defects below are real but none are launch-blocking on their own; #1 (stale
legal docs) is the one item that should be closed out before a real store
submission, since it's the one thing this issue was specifically asked to
check and it does not currently hold.

## 1. Automated gates

| Check | Result |
|---|---|
| `cd server && npm test` | **34/34 pass**, 0 fail |
| `cd mobile && npx tsc --noEmit` | clean, exit 0 |
| `cd mobile && EXPO_OFFLINE=1 CI=1 npx expo export --platform android` | succeeded, 1172 modules bundled, `dist/` produced then deleted (build artifact, not tracked) |

## 2. Business-rule verification (race conditions, codes, limits)

All verified by reading `server/src/app.js` against `SPEC_MULTISTORE.md` *and*
confirming each has a real passing test in `server/test/api.test.js` (not just
present in the diff):

- **Inventory race** (`test('inventory race: two concurrent orders for the
  last unit of stock...')`): fires two `POST /orders` concurrently via
  `Promise.all` for the same `stock_qty=1` product; exactly one gets `201`,
  the other `409 out_of_stock`, final stock is `0`. The server does a
  pre-check (line ~336, fast-fail before any DB writes) *and* a second
  check-then-decrement inside one `BEGIN`/`COMMIT` transaction with no
  `await` in the critical section (`app.js:374-395`) — correct double-check
  pattern, and `node:sqlite`'s `DatabaseSync` makes the critical section
  genuinely synchronous, so there is no interleaving window.
- **Delivery-code 5-strike lockout**: `app.js:426-437` increments
  `bad_delivery_code_attempts` and sets `delivery_code_locked` at the 5th
  wrong attempt; a 6th attempt gets `409 locked_pending_admin` without even
  comparing the code again. Covered by two tests, including one that confirms
  a merchant can see `delivery_code_locked: true` on the order (so someone
  actually notices it needs resolving) while the raw code still never leaves
  the customer's own view, and that an admin can resolve the lock by posting
  the status with no code at all.
- **`cod_limit_cents` enforcement**: `app.js:363-366` rejects with
  `422 cod_limit_exceeded` whenever `total_cents` exceeds the category limit,
  **regofless of `payment_method`** — correct per spec, since card is off by
  default anyway, so a large electronics/mobile_shop order is refused online
  either way. Two tests cover this (one hits the 1500₪ mobile_shop cap).
- **Age confirmation**: `app.js:359` requires `confirm_age: true` in the body
  whenever any line item is `age_restricted`; tested.
- **Prescription gating**: `app.js:334` rejects `422 prescription_required`
  per item before any transaction starts; prescription items are listed
  (visible) but never orderable, matching spec.
- **Card payments still off by default**: `server/src/palestine.js`
  `CARD_PAYMENTS_ENABLED` still defaults to `false` (env-gated), unaffected
  by the v2 migration; `payments.js` still returns `card_payments_disabled`
  while off.

## 3. Authorization / cross-store data leakage review

Read all of `server/src/app.js` (535 lines) with this question specifically in
mind: can one merchant see or touch another store's data, and can a mall's
child-store isolation be bypassed?

- `ownsStore(req, id) = role==='admin' || req.user.store_id === id` gates
  every merchant-facing mutation: `PATCH /stores/:id`, `POST
  /stores/:id/products`, `PATCH /products/:id`, `DELETE /products/:id`,
  `POST /merchant/products/bulk` — all check it, using the *product's own*
  `store_id` (re-fetched from the DB, not trusted from the client) for the
  product-level endpoints. No path found where a merchant can write to a
  store they don't own.
- `canSee(u, o)` gates all order reads (`GET /orders`, `GET /orders/:id`,
  `POST /orders/:id/status`): customer sees only their own orders, merchant
  only orders on their own `store_id`, courier only orders assigned to them,
  admin sees all. `GET /orders/:id` returns a generic `404` (not `403`) for
  orders the caller can't see, correctly avoiding existence-leak via status
  code.
- `orderView()`'s customer-PII block (`name`/`phone`, added for the merchant
  "call customer" button) is gated on `role in [merchant, admin]` but does
  **not** itself re-check `store_id` ownership — it is safe today only
  because every call site that invokes it for a merchant has already
  filtered the order list to that merchant's own `store_id` first (`GET
  /orders`, `GET /merchant/orders`). This is a **latent defense-in-depth
  gap, not an active vulnerability**: if a future endpoint ever calls
  `orderView` on an order list that mixes stores before this check, it would
  leak another store's customer PII to the wrong merchant. Logged as
  defect #3 below.
- Mall containers: `POST /admin/stores` rejects `mall_cannot_be_nested` and
  `invalid_mall_id`; `POST /stores/:id/products` rejects
  `mall_cannot_have_products`; `GET /stores?category=` hides child stores
  from the general listing unless `mall_id` is explicitly requested. Malls
  cannot receive orders (`cannot_order_from_mall`). All matches spec.
- Admin's `GET /merchant/orders?store_id=` has no actual `store_id` filter —
  an admin always gets all orders, full stop. This matches what `API.md` now
  documents (already corrected and logged by JWA-46 after JWA-48 first
  flagged it) rather than being an undocumented bug; not a leak since admin
  is already allowed to see everything. Low-severity usability gap only
  (listed as defect #4).
- Rate limiting: `POST /orders` (20/min) and all `/courier/*` endpoints
  (60/min) carry `config.rateLimit`, matching the spec's explicit
  instruction to add these.

**No cross-store data leakage was found in the live code paths actually
reachable today.**

## 4. npm audit

Same findings as the v1 `QA_REPORT.md`, unchanged by the v2 work (ran fresh,
not copied from the old report):

- **Server — 1 high**: `zod@3.23.8` (installed via `^3.23.8`), advisory
  GHSA-mrhx-c7xc-m3w5 ("Zod can exhaust memory while validating oversized
  constrained collections"), fix requires a semver-major bump to `zod@4.6.7+`.
  Every schema in `app.js` already sets explicit `.max()` bounds on arrays
  and strings (e.g. `items: z.array(...).min(1).max(50)`,
  `products: z.array(...).min(1).max(500)`), which is the usual mitigation
  for this class of advisory — this reduces but does not by itself fully
  rule out exploitability of the specific zod bug; this agent had no
  internet access in this sandbox to confirm the advisory's exact technical
  condition. **Recommendation: schedule the zod v3→v4 migration** (it's a
  breaking change, needs its own testing pass) rather than leaving it
  indefinitely.
- **Mobile — 14 advisories (12 high, 2 moderate)**: all in the Expo/EAS
  build-tooling dependency chain (`@expo/cli`, `@expo/config-plugins`,
  `xcode`, `plist`, `simple-plist`, `minimatch`, etc.) — these run at build
  time on a developer/CI machine, not shipped inside the compiled app
  bundle. **Recommendation: upgrade the Expo SDK/CLI toolchain** when
  convenient; not an in-app runtime risk.

## 5. RTL / Arabic-default check

Reviewed every new v2 screen under `mobile/src/app/(customer)/*` and
`mobile/src/app/(merchant)/*`.

- All screens use the shared `Row` primitive (`mobile/src/lib/ui.tsx:33-36`),
  which reads `isRTL` from the language context and sets
  `flexDirection: isRTL ? 'row-reverse' : 'row'` — correctly RTL-aware,
  already vetted in the v1 QA pass and unchanged.
- The two places using a raw literal `flexDirection: 'row'` (category icon
  grid in `(customer)/index.tsx:87`, option-choice chips in
  `(merchant)/product/new.tsx:51`) are both `flexWrap: 'wrap'` grids where
  item order is cosmetically direction-neutral — not a real RTL defect.
- `store/[id].tsx`'s stock-badge text is explicitly built both ways
  (`isRTL ? "${t('left')} ${qty}" : "${qty} ${t('left')}"`) rather than
  relying on bidi text shaping alone — a deliberate, correct choice.
- **Minor cosmetic i18n gap found**: `(customer)/index.tsx:18` and
  `(customer)/category/[slug].tsx:38` render the ETA as a hardcoded English
  literal, `` `${store.eta_minutes} min` ``, with no AR translation — so an
  Arabic-language user still sees a Latin-script "min" fragment inside an
  otherwise fully Arabic card. Not an RTL layout bug (doesn't break mirroring),
  just an untranslated string. Listed as defect #5.
- Could not verify native RTL mirroring on a real device/simulator — no
  emulator is available in this sandbox, same limitation every prior agent in
  `TEAM_LOG.md` has hit and logged. Relied on static code reading; the
  previously-logged `expo start --web` + headless-Chrome DOM check (JWA-40)
  already confirmed RTL flips correctly at the layout-primitive level and no
  v2 screen deviates from that primitive.

## 6. Legal / compliance docs vs. what the app actually collects — **the one real gap**

This is the finding that matters most for this specific issue's charge
("مطابقة الوثائق القانونية لما يجمعه التطبيق فعلا"):

**`store/legal/privacy-policy-{ar,en}.md` and `store/legal/terms-{ar,en}.md`
— the actual documents a real user or App Store/Play reviewer would
read — were never updated for v2.** Checked by grep for every v2-specific
term (pharmacy/صيدلية, electronics/إلكترونيات, prescription/وصفة, merchant/
تاجر, mall/مول, delivery_code/رمز التسليم, age_restricted) across all four
files: **zero real matches** (a few string matches were false positives —
"البريد الإلكتروني" = "email" matching the substring "إلكترون", not a real
"electronics" mention). These four files still describe a restaurant-only
delivery app exactly as they did for v1: "كل مطعم يحدد أسعاره وقوائمه" (every
*restaurant* sets its prices and menus), no mention of pharmacies requiring
a prescription-rejection flow, no mention of the delivery-code shown to
couriers, no mention of merchant accounts, no mention of age-confirmation
for restricted items. A real user reading the privacy policy today would not
learn that the app now also handles pharmacy orders, electronics with a
spending cap, or that merchants (a new account type with its own PII) can
see their name and phone number.

This is **not** the same gap `store/compliance/*` already flags as open —
those files are explicitly research-only drafts for the planned onboarding/
licensing process and say so themselves. The gap here is narrower and more
concrete: the *live* consumer-facing privacy policy and terms of service are
simply stale relative to the app that now actually ships.

Also stale, lower stakes (internal navigation docs, not user-facing, but
should be corrected before anyone relies on them to decide what's done):
- `store/README.md`'s `compliance/` row still says "describes a planned
  multi-category marketplace that does not exist in the shipped code yet" —
  false as of today; v2 is `done` and shipped.
- `store/compliance/README.md` likewise still says the JWA-45 sub-tasks
  "actually ship" in the future tense.
- `store/apple-app-privacy.md`, `store/google-data-safety.md`,
  `store/content-rating.md` each have a "## v2 (planned)... **Not live
  yet.** As of 2026-12-23, ... not implemented" paragraph — also now false;
  the content *underneath* that paragraph (the actual analysis of
  merchant data/age-confirmation/prescription data) reads as still broadly
  correct against the shipped v2 code (confirmed: `confirm_age` is indeed
  order-level only, no stored DOB; card payments are indeed still cash-only;
  merchant onboarding documents are indeed collected offline per
  `merchant-onboarding-requirements-*.md`, not through the app) — only the
  "not live" framing sentence is wrong, not the substance.
- By contrast, the top-level `README.md` **was** correctly updated (its v2
  row already says "Built, 34 automated tests pass" / "Built and
  type-checked for Android") — this inconsistency between `README.md` (kept
  current by the engineering agents) and the `store/` docs (not revisited
  after the compliance-research task finished) is the actual root cause:
  nobody owned going back to flip "planned" → "shipped" in the store-facing
  docs once JWA-46 through JWA-50 actually landed.

**This does not block a technical PASS** (no code defect, no data actually
mishandled — the app only collects what engineering built, and that matches
what `SPEC_MULTISTORE.md` intended), but it is a real, owner-actionable gap
that must be closed (by a lawyer-reviewed update to the privacy
policy/terms, not an engineering change) before any real store submission.

## 7. Defect list (severity-ranked; none blocking)

1. **[Medium] Legal docs stale for v2** — §6 above. Owner action: have a
   licensed lawyer review and update `store/legal/privacy-policy-*.md` and
   `store/legal/terms-*.md` to cover pharmacy/prescription handling,
   electronics/mobile-shop COD limits, merchant accounts and their visibility
   of customer name/phone, age-restricted-item confirmation, and the
   delivery code. Also flip the stale "not live"/"planned" framing in
   `store/README.md`, `store/compliance/README.md`, and the three
   Apple/Google policy docs' v2 sections to reflect that v2 has shipped.
2. **[Medium, pre-existing, unresolved] `zod@3.23.8` high-severity advisory**
   (GHSA-mrhx-c7xc-m3w5) in the server. Mitigated in practice by explicit
   `.max()` bounds on every schema, but not formally fixed. Same finding as
   v1's `QA_REPORT.md`; still open. Recommend scheduling the v3→v4 migration.
3. **[Low] `orderView()`'s merchant/admin customer-PII exposure has no
   store-ownership check of its own** — safe today because every call site
   pre-filters by `store_id`, but it's not defense-in-depth. Recommend adding
   an explicit `o.store_id === req.user.store_id` guard (or reuse
   `ownsStore`) inside `orderView` itself for merchants, matching how
   `canSee` already treats order-level access everywhere else.
4. **[Low] `GET /merchant/orders` ignores `?store_id=` for admin callers**
   (always returns all orders) — matches current `API.md` documentation
   (already corrected), not a leak, but means an admin has no server-side
   way to scope the merchant inbox view to one store; purely a UX/API-
   completeness gap.
5. **[Low, cosmetic] Hardcoded English "min" (minutes) string** in
   `(customer)/index.tsx:18` and `(customer)/category/[slug].tsx:38` — shows
   even when the UI language is Arabic. Add an AR/EN i18n key and use it in
   both places instead of the literal `` `${x} min` `` template.
6. **[Low, build-tooling only] 14 npm-audit advisories in mobile's Expo/EAS
   dependency chain** (12 high, 2 moderate) — build-time only, not shipped
   in the app bundle. Recommend an Expo SDK/CLI upgrade when convenient; same
   finding as v1.

## 8. Could NOT verify (sandbox limitations, explicit)

- Any of this on a real iOS/Android device or emulator — no simulator/
  emulator/Xcode/`adb` is available in this sandbox (same limitation every
  prior agent in `TEAM_LOG.md` already hit and logged). Native RTL mirroring
  after an app restart, real touch-target feel for the option-choice bottom
  sheet, and the merchant "new order" gold-banner's actual attention-getting
  effect were all reviewed via static code reading only.
- Whether the specific zod advisory is actually exploitable against this
  app's schemas — no internet access in this sandbox to read the advisory's
  full technical detail beyond `npm audit`'s summary line.
- Any Palestinian licensing/regulatory fact, or Apple's/Google's current
  published policy wording — both explicitly out of scope for an engineering
  QA pass and already flagged as requiring a lawyer/live-policy check by
  `store/compliance/*` itself; not re-litigated here.
- Did not independently re-derive every error-code path in `API.md` against
  the server line by line (e.g. `below_minimum_order`,
  `out_of_delivery_range`, `invalid_options`) — relied on the fact that
  JWA-47's log already exercised these against a real disposable server and
  found them consistent; spot-checked the ones this task explicitly names
  (race, lockout, cod_limit, age/prescription) myself instead of re-running
  everything from scratch.

## 9. Code changes made by this task

**None.** This was a read-only QA/security review, per the issue's own rule
("لا تعدل الكود"). No file under `server/`, `mobile/`, or `store/` was
modified by this report; `mobile/src/lib/i18n.tsx` was read but not touched
(no missing key was found that this task needed to add).
