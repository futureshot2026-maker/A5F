> **DRAFT — NOT VERIFIED. Read this caveat before using anything below.**
> This agent had **no internet access** during this session and could not
> fetch, browse, or search Apple's App Store Review Guidelines or Google's
> Play Developer Program Policy. Everything below is written from general
> background knowledge of how these policy areas have historically worked,
> not from the current published text, which both companies change
> periodically. **Before configuring any store listing, age rating, or
> content declaration for a pharmacy, electronics, or (if ever added)
> alcohol/tobacco category, re-read the live guidelines yourself** at
> (Apple) the App Store Review Guidelines and (Google) the Play Developer
> Program Policies and Restricted Content policy, and do not rely on a
> date, section number, or exact wording claimed here — treat every
> specific claim below as "this is the kind of thing to check for," not
> "this is what the rule says."

# App Store / Play Store policy notes — pharmacy, medical content, alcohol & tobacco

Context: `SPEC_MULTISTORE.md` adds a `pharmacy` category (OTC items
orderable, prescription items display-only) and, separately,
`licensing-checklist-en.md` §6 raises alcohol/tobacco as an **open
decision**, not a committed feature — `SPEC_MULTISTORE.md`'s category list
has no dedicated alcohol/tobacco category. This document exists so whoever
configures the App Store Connect / Play Console listing for pharmacy (now)
and alcohol/tobacco (only if ever approved) knows what kind of review
friction to expect and check for, since clearing Palestinian law
(`licensing-checklist-en.md`) does not automatically clear app-store
policy.

## 1. General shape of the risk

Both Apple and Google have historically treated apps that facilitate
buying/selling regulated goods (medicine, alcohol, tobacco, and in some
cases vapes/cannabis-adjacent products) as a **higher-scrutiny category**,
separate from ordinary food/grocery delivery. The scrutiny has generally
fallen into a few buckets — check each one against the current guidelines
before submitting:
1. **Does the app need a licensed-business declaration?** — some
   categories (pharmacy-adjacent, alcohol) have historically required the
   developer account or app listing to attest to holding the relevant
   license, sometimes with document upload during review.
2. **Age-gating** — both stores have historically distinguished "the app's
   own age rating" from "age-gating a specific feature/product inside an
   otherwise all-ages app." Selling alcohol/tobacco alongside groceries in
   one app (rather than a dedicated 17+/18+ app) has sometimes pushed
   reviewers to ask for the restricted feature itself to be gated (e.g.
   requiring sign-in and an adult-content toggle), not just a checkbox at
   checkout. Re-verify whether `confirm_age: true` at checkout
   (`SPEC_MULTISTORE.md`'s planned mechanism) would satisfy this, or
   whether a stronger in-app gate is expected — this agent cannot confirm
   either way without the live guideline text.
3. **Geographic/legal-availability matching** — both stores have
   historically required that region-restricted content (alcohol most
   notably) only be shown/sold where it is legal, sometimes enforced via
   the store's own country/region listing settings rather than in-app
   logic. Given `licensing-checklist-en.md` §6.1 says alcohol legality in
   Palestine may vary **by municipality**, not just by country, and
   neither store's region-targeting is normally finer than country/
   territory level, there may be **no app-store mechanism to geo-restrict
   alcohol sales to only specific Palestinian cities** — if so, the only
   available control would be in-app (only show/allow alcohol products for
   stores physically located in an approved city), which is a product
   requirement to flag to whoever owns the mobile category/store-browsing
   UI, not just a store-listing setting.
4. **Review-account access to the restricted feature** — if alcohol/
   tobacco or prescription-adjacent content exists at all, the reviewer
   account (see `store/palestine-notes.md` §3) will need a way to actually
   see and test that feature during review, which has implications for
   what demo data is seeded for the review account's city/account.

## 2. Pharmacy / medical content specifically

- Apple has historically had guidance aimed at apps that could be
  mistaken for making medical claims or facilitating diagnosis/treatment
  decisions (this is why `content-rating.md`'s existing age-rating
  questionnaire draft already asks about "Medical/treatment information").
  A pharmacy category that only lists OTC products for delivery (not
  diagnosis, not prescribing, not telemedicine) is a materially different,
  lower-risk case than a health-advice app — make sure whoever answers the
  age-rating questionnaire for v2 describes it that way (an e-commerce
  listing of retail health products, not a medical-advice app) and
  doesn't let "pharmacy" in the category name trigger an over-broad
  medical-app review path by accident.
- Both stores have, at various times, asked extra questions of apps that
  sell medicine at all, even OTC — confirm at submission time whether the
  current App Store Connect / Play Console intake flow has a specific
  question about this (e.g. a declaration during app submission) that
  didn't exist when `SPEC_MULTISTORE.md`'s pharmacy design was written.
- Displaying (not selling) prescription-only medicine names/prices, per
  `SPEC_MULTISTORE.md`'s "listed but not orderable" design — this is
  probably lower risk than offering to sell them, but has not been
  confirmed against either company's current wording; flag it explicitly
  when asking a reviewer-facing question if the app gets rejected for an
  unclear reason related to this.

## 3. Alcohol & tobacco specifically (only relevant if the owner approves
either per `licensing-checklist-en.md` §6)

