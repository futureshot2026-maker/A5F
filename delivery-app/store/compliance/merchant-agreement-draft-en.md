> **DRAFT — NOT LEGAL ADVICE.** Written by an engineering team to describe
> the planned platform/merchant relationship under `SPEC_MULTISTORE.md`.
> Must be reviewed and completed by a lawyer licensed in Palestine before
> any real store signs it — in particular Section 3 (commission/fees),
> Section 6 (liability allocation for category-specific risks like
> medicine or prescription handling), and Section 9 (governing law),
> which are flagged below as needing legal/business determination, not
> engineering judgment. Placeholders like `[COMPANY NAME]`, `[COMMISSION
> %]`, and `[DATE]` must be filled in before use. This mirrors the same
> drafting posture as `store/legal/terms-en.md` and
> `privacy-policy-en.md` — do not treat it as more final than those.

# Elak Merchant Agreement — DRAFT

Last updated: [DATE]

This agreement is between **[COMPANY NAME]**, operator of the Elak
platform ("Elak," "we," "us"), and **[MERCHANT LEGAL NAME]**, a store
registered on the Elak platform under category **[CATEGORY — restaurant /
grocery / pharmacy / mall / electronics / mobile_shop / bakery / butcher /
greengrocer / flowers_gifts / other]** ("the Store," "you").

## 1. What this agreement covers

Elak is a technology platform that lists the Store's products, takes
customer orders on the Store's behalf, and arranges delivery through
independent couriers. Elak does not own, inspect, or take title to the
Store's inventory at any point. The Store is an independent business
responsible for its own products, pricing, licensing, and compliance with
applicable law — this agreement does not create a partnership, joint
venture, or employment relationship between Elak and the Store, or between
Elak and the Store's staff.

## 2. Store's representations and ongoing obligations

By signing, the Store confirms and agrees to maintain, for as long as it
is listed on Elak:
1. It holds all licenses and registrations required to sell what it lists
   in its assigned category, per the documents collected during onboarding
   (see `merchant-onboarding-requirements-en.md`), and will notify Elak in
   writing if any of them lapse, are suspended, or are revoked.
2. It will set product flags (`requires_prescription`, `age_restricted`,
   `unit`, `stock_qty`, price) accurately, and update them promptly when
   they change (price changes, an item going out of stock, a recall).
3. It will honor the return/refund terms in
   `returns-refunds-policy-en.md` (as finalized) as a floor — the Store
   may offer customers more generous terms, never less.
4. It is solely responsible for the quality, safety, legality, and
   accurate description of everything it lists — Elak does not inspect
   products before listing.
5. For **pharmacy** stores specifically: the Store confirms a licensed
   pharmacist is responsible for every product flagged OTC vs.
   prescription-only, and that no controlled/narcotic substance is ever
   listed regardless of flags (see `licensing-checklist-en.md` §1).
6. For **electronics/mobile_shop** stores specifically: the Store will
   disclose manufacturer warranty terms in its product listings and honor
   them, and will not list SIM-card products requiring telecom-operator
   ID verification unless that process is actually in place (see
   `licensing-checklist-en.md` §2.5).
7. For **any** store: the Store will not list alcohol or tobacco products
   unless Elak has separately confirmed in writing that doing so is
   permitted for that specific store/location, per the decision process in
   `licensing-checklist-en.md` §6. Listing either without that written
   confirmation is a material breach of this agreement.
8. It will keep the courier-facing delivery code process (where
   `requires_delivery_code = 1` for its category) working as intended —
   e.g. not telling couriers the code in advance, not asking customers to
   share it before delivery is confirmed in person.
9. It will treat customer data it sees through order fulfillment (name,
   phone, delivery address, notes) as confidential, using it only to
   fulfil that order, consistent with `store/legal/privacy-policy-en.md`'s
   description of what customers are told.
10. **Stamp card (optional, Store-configured)**: the Store may turn on a
    per-store stamp card (a goal of 3–15 delivered orders and an optional
    reward amount, set by the Store itself). The reward applied when a
    customer reaches that goal is **funded by the Store, not by Elak** —
    it reduces the total the Store is owed for that order, the same as
    the Store choosing to discount an order itself. A Store that does not
    set a goal has no stamp card and nothing changes for it.

