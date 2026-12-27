> **DRAFT — NOT LEGAL ADVICE. Research questions, not verified answers.**
> Written by an engineering agent with **no internet access** during this
> session — nothing below was checked against a current statute, regulation,
> or official website. Every item is phrased as a question for the owner to
> take to (a) a lawyer licensed in Palestine and (b) the named government
> office directly, because office names, required documents, fees, and
> thresholds change over time and this agent cannot verify any of them
> against a live source. Do not treat any sentence below as "the law says
> X" — treat it as "ask a lawyer and the office whether X is still true."

# Elak v2 — per-category licensing questions (Palestine)

Context: `SPEC_MULTISTORE.md` plans these store categories:
`restaurant, grocery, pharmacy, mall, electronics, mobile_shop, bakery,
butcher, greengrocer, flowers_gifts, other`. This checklist groups the
licensing questions the task asked for — pharmacy/prescription drugs,
electronics/consumer-protection, food, and alcohol/tobacco/age-restricted
sales — and adds the two SPEC_MULTISTORE categories that most obviously
carry their own licensing questions (mall, mobile/telecom shops) so the
owner is not surprised later. None of these categories exist in the live
server/mobile code yet (checked 2026-12-23) — this is pre-implementation
research.

## 0. Questions that apply to every store, in every category

Before anything category-specific:
1. Does the store's legal entity have a valid **commercial registration**
   (likely from the Ministry of National Economy or its equivalent) for
   the specific business activity it will sell through Elak? Confirm the
   registered activity description actually covers what will be listed
   (e.g. a registration for "clothing retail" may not cover selling food).
2. Does the store have a current **municipal/local trade license** (often
   called a professions license) from the municipality or village council
   where the physical shop is located? Confirm it is current, not expired,
   and matches the actual activity and address.
3. Is the store registered with the Ministry of Finance for tax purposes
   (income tax file, and VAT registration if its turnover is above
   whatever the current VAT-registration threshold is)? Ask the owner's
   accountant, not this document, for the current threshold.
4. Does the person signing the merchant agreement have legal authority to
   bind the business (owner, partner, or an authorized signatory with a
   power of attorney)?
5. If the store is inside a mall (`mall_id` set, per `SPEC_MULTISTORE.md`),
   does it hold its own, separate registration/license, or does it operate
   under the mall's umbrella registration? Confirm with the mall operator
   and the Ministry of National Economy — do not assume either answer.
6. Is there any sector-specific import/customs requirement for the goods
   this store sells (relevant mainly to electronics and mobile phones —
   see §2 and §4)?
7. Does the store have liability/business insurance, and does it cover
   products sold through a delivery marketplace specifically (as opposed to
   only in-person sales)? Ask the owner's insurer.

## 1. Pharmacy & prescription drugs — Ministry of Health

`SPEC_MULTISTORE.md` marks `pharmacy` as `requires_delivery_code = 1` and
plans a `requires_prescription` flag on products, with prescription items
"listed but not orderable in-app in v1" (422 `prescription_required`).
Before any pharmacy is onboarded, confirm with the Ministry of Health and,
where relevant, the Palestinian Pharmacists' Syndicate:
1. What license(s) does a pharmacy need to operate at all, and are they
   per-location or per-pharmacist?
2. Does the pharmacy need a **licensed pharmacist physically present**
   during all hours it accepts orders through the app? If the pharmacist
   is not always present, can the pharmacy still legally sell/dispense
   anything at all (including over-the-counter items) while unattended?
3. Is it legal for a delivery platform to **list** (not dispense)
   prescription-only medicines at all, even if the app itself never lets a
   customer complete a prescription order online (per the v1 design, those
   items show as "visit or call the pharmacy")? Does displaying a
   medicine's name, price, and prescription status in a public app trigger
   any pharmaceutical-advertising rule?
4. For over-the-counter (OTC) items that *can* be ordered through the app —
   is there a Ministry-approved list of what counts as OTC vs.
   prescription-only, and does it match what the pharmacy plans to flag as
   `requires_prescription = 0`? Who is liable if a product is mis-flagged
   (the pharmacy, or the platform)?
5. Are there extra controls for **controlled substances / narcotics** (a
   stricter category than ordinary prescription drugs) that must never
   appear in the app's catalogue at all, regardless of flags?
6. Does a courier delivering medicine need any training, certification, or
   cold-chain handling (for refrigerated medicines) under health
   regulations? Who is responsible if a temperature-sensitive medicine is
   damaged in transit — the pharmacy, the courier, or the platform? (This
   is a contract question too — see `merchant-agreement-draft-en.md` §5.)
7. Does the Ministry require the pharmacy's physical signage/storefront
   license to list "delivery" as an authorized mode of sale, separate from
   walk-in sales?
