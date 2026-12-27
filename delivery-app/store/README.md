# store/ — Elak (إلك) app store content

Drafts for Apple App Store + Google Play Store listings, legal texts, and
privacy disclosures for **Elak / إلك**, a Palestine-only food delivery app.
Written against `/home/jwan/delivery-workspace/SPEC_PALESTINE.md`.

**Everything here is a draft.** Legal texts (`legal/`) explicitly require
review by a licensed lawyer before publication. Data-collection claims
(`apple-app-privacy.md`, `google-data-safety.md`) are grounded in the actual
server/mobile code as of 2026-12-23 and in the in-flight sibling tasks listed
below — re-verify against the final code before submission (see "Open
dependencies" below).

## Contents

| File | Purpose |
|---|---|
| `listing/app-store-en.md`, `listing/app-store-ar.md` | Apple App Store: subtitle, promotional text, description, keywords |
| `listing/google-play-en.md`, `listing/google-play-ar.md` | Google Play: short description, full description |
| `legal/privacy-policy-en.md`, `legal/privacy-policy-ar.md` | Privacy policy drafts |
| `legal/terms-en.md`, `legal/terms-ar.md` | Terms of service drafts |
| `apple-app-privacy.md` | Apple "App Privacy" (nutrition label) questionnaire answers |
| `google-data-safety.md` | Google Play "Data safety" section answers |
| `content-rating.md` | Apple age rating + Google Play / IARC content rating questionnaire answers |
| `palestine-notes.md` | Geographic availability, language, and store-review-account notes specific to Palestine |
| `compliance/` | **v2 (JWA-45) is now built and shipped** (multi-category marketplace: restaurant, grocery, pharmacy, mall, electronics, mobile_shop, bakery, butcher, greengrocer, flowers_gifts, other — `server`/`mobile` ship it, 34 automated tests pass). This subfolder itself still holds **unreviewed research drafts**, not yet signed off by a lawyer or confirmed with any ministry/syndicate: licensing questions per store category (pharmacy, electronics, food, mall, mobile shops, alcohol/tobacco/age), a proposed per-category returns/refund policy, merchant-onboarding requirements, a draft merchant agreement, and Apple/Google policy notes for medical and alcohol/tobacco content. See `compliance/README.md`. The live, user-facing `legal/privacy-policy-*.md` and `legal/terms-*.md` above have been updated to describe what the shipped v2 app actually collects/does (pharmacy prescription gating, electronics/mobile_shop COD limits, merchant visibility of customer name/phone, age confirmation, delivery code, substitution) — they are still lawyer-review drafts, but no longer restaurant-only v1 text. `apple-app-privacy.md`, `google-data-safety.md`, and `content-rating.md`'s "v2" sections have likewise been updated to reflect that v2 is built, not planned. |

`store/screenshots/` (screenshot copy) is owned by JWA-41, not this task.
`store/RELEASE_CHECKLIST_AR.md` (developer accounts, listing creation steps,
build/submit process, review-account setup) is owned by JWA-43. This folder
only covers listing copy, legal drafts, and privacy/rating disclosures.

## What these drafts assume

This task (JWA-42) ran in parallel with three sibling tasks still
`in_progress` at the time of writing: JWA-39 (server: ILS, Palestinian phone
validation + required phone, cash-only flag, `DELETE /me` account deletion,
`POST /reports`), JWA-40 (mobile: Elak branding, RTL, persisted language
switch, account-deletion screen, support/report screen, required phone field
at registration), JWA-41 (store assets + screenshot copy), JWA-43 (release
config + checklist). The privacy/data-safety documents in this folder
describe the app **as specified by those tasks**, because that is the
version that will actually ship — not the older Spain-template code
(`es.a5f.delivery`, EUR pricing, Madrid fallback coordinates, no account
deletion, no phone requirement, no report/support endpoint, device-locale-only
language) that was still in the repository when this task ran. See
`TEAM_LOG.md` for the exact code state I checked and the specific gaps found.

## Open dependencies — re-verify before submission

Before anyone actually submits to a store, re-check these against the final
merged code (JWA-44's QA pass is blocked on this already):

1. **Account deletion** — JWA-39 is adding `DELETE /me`; per its own
   description it *anonymizes* past order rows rather than deleting them
   outright (for accounting/legal continuity). The privacy policy here
   describes that anonymize-on-delete behavior. If the final implementation
   does something else (hard delete, soft-delete flag, different retention),
   update `legal/privacy-policy-*.md` and `apple-app-privacy.md` /
   `google-data-safety.md` to match.
2. **Phone number** — described here as **required** for customers and
   couriers (per spec and JWA-39/40 scope). Confirm the final server
   validation and mobile registration form actually enforce this before
   submission; if phone stays optional, change "Contact info → Phone number"
   from required to optional in both privacy docs.
3. **Report/support endpoint** — described here as present (`POST /reports`
   + an in-app support/report screen, per JWA-39/40 scope). Confirm it
   shipped; it is a store requirement ("report abuse / contact support"),
   not optional polish.
4. **Card payments** — described as **not offered** (cash on delivery only,
   card feature flag off by default per spec). The Spain-template code I
   reviewed showed a "Card (test mode)" button in checkout wired to a
   hardcoded `tok_test` token with no feature-flag gate in the UI — if that
   UI ships unchanged, the listing and Data Safety answers in this folder
   would be wrong (financial info would need disclosure) and the app would
   also violate the "no unbuilt/fake features" rule. Confirm JWA-39/40
   actually gate or remove the card option before submission.
5. **Language switch** — described as an in-app, persisted AR/EN toggle
   (per JWA-40 scope). The code I reviewed only auto-selected language from
   device locale with no manual switch. Confirm the switch shipped before
   claiming it in store copy that mentions language settings.
6. **Analytics / ads / third-party SDKs** — as of this check, `mobile/package.json`
   has no analytics, ads, or crash-reporting SDK (no Firebase, Sentry, etc.).
   `apple-app-privacy.md` / `google-data-safety.md` assume none are added. If
   any such SDK is added later, both documents must be updated before the
   next submission — this is a legal/compliance requirement, not busywork.

I could not run the app or inspect network traffic to verify data flows
empirically (no deploy, no device run, per the hard rules); everything above
is derived from static reading of `server/src/*.js` and `mobile/src/**` plus
the sibling task descriptions. See `TEAM_LOG.md`.