## 3. Fees and payment

**[PLACEHOLDER — commission rate, payment schedule, and how commission is
collected are not yet decided. Since v1/v2 payment is cash-on-delivery
only (per `SPEC_PALESTINE.md`), there is no automatic card/online
settlement to deduct a commission from — the owner needs to decide and a
lawyer needs to review how commission is actually collected from a
cash-only merchant (e.g. periodic invoicing and bank transfer, a security
deposit, or some other mechanism) before this section can be completed.
See `merchant-onboarding-requirements-en.md` §1.6.]**

## 4. Prohibited items and conduct

The Store will not list, through Elak:
- Anything it is not currently licensed to sell.
- Counterfeit, stolen, or unsafe goods.
- Alcohol or tobacco, except as permitted under Section 2.7 above.
- Prescription-only medicine as an orderable (not merely displayed) item,
  unless and until the product/legal design in
  `licensing-checklist-en.md` §1.3 changes from "display only."
- Any item requiring an age check beyond what the in-app `confirm_age`
  checkbox provides, unless the Store has its own additional verification
  step consistent with `licensing-checklist-en.md` §6.4.

## 5. Delivery, risk, and loss

- Risk in a product passes to the customer once a courier has picked it
  up from the Store (`status: picked up`, i.e. `markPicked` in the
  mobile app), except where a delivery-code or age-check failure causes
  the order to be returned to the Store undelivered.
- For temperature-sensitive goods (certain medicines, frozen/refrigerated
  groceries): **[PLACEHOLDER — who bears the loss if cold-chain handling
  fails in transit (Store, courier, or Elak) is not yet decided; this
  needs both a business decision and confirmation against
  `licensing-checklist-en.md` §1.6's health-regulation question before it
  can be written as a binding term.]**
- The Store, not Elak, is responsible for packaging products adequately
  for transport in its category (e.g. leak-proof packaging for liquids,
  adequate insulation for frozen goods).

## 6. Liability and indemnity

**[PLACEHOLDER — a lawyer needs to draft mutual liability/indemnity
language here, covering at minimum: (a) the Store indemnifying Elak for
claims arising from the Store's products or licensing failures, (b) any
cap on Elak's liability to the Store, and (c) how category-specific risks
(a mis-filled prescription claim, a food-safety incident, a defective
electronics claim) are allocated. This is exactly the kind of
limitation-of-liability drafting `store/legal/terms-en.md` §8 already
flags as needing a lawyer, extended to the merchant relationship.]**

## 7. Term and termination

- This agreement starts on the date both parties sign and continues until
  either party ends it.
- Elak may suspend or remove a Store's listing immediately if it
  reasonably believes the Store is violating Section 2, 4, or applicable
  law (e.g. a lapsed license, a reported unsafe product) — pending
  investigation, not as a final determination of wrongdoing.
- The Store may stop selling through Elak at any time by notifying Elak in
  writing; existing accepted orders should still be fulfilled.
- **[PLACEHOLDER — notice periods, and what happens to a Store's
  historical order data after termination, need to be defined consistent
  with whatever the final privacy policy says about data retention —
  see `store/legal/privacy-policy-en.md` §5.]**

## 8. Changes to this agreement

Elak may update this agreement; the Store will be notified and, for
material changes, asked to re-confirm before continuing to list products.

## 9. Governing law and disputes

**[Not yet determined — same open item as `store/legal/terms-en.md` §10.
Needs legal research specific to a merchant-platform relationship based in
Palestine, including whether this should differ from the customer-facing
Terms' eventual answer.]**

## 10. Signatures

| | |
|---|---|
| For [COMPANY NAME] | Name, title, signature, date |
| For [MERCHANT LEGAL NAME] | Name, title, signature, date |
| If the Store is a mall child store (see `licensing-checklist-en.md` §4.3) | Specify here whether the mall operator or the child store itself signs, per the decision recorded during onboarding |

---
*This document is a draft produced by the engineering team to describe the
intended platform/merchant relationship. It is not a substitute for legal
advice and must be reviewed, completed, and approved by a licensed lawyer
before any real merchant signs it.*
