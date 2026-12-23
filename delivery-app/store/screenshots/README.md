# Store screenshots — titles and captions (spec only, no images)

This file lists the screenshots Apple App Store and Google Play require, with a
proposed caption for each, based **only on screens that exist today** in
`mobile/src/app`. It does **not** contain rendered screenshot images: capturing
real screenshots needs the app running on a 6.7" iPhone simulator and an
Android phone/emulator, which this task did not run. See "What this does not
cover" at the end.

Every caption below is traceable to an existing route — no feature is implied
that isn't in the current build (per `README.md`'s status table: no live map,
no push notifications, card payment is mock-only).

## Required sizes

| Store | Requirement | Source route to capture |
|---|---|---|
| Apple App Store | iPhone 6.7" display (1290×2796 px), 3–10 screenshots | run on an iPhone 15/14 Pro Max simulator |
| Google Play | Phone screenshots, min 2, 16:9 or 9:16, JPEG/24-bit PNG, 320–3840 px/side | run on any Android phone emulator |

Both stores accept the same screenshot *content*; only the export size differs.
Capture each screen listed below at both sizes.

## Screens and captions (Arabic primary / English secondary)

1. **Browse restaurants** — `mobile/src/app/(customer)/index.tsx`
   - AR: "تصفّح مطاعم مدينتك — فلافل، شاورما، مقلوبة، كنافة وأكثر"
   - EN: "Browse restaurants near you"
   - Grounded in: restaurant list with cuisine, distance, ETA, minimum order (`r.cuisine`, `r.distance_km`, `r.eta_minutes`, `min_order_cents`).

2. **Restaurant menu** — `mobile/src/app/(customer)/restaurant/[id].tsx`
   - AR: "تصفّح القائمة وأضف ما يعجبك إلى السلة"
   - EN: "View the menu and add items to your cart"

3. **Cart & checkout (cash on delivery)** — `mobile/src/app/(customer)/cart.tsx`
   - AR: "الدفع نقدا عند الاستلام — أضف العنوان وأكّد الطلب"
   - EN: "Checkout with cash on delivery"
   - Grounded in: the screen only offers `payment_method: 'cash'` and shows a
     "cash only" note; card payment is mock/off per `SPEC_PALESTINE.md` and
     is not shown in this screen at all. Do not caption this as supporting
     card payment.

4. **Order tracking** — `mobile/src/app/(customer)/order/[id].tsx`
   - AR: "تابع حالة طلبك خطوة بخطوة"
   - EN: "Track your order status step by step"
   - Grounded in: the `FLOW` status stepper (placed → accepted → preparing →
     ready → picked_up → delivered) with 5-second polling. This is a **status
     list, not a live map** — do not caption it as map tracking.

5. **Order history** — `mobile/src/app/(customer)/orders.tsx`
   - AR: "راجع طلباتك السابقة"
   - EN: "Review your past orders"

6. **Courier: go online & claim orders** — `mobile/src/app/(courier)/index.tsx`
   - AR: "للمندوبين: فعّل الحالة (متصل) واطلب التوصيلات المتاحة"
   - EN: "For couriers: go online and claim available deliveries"
   - Grounded in: online/offline `Switch`, "available orders" list with
     distance and delivery fee, claim button.

7. **Courier: pickup & deliver** — same screen, "active orders" section
   - AR: "حدّث حالة الطلب: تم الاستلام ثم تم التسليم"
   - EN: "Update order status: picked up, then delivered"

8. **Language switch (AR/EN)** — `mobile/src/app/settings/language.tsx`
   - AR: "العربية افتراضيا مع إمكانية التبديل إلى الإنجليزية"
   - EN: "Arabic by default, switch to English anytime"
   - Required because the app persists a manual language switch, not just
     device locale (SPEC_PALESTINE.md requirement).

9. **Account deletion** — `mobile/src/app/settings/delete-account.tsx`
   - AR: "حذف الحساب من داخل التطبيق"
   - EN: "Delete your account from within the app"
   - Required by both stores' account-deletion policy; include so reviewers
     can see the control exists.

10. **Support / report an issue** — `mobile/src/app/settings/support.tsx`
    - AR: "تواصل مع الدعم أو أبلغ عن مشكلة"
    - EN: "Contact support or report an issue"

## Caption rules followed here

- Every caption names only UI/behavior present in the read files above —
  no "real-time map", "push notifications", "multiple payment gateways", or
  "ratings/reviews", since none of those exist in the current build.
- Currency in any screenshot will show ₪ (ILS) once the server-side Palestine
  localization in JWA-39 lands; this doc does not claim that work is done.
- Arabic captions are written RTL; keep them first since Arabic is the
  app's default language per SPEC_PALESTINE.md.

## What this does not cover (not verified)

- No screenshot images were captured or rendered — this is a caption/shot-list
  spec only. Producing the actual PNGs requires `npx expo start` plus an iOS
  simulator (6.7") and an Android emulator/device, neither of which was run
  as part of this task.
- Whether JWA-39 (server Palestine localization) and JWA-40 (mobile Wasal
  branding/UI) have landed by the time screenshots are captured — recheck
  those screens for ₪ pricing and Wasal branding before shooting.
- Final crop/safe-area framing and any status-bar/device-frame chrome stores
  may require — decide at capture time, on the real simulator output.
