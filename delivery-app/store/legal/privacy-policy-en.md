> **DRAFT — NOT LEGAL ADVICE.** This is a plain-language draft written by an
> engineering team to describe what the Elak app actually does, including
> the v2 multi-category expansion (grocery, pharmacy, mall, electronics,
> mobile shop, bakery, butcher, greengrocer, flowers/gifts, in addition to
> restaurants) that is now built and shipped. It has **not** been reviewed
> by a licensed lawyer and must not be published or relied on as a final
> privacy policy until a lawyer qualified in the relevant jurisdiction(s)
> has reviewed it — including the question of which jurisdiction's data
> protection law applies to a Palestine-based service (this draft does not
> assume GDPR, CCPA, or any specific Palestinian statute applies; that
> determination needs legal research), and including any rules specific to
> health/pharmacy-adjacent data referenced in Section 2 below. Placeholders
> like `[COMPANY NAME]`, `[CONTACT EMAIL]`, and `[DATE]` must be filled in
> before publishing. This document does not claim to verify any Palestinian
> law or app-store policy requirement — it only describes, truthfully, what
> the app as actually built collects.

# Elak (إلك) Privacy Policy — DRAFT

Last updated: [DATE]

This policy explains what personal data the Elak mobile app and its
backend service collect, why, and what choices you have. Elak is a
multi-category delivery marketplace that operates only in Palestine (West
Bank and Gaza cities we support — see the app for the current list), with
stores in categories including: restaurants, grocery/supermarket,
pharmacy, malls (which contain independent child stores), electronics,
mobile phone shops, bakeries, butchers, greengrocers, flowers/gifts, and
other categories.

## 1. Who collects this data

[COMPANY NAME], the operator of Elak, collects the data described below
when you use the Elak app as a customer, as a courier, or as a merchant
(the owner of a store on the platform). Stores listed in the app (across
all categories above) are independent businesses, not [COMPANY NAME] — see
the Terms of Service for how order data is shared with them. Merchant and
admin accounts are created directly by [COMPANY NAME]; merchants do not
self-register through public sign-up.

## 2. Data we collect

### Account data
- **Name** — required when you create an account, so stores and couriers
  know who an order belongs to.
- **Email address** — required to create an account and sign in.
- **Password** — required to sign in. We never store your password as
  plain text; it is stored using a one-way cryptographic hash (bcrypt), so
  not even we can read it back.
- **Phone number** — required for both customers and couriers, so couriers
  can reach you about a delivery, you can reach your courier, and the
  store fulfilling your order can reach you about it (see "Merchant/store
  data" below).

### Merchant/store data
- When [COMPANY NAME] creates a merchant account, we store the store's
  name, category (restaurant, grocery, pharmacy, mall, electronics, mobile
  shop, or other), store phone number, address, and opening hours — this
  is business data about the store, not personal data about an individual,
  unless the merchant is a natural person operating under their own name.
- Licensing/business-registration documents and other verification
  materials a merchant provides when joining the platform are currently
  collected **outside the app** (through a manual onboarding process with
  [COMPANY NAME]), not through an in-app form — if that changes to be
  collected through the app itself, this section will be updated.
- A merchant account can see **only** orders placed with its own store; it
  cannot see another store's data or orders (see Section 4 below for
  exactly what customer data a merchant sees).

### Location data
- **Precise location, only while the app is open and in use** — used to
  show stores near you, to let you set your delivery address, and (for
  couriers) to match you with nearby orders and show your live position to
  the customer whose order you are delivering.
- We do **not** collect your location in the background, and we do not
  collect location at all unless you grant the app permission when asked.
- If you deny location permission, the app still works, using an address
  you type in manually.
