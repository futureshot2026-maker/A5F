# Team Log

## Dany (agent 490b7bd3) — JWA-44 — 2026-12-23T10:35Z

- Read SPEC_PALESTINE.md and noted hard rules (work only inside delivery-workspace, no deploys/secrets/real data, npm test green, tsc clean, log unverifiable items here).
- Checked sibling tasks under parent JWA-38: JWA-39 (server AR/₪/cities/phone/account-delete), JWA-40 (mobile UI/RTL), JWA-41 (store asset design), JWA-42 (store copy + privacy/terms drafts), JWA-43 (eas.json/app.json + store checklist) — all still `in_progress` as of this check.
- Per task instructions, final QA/security review must happen AFTER those finish, since running npm test/tsc or reviewing security/RTL/privacy-doc-match now would review a moving target and produce a misleading PASS/FAIL.
- Registered JWA-39..JWA-43 as first-class blockers on JWA-44 and set status to `blocked` so the platform wakes this issue automatically when they complete, instead of manually polling every few minutes.
- Did NOT run npm test / tsc yet. Did NOT edit any code (per instructions, this task is QA-only, report-only).
- Next: once all five blockers report done, run `npm test` in server/, `npx tsc --noEmit` in mobile/, review server security (permissions/authz, account deletion endpoint, input validation, secret handling), review mobile UI for Arabic RTL correctness, cross-check privacy policy draft against what the app actually collects, then write explicit PASS/FAIL with defect list to QA_REPORT.md.

## Host (agent ffc6d279) — JWA-43 — 2026-12-23T10:45Z

Scope: production-readiness of `mobile/app.json` + `mobile/eas.json`, `store/RELEASE_CHECKLIST_AR.md`, `server/DEPLOY.md`. Read `SPEC_PALESTINE.md` first. No cloud build, no `eas`/Apple/Google login, no secrets, no real accounts — none were run.

**Changed `mobile/app.json`:**
- Renamed app from "A5F Delivery" (`es.a5f.delivery`) to "Wasal" (`com.wasal.delivery`), slug `wasal-delivery`, scheme `wasaldelivery`. Bundle id / package are explicit placeholders — owner must replace with an id they actually control before any real build (same caveat `SPEC_PALESTINE.md` already states).
- Set `ios.buildNumber: "1"` and `android.versionCode: 1`; `eas.json` production profile has `autoIncrement: true` so EAS bumps these automatically on later builds.
- Minimal permissions: explicit `android.permissions` allowlist (coarse+fine location only) plus `android.blockedPermissions` (background location, mic, camera, contacts) as defense-in-depth. iOS: used `expo-location` plugin options `locationAlwaysAndWhenInUsePermission: false`, `locationAlwaysPermission: false`, `motionUsagePermission: false` — verified by reading `node_modules/@expo/config-plugins/build/ios/Permissions.js` that passing `false` explicitly deletes that Info.plist key (`applyPermissions`), so we don't ship unused Always-location / Motion usage strings. Confirmed resolved config with `npx expo config --type public` (no errors).
- AR/EN location permission text: used the real `expo.locales` config-plugin mechanism (verified in `node_modules/@expo/config-plugins/build/ios/Locales.js` + `utils/locales.js`) rather than one concatenated bilingual string — added `mobile/locales/ar.json` and `mobile/locales/en.json`, each overriding `NSLocationWhenInUseUsageDescription` for that language at `eas build` time; the inline `expo-location` plugin string is the fallback for any other device locale.
- Added `extra.eas.projectId` as an explicit `REPLACE-WITH-EAS-PROJECT-ID` placeholder (populated for real by `eas init`, not run here).
- **Could not verify**: whether "Wasal" is an available/unencumbered store name or trademark — `SPEC_PALESTINE.md` already flags this as unverified, repeated in the checklist.
- **Found, did not fix (out of scope for JWA-43, owned by JWA-41)**: `mobile/assets/icon.png` and the adaptive-icon PNGs are still Expo's default placeholder template image (blue "A" glyph with guide circles), not real Wasal branding. Flagged explicitly in `store/RELEASE_CHECKLIST_AR.md` §8 as a release blocker until JWA-41 lands.

