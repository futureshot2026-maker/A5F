# Apple "App Privacy" (privacy nutrition label) — draft answers

For the "App Privacy" section in App Store Connect. Answer these exact
questions there; this file is the reference/working draft, written to match
what the Wasal app and server actually do (see `../TEAM_LOG.md` for the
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
