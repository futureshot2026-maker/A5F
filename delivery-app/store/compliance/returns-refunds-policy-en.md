> **DRAFT — NOT LEGAL ADVICE.** A proposed policy, written to be consistent
> with the order rules planned in `SPEC_MULTISTORE.md` (cash-on-delivery
> only, `cod_limit_cents`, `requires_delivery_code`, `requires_prescription`,
> `age_restricted`, `allows_substitution`). It has **not** been reviewed by
> a lawyer, and some of it depends on answers this agent could not verify
> (see `licensing-checklist-en.md`, especially §2 for electronics statutory
> minimums). Treat every "we propose" below as a starting point for the
> owner and a lawyer to accept, change, or reject — not as the final policy.
> Nothing here overrides a stronger consumer right granted by actual
> Palestinian law once that law is confirmed (see
> `licensing-checklist-en.md` §0–6); if the confirmed legal minimum is more
> generous to the customer than what is written here, the legal minimum
> wins and this document must be updated to match.

# Elak v2 — proposed return & refund policy, by category

## 0. What stays the same for every category

- Elak is a marketplace: refunds and returns are between the **customer and
  the store**, not Elak, except for the delivery fee (see §0.1) and
  platform-caused failures (see §0.2). This mirrors the "independent
  businesses" framing already used in `store/legal/terms-en.md` §2.
- Payment is cash on delivery only (per `SPEC_PALESTINE.md`); there is no
  card to "refund" to. A refund in this document means the store returning
  cash, or giving store credit, to the customer — specify which, per
  category, below.