- **Road/checkpoint reports (couriers, merchants, and admins only)**: a
  courier, merchant, or admin can report a nearby closure, checkpoint
  delay, or power outage (using their current or last-known location) so
  that other customers' delivery-time estimates reflect it instead of a
  straight-line guess. This stores the reported coordinates, the type of
  issue, how long it is expected to last, and **which account made the
  report**. These reports expire automatically (at most a few hours) and
  an admin can delete one early.
  - **This is different from every other location use in this policy**:
    an active report is readable by anyone who asks the server for it —
    that lookup does not require being signed in — so, unlike your order
    location (seen only by that order's store and courier) or your live
    courier location (seen only by the customer you're delivering to),
    a road/checkpoint report's coordinates and the reporting account's
    identifier are not limited to people involved in a specific delivery.
    We are flagging this here because it is true of the app as built
    today, not because we consider it finished; narrowing who can see a
    report's reporting-account identifier is an open item we track
    internally.

### Order data
- Items you order, the store, your delivery address (the text you enter
  plus its map coordinates), any notes you add for the store, payment
  method, and the order's status history (placed, accepted, preparing, on
  the way, delivered, delivery failed, or cancelled).
- Elak currently supports **cash on delivery only**. We do not collect or
  store card numbers, and no card-payment provider currently has access to
  your data through this app.
- For the electronics and mobile-shop categories specifically, the system
  enforces a maximum cash-on-delivery order total (currently 1500 ILS);
  orders above that limit are rejected before they are placed, and no
  additional payment data is stored because of this limit — only a
  rejection message suggesting you visit or contact the store directly.
- **Age confirmation**: items flagged as age-restricted require you to
  check a confirmation box when placing the order (attesting you meet the
  required age). This is an **order-level attestation only** — we do not
  store your date of birth or an age value on your account, only that this
  attestation was made for that specific order.
- **Pharmacy items that require a prescription**: these items are shown in
  the store's catalog for information only (name and price), but **cannot
  be ordered through the app at all** — the system rejects any order
  containing one before it can be placed. Because of this, we do not
  collect any prescription image, medical detail, or health history
  through the app; prescription items are handled entirely outside the
  app (an in-person visit or direct call to the pharmacy).
- **Delivery code**: when an order is placed, the server generates a short
  numeric code (4 digits) and shows it **only to you**, the customer, on
  the order-tracking screen. For certain categories (pharmacy, electronics,
  mobile shops), the courier must enter this code, given to them directly
  by you, at the moment of delivery to confirm the order reaches the right
  person; after 5 wrong attempts the order is automatically locked pending
  admin review, and the courier or store never see the code itself at any
  point — only you do.
- **Allow substitution**: for categories such as grocery, greengrocer, and
  butcher, you can opt in to let the store substitute an out-of-stock item
  with a similar one when preparing your order; this is your choice at
  checkout, and we store only whether you opted in and any substitution
  note you write.
- **Merchant-funded stamp card**: if a store turns this on, we count your
  delivered orders at that specific store (not a lifetime total — the
  count resets each time a reward is used) so that, once you reach the
  number of orders that store chose as its goal, your next order there
  automatically gets a discount or free-item credit **funded by that
  store, not by us**. The discount actually applied to an order is
  recorded on that order. A store that has not turned this on does not
  track a count for you at all.

### Courier data
- If you sign up as a courier: your live location while you are online and
  available for deliveries (foreground only, never in the background), and
  which orders you claim, pick up, and deliver.

### Reports / support
- If you contact support or report a problem through the app (for example,
  about a return, a substitution, or an order dispute), we collect
  whatever you tell us (e.g. your account, the order in question, and your
  description of the issue) so we can respond.

### What we do **not** collect
- We do not currently use advertising or analytics software development
  kits (SDKs) in the app, and we do not sell your data to advertisers or
  data brokers.
- We do not ask for contacts, photos, microphone, camera, or background
  location access.
- We do not collect prescription images or health information for
  prescription-only pharmacy items, as explained above, because those
  items cannot be ordered through the app at all.
- We do not store your actual date of birth because of age confirmation —
  only an order-level attestation, as described above.

## 3. How we use your data

- To operate the marketplace: show you stores, place and route your
  order, match couriers to orders, and let customers, couriers, and stores
  coordinate a delivery.
- To provide customer support and investigate reports of abuse, fraud, or
  return/substitution disputes.
- To enforce category-specific rules (cash-on-delivery limits, age
  confirmation, blocking prescription-item orders) before accepting an
  order.
- To keep the service secure (for example, detecting and preventing
  fraudulent accounts or orders).
- To meet legal, tax, or accounting obligations, where applicable.

We do not use your data for advertising, and we do not build advertising
profiles about you.

## 4. Who we share your data with

- **Stores** (of any category) see only their own orders sent to them —
  never another store's data or orders: the items, your delivery address,
  and any notes — enough to prepare and hand off your order.
- Once your order is placed with a store, that store's account also sees
  **your name and phone number** (not just your delivery address), so it
  can reach you if it needs to clarify your order before fulfilling it —
  this is limited to orders you place with that specific store; a store
  never sees data about a customer who has not ordered from it.
- **Couriers** see your delivery address and, once they are delivering your
  order, your name and phone number so they can reach you; you see their
  name, phone number, and live location for that delivery.
- We do not sell personal data to third parties, and we do not share it
  with advertisers.
- We may disclose data if required by law or to protect the safety of our
  users, in each case limited to what is necessary.
- **Active road/checkpoint reports** (Section 2) are visible to anyone
  using the app or querying that part of our service directly, including
  the reporting account's identifier — see the note under "Location
  data" above. This is the one case in this policy where location data
  is not limited to the people involved in a specific delivery.

## 5. How long we keep your data

- We keep your account data for as long as your account is active.
- If you delete your account (see Section 6), we remove your personal
  profile data. Records of your past orders are kept, but with your
  personal identifying details removed (anonymized) — for example, so
  stores' and couriers' accounting records and business history remain
  consistent. We do this instead of deleting past order rows outright, to
  avoid corrupting other people's order history that references the same
  order.
- Exact retention periods for anonymized records are not yet finalized;
  this draft will be updated once that is decided (with legal input).

## 6. Deleting your account

You can delete your account at any time from inside the app (Account →
Delete account). This permanently removes your name, email, phone number,
and saved addresses from our active systems. As explained in Section 5,
past orders tied to your account are kept but anonymized rather than
deleted outright.

If you would rather not use the in-app option, you can also request
deletion by emailing [CONTACT EMAIL].

## 7. Your choices and rights

- You can review and correct your account's name, email, and phone number
  from inside the app.
- You can deny location permission; the app will still work with a
  manually entered address.
- You can choose whether to allow substitution on each order in categories
  that support it.
- You can delete your account at any time (Section 6).
- Depending on where you live, you may have additional legal rights over
  your data. [This section needs lawyer input: which law(s) govern a
  Palestine-based service, and what specific rights apply, has not been
  determined.]

## 8. Security

- Passwords are hashed (bcrypt), never stored in plain text.
- Sign-in uses a time-limited access token (JWT), stored on your device
  using the operating system's secure storage (encrypted, hardware-backed
  on supported devices) rather than plain application storage.
- The delivery code (Section 2) is shown only to you, the customer, and
  automatically locks after 5 wrong attempts pending admin review, as an
  additional security measure against an order being handed to the wrong
  person.
- No system is perfectly secure; we cannot guarantee absolute security of
  data transmitted over the internet.

## 9. Children

Elak is not directed at children. We do not knowingly collect data from
children under 13 (or the age of digital consent in your location, if
higher). If you believe a child has created an account, contact us at
[CONTACT EMAIL] so we can remove it. [This is separate from age
confirmation for age-restricted items in Section 2 above, which is a
per-order purchase attestation, not proof of the general app user's age —
the exact minimum age for age-restricted items needs its own legal
confirmation.]

## 10. Changes to this policy

We may update this policy as the app changes. We will update the "Last
updated" date above and, for material changes, try to notify you in the
app.

## 11. Contact

Questions about this policy, or requests about your data: [CONTACT EMAIL].

---
*This document is a draft produced by the engineering team to describe
actual app behavior truthfully, including the v2 multi-category expansion
as actually built. It is not a substitute for legal advice, does not claim
to verify any Palestinian law or app-store policy requirement, and must be
reviewed by a licensed lawyer before publication.*