8. Is there an age-of-majority rule for buying any OTC category (e.g. some
   cough/cold medicines in some jurisdictions restrict sales to minors) that
   Elak's `age_restricted` product flag needs to cover for pharmacy
   products specifically, not just alcohol/tobacco?
9. Baby/infant-care items (seeded per `SPEC_MULTISTORE.md`'s pharmacy
   example data) are not medicine — confirm they don't need a separate
   license to distribute, beyond the pharmacy's general retail license.

## 2. Electronics & mobile/telecom shops — consumer protection, warranty, returns

`SPEC_MULTISTORE.md` sets `cod_limit_cents = 150000` (1500 ILS) and
`requires_delivery_code = 1` for both `electronics` and `mobile_shop`.
Confirm with the Ministry of National Economy (and its consumer-protection
directorate, under whatever its current name is):
1. What does the current consumer-protection law require a seller to
   disclose about warranty terms **before** a sale is completed (not
   after)? Does an in-app product listing count as "before sale" disclosure,
   or must the warranty terms be shown again at delivery on a physical
   document/receipt?
2. Is there a statutory minimum warranty period for electronics/phones sold
   as new, separate from the manufacturer's own warranty? Does it differ
   for refurbished/used devices, and does Elak's catalogue need a
   "condition" field (new/refurbished/used) to answer this correctly per
   product?
3. What are a buyer's legal remedies for a defective electronic item
   (repair, replacement, refund, in what order, within what time) under
   current consumer-protection rules, and does the draft policy in
   `returns-refunds-policy-en.md` §3–4 match them, or only the store's own
   voluntary policy (which may be more, but not less, generous)?
4. Mobile phones specifically: does selling a phone through a delivery
   platform require anything from the telecom regulator (e.g.
   type-approval/IMEI registration confirmation for the specific
   device model, or an authorized-dealer agreement with the network
   operator for devices sold with a SIM/line)? Ask the Ministry of
   Telecommunications and Information Technology and the relevant mobile
   operators directly — this agent has no knowledge of the current process.
5. Accessories bundled with phones (cases, chargers, SIM cards) — do SIM
   cards specifically require the buyer to show ID at point of sale/
   delivery under telecom-registration rules, and if so, can a courier
   satisfy that requirement on the operator's behalf, or must SIM
   activation stay in-store only (i.e. not orderable through Elak at all)?
   This needs a direct answer from the mobile operators before `mobile_shop`
   is allowed to sell SIM cards in-app.
6. Does the `cod_limit_cents` design (big orders refused online, "visit the
   store / contact it" per `SPEC_MULTISTORE.md`) create any consumer-
   protection complication of its own — e.g. a rule requiring price
   transparency that a refused/redirected order might violate? Likely not,
   but worth asking given it is specific to this app's design, not a common
   e-commerce pattern.
7. Any import/customs compliance question specific to electronics sold at
   retail (energy-rating labels, plug/voltage standards, counterfeit-goods
   liability for the platform if a merchant sells fakes)?

## 3. Groceries, bakery, butcher, greengrocer — food safety

Confirm with the Ministry of Health (food safety) and/or Ministry of
Agriculture (for fresh produce/meat, if that split still exists) and the
municipality:
1. What health/food-safety permit does a grocery, bakery, butcher, or
   greengrocer need to operate at all, separate from the general municipal
   trade license in §0?
2. Do staff who handle food (including whoever hands the order to the
   courier) need a personal health certificate, and does that requirement
   extend to the courier who then carries uncovered or loosely packaged
   food?
3. Are there specific rules for **meat** (butcher category) around
   slaughter certification/halal certification, cold-chain transport, and
   maximum time-out-of-refrigeration during delivery?
4. `SPEC_MULTISTORE.md` plans `allows_substitution` for grocery/
   greengrocer/butcher (the store may substitute an out-of-stock item with
   a similar one, with customer opt-in). Does any food-safety or consumer
   rule require the substitution to be disclosed on the receipt even when
   the customer opted in generally (as opposed to approving each specific
   substitution)?
5. Are there labeling requirements (ingredients, allergens, expiry date,
   country of origin) that must be visible **in the app listing**, not just
   on the physical package — and if so, who is responsible for keeping that
   accurate, the store or the platform?
6. Fresh/perishable items ordered by weight (`unit = kg/g`, fractional
   quantities in `SPEC_MULTISTORE.md`): does weighing-and-pricing-at-
   delivery (since the exact weight of a loose item is only known when it's
   picked) raise any price-display/consumer-protection question, given the
   app will show an estimated price before the final weighed price is
   known?

## 4. Malls

`SPEC_MULTISTORE.md`: a `mall`-category store is a container (`mall_id`
referencing child stores); malls cannot receive orders themselves.
1. Does the mall operator need its own license to act as a "marketplace
   within the marketplace," or is each child store solely responsible for
   its own licensing (see §0.5)? Get this in writing from whoever manages
   the physical mall, not just assumed.
2. If a mall's common-area services (parking, common food court seating,
   etc.) are irrelevant to delivery, confirm there is truly nothing for the
   mall entity itself to license for Elak's purposes beyond listing its
   child stores — i.e. confirm the mall itself is not "selling" anything
   through the app.