- **Delivery fee**: refunded to the customer only when the order never
  reached them through no fault of their own (store cancelled, store never
  prepared it, courier reported `delivery_failed` for a reason not caused
  by the customer — e.g. wrong address given by the customer is the
  customer's fault, not refundable). Kept by the store/courier in disputed
  cases until resolved by support.
- **Out-of-stock items** (`409 out_of_stock`) are rejected automatically
  before the order is placed — there is nothing to refund for an item that
  was never actually in the order.
- **Prescription-required items** (`422 prescription_required`) cannot be
  ordered online at all in v1 — not a return scenario, since no such order
  can exist.
- **Age-restricted items** without `confirm_age: true` are rejected before
  ordering (`422 age_confirmation_required`) — also not a return scenario.
- Any return/refund claim should be raised through the in-app support/
  report flow (`POST /reports`, per the existing v1 scope) with the order
  id, so there is a record — this document assumes that flow stays the
  intake path for v2 too, rather than a new one being built.

## 1. Restaurant (unchanged from v1 — confirm this still matches reality)

Food is generally not returnable once delivered (health/food-safety reason:
once it has left the restaurant's control, no one can re-sell or safely
re-accept it). Propose:
- **Wrong/missing item, or item materially different from the listing**:
  store refunds (cash, next time, or via support-mediated credit) the price
  of the specific missing/wrong item, not the whole order, unless the whole
  order is affected.
- **Quality complaint** (e.g. spoiled, clearly undercooked): must be
  reported the same day, ideally with a photo through the support flow;
  resolution (replacement, partial refund, full refund) is the store's
  call case by case, since food quality disputes are inherently judgment
  calls, not something this draft can pre-decide.
- **No "change of mind" returns** — once an order is placed and accepted,
  the customer cannot return food because they no longer want it (see
  `store/legal/terms-en.md` §4's cancellation window: only "Placed," before
  acceptance).

## 2. Grocery, bakery, butcher, greengrocer

Perishable/fresh goods, plus `allows_substitution` per
`SPEC_MULTISTORE.md`. Propose:
- **Substitution accepted by the customer at checkout**: if the substitute
  item costs more, propose charging the original price (store absorbs the
  difference) unless the customer is shown and accepts the new price before
  the swap is finalized — this needs a product/UX decision (does the app
  ask again at substitution time, or only once at checkout?), not just a
  policy sentence; flag to whoever owns the checkout/substitution UI.
- **Damaged, spoiled, or clearly wrong-weight item** (weight-based units):
  replace or refund the specific item, reported within a short window after
  delivery (propose same day for perishables, given spoilage is
  time-sensitive and hard to verify later) via the support flow with a
  photo.
- **No returns on opened/consumed perishable food** for obvious
  food-safety reasons, unless the complaint is that it was already spoiled
  or wrong on delivery (store's error), not the customer's own handling
  after delivery.
- **Weight-priced items**: since the exact price is only known once
  weighed, propose the final charge may differ slightly from the
  in-app estimate (within a stated tolerance, e.g. the actual weighed
  price); large discrepancies should be treated as a pricing dispute
  resolvable via support, not automatically "non-refundable." (See
  `licensing-checklist-en.md` §3.6 — confirm this doesn't conflict with any
  price-display rule.)

## 3. Pharmacy (OTC items only — prescription items are not orderable online in v1)

Medicines carry real health/safety constraints on returns. Propose:
- **No returns or refunds on opened OTC medicine, or any medicine past its
  stated condition window**, for safety reasons — once a medicine leaves
  the pharmacy's controlled storage and packaging is broken, it cannot be
  safely re-sold or verified as unaltered/unexpired/un-tampered.
- **Unopened, unexpired, undamaged OTC items** may be returned within a
  short window (propose 24–48 hours) if the customer changes their mind,
  **at the pharmacy's discretion** — this is more conservative than a
  typical retail return policy on purpose, and should stay that way unless
  a pharmacist/lawyer says otherwise.
- **Wrong item delivered, or item delivered damaged/expired on arrival**:
  full refund or exchange, the pharmacy's error, no discretion needed.
- **Baby/infant-care, hygiene, and similar non-medicine items** sold by a
  pharmacy may follow the grocery/general-retail return rules (§2/§5)
  instead of the stricter medicine rule above, if unopened — confirm with
  the pharmacy which items in its own catalogue it treats as "medicine" vs.
  "general retail" for this purpose, and make sure that matches its
  `requires_prescription`/general product flags, not a separate ad hoc
  judgment at return time.
- This entire section is exactly the kind of thing
  `licensing-checklist-en.md` §1 asks the owner to confirm with the
  Ministry of Health and the Pharmacists' Syndicate before relying on it —
  medicine-return rules are a classic area where "common sense" engineering
  judgment and actual health regulation can diverge.

## 4. Electronics & mobile shops

Highest-value items, manufacturer warranties, and (per
`licensing-checklist-en.md` §2) real open legal questions about statutory
minimums. Propose, **subject to §2 of the licensing checklist overriding
whatever is less generous than the legal minimum**:
- **DOA (dead/defective on arrival) or wrong item delivered**: full refund
  or replacement, reported within a short window after delivery (propose
  48–72 hours, since electronics defects are often not obvious
  immediately) — store's responsibility, no discretion.
- **Manufacturer warranty claims after the DOA window**: pass through to
  the manufacturer's own warranty/service process; Elak and the store
  facilitate the sale but the manufacturer's warranty terms (length,
  what's covered) govern, not this document. The store should disclose
  the manufacturer warranty terms in the product listing.
- **Change-of-mind returns**: propose allowing unopened, factory-sealed
  electronics to be returned within a short window (propose 7 days, a
  common retail norm, **not a verified legal minimum** — see licensing
  checklist §2.2–2.3), minus any proof the seal was broken; **opened**
  electronics (box opened, device powered on/activated) are harder to
  resell as new, so propose the store's discretion applies there (possibly
  a restocking consideration or store-credit-only outcome) — again,
  subject to whatever the confirmed consumer-protection minimum actually
  requires.
- **SIM cards / mobile-line activation** (mobile_shop): propose
  non-refundable once activated, consistent with how telecom operators
  typically treat SIM activation — confirm this against the operator's own
  terms once `licensing-checklist-en.md` §2.5's SIM/ID question is answered,
  since the operator's rules may constrain what Elak/the store can offer
  here independent of general consumer law.
- **`cod_limit_cents`-blocked orders**: not a return scenario — those
  orders are refused before placement (`422 cod_limit_exceeded`), so
  nothing to refund.

## 5. Mall (child stores)

A mall itself never receives orders (per `SPEC_MULTISTORE.md`); each
child store's return policy follows its own category above (a clothing
shop in a mall under category `other` would need its own return policy
not covered by this document — flag to the owner that "other" category
stores need a case-by-case policy, since this draft only covers the
named categories).

## 6. Alcohol / tobacco (only if the owner later allows them — see
`licensing-checklist-en.md` §6)

Not addressed here beyond one rule: propose **no returns or refunds on
age-restricted alcohol/tobacco items once delivered**, matching common
retail practice for this category, **and** confirm this doesn't conflict
with whatever specific legal answer comes out of
`licensing-checklist-en.md` §6 before relying on it. Do not write a fuller
policy for this category until the go/no-go legal decision in that section
is actually made.

## 7. Where this policy should live once approved

Once a lawyer and the owner sign off:
1. Fold the agreed final rules into `store/legal/terms-{en,ar}.md` (a new
   "Returns & refunds" section) so customers see one authoritative Terms
   document, rather than a separate page — this draft lives in
   `store/compliance/` only because it is pre-approval research, not
   because it should ship as a separate public document long-term.
2. Mirror the per-category rules the merchant must follow in
   `merchant-agreement-draft-en.md` §4, so a store can't unilaterally offer
   a worse policy than what customers are told in the Terms.
