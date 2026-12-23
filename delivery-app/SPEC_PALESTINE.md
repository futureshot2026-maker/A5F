# Wasal (وصل) — Palestine-only food delivery app: product spec for the team

App name: **Wasal / وصل** (working name; trademark and store-name availability NOT verified — owner must check).
Bundle/package id placeholder: `com.wasal.delivery` (owner must replace with an id they control).

## Scope
- Palestine only. Currency ILS (₪, shekel). Languages: Arabic (default, RTL) and English, with a manual language switch inside the app (persisted), not only device locale.
- Cities (configurable data, not hard-coded in logic): Ramallah/Al-Bireh, Nablus, Bethlehem, Hebron, Jenin, Tulkarm, Qalqilya, Jericho, Gaza City. Seed demo restaurants with realistic local names/cuisines (falafel, shawarma, maqluba, knafeh, mansaf, pizza, burgers) using demo coordinates in these cities.
- Payments: cash on delivery is the only real method at launch. Card is OFF by default (feature flag) until a local gateway is integrated. Do not add Stripe-specific claims; Stripe is not generally available for Palestinian merchants.
- Delivery fee rule in ILS (e.g. base 5 ₪ + 1.5 ₪/km, rounded); minimum order per restaurant in ₪.
- Phone number required for customers and couriers (couriers must be reachable). Palestinian formats: +970 5X..., +972 5X... accepted.

## Store-readiness requirements (Apple App Store + Google Play)
- In-app **account deletion** (API + button) — required by both stores.
- Privacy policy + terms (AR/EN) hosted at a URL the owner controls (drafts only; need lawyer review).
- Location permission explained; foreground only; no background location.
- No placeholder text/colours: real icon, splash, adaptive icon, consistent brand (dark ink #16160F + gold #C98A2B on cream #F7F4EE).
- Accessibility: labels on controls, contrast, touch targets >= 44pt.
- Content rating / data safety / App Privacy answers documented truthfully.
- Report abuse / contact support entry in the app.

## Hard rules for every agent
- Work ONLY inside /home/jwan/delivery-workspace. Never touch /home/jwan/a5f-* (website).
- No deploys, no store submissions, no accounts, no external requests, no secrets, no real personal data.
- Server: Node 22, `npm test` in server/ must stay green. Mobile: `npx tsc --noEmit` in mobile/ must stay clean.
- Do not claim something works unless you ran it. Log what you did and what you could NOT verify in /home/jwan/delivery-workspace/TEAM_LOG.md (append, your name + task id).
- Legal/policy texts are DRAFTS and must say they require review by a licensed lawyer.
