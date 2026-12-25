# Apple "App Privacy" (privacy nutrition label) — draft answers

For the "App Privacy" section in App Store Connect. Answer these exact
questions there; this file is the reference/working draft, written to match
what the Elak app and server actually do (see `../TEAM_LOG.md` for the
code read that grounds these answers, and `README.md` "Open dependencies"
for what to re-verify before the real submission, since some of this
depends on sibling tasks JWA-39/JWA-40 landing as specified).

Apple's categories (as of this writing): Contact Info, Health & Fitness,
Financial Info, Location, Sensitive Info, Contacts, User Content, Browsing
History, Search History, Identifiers, Purchases, Usage Data, Diagnostics,
Other Data.

## Data collected

### Contact Info
- **Name** — collected. Linked to identity. **Not** used for tracking.
  Purpose: App functionality (account, order attribution).
- **Email address** — collected. Linked to identity. Not used for
  tracking. Purpose: App functionality (account, sign-in).
- **Phone number** — collected (required for customers and couriers, per
  JWA-39/40 scope — confirm this landed before answering "required" here;
  if phone ends up optional, mark it optional instead). Linked to identity.
  Not used for tracking. Purpose: App functionality (coordinating
  delivery).

### Location
- **Precise Location** — collected. Linked to identity. Not used for
  tracking. Collected only while the app is in use (foreground), never in
  the background — confirm the "when in use" location permission string in
  `app.json` matches this. Purpose: App functionality (finding nearby
  restaurants, setting delivery address, courier-order matching, live
  delivery-progress sharing with the customer being served).
- Do **not** answer "Coarse Location" separately unless a coarse-only path
  is added; currently only precise `expo-location` calls are used.

### User Content
- **Other User Content** — collected: delivery notes you type for the
  restaurant, and any free-text description you submit in a support/report
  message (per the `POST /reports` endpoint in JWA-39's scope — confirm it
  shipped before keeping this answer). Linked to identity. Not used for
  tracking. Purpose: App functionality / customer support.

### Identifiers
- Do not declare a separate "User ID" unless Apple's guidance requires it
  for the internal database id — typically covered by Contact Info above
  for a simple account system like this one. No advertising identifier
  (IDFA) is used; the app does not request App Tracking Transparency.

### Financial Info
- **None**, as long as the app only offers cash on delivery (card feature
  flag off). If the card-payment option is shipped and gated open (do not
  ship it per spec), this section would need a new answer: "Payment Info"
  collected for App functionality, likely not linked depending on the
  provider. Re-check this the moment card payments are enabled — do not
  leave this answer stale.

### Data Apple says is **not** collected (confirm each before submitting)
- Health & Fitness — not collected.
- Sensitive Info (race, religion, sexual orientation, etc.) — not
  collected.
- Contacts — not collected (app never requests the contacts permission).
- Browsing History / Search History (outside this app) — not collected.
- Purchases (Apple's "Purchase History" category, e.g. IAP) — not
  collected; there are no in-app purchases.
- Usage Data (e.g. product interaction, advertising data) — not collected;
  no analytics SDK is integrated as of this check.
- Diagnostics (crash data, performance data) — not collected; no
  crash-reporting SDK is integrated as of this check. If one is added later
  (e.g. Sentry), this section must be updated before the next submission.
- Other Data — not collected.

## "Data Used to Track You"

Answer **No** — the app does not share data with third parties for
advertising/tracking purposes, and does not use the advertising identifier.
This also means the App Tracking Transparency (ATT) prompt is not needed.

## Notes for whoever fills this in on the Apple side

- Apple's form asks about data "collected by the app and/or its third-party
  partners" — as of this check there are no third-party SDKs at all in
  `mobile/package.json` beyond Expo's own modules (router, location,
  secure-store, etc.), none of which phone home to a third party for
  analytics or ads. If that changes, this document and the App Store
  Connect form both need updating — in that order, document first.
- "Linked to identity" is marked "yes" throughout because every data point
  here is tied to a signed-in account (no anonymous/guest mode exists).

---

## v2 — the multi-category marketplace (JWA-45)

