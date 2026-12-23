# Palestine-specific store notes

Operational checklist items (developer accounts, EAS build, submission
steps) belong in `RELEASE_CHECKLIST_AR.md` (owned by JWA-43). This file
covers the things specific to targeting Palestine that affect the content
in this folder, or that are easy to get wrong in a way that blocks or
fails store review.

## 1. Geographic availability

- **Set store availability by region in App Store Connect / Play Console,
  not by blocking IP addresses in the server.** Apple's and Google's review
  teams connect from various countries (often outside Palestine) to test
  the app before approving it. If the backend ever geofences by IP to
  enforce "Palestine only," reviewers will be blocked and the app will fail
  review. The spec's "Palestine only" scope should be enforced by *content*
  (which cities/restaurants exist, which phone number formats are accepted)
  and by *store listing country selection*, not by network-level IP
  blocking. As of this check, the server has no such IP geofencing — keep
  it that way.
- Both stores let you choose which countries/regions the listing is
  available in. The exact label for Palestine has varied between Apple and
  Google and has changed over time ("Palestinian Territories" vs.
  "Palestine" vs. "West Bank and Gaza" depending on the system and date) —
  check the current exact label in App Store Connect's "Pricing and
  Availability" and Play Console's country-targeting list at submission
  time, rather than assuming a name from this document.
- Neither store currently sanctions or blocks Palestine the way they do a
  small set of embargoed territories (e.g. Cuba, Iran, North Korea, Syria,
  Crimea) — but export-compliance and sanctions lists are a legal, not
  engineering, question and can change. Whoever handles the Apple "Export
  Compliance" declaration and Google's equivalent should reconfirm this at
  submission time, not rely on this note.
- Real-world note (not a store-form field, just an operational heads-up):
  internet connectivity in Gaza in particular can be unreliable or
  restricted at times for reasons outside this app's control. Support
  response-time expectations and uptime messaging should account for that;
  don't promise instant delivery-tracking updates as if connectivity were
  guaranteed.

## 2. Language

- Set the app's **default/primary locale to Arabic** in both App Store
  Connect and Play Console store listing settings, matching the spec
  ("Arabic default, RTL") and JWA-40's in-app default. English is the
  secondary localized listing.
- Neither store offers a distinct "Palestinian Arabic" locale — generic
  "Arabic" (`ar`) is the correct and expected choice; this is not a gap.
- The in-app manual language switch (Arabic/English, persisted) is JWA-40's
  scope. Store copy in this folder describes it as present — confirm it
  shipped before publishing copy that references it (see `README.md`).

## 3. Store review account

- **Do not reuse the local dev/demo seed accounts** from
  `server/src/seed.js` / the ones documented in the repo's `README.md`
  (`customer@...`, `courier@...`, `restaurant1@...`, `admin@demo.local`,
  password `demo-password-1`). Those are for local development only, are
  already written down in a non-secret file, and are not appropriate
  credentials to hand to Apple/Google reviewers against a production
  database.
- Before submission, create a **dedicated review account directly in the
  production database**, with clearly fake/placeholder identity info (e.g.
  "App Review" / a review-specific email), not real personal data — the
  same hard rule from `SPEC_PALESTINE.md` ("no real personal data") applies
  to this account too.
- Give that account's login to Apple via App Store Connect's "App Review
  Information" (sign-in required, username + password fields) and to
  Google via Play Console's "App access" section.
- Make sure the review account can actually complete the core flow:
  browse at least one restaurant with a real menu, place a cash-on-delivery
  order, and see order-status tracking — marketplace/delivery apps are
  commonly rejected by Apple reviewers specifically when a logged-in
  account has nothing to browse or can't complete a test order. Seed at
  least one restaurant with a working menu in whatever city the review
  account's address is set to, in production, before submitting.
- The review account is subject to the exact same data collection,
  sharing, and retention described in `apple-app-privacy.md` /
  `google-data-safety.md` / `legal/privacy-policy-*.md` as any other
  account — there is nothing different to disclose about it. Delete or
  anonymize it after review like any other account once it's no longer
  needed.
- Creating and wiring up this account is an operational step owned by
  JWA-43's `RELEASE_CHECKLIST_AR.md`; this section only flags the privacy
  angle so whoever does it doesn't accidentally use real data or stale dev
  credentials.

## 4. Forward-looking note (not yet applicable, no action needed now)

The app does not currently have a map view (per the repo's own `README.md`:
"Map view... Not built"). If one is added later (`react-native-maps` or
similar), rendering the West Bank/Gaza/Israel border or using a basemap
with contested boundary labeling is a known sensitivity area in this region
for both Apple and Google review, and for users. Whoever adds a map should
revisit this note and choose a basemap/labeling approach deliberately, not
just accept a default. Not a blocker today since no map exists yet.