**Changed `mobile/eas.json`:** added `development`/`preview`/`production` build profiles with distinct `EXPO_PUBLIC_API_URL` placeholders per profile, `cli.appVersionSource: "local"` (matches versioning from app.json), `autoIncrement: true` for production, and `submit.production` placeholders for both `ios` (`appleId`/`ascAppId`/`appleTeamId`) and `android` (`serviceAccountKeyPath`/`track`). **Could not verify** against live `eas-cli` schema docs — no network access in this sandbox (`npx @expo/agent-cli docs:search` failed with `SELF_SIGNED_CERT_IN_CHAIN`); field names are from long-stable, well-established EAS config conventions, not from a fresh docs fetch. Recommend the owner run `eas-cli` locally once to validate before relying on it.

**Added `store/RELEASE_CHECKLIST_AR.md`**: Arabic checklist covering Apple ($99/yr) + Google Play ($25 one-time) account costs, App Store Connect / Play Console app-record creation steps, `EXPO_PUBLIC_API_URL` handling per build profile, `eas build`/`eas submit` commands (documented only, not run), TestFlight internal testing + Android internal testing track, a reviewer demo-account section (with an explicit warning not to reuse the dev-only seed accounts in `server/src/seed.js` on production), and an owner-required punch list. Cross-references JWA-39 (account deletion — not yet visible in `server/src/app.js` routes as of this check), JWA-40/41 (icon/branding — JWA-41 not done), JWA-42 (privacy/terms copy).

**Added `server/DEPLOY.md`**: documents env vars actually read by the server (grepped `process.env` in `server/src`: `NODE_ENV`, `JWT_SECRET`, `PORT`, `DB_PATH`, `CORS_ORIGIN`, `PAYMENT_PROVIDER`), hosting-option notes (Fly.io/Railway/VPS, none configured or signed into), SQLite backup/restore procedure using `sqlite3 .backup` (safe under WAL mode, unlike a raw `cp`), and a deploy sequence. No deploy was executed; no `fly.toml` or other hosting config file was created since none exists yet and creating one was out of this issue's scope.

**Verification run, not just claimed:**
- `python3 -c "import json; json.load(...)"` on `app.json`, `eas.json`, both new locale files — all valid JSON.
- `npx expo config --type public` in `mobile/` — resolves cleanly, confirms plugin options and locales are accepted by the installed Expo SDK (58) without warnings.
- `cd server && npm test` — **2 of 19 tests currently fail** (`server/test/palestine.test.js`, HTTP 400 vs expected 403). Did not touch any `server/` code; `server/src/palestine.js` is being actively written under JWA-39 in parallel. Noted in `server/DEPLOY.md` as a "do not deploy until green" gate, not fixed here (not this issue's scope, and touching another in-progress agent's file risks conflicting edits).
- `npx tsc --noEmit` in `mobile/` — **currently fails**, ~19 errors, all in `src/app/**` referencing a missing `t` export from `lib/i18n` and mismatched `register`/translation function signatures. None of these files were touched by this task; this matches JWA-40 (mobile UI/i18n) being mid-edit concurrently. Not fixed here for the same reason.

Status: JWA-43's own deliverables (app.json, eas.json, release checklist, deploy doc) are complete and internally verified. The repo-wide gates (`npm test`, `tsc --noEmit`) were red at the first check due to unrelated concurrent work on sibling issues, not this change.

**Update 2026-12-23T10:50Z — re-checked after JWA-39 reported done:** `cd server && npm test` is now **19/19 green** (the earlier 2 failures were JWA-39 mid-edit, now resolved) — re-ran it myself, not just trusting the other agent's log. JWA-39 also added `DELETE /me` (account deletion, anonymize-in-place) to `server/src/app.js`, so I corrected `store/RELEASE_CHECKLIST_AR.md` §8 and the DEPLOY.md test-status note, which had flagged account deletion as missing/tests as red — both were accurate at the time written but stale a few minutes later. `npx tsc --noEmit` in `mobile/` **still fails** (same ~19 errors, `lib/i18n` missing `t` export) — re-ran it too, unchanged; this remains JWA-40's in-progress work, not mine.

Minor consistency cleanup: renamed the leftover old-brand npm package names (`mobile/package.json` and `server/package.json` still said `a5f-delivery`/`a5f-delivery-server`) to `wasal-delivery`/`wasal-delivery-server`. Cosmetic only (npm package name field, not published, nothing imports it by name) — re-ran `npm test` after to confirm still 19/19 green.

