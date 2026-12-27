> **DRAFT — NOT LEGAL ADVICE.** Proposed operational checklist for what a
> store must submit before an admin creates its account and products in
> Elak. Grounded in `SPEC_MULTISTORE.md`'s admin-only merchant creation
> model (`POST /admin/stores`, `POST /admin/merchants` — "so merchants
> never self-register"). Not reviewed by a lawyer; the specific documents
> listed in §2 are the ones `licensing-checklist-en.md` raises questions
> about, not confirmed legal requirements.

# Elak v2 — merchant (store) onboarding requirements

## 0. Why this matters now, not just at launch

Per `SPEC_MULTISTORE.md`, stores and merchant accounts are created only by
an admin (`POST /admin/stores`, `POST /admin/merchants`), never by public
self-registration. That makes whoever operates the admin side the **first
and only checkpoint** for whether a store is actually allowed to sell what
it wants to sell. This document is the intake checklist for that
checkpoint — if it's skipped, nothing downstream (the licensing questions,
the merchant agreement, the return policy) has any way to apply, since
there is no registration flow to attach it to.

## 1. Identity & business documents (every category)

Before creating a store or merchant account, collect and keep on file:
1. A copy of the business owner's/signatory's **national ID** (or
   equivalent identity document).
2. The **commercial registration certificate** (see
   `licensing-checklist-en.md` §0.1) — confirm the registered business
   activity actually covers what the store will sell on Elak.
3. The **municipal trade license** (§0.2) — confirm current address
   matches the store's actual pickup location (couriers need the real
   address, not the registration address if they differ).
4. Tax registration details (§0.3) — at minimum a tax file number, so the
   merchant agreement's commission/invoicing terms (once defined — see
   `merchant-agreement-draft-en.md` §3) have something to reference.
5. A working **phone number** reachable during business hours (the
   `stores.phone` field already planned in `SPEC_MULTISTORE.md`), and
   **opening hours** (`stores.opening_hours`).
6. Bank account or other payout details — **note**: v1/v2 as currently
   specced is cash-on-delivery only, so the courier collects cash from the
   customer and (presumably) the store gets paid by the courier/platform
   out of that cash, not by a bank transfer for the order itself. Any
   commission the platform charges the store, however, needs a payout/
   collection mechanism — flag this as an **open product/business
   decision**, not yet specified anywhere, before merchants are onboarded
   at scale (a handful of manually-managed pilot merchants can probably be
   reconciled manually; this stops scaling quickly).

## 2. Category-specific documents (collect in addition to §1)

Cross-reference `licensing-checklist-en.md` for *why* each of these is
asked for; this section only lists *what to collect*, once the owner has
confirmed with a lawyer/ministry that it's actually required:
- **Pharmacy**: pharmacy operating license; the on-duty pharmacist's own
  professional license/syndicate membership; written confirmation of
  which specific products the pharmacy will flag `requires_prescription`
  vs. OTC, and who (pharmacy or platform) is accountable for that
  flagging being correct.
- **Electronics / mobile shop**: proof of supplier/distributor
  relationship for branded goods (to reduce counterfeit-goods risk), and —
  if selling phones with SIM activation — written confirmation from the
  relevant network operator about the dealer/ID-check question in
  `licensing-checklist-en.md` §2.5 before `mobile_shop` is allowed to sell
  SIM-inclusive products in-app.
- **Grocery / bakery / butcher / greengrocer**: food-safety/health permit;
  for butchers, any slaughter/halal certification the store relies on in
  its own marketing (if advertised in the app, the store should be able to
  show it on request).
- **Mall**: written confirmation of whether the mall operator signs on
  behalf of child stores or each child store registers individually (see
  `licensing-checklist-en.md` §4.3) — record the answer, don't leave it
  implicit.
- **Alcohol/tobacco** (only if the owner has made the go/no-go decision in
  `licensing-checklist-en.md` §6 to allow them for a given store): the
  specific permit identified by that decision. Do not onboard a store to
  sell these without it, regardless of category.

## 3. Catalogue & content rules the store agrees to at onboarding

Independent of licensing paperwork, propose the store must agree, before
its first product goes live, to:
1. Only list products it is legally licensed to sell (ties back to §1–2).
2. Set `requires_prescription`, `age_restricted`, and `unit` flags
   accurately on every product — these drive real app behavior (order
   rejection, delivery-code requirements), not just display, so a
   mis-flagged product is a compliance problem, not a cosmetic one.
3. Keep `stock_qty` reasonably current — `SPEC_MULTISTORE.md`'s atomic
   stock-decrement-on-order design assumes the store isn't wildly
   overselling; a store that ignores stock tracking creates `out_of_stock`
   failures and customer complaints that are the store's responsibility,
   not a platform bug.
4. Honor the return/refund policy in `returns-refunds-policy-en.md` (once
   approved) at least as a floor — the merchant agreement (§4) should make
   this contractual, not just a request.
5. For `POST /merchant/products/bulk` (up to 500 products at once, per
   `SPEC_MULTISTORE.md`): the store is responsible for the accuracy of a
   bulk import the same way as a manual one — bulk size doesn't reduce the
   compliance bar per product.

## 4. What Elak (the admin side) should verify before clicking "create"

1. Documents in §1–2 collected and look facially valid (an admin is not
   expected to be a document-fraud expert, but should check for obvious
   mismatches — expired dates, wrong business name, wrong address).
2. The category chosen matches what the documents actually license.
3. If the store is a mall child (`mall_id` set), the mall relationship and
   signing arrangement from §2's mall bullet is recorded.
4. The merchant agreement (`merchant-agreement-draft-en.md`, once
   finalized by a lawyer) is signed before the account is created, not
   after — the agreement should be the gate, not paperwork filed
   retroactively.

## 5. What this document does not decide

- Commission/fees (left to `merchant-agreement-draft-en.md` §3's
  placeholder, a business decision).
- Whether onboarding ever becomes self-service — `SPEC_MULTISTORE.md`
  deliberately keeps it admin-only for now ("merchants never
  self-register"); revisit this document if that changes, since a
  self-service flow would need to enforce all of the above automatically
  instead of relying on an admin's manual judgment.
