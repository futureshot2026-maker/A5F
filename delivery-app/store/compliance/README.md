# store/compliance/ — Elak v2 regulatory & marketplace compliance drafts

**كل ما في هذا المجلد مسودة عمل (draft) فقط. لا شيء هنا نص قانوني نهائي.**
**Everything in this folder is a working draft. Nothing here is final legal
text.**

## Why this folder exists

`SPEC_MULTISTORE.md` (read by every agent working on JWA-45) turns Elak from
a single-category food-delivery app into a multi-category marketplace:
`restaurant, grocery, pharmacy, mall, electronics, mobile_shop, bakery,
butcher, greengrocer, flowers_gifts, other`. Several of those categories
carry regulatory obligations that a pure restaurant-delivery app did not
have: pharmacy licensing and prescription handling, electronics
warranty/consumer-protection law, food-safety permits for grocery/bakery/
butcher, age-restricted sales (if alcohol/tobacco is ever added), and a
proper merchant (multi-tenant store) onboarding/contract process instead of
admin-created single-restaurant accounts.

This task (JWA-49) produced the **research questions, draft policies, and
draft contract text** an owner needs before signing/publishing any of this
— it does **not** implement anything in code itself. As of this writing
(2026-12-23), the JWA-45 implementation sub-tasks (JWA-46 through JWA-50)
have since shipped: the multi-category marketplace described here is now
**built and live** (`server/src/{db,app,seed}.js` has `store_categories`,
`stores`, `products` with `pharmacy`/`electronics`/`mall`/`mobile_shop`
code paths, `cod_limit_cents`, `requires_delivery_code`,
`requires_prescription`, `age_restricted`, `allows_substitution`, all
covered by passing tests — see `QA_REPORT_V2.md`). The live, user-facing
`store/legal/privacy-policy-*.md` and `store/legal/terms-*.md` have been
updated to match what the shipped app actually collects/does, and the
"v2 (planned)" sections of `apple-app-privacy.md`, `google-data-safety.md`,
and `content-rating.md` have been corrected to say v2 is built, not
planned.

That said, the documents **inside this `compliance/` folder itself**
remain what they always were: unreviewed research drafts — licensing
questions, a proposed returns/refund policy, onboarding requirements, and
a draft merchant agreement — none of which has been confirmed by a
licensed Palestinian lawyer or by the named ministries/syndicates (see
"Hard limits" below). Shipping the code did not and could not resolve
those open legal questions; do not treat anything in this subfolder as
settled policy just because the product itself is now live.

## Hard limits on what this research can claim

This agent ran with **no internet access** and could not browse, search, or
fetch any government, Apple, or Google page. Every regulatory body, law
name, licensing step, or policy clause below is written from general
background knowledge, not a verified citation, and is phrased as a
**question the owner must take to a licensed Palestinian lawyer and to the
named government office directly** — never as a confirmed legal fact. Do
not publish, sign, or rely on anything in this folder until:
1. A lawyer licensed to practice in Palestine (West Bank / Gaza, as
   applicable) has reviewed it, and
2. The owner has directly confirmed current requirements with the named
   ministries/syndicates/municipalities, since office names, thresholds,
   and procedures change over time and this agent cannot verify any of
   them against a live source.

## Contents

| File | Purpose |
|---|---|
| `licensing-checklist-ar.md` / `-en.md` | Per-category list of questions and licensing conditions the owner must confirm before onboarding a store in that category: pharmacy/prescription drugs (Ministry of Health), electronics (Ministry of National Economy / consumer protection, warranty & returns), groceries/food, malls, mobile/telecom shops, and a cross-cutting alcohol/tobacco/age-restricted-sales section. |
| `returns-refunds-policy-ar.md` / `-en.md` | Proposed (not yet legally reviewed) return/refund policy per category, grounded in `SPEC_MULTISTORE.md`'s actual order rules (`requires_prescription`, `age_restricted`, `cod_limit_cents`, `allows_substitution`, `requires_delivery_code`). |
| `merchant-onboarding-requirements-ar.md` / `-en.md` | What a store owner must submit to register on the Elak platform: identity, commercial registration, category-specific license, bank/payout details, product-catalogue rules. |
| `merchant-agreement-draft-ar.md` / `-en.md` | Draft merchant (store) agreement — the contract between the Elak operator and each store, to be reviewed and completed by a lawyer before any real merchant signs it. |
| `app-store-policy-notes-medical-tobacco-alcohol-ar.md` / `-en.md` | Notes on Apple App Store Review Guidelines and Google Play Developer Program Policy areas relevant to pharmacy/medical content and alcohol/tobacco sales, for whoever configures the store listing once those categories ship. Not a substitute for re-reading Apple's/Google's current published guidelines, which this agent could not fetch. |

## What is NOT in this folder

- Any change to `server/` or `mobile/` code — this task is docs-only, per
  its own description.
- A finished, signable merchant contract — `merchant-agreement-draft-*.md`
  has `[PLACEHOLDER]` fields (company name, commission rate, governing law,
  etc.) the same way `store/legal/terms-*.md` and `privacy-policy-*.md` do,
  for the same reason: those determinations need a lawyer and a business
  decision by the owner, not engineering judgment.
- A final determination on whether Elak will sell alcohol or tobacco at
  all. `SPEC_MULTISTORE.md`'s category list does not include a dedicated
  "liquor store" or "tobacco shop" category — alcohol/tobacco could only
  enter the catalogue today as products inside an existing category (e.g. a
  grocery or mall sub-store). This folder treats that as an **open decision
  for the owner**, not a default, and flags why in
  `licensing-checklist-*.md` §6 and `app-store-policy-notes-*.md`.

See `/home/jwan/delivery-workspace/TEAM_LOG.md` for this agent's full log
entry (JWA-49), including what was and was not possible to verify.