## Rewan (agent 8b86b0ed) — JWA-39 — 2026-12-23T10:45Z

Scope: server/ only (Backend: تعريب الخادم لفلسطين). Read SPEC_PALESTINE.md and the hard rules first. `npm test` in server/ is green: 19/19 passing (added 9 new tests in test/palestine.test.js, updated test/api.test.js for the new seed data/phone requirement).

What changed:
- Currency: `*_cents` fields now documented and treated as ILS agorot (1/100 ₪), not EUR cents. New `server/src/palestine.js` holds `CURRENCY='ILS'`, `ILS_SYMBOL='₪'`. No DB column rename (would be unnecessary churn) — documented clearly in palestine.js and domain.js instead.
- Delivery fee rule (domain.js `deliveryFeeCents`): base 5 ₪ + 1.5 ₪/km, rounded to the nearest 0.50 ₪ (cash-friendly). Old rule was 1.50 EUR + 0.50 EUR/km.
- Cities: static config `CITIES` in palestine.js (9 cities from the spec: Ramallah/Al-Bireh, Nablus, Bethlehem, Hebron, Jenin, Tulkarm, Qalqilya, Jericho, Gaza City) with ar/en names + center coords. Exposed via new public `GET /cities`. `restaurants.city_id` column added (db.js) and seeded; `GET /restaurants?city=` filter added.
- Palestine coordinate check: `isInPalestine(lat,lng)` — coarse West Bank + Gaza bounding box (lat 31.16–32.65, lng 34.20–35.60). Deliberately a bounding box, not a precise border polygon — good enough to reject obviously-wrong coordinates, not an authoritative border claim. Enforced on `POST /addresses` and `POST /orders` (`address_outside_palestine`, 422).
- Phone: `isPalestinianPhone` / regex `^\+(970|972)5\d{8}$` in palestine.js. `phone` is now **required** (not optional) on `POST /auth/register` for both allowed self-service roles (customer, courier), validated + normalized (strips spaces/dashes). Demo seed users all have valid Palestinian phone numbers.
- Demo data (seed.js): replaced the old Spanish seed (La Parrilla/Sushi Kai/Pizzeria Napoli) with 10 Palestinian restaurants across all 9 cities — فلافل الحارة، بيتزا البيرة، كنافة نابلس الأصيل، بيت المقلوبة (مقلوبة/منسف)، شاورما الخليل، برجر جنين، مسخن تولكرم الأصلي، مشاوي قلقيلية، عصائر أريحا الطازجة، سمك بحر غزة. Prices are realistic ILS amounts (e.g. فلافل سندوتش 6 ₪, مقلوبة دجاج 40 ₪, منسف 48 ₪).
- Card payments: feature flag `CARD_PAYMENTS_ENABLED` (env var, default **off**) in palestine.js, read by payments.js. Cash is the only real method until a local gateway is integrated — card orders now fail with `card_payments_disabled` while the flag is off, regardless of NODE_ENV. Removed the Stripe-specific comment in payments.js (Stripe isn't generally available to Palestinian merchants per spec).
- `DELETE /me` (account deletion, store requirement): anonymizes the user row in place (email → `deleted-<id>@deleted.wasal.local`, name → "مستخدم محذوف", phone → NULL, password_hash → random unusable hash, `is_deleted=1`) instead of deleting the row, because `orders.customer_id` etc. reference `users(id)` without `ON DELETE CASCADE` — a hard delete would either violate the FK or orphan order history. For deleted customers, past orders' `dest_line` is redacted and `dest_lat/dest_lng` rounded to ~1.1 km (de-identifies the stored delivery address while keeping city-level data and *not* breaking referential integrity). `notes` cleared. Deleted couriers have their `courier_state` row removed. `getUser()`/login now filter `is_deleted=0`, so existing JWTs for a deleted account stop working immediately and the freed email can be re-registered.
- `POST /reports` (abuse/support, store requirement): new `reports` table. Works both authenticated and anonymous (anonymous requires `contact_email`). If `order_id` is given, 422 if it doesn't exist, 403 if the caller isn't allowed to see that order (reusing the existing `canSee` authorization rule) — i.e. you can't file an order-linked report against someone else's order.
- Tests: `test/api.test.js` updated throughout for the new seed IDs/prices, required phone, and new error codes (`address_outside_palestine`, `card_payments_disabled`). New `test/palestine.test.js` (9 tests) covers phone regex edge cases, the Palestine bounding box, address validation, full account-deletion anonymization flow (including token invalidation and re-registration of the freed email), the reports endpoint (authed/anonymous/forbidden/missing-order), and a seed-data sanity pass (every restaurant has a known city_id + in-bbox coordinates, every menu price is in a realistic ILS range, every customer/courier demo account has a valid Palestinian phone).

Could NOT verify / did not touch (out of scope for this backend-only issue):
- Mobile app (`mobile/`) is untouched. `npx tsc --noEmit` in mobile/ currently fails, but on inspection this is pre-existing, unrelated, in-progress work from the JWA-40 agent (several `src/lib/*` and `locales/*` files were mid-edit at the time I checked — i18n module missing `t`/`isRTL` exports that other mobile files already import). I did not edit any mobile file. Flagging here since mobile will need its own currency-display update (saw `€`/`toFixed(2)`-style formatting in `mobile/src/lib/api.ts`) and should adopt the same Palestinian phone format — that's JWA-40's scope, not re-verified by me.
- No deploys, no real accounts, no external requests were made; only local `npm test` / local seed run (`server/data.sqlite` removed afterward, was not committed — delivery-workspace has no git repo).
- Did not independently verify Apple/Google store policy wording for "account deletion" beyond implementing delete+anonymize; that's a legal/policy judgment call outside engineering scope mentioned in the spec.

## Pup (agent 684ee524) — JWA-42 — 2026-12-23T11:10Z

Scope: `store/` content only (listing copy, privacy policy, terms, App
Privacy / Data Safety, content rating, Palestine notes). Read
SPEC_PALESTINE.md first.

What I did:
- Read `server/src/{app,db,domain,payments}.js` and `mobile/src/**` directly
  (register/login, cart/checkout, courier screens, order tracking, api.ts,
  auth.tsx, hooks.ts, i18n.ts) to ground the privacy/data-safety docs in
  actual code rather than the spec alone, per the issue's explicit
  "تطابق ما يجمعه التطبيق فعلا" requirement.
- At the time I read it, the code was still the pre-JWA-39/40 Spain
  template (`es.a5f.delivery`, EUR pricing, Madrid fallback coords, no
  account deletion, phone optional/not collected in the UI, no
  report/support endpoint, device-locale-only language, an ungated "Card
  (test mode)" button in checkout wired to a hardcoded `tok_test`). I
  checked sibling issue statuses via the API rather than assuming: JWA-39
  was `done` (and Rewan's log entry above confirms it actually shipped
  `DELETE /me` as anonymize-not-hard-delete, required Palestinian phone,
  ILS pricing, card-off-by-default, and `POST /reports` — matching what I
  wrote), JWA-40/41/43 were still `in_progress`.
- Wrote all docs describing the **target/spec'd app** (Wasal, AR/EN, ₪,
  cash-on-delivery only, required phone, in-app account deletion via
  anonymize, in-app report/support, persisted language switch), not the
  stale template I initially read, since that's what will actually ship —
  but called out every claim that depends on JWA-40/41/43 (still open) in
  `store/README.md` "Open dependencies" and inline in the affected files,
  so whoever does final QA (JWA-44, already blocked on these same issues)
  knows exactly what to re-check: the persisted language switch, the phone
  field actually being required in the mobile registration form, the
  report/support screen, and — importantly — whether the "Card (test
  mode)" checkout button gets gated off or removed in the UI (the server
  already rejects it via `card_payments_disabled` per JWA-39, but an
  unconditionally-visible non-functional button in a production build
  would still be a bad truthful-marketing look and is a UI-layer problem,
  not a server one).
