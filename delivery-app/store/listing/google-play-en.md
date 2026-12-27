# Google Play listing — English (locale: `en-US`)

Draft only. Character limits are Google's as of this writing; recheck in
Play Console before pasting.

## App name (30 characters max)
```
Elak: Food Delivery
```
(Working name only — not verified as available/trademark-clear; owner must
check before submission.)

## Short description (80 characters max)
```
Order food, pay cash on delivery. Palestine, Arabic & English.
```
(64 characters)

## Full description (4000 characters max)
```
Elak (إلك) is a food delivery app built for Palestine.

Browse restaurants in your city and order dishes like falafel, shawarma,
maqluba, knafeh, mansaf, pizza, and burgers — menus and pricing are set by
each restaurant in Israeli new shekels (₪).

HOW IT WORKS
• Create an account with your name, email, and phone number.
• Browse restaurants near you and add items to your cart.
• Place your order and pay cash on delivery — Elak does not charge your
  card.
• Follow your order's status in the app as it moves from placed, to
  accepted, to preparing, to on the way, to delivered.
• Delete your account at any time from the app if you no longer want to use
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
(1,400 characters — well under the 4000 limit.)

## Fields that need the app owner, not this draft
- Privacy Policy URL (required — must be a live URL; see
  `../legal/privacy-policy-en.md` for the text to host)
- Contact email / website / phone (required in Play Console's "Store
  listing contact details")
- Category: Food & Drink
- Data safety section: see `../google-data-safety.md`
- Content rating questionnaire: see `../content-rating.md`
- Target audience / "designed for families": this app is not aimed at
  children (account creation, phone number, location, and cash payments
  are not appropriate for a child-directed app) — answer accordingly in
  Play Console.

---

## v2 (planned) — once the multi-category marketplace ships (JWA-45)

**Do not paste this section into Play Console yet** — same reason as
`app-store-en.md`'s v2 section: the categories below don't exist in the
shipped code as of 2026-12-23. Keep using the section above until a
sibling JWA-45 task confirms the implementation shipped.

### Short description (80 characters max)
```
Groceries, pharmacy, electronics & more. Palestine, Arabic & English.
```

### Full description additions (insert after the "HOW IT WORKS" list,
before "FOR COURIERS")
```
MORE THAN FOOD
Elak now connects you with groceries, pharmacies, electronics and mobile
phone shops, bakeries, and malls across your city — not just restaurants.
Browse by category, then by store.
• Prescription-only pharmacy items are shown for information but can't be
  ordered in-app — visit or call the pharmacy for those.
• Some age-restricted items require confirming your age in the app.
• Very large electronics orders may need to be arranged directly with the
  store, since Elak is cash-on-delivery only.
```

### Notes for whoever updates this listing for real
- Same alcohol/tobacco caution as `app-store-en.md`'s v2 section: do not
  mention either until the §6 go/no-go decision in
  `../compliance/licensing-checklist-en.md` is made and
  `../compliance/app-store-policy-notes-medical-tobacco-alcohol-en.md` is
  checked against Google's current Restricted Content policy.
- Re-check the content rating questionnaire answers in
  `../content-rating.md` once its v2 section exists — pharmacy content in
  particular may change the IARC questionnaire answers.
- Category may need to change from "Food & Drink" — a business decision,
  not decided here.
