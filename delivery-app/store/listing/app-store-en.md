# Apple App Store listing — English (locale: `en-US`)

Draft only. Character limits are Apple's as of this writing; recheck in App
Store Connect before pasting, since Apple changes these occasionally.

## App name (30 characters max)
```
Elak: Food Delivery
```
(20 characters. "Elak" is a working name only — trademark and App Store
name-availability are **not verified**; the app owner must check both before
submission and may need a different name.)

## Subtitle (30 characters max)
```
Food delivery in Palestine
```
(27 characters)

## Promotional text (170 characters max, editable without a new build/review)
```
Order food for cash-on-delivery from local restaurants across the West Bank and Gaza. Arabic and English. Sign up to deliver, too.
```
(131 characters)

## Description (4000 characters max)
```
Elak (إلك) is a food delivery app built for Palestine.

Browse restaurants in your city and order dishes like falafel, shawarma,
maqluba, knafeh, mansaf, pizza, and burgers — menus and pricing are set by
each restaurant in Israeli new shekels (₪).

HOW IT WORKS
- Create an account with your name, email, and phone number.
- Browse restaurants near you and add items to your cart.
- Place your order and pay cash on delivery — Elak does not charge your
  card.
- Follow your order's status in the app as it moves from placed, to
  accepted, to preparing, to on the way, to delivered.
- Delete your account at any time from the app if you no longer want to use
  it.

FOR COURIERS
Elak is also how independent couriers pick up delivery work. Sign up as a
courier, go online when you want to work, and claim available orders in
your area. Your location is only shared with Elak while you have the app
open and are online for deliveries — never in the background.

LANGUAGES
The app is available in Arabic (right-to-left) and English. Switch the
language at any time from within the app.

SUPPORT
Report a problem or contact support directly from the app.

Elak currently supports cash on delivery only. Card payments are not yet
available.

This is an early release. Some cities and restaurants shown in the app are
still being onboarded.
```
(1,382 characters — well under the 4000 limit; room to add real support/
privacy URLs once the owner has them.)

## Keywords (100 characters max, comma-separated, no spaces after commas to
save room — Apple strips plurals/stems automatically, don't repeat singular/
plural of the same word)
```
food,delivery,restaurant,order,palestine,west bank,gaza,arabic,takeout,courier
```
(79 characters)

## What's new (release notes — first submission)
```
First release of Elak: order food for cash on delivery in Palestine, in Arabic or English.
```

## Fields that need the app owner, not this draft
- Support URL (required by Apple)
- Marketing URL (optional)
- Privacy Policy URL (required by Apple — must be a live URL; see
  `../legal/privacy-policy-en.md` for the text to host)
- Primary category: Food & Drink. Secondary category (optional): maybe none,
  or Business if the courier side is emphasized.
- Age rating: see `../content-rating.md`.
- Pricing: free app (no in-app purchases at launch — confirm before
  submission, since this draft assumes none exist).

---

## v2 (planned) — once the multi-category marketplace ships (JWA-45)

**Do not paste this section into App Store Connect yet.** As of
2026-12-23, `SPEC_MULTISTORE.md`'s categories (grocery, pharmacy, mall,
electronics, mobile_shop, bakery, butcher, greengrocer, flowers_gifts,
other) do **not** exist in the shipped server/mobile code — only
restaurants. Submitting this copy before that work actually ships would
describe features the app doesn't have. Keep using the section above
(unchanged, still accurate for the live app) until a sibling JWA-45
implementation task confirms the categories are built, type-checked, and
tested — then replace the live copy with (an updated version of) this
draft, re-verified against whatever actually shipped.

```
Elak: Shop & Order
```
(18 characters. Same trademark/availability caveat as above.)

### Subtitle (30 characters max)
```
Groceries, pharmacy & more
```

### Description additions (insert after the "HOW IT WORKS" list, before
"FOR COURIERS")
```
MORE THAN FOOD
Elak now connects you with groceries, pharmacies, electronics and mobile
phone shops, bakeries, and malls across your city — not just restaurants.
Browse by category, then by store.

- Pharmacy items that need a doctor's prescription are shown for your
  information but cannot be ordered through the app — visit or call the
  pharmacy for those. Everyday items (vitamins, baby care, and similar) can
  be ordered normally.
- Some age-restricted items require you to confirm your age in the app
  before ordering.
- Large electronics orders may need to be arranged directly with the store
  rather than through the app, since Elak currently only supports cash on
  delivery and very large cash orders are not accepted online for safety
  reasons.
```

### Notes for whoever updates this listing for real
- Do **not** mention alcohol or tobacco anywhere in this listing unless
  `store/compliance/licensing-checklist-en.md` §6's go/no-go decision has
  actually been made **and** `store/compliance/app-store-policy-notes-medical-tobacco-alcohol-en.md`
  has been checked against Apple's current guidelines — neither has
  happened as of this draft.
- Re-check keywords, category, and age rating against
  `../content-rating.md`'s v2 section once it exists — a multi-category
  marketplace with a pharmacy section is a materially different age-rating
  answer than a pure restaurant app (see that file).
- Primary category may need to change from "Food & Drink" to "Shopping"
  once the catalogue is mostly non-restaurant — a business decision for
  the owner, not something this draft can decide.