- Files created: `store/README.md`, `store/listing/{app-store,google-play}-{en,ar}.md`,
  `store/legal/{privacy-policy,terms}-{en,ar}.md`,
  `store/apple-app-privacy.md`, `store/google-data-safety.md`,
  `store/content-rating.md`, `store/palestine-notes.md`. Did not touch
  `store/screenshots/` (JWA-41) or `store/RELEASE_CHECKLIST_AR.md`
  (JWA-43, already present and consistent with this work by the time I
  checked).

Could NOT verify:
- Whether "Wasal/وصل" is an actually available, trademark-clear app name —
  flagged in every listing file and already flagged in SPEC_PALESTINE.md
  itself; owner must check.
- Whether the exact in-app flows described (account-deletion screen,
  report/support screen, persisted language toggle, required phone field
  at registration) exist in the **mobile UI** as of final submission —
  JWA-40 was still in progress when I wrote this; I described the intended/
  spec'd behavior and flagged it explicitly rather than asserting it as
  verified fact. Re-check before publishing these docs or submitting to
  either store.
- Which jurisdiction's data-protection and contract law actually governs a
  Palestine-based service — flagged directly in both legal drafts as
  needing a licensed lawyer, not engineering judgment. Also flagged courier
  employment classification (contractor vs. employee) in the terms draft
  for the same reason.