- Apple has historically been stricter than Google here; some historical
  guidance language drew a distinction between apps *built by* a licensed
  alcohol retailer/manufacturer selling its own product, versus a general
  marketplace facilitating alcohol sales for many unrelated sellers (the
  latter has sometimes faced tighter restrictions or outright rejection).
  Elak as a multi-store marketplace is closer to the second case — this is
  a real risk to Elak's *entire app* being rejected or pulled, not just
  the alcohol feature, if this guidance is still in effect and Elak
  doesn't fit the model it expects. Confirm this explicitly, in writing
  from Apple if possible (e.g. a pre-submission query), before enabling
  alcohol for even one store.
- Google Play's Restricted Content policy area has historically covered
  both alcohol and tobacco, often requiring: correct content-rating
  answers (see `content-rating.md`, which would need new "Yes" answers to
  its current "No" answers on alcohol/tobacco references if this is ever
  enabled), compliance with local law (the same Palestinian-law question
  from `licensing-checklist-en.md` §6), and sometimes a restriction on
  *advertising* alcohol/tobacco within the app (not just selling it) —
  check whether product images/descriptions for these items would count
  as "advertising" under the current policy.
- Tobacco specifically has, at points, been flatly disallowed for sale
  facilitation on at least one of the two stores regardless of local
  legality or licensing — if that is still true, no amount of Palestinian
  legal compliance would make a tobacco category submittable, and the
  owner should know that **before** spending legal-review time on
  `licensing-checklist-en.md` §6.3. Confirm this first, since it could
  make the whole question moot for tobacco specifically.

## 4. What to do with this document

1. Treat it as a pre-flight question list, not a policy summary to quote
   to anyone outside the team.
2. Before enabling pharmacy in the live app-store listing, re-read the
   current App Store Review Guidelines section(s) on medical/health
   content and Google Play's Developer Program Policy on Health content,
   and update this document with what they actually say, with a citation
   (section number + the date checked), so the next reader isn't relying on
   this agent's unverified memory either.
3. Before even deciding to allow alcohol/tobacco (not just before
   submitting), re-read Apple's App Store Review Guidelines section on
   restricted content (historically numbered around guideline 1.4.3 and
   the Kids Category/age-rating sections, but **confirm the current
   section number yourself** — numbering has changed over the guidelines'
   history and this agent cannot verify it) and Google Play's Restricted
   Content policy page, in full, since this decision gates both a legal
   question (`licensing-checklist-en.md` §6) and a platform-policy
   question (this document) independently — either one alone can be a
   hard blocker.
