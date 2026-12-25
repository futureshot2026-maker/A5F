# Google Play "Data safety" section — draft answers

For the "Data safety" form in Play Console. This file is the reference/
working draft, written to match what the Elak app and server actually do
(see `../TEAM_LOG.md` for the code read that grounds these answers, and
`README.md` "Open dependencies" for what to re-verify before the real
submission).

## Does your app collect or share any of the required user data types?
**Yes.**

## Data types collected

### Personal info
- **Name** — collected, not shared with third parties outside the app's
  core purpose (restaurants and the assigned courier see it as needed to
  fulfil an order — see "Data shared" below). Required for account
  creation. Purpose: Account management, App functionality.
- **Email address** — collected, required for account creation. Purpose:
  Account management, App functionality.
- **Phone number** — collected, required for both customers and couriers
  (per JWA-39/40 scope — confirm it is actually enforced before marking
  "required" rather than "optional"). Purpose: App functionality
  (delivery coordination).

### Location
- **Precise location** — collected, while the app is in use only
  (foreground), never in the background. Purpose: App functionality
  (finding nearby restaurants, setting a delivery address, matching
  couriers to orders, live delivery-progress sharing with the customer
  being served).
- Approximate location — not collected separately; only precise
  (`expo-location`) is used.

### Messages / User-generated content
- **Other user-generated content** — delivery notes typed for the
  restaurant, and free-text sent to support/report a problem (via
  `POST /reports`, per JWA-39 scope — confirm shipped). Purpose: App
  functionality, Account management (support).

### Financial info
- **None**, as long as cash-on-delivery is the only live payment method
  (card feature flag stays off, per spec). If card payments are enabled,
  this section needs a new answer ("Payment info" collected) before the
  next submission — do not leave this stale.

### App activity, App info and performance, Device or other IDs
- **Not collected.** No analytics, ads, or crash-reporting SDK is
  integrated as of this check (`mobile/package.json` has only Expo's own
  modules). If any is added later, update this document and the Play
  Console form together.

## Data shared with third parties

**No data is sold or shared with third parties for advertising.** The only
sharing is operational, between the people directly involved in a given
order, which Google's framework still asks you to disclose honestly in the
free-text/description fields of the form:
- A customer's name, phone number, and delivery address are visible to the
  restaurant fulfilling the order and the courier delivering it.
- A courier's name, phone number, and live location (while actively
  delivering) are visible to the customer they are delivering to.
- None of this is shared outside the Elak platform itself.

## Is all of this data encrypted in transit?

Answer based on final deployment: **Yes**, if the production server is only
served over HTTPS (this must be true before submission — see
`server/DEPLOY.md`, owned by JWA-43, for the deployment config. Do not
answer "Yes" here if the production API URL ends up being plain HTTP).

## Can users request data deletion?

**Yes** — in-app account deletion (per JWA-39/40 scope: `DELETE /me` plus an
in-app "Delete account" screen). Link to the privacy policy
(`legal/privacy-policy-en.md` / `-ar.md`) in the Play Console's "data
deletion" field once it is hosted at a real URL. Note in the form's
free-text (if offered) that past order records are anonymized rather than
hard-deleted, for the reasons explained in the privacy policy.

## Notes for whoever fills this in on the Google side

- Google's Data Safety form distinguishes "collected" (leaves the device)
  from "processed on device". Everything above is collected (sent to the
  Elak API), not merely processed locally.
- Re-answer "is this data required or optional" per field based on the
  final registration form — this draft assumes name, email, and phone are
  all required, matching the spec and JWA-39/40's scope, not the
  Spain-template code that was still in the repo when this draft was
  written (which did not collect phone at registration).

---

## v2 — the multi-category marketplace (JWA-45)

**Built and shipped as of 2026-12-23** (same status as
`apple-app-privacy.md`'s v2 section — re-verify against the real code
before answering Play Console's form, but this is no longer a speculative
"if it ships" list; `SPEC_MULTISTORE.md`'s model is implemented and
tested, see `QA_REPORT_V2.md`). Additions that apply now that v2 has
shipped:
- **Merchant/business data**: same question as the Apple doc above —
  confirmed still true as of the shipped code: merchant/store business
  data (name, category, phone, address, opening hours) exists in the
  `stores` table, but licensing/registration documents are collected
  *outside* the app (`POST /admin/merchants` is admin-created, no in-app
  onboarding-document upload) per
  `store/compliance/merchant-onboarding-requirements-en.md`, so no new
  declaration is needed for those documents. Re-confirm if an in-app
  onboarding-document upload is ever added later.
- **Age-confirmation data**: the per-order `confirm_age` checkbox
  (implemented in `server/src/app.js`) is an attestation, not a stored
  age/DOB value — likely doesn't change
  this form's "Personal info" answers, but re-check Google's current Data
  Safety field list before assuming that.
- **Prescription/pharmacy purchase history**: flag the same open question
  as the Apple doc — whether a record of which OTC pharmacy items a
  customer bought needs to be called out specifically (Google's form has
  categories like "Health and fitness" with its own sub-definitions that
  may or may not cover retail purchase history of health-adjacent goods).
  Resolve with Google's current form before answering either way.
- **Financial info**: unchanged — still cash on delivery only, no card
  data. Re-confirm before reusing the v1 answer.
- Alcohol/tobacco: no declaration needed unless
  `store/compliance/licensing-checklist-en.md` §6 is resolved to "yes" —
  not assumed here.

---

## Wave 3 — road reports & stamp card (JWA-72)

**Built and shipped as of 2026-12-25** (same status as
`apple-app-privacy.md`'s matching section — see `TEAM_LOG.md`'s JWA-72
entry, 54/54 tests passing).

- **Location (courier/merchant/admin road reports)**: same "Location"
  data type as already declared, collected the same way (foreground,
  permission-gated) — no new type. The one thing worth flagging for
  whoever fills in Google's "shared" questions: `GET /road-reports` has
  no login requirement, so a report's coordinates and the reporting
  account's internal id can be read by anyone calling that endpoint
  directly, not only through the app's own UI by other signed-in users.
  This is a different access pattern from this app's other location
  uses (order/courier-tracking locations, which are scoped to the people
  in that specific delivery) — see
  `store/legal/privacy-policy-en.md`'s "Location data" section (Wave 3)
  for the full disclosure. Resolve with Google's current Data Safety
  field list whether this needs its own note.
- **Stamp card / loyalty discount**: no new declaration — reuses the
  existing "Order" data (store, delivered-order history) already
  declared; the reward is store-funded, not a new payment-provider
  interaction.
