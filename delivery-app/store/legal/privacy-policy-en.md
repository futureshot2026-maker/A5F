> **DRAFT — NOT LEGAL ADVICE.** This is a plain-language draft written by an
> engineering team to describe what the Wasal app actually does. It has
> **not** been reviewed by a licensed lawyer and must not be published or
> relied on as a final privacy policy until a lawyer qualified in the
> relevant jurisdiction(s) has reviewed it — including the question of which
> jurisdiction's data protection law applies to a Palestine-based service
> (this draft does not assume GDPR, CCPA, or any specific Palestinian
> statute applies; that determination needs legal research). Placeholders
> like `[COMPANY NAME]`, `[CONTACT EMAIL]`, and `[DATE]` must be filled in
> before publishing.

# Wasal (وصل) Privacy Policy — DRAFT

Last updated: [DATE]

This policy explains what personal data the Wasal mobile app and its
backend service collect, why, and what choices you have. Wasal is a food
delivery app that operates only in Palestine (West Bank and Gaza cities we
support — see the app for the current list).

## 1. Who collects this data

[COMPANY NAME], the operator of Wasal, collects the data described below
when you use the Wasal app as a customer or as a courier. Restaurants
listed in the app are independent businesses, not [COMPANY NAME] — see the
Terms of Service for how order data is shared with them.

## 2. Data we collect

### Account data
- **Name** — required when you create an account, so restaurants and
  couriers know who an order belongs to.
- **Email address** — required to create an account and sign in.
- **Password** — required to sign in. We never store your password as
  plain text; it is stored using a one-way cryptographic hash (bcrypt), so
  not even we can read it back.
- **Phone number** — required for both customers and couriers, so couriers
  can reach you about a delivery and you can reach your courier.

### Location data
- **Precise location, only while the app is open and in use** — used to
  show restaurants near you, to let you set your delivery address, and (for
  couriers) to match you with nearby orders and show your live position to
  the customer whose order you are delivering.
- We do **not** collect your location in the background, and we do not
  collect location at all unless you grant the app permission when asked.
- If you deny location permission, the app still works, using an address
  you type in manually.

### Order data
- Items you order, the restaurant, your delivery address (the text you
  enter plus its map coordinates), any notes you add for the restaurant,
  payment method, and the order's status history (placed, accepted,
  preparing, on the way, delivered, or cancelled).
- Wasal currently supports **cash on delivery only**. We do not collect or
  store card numbers, and no card-payment provider currently has access to
  your data through this app.

### Courier data
- If you sign up as a courier: your live location while you are online and
  available for deliveries (foreground only, never in the background), and
  which orders you claim, pick up, and deliver.

### Reports / support
- If you contact support or report a problem through the app, we collect
  whatever you tell us (e.g. your account, the order in question, and your
  description of the issue) so we can respond.

### What we do **not** collect
- We do not currently use advertising or analytics software development
  kits (SDKs) in the app, and we do not sell your data to advertisers or
  data brokers.
- We do not ask for contacts, photos, microphone, camera, or background
  location access.

## 3. How we use your data

- To operate the marketplace: show you restaurants, place and route your
  order, match couriers to orders, and let customers and couriers
  coordinate a delivery.
- To provide customer support and investigate reports of abuse or fraud.
- To keep the service secure (for example, detecting and preventing
  fraudulent accounts or orders).
- To meet legal, tax, or accounting obligations, where applicable.

We do not use your data for advertising, and we do not build advertising
profiles about you.

## 4. Who we share your data with

- **Restaurants** see the orders placed with them: the items, your
  delivery address, and any notes — enough to prepare and hand off your
  order.
- **Couriers** see your delivery address and, once they are delivering your
  order, your name and phone number so they can reach you; you see their
  name, phone number, and live location for that delivery.
- We do not sell personal data to third parties, and we do not share it
  with advertisers.
- We may disclose data if required by law or to protect the safety of our
  users, in each case limited to what is necessary.

## 5. How long we keep your data

- We keep your account data for as long as your account is active.
- If you delete your account (see Section 6), we remove your personal
  profile data. Records of your past orders are kept, but with your
  personal identifying details removed (anonymized) — for example, so
  restaurants' and couriers' accounting records and business history
  remain consistent. We do this instead of deleting past order rows
  outright, to avoid corrupting other people's order history that
  references the same order.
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
- No system is perfectly secure; we cannot guarantee absolute security of
  data transmitted over the internet.

## 9. Children

Wasal is not directed at children. We do not knowingly collect data from
children under 13 (or the age of digital consent in your location, if
higher). If you believe a child has created an account, contact us at
[CONTACT EMAIL] so we can remove it.

## 10. Changes to this policy

We may update this policy as the app changes. We will update the "Last
updated" date above and, for material changes, try to notify you in the
app.

## 11. Contact

Questions about this policy, or requests about your data: [CONTACT EMAIL].

---
*This document is a draft produced by the engineering team to describe
actual app behavior truthfully. It is not a substitute for legal advice and
must be reviewed by a licensed lawyer before publication.*