3. Who signs the merchant agreement for a mall's child stores — the mall
   operator on their behalf, or each child store individually? This is a
   business decision as much as a legal one; record whichever the owner
   chooses in `merchant-agreement-draft-en.md`'s signature block before use.

## 5. Mobile/telecom shops (beyond §2's warranty/return points)

1. Does operating as an authorized dealer for a network operator (Jawwal,
   Ooredoo Palestine, or others) require the operator's own written
   agreement before that dealer can be listed and sell through Elak, on top
   of the Ministry of National Economy's commercial registration?
2. Are there telecom-sector-specific advertising rules (e.g. required
   disclosures about network coverage, tariffs) that would apply to how a
   mobile-shop's products are described in the Elak app listing?

## 6. Alcohol, tobacco, and age-restricted sales — cross-cutting

`SPEC_MULTISTORE.md`'s category list has **no dedicated alcohol or tobacco
category**. If the owner ever decides to allow either (most likely as
products inside `grocery`, `mall`, or `other`), treat it as a **separate
go/no-go business decision requiring its own legal sign-off**, not
something this checklist can pre-clear. Questions to resolve before saying
yes:
1. Is selling alcohol for home delivery (as opposed to on-premises
   consumption or in-person retail) legal in the specific municipality
   where a given store is located? Licensing and local practice for alcohol
   sales in Palestine are known to vary significantly by
   municipality/locality (commonly, but not reliably, more available in
   some Christian-majority towns such as parts of Ramallah, Bethlehem, Beit
   Jala, and Beit Sahour) — this is exactly the kind of locality-specific,
   socially sensitive fact this agent cannot verify without internet access
   and without being a licensed lawyer. Get a written answer from a lawyer
   and the relevant municipality/Ministry of National Economy office for
   **each specific city** Elak operates in before allowing even one store
   in that city to list alcohol — do not assume a blanket national answer.
2. If alcohol delivery is allowed anywhere: what specific license does the
   seller need (separate from a general grocery trade license), and does
   the **platform** (Elak itself, not just the store) need any permit to
   facilitate/advertise alcohol sales, given it is the one taking the
   order and dispatching the courier?
3. Tobacco: is there a specific sales-to-minors law, and an advertising
   restriction, that governs how tobacco products can be shown/described in
   an app listing (not just sold)? Palestine is understood to have some
   form of tobacco-control regulation restricting advertising and
   sales-to-minors, but this agent cannot state its current scope or
   enforcement mechanism without a verified source — ask a lawyer.
4. Age verification mechanics: `SPEC_MULTISTORE.md` plans `confirm_age:
   true` as a checkbox the customer ticks at checkout for `age_restricted`
   items (422 `age_confirmation_required` if omitted). A checkbox is not
   an identity check. Does any applicable law require an actual ID check
   (e.g. by the courier at the door) for alcohol/tobacco/age-restricted
   pharmacy items, rather than a self-reported checkbox? If yes, the
   product requirement changes (courier needs an ID-check step and a
   refusal/return path for failed checks), not just the legal text — flag
   this to whoever owns the mobile courier-app scope before relying on the
   checkbox alone.
5. If the owner decides **not** to allow alcohol or tobacco at all (the
   simpler and lower-risk default, and consistent with `SPEC_MULTISTORE.md`
   not listing them as categories), record that decision explicitly in the
   merchant agreement (see `merchant-agreement-draft-en.md` §4) as a
   prohibited-items clause, so a store can't add them unilaterally later via
   the bulk product-import endpoint.
6. Both Apple's and Google's store policies have their own, separate rules
   about apps that facilitate alcohol/tobacco sales — see
   `app-store-policy-notes-medical-tobacco-alcohol-en.md`. Clearing
   Palestinian law does not automatically clear app-store policy, and vice
   versa; both must be checked independently.

## What to do with this document

Give it to the owner and a Palestinian lawyer as a work list, one category
at a time, starting with whichever category the owner plans to onboard
first. Do not onboard a real merchant in a category until its section above
has actual answers (not just questions) recorded somewhere durable (a
signed-off version of this document, or the lawyer's written advice).