**Built and shipped as of 2026-12-23.** `SPEC_MULTISTORE.md`'s categories
and merchant-registration model are implemented (`server/src/*.js` has
`store_categories`, `stores`, `products` across restaurant/grocery/
pharmacy/mall/electronics/mobile_shop/etc.), covered by passing automated
tests (see `QA_REPORT_V2.md`). Re-verify each item below against the live
App Store Connect form before answering it — the same discipline the
"Open dependencies" section at the top of `README.md` already asks for v1
claims — but these are no longer speculative "once it ships" items; the
behavior they describe already exists in the shipped app.

Additions that apply now that v2 has shipped:
- **Merchant/business data** (new, now live): stores exist beyond
  admin-seeded restaurants, and a merchant account holds business-
  identifying data (store name, category, phone, address, opening hours —
  per `SPEC_MULTISTORE.md`'s `stores` table). Per
  `store/compliance/merchant-onboarding-requirements-en.md`, licensing/
  registration documents are collected *outside* the app for onboarding
  (confirmed still true as of the shipped v2 code: `POST /admin/merchants`
  creates merchant accounts directly, no in-app onboarding-document
  upload flow exists). Because onboarding documents stay admin-side/
  offline only, no new Contact Info / Other Data declaration is needed for
  them — re-confirm this if an in-app onboarding-document upload is ever
  added later.
- **Age-confirmation data**: the `confirm_age: true` checkbox at checkout
  (`SPEC_MULTISTORE.md`, implemented in `server/src/app.js`) is an
  order-level attestation, not a
  stored date of birth or age value on the account. This probably does
  **not** need a new "age" data-type declaration (Apple's categories don't
  have a dedicated "age" type for this kind of one-off confirmation), but
  this agent cannot confirm Apple's current exact treatment without
  internet access — re-check against the live App Privacy question list
  before answering either way.
- **Prescription/health-adjacent purchase data**: if a customer's order
  history includes which OTC pharmacy products they bought, that is
  arguably more sensitive than an ordinary grocery order, even though it
  is not literally "Health & Fitness" data under Apple's current
  definition (that category has historically meant data *you* generate,
  e.g. fitness-tracker data, not purchase history of health-adjacent
  retail goods) — this agent is not confident where Apple's current form
  draws that line. Flag this explicitly as a question to resolve with
  Apple's current guidance before answering "Health & Fitness: not
  collected" the way the v1 section above does, since v1 had no pharmacy
  category to even raise the question.
- **Financial Info**: unchanged — still cash on delivery only per
  `SPEC_PALESTINE.md`; `SPEC_MULTISTORE.md` does not add card payments.
  Re-confirm this is still true before reusing the v1 answer.
- Alcohol/tobacco: no declaration needed unless
  `store/compliance/licensing-checklist-en.md` §6 is ever resolved to
  "yes" for some store — not assumed here.

---

## Wave 3 — road reports & stamp card (JWA-72)

**Built and shipped as of 2026-12-25** (`server/src/app.js`/`db.js`/
`domain.js`, 54/54 tests passing — see `TEAM_LOG.md`'s JWA-72 entry).

- **Location (courier/merchant/admin road reports)**: couriers,
  merchants, and admins can now submit a one-tap report of a nearby
  closure/checkpoint delay/power outage, which stores the reporter's
  precise location at the time of the report. This is still "Location —
  Precise Location, linked to identity, App functionality" — no new data
  *type* — but note for whoever answers the "shared with third parties"
  question: `GET /road-reports` requires no sign-in at all, so this
  specific location data (plus the reporting account's internal id) is
  retrievable by anyone who calls the endpoint, not only by other users
  of the app through its UI. Apple's form is about what the data *is* and
  who it's shared with, not about authentication mechanics, so this
  likely does not change the Location answer itself — flagging it here so
  whoever reviews this before submission can judge whether it's worth a
  note in the "data shared with third parties" free-text, since it is a
  materially different access pattern from every other location use in
  this app. See `store/legal/privacy-policy-en.md`'s "Location data"
  section (Wave 3) for the full, plain-language disclosure of this.
- **Stamp card / loyalty discount**: no new Apple data-type declaration —
  this is the same "Order" data (which store, how many delivered orders)
  already declared, just counted and discounted automatically. The
  discount amount is store-funded, not a payment-provider interaction, so
  it does not touch the Financial Info answer above.