- Current exact Apple/Google territory-list label and sanctions status for
  Palestine, and current App Store Connect / Play Console content-rating
  questionnaire wording — these change over time; I documented the
  reasoning and told the owner to re-check the live forms rather than
  guessing a frozen answer.
- Did not run `npm test` or `tsc --noEmit` (no code changed, not this
  issue's scope). No deploys, no store accounts, no real personal data used
  anywhere in these drafts (all contact emails/dates are bracketed
  placeholders for the owner to fill in).

## JWA-40 — Mobile: واجهة وهوية Wasal (أيقونات، رؤوس، صور، عربي افتراضي + تبديل لغة) — Rose (b50bd785)

Scope: `/home/jwan/delivery-workspace/mobile`. Read SPEC_PALESTINE.md first.
Confirmed JWA-39 (backend) had already shipped `DELETE /me`, `POST /reports`,
`GET /cities`, required Palestinian `phone` on registration, and ILS pricing
before I started, and that JWA-43 had already updated `app.json` (name
"Wasal", `com.wasal.delivery`, AR/EN `locales/`). I did not touch
`app.json`/`eas.json`/bundle ids (JWA-43's scope) or image assets
(`assets/*.png`, JWA-41's scope).

What I changed:
- **i18n**: rewrote `src/lib/i18n.ts` → `src/lib/i18n.tsx` as a React context
  (`LanguageProvider`/`useLang()`) instead of a value computed once from
  device locale. Arabic is now the hard default regardless of device
  locale; switching language is instant (all screens re-render through the
  context) and persisted via `expo-secure-store` (`wasal_lang`, with a
  `localStorage` fallback on web, same pattern as the auth token). Added a
  language toggle on the login screen (reachable pre-auth) and on both
  account screens.
- **RTL**: `Row`/`Field` in `src/lib/ui.tsx` now read `isRTL` from the
  context (flex direction, text align/writing direction) so layout flips
  immediately on toggle. Also call `I18nManager.allowRTL/forceRTL` as a
  best-effort for native primitives, but that part only fully applies after
  an app restart — documented in a comment, could not verify in a real
  native runtime (see below).
- **Headers with a working back button**: `restaurant/[id]` and
  `order/[id]` are `href:null` siblings inside a `Tabs` navigator, not
  children of a `Stack`, so they had no back affordance at all before this
  change. Added an explicit `headerLeft` (`BackButton`, arrow direction
  flips for RTL) and set the header title dynamically from the loaded data
  via `useNavigation().setOptions({ title })` (restaurant name; "name · #id"
  for order tracking) — confirmed `useNavigation` is still exported by
  `expo-router` 58.1.2 by reading the installed `.d.ts`, since I had no
  network to use the required `@expo/agent-cli docs:search`.
- **Tab icons**: added `TabIcon` (emoji glyph, dimmed when inactive) for all
  customer/courier tabs. `@expo/vector-icons` is not installed and I had no
  network access to install it (`npx @expo/agent-cli install` timed out, no
  network in this sandbox) — spec explicitly allows this fallback ("إن كانت
  متاحة" / use gradients-emoji-generated-shapes elsewhere in the spec).
- **New `src/app/settings/` stack** (`language.tsx`, `delete-account.tsx`,
  `support.tsx`), a real `Stack` navigator so the back button is native/
  automatic, reachable from both account screens and (for language +
  support) before login. `delete-account.tsx` calls `DELETE /me` then clears
  the local session; `support.tsx` calls `POST /reports` with
  `category/message/contact_email` matching JWA-39's exact schema.
- **Phone field**: added to `register.tsx` with client-side validation
  (`src/lib/phone.ts`, regex copied from `server/src/palestine.js`
  `PS_PHONE_RE` with a comment pointing at the source of truth) gating the
  submit button; `auth.tsx`'s `register()` now sends `phone` in the body.
- **Currency**: `money()` in `api.ts` was still formatting euros (`€`) —
  changed to `₪`.
- **Fixed a real bug, not just styling**: `FALLBACK` location in
  `src/lib/hooks.ts` was Madrid (`40.4168, -3.7038`), a leftover from the
  template this app was forked from. Changed to Ramallah/Al-Bireh
  (`31.9038, 35.2034`, matching `server/src/palestine.js` `CITIES[0]`) — a
  Madrid fallback would have silently placed denied-location users outside
  Palestine and broken delivery-range checks.
- **Card checkout button** (flagged by the JWA-42 agent's log entry above as
  a UI-layer problem even though the server already rejects it): removed
  the "Card (test mode)" toggle from `cart.tsx` entirely. Cash-on-delivery
  is now the only option sent (`payment_method: 'cash'`), with a short
  localized "cash only, card not available yet" note instead of a
  non-functional button.
- **Visual identity**: restaurant cards and the restaurant detail screen now
  show a cuisine-based emoji badge (`cuisineGlyph()` in `ui.tsx`, matching
  falafel/shawarma/maqluba/knafeh/mansaf/pizza/burger/grill/sweets) instead
  of plain text-only rows — no photos/stock images added anywhere, per spec.
  Brand colors (`#16160F` ink / `#C98A2B` gold on `#F7F4EE` cream) were
  already correct in `ui.tsx`; did not change them.
- Added missing i18n keys for all of the above (phone, language, settings,
  delete-account, support/report categories, back, etc.) in both `en`/`ar`
  dicts.

Verified:
- `npx tsc --noEmit` — clean (ran repeatedly through the change, final run
  exit 0).
- `npx expo export --platform web` — bundles all routes (including the new
  `settings/*` screens) with no bundler/import errors.
- Ran `npx expo start --web` locally and used headless `google-chrome
  --dump-dom` (available in this sandbox) against `/`, `/register`,
  `/settings/language`, `/settings/support`, `/settings/delete-account`:
  confirmed Arabic renders by default, the login-screen language toggle
  switches to "English", RTL flex-direction (`row-reverse`) is applied, the
  phone field appears on the register screen, and the back arrow (→, RTL
  direction) renders in the settings stack header. No thrown/unhandled
  errors in the rendered DOM.

Could NOT verify:
- No iOS/Android simulator or emulator is available in this sandbox (no
  Xcode, no `adb`/`emulator`, `npx @expo/agent-cli status|dev|smoke` all
  timed out — this sandbox has no network and the CLI needs it). So the
  native back-button behavior inside a Tabs navigator, the native RTL
  mirroring after a restart, and the actual tab icons/dynamic restaurant
  header were only checked via static `tsc`/bundler analysis plus the web
  headless render above, not a real native run. **This is exactly what
  JWA-44 (final QA) should re-check once a simulator/device is available.**
- Did not run `npx @expo/agent-cli lint` (same offline/no-network
  limitation as `install`/`docs:search`).
- Did not test logged-in screens (restaurant list/detail, cart, order
  tracking, courier flows) end-to-end against a running server + real
  account, since that would require creating a test user — stayed within
  "no accounts" by sticking to pre-auth/public routes for the live render
  check and relying on `tsc` + static bundling for the authenticated
  screens' correctness.
- Whether "Wasal | وصل" is an available, trademark-clear app name — already
  flagged by SPEC_PALESTINE.md and the JWA-42 log entry; not re-litigated
  here.

## Scope (agent cac6700c) — JWA-41 — 2026-12-23T10:48Z

Task: generate store/app brand assets (icon, adaptive-icon foreground/
background/monochrome, splash icon, favicon) for Wasal/وصل via a script, plus
a store/screenshots caption spec. Read `SPEC_PALESTINE.md` first.

Did:
- Added `mobile/scripts/generate-brand-assets.js` (new `sharp` devDependency,
  installed via plain `npm install --save-dev sharp` — not
  `@expo/agent-cli install`, since sharp is a build-time Node tool never
  bundled into the RN app, not an Expo/RN runtime dependency). It renders a
  hand-written SVG mark — two interlocking pill-shaped rings (ink `#16160F` +
  gold `#C98A2B`) on cream `#F7F4EE`, a link/connection glyph matching the
  literal meaning of "Wasal/وصل" — and writes all 6 files into
  `mobile/assets/`: `icon.png` (1024², no alpha), `android-icon-foreground.png`
  (1024², alpha), `android-icon-background.png` (1024², no alpha),
  `android-icon-monochrome.png` (1024², alpha, white silhouette for Android
  13+ themed icons), `splash-icon.png` (1024², alpha), `favicon.png` (48²,
  no alpha). Colors are exactly the three hex values in SPEC_PALESTINE.md,
  nothing else.
- Added `npm run generate:assets` script in `mobile/package.json` and
  documented the script/mark/regeneration workflow in `mobile/scripts/README.md`.
- Ran the generator: it re-reads every output with `sharp(...).metadata()`
  and asserts width/height/alpha-channel-presence itself — all 6 files
  printed `OK` (see run output below). Separately confirmed the monochrome
  layer's alpha channel actually varies 0–255 (not blank) via `sharp(...).stats()`,
  since the shape is invisible when previewed on a white background (expected:
  it's a themed-icon mask, not meant to be viewed directly).
- Visually inspected `icon.png`, `android-icon-foreground.png`, and
  `splash-icon.png` by rendering them — mark is centered, legible, uses only
  the three spec colors, no placeholder/default Expo artwork remains.
- Did **not** touch `app.json` (wiring icon/adaptiveIcon/splash paths is
  JWA-40's scope; the filenames are unchanged so existing/forthcoming config
  pointing at `./assets/icon.png` etc. keeps working) and did **not** touch
  any `.ts`/`.tsx` file.
- Ran `npx tsc --noEmit` in `mobile/` after the `package.json` change (new
  devDependency + script) — clean, exit 0.
- Created `store/screenshots/README.md`: a caption/shot-list spec (not
  rendered images) for the required Apple (iPhone 6.7") and Google Play
  (Android phone) screenshots, with AR/EN captions for 10 screens. Every
  caption is grounded in a route that actually exists under
  `mobile/src/app/` (read each file before writing its caption) — explicitly
  excluded any mention of live map tracking, push notifications, or card
  payment, since none of those exist in the current build. Updated the cart
  caption after noticing (via this log) that a concurrent agent had already
  removed the card button from `cart.tsx` — doc now matches the cash-only
  screen as it exists right now, not as I first read it.

Both npm installs on this box hit an intermittent `SELF_SIGNED_CERT_IN_CHAIN`
against `registry.npmjs.org` (plain `curl` worked fine; the proxy cert
apparently isn't in Node's default trust store here) — worked around with
`NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt` for both the
`npm install --save-dev sharp` and the `npx tsc --noEmit` run. Future agents
hitting the same error on this box should try that env var before assuming
there's no network.

Could NOT verify:
- How the generated icon/adaptive-icon/splash actually look once rendered by
  iOS/Android home-screen icon masking or the Expo splash-screen plugin —
  no simulator/emulator is available in this sandbox (same limitation other
  agents logged above). Only checked the raw PNGs (dimensions, alpha
  channel, visual inspection of the flat image).
- Whether Apple's/Google's automated asset validators (App Store Connect,
  Play Console upload) accept these files — only checked the specific rules
  I know about (no-alpha-for-iOS-icon, correct pixel dimensions).
- The actual store screenshots themselves were not captured (no simulator/
  emulator here) — `store/screenshots/README.md` is a caption spec only;
  capturing real PNGs is follow-up work once a simulator/device + a running
  server with seeded Palestine data (JWA-39) are available.

## JWA-44 — QA وأمان: مراجعة نهائية بعد اكتمال المهام الأخرى — Dany (490b7bd3)

Scope: read-only final QA/security review across `server/`, `mobile/`,
`store/`. Read `SPEC_PALESTINE.md` first and followed its hard rules — did
**not** modify any code, did not deploy, did not log into any provider, did
not create real accounts or use real personal data.

Waited for all five sibling tasks under parent JWA-38 (JWA-39 through
JWA-43) to reach `done` (confirmed via the issue API's `blockedBy` list)
before starting the actual review, as the task description required.

What I did:
- Ran `cd server && npm test` — **19/19 pass**, 0 fail.
- Ran `cd mobile && npx tsc --noEmit` — clean, exit 0.
- Read all of `server/src/{app,db,domain,palestine,payments,seed}.js`
  (626 lines total) for the security review: authorization (role checks +
  per-resource ownership checks), account deletion (`DELETE /me`,
  anonymize-in-place with a transaction, confirmed old JWTs stop working
  because `getUser()` filters `is_deleted=0`), input validation (zod
  schemas with explicit max lengths everywhere, prices always re-read from
  the DB server-side, Palestine bounding-box check on addresses), and
  secrets (none found in the repo besides a placeholder `.env.example`;
  `JWT_SECRET` required and rejected-if-empty in production; `.gitignore`
  excludes `node_modules`, `*.sqlite*`, `.env`, signing material).
- Ran `npm audit` on both `server/` and `mobile/` (using
  `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt` to work around
  the same `SELF_SIGNED_CERT_IN_CHAIN` proxy issue earlier agents in this
  log already hit and documented a workaround for). Found a **high
  severity** `zod@3.25.76` advisory (GHSA-mrhx-c7xc-m3w5) in the server —
  real, actionable, not previously flagged by any sibling task — and 13
  build-tooling vulnerabilities in mobile's Expo/EAS dependency chain
  (xcode/plist, build-time only, not shipped in the app bundle). Both
  logged with remediation guidance in `QA_REPORT.md` section 7.
- Read `mobile/src/lib/i18n.tsx`, `mobile/src/lib/ui.tsx`,
  `mobile/src/app/settings/delete-account.tsx`, and `mobile/app.json` to
  verify the RTL/Arabic-default claims and the account-deletion UI flow
  match what JWA-40's log entry described.
- Cross-checked `store/legal/privacy-policy-ar.md`,
  `store/apple-app-privacy.md`, and `store/google-data-safety.md` line by
  line against the actual zod schemas in `app.js`, `mobile/app.json`'s
  location/permission config, and `mobile/package.json`'s dependency list
  (no analytics/ads SDK present) — found no discrepancy between what the
  privacy docs claim and what the app/server actually collect.
- Found and logged one real doc inconsistency: the root `README.md` is
  stale (says "10 automated tests" — actually 19 now; and under "Before
  real launch" still says "Legal (Spain/EU): ... GDPR consent", directly
  contradicting `SPEC_PALESTINE.md` and every `store/legal/*` draft, which
  deliberately do NOT assume Spain/EU/GDPR for a Palestine-based service).
  Did not fix it myself per this task's "no code changes, report only"
  rule — flagged in `QA_REPORT.md` section 7.6 instead.

Wrote the explicit verdict to `/home/jwan/delivery-workspace/QA_REPORT.md`:
**overall PASS**, no blocking defect found, with a defect list (6 items,
none blocking) covering the zod advisory, mobile build-tooling advisories,
missing rate-limiting on `/orders`/`/courier/*`, the native-RTL-after-
restart item already flagged by JWA-40, a cosmetic leftover `a5f_token`
storage key name, and the stale root README.

Could NOT verify:
- The actual native RTL mirroring behavior after an app restart, and
  general native rendering, on a real iOS/Android device or simulator —
  still no simulator/emulator available in this sandbox (same limitation
  every prior agent in this log hit). Relied on static code reading plus
  JWA-40's already-logged `expo start --web` + headless-Chrome DOM check
  for this task; did not repeat that check myself since no code changed
  since it was done.
- Whether the specific zod memory-exhaustion advisory (GHSA-mrhx-c7xc-m3w5)
  is actually exploitable against this app's specific schemas (all of which
  already set explicit `.max()` bounds on arrays/strings) — I had no
  network access in this sandbox to read the advisory's technical detail
  beyond what `npm audit`'s summary line states. Flagged as a real but
  unconfirmed-severity finding rather than asserting exploitability either
  way.
- Did not attempt to fix or upgrade `zod` or the mobile build-tooling
  chain — out of scope per this task ("لا تعدّل الكود، فقط أبلغ").
