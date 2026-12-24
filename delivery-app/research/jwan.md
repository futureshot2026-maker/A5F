# Global competitor study & differentiation proposals for Elak (إلك) — Jwan

## 1. Scope + honesty note

I have **no internet access** in this environment — I tested it directly
(`curl` to `example.com` failed with "could not resolve host", exit code 6)
rather than assuming it from the brief. Every claim below about a
competitor app therefore comes from my own background knowledge (training
data), is **unverified**, and may be outdated, wrong, or no longer true —
some of these apps change pricing/features/markets constantly and I cannot
confirm their current state, their current presence (or absence) in
Palestine specifically, or any number I mention. Every claim is tagged
`[knowledge]`. I invented no statistics, market sizes, user counts, or
prices; where I'm not sure, I say "not sure" inline instead of guessing.

What I *could* check and did check before writing: Elak's actual shipped
feature set, by reading `README.md`, `API.md`, `SPEC_MULTISTORE.md`,
`SPEC_PALESTINE.md`, and grepping `server/src` + `mobile/src` for
`rating|review|promo|loyalty|push_token|expo-notifications|
react-native-maps|socket.io|websocket` (no hits) — confirming the brief's
"NOT built" list is accurate as of this writing. All proposals below are
written against that real baseline, not against a guessed one.

I did not touch any code, and wrote only this file under `research/`.

## 2. Analysis — competitors, by what I know of them `[knowledge]`

**Talabat** (Delivery Hero, dominant in Gulf/Jordan/Egypt) — does well:
huge merchant catalogue breadth, a loyalty/subscription layer
("Talabat Pro"-type perk bundling), a built-in wallet. Hurts users/
merchants: sponsored-placement ads crowd out small independent merchants
in search/browse, so a family-run shop gets buried under paid placement
from chains — the opposite of what a small-merchant-first market like
Palestine needs. Assumes stable connectivity and a banked/card population.
Lesson for Elak: don't let paid ranking exist at all in a market where the
whole value proposition is *not* being Talabat-for-a-smaller-country —
fairness of discovery is a feature, not a cost center to monetize away.

**Glovo** (Spain-origin, broad MENA presence historically) — does well:
treats the courier network as general-purpose ("get anything delivered"),
strong dispatch/batching logic, multi-vertical from one app. Hurts: widely
reported gig-worker pay/condition disputes, and commission structures that
squeeze thin-margin small merchants. Not sure whether Glovo currently
operates in Palestine specifically. Lesson: the "anything" courier concept
is appealing but the labor-condition and merchant-commission complaints
are exactly the trust problem Elak should avoid inheriting.

**Careem** (MENA super-app: rides + food + Careem Pay wallet) — does well:
deep regional trust and brand recognition, an integrated wallet that
reduces cash handling for the *company*. Hurts: super-app bloat (users
download a ride-hailing app just to order lunch), and the wallet model
assumes banking rails that aren't uniformly available to Palestinian
merchants/customers. Lesson: don't chase super-app breadth before the
core multi-category marketplace is proven; a wallet is only useful if the
underlying banking/payment rail actually exists for the user.

**Rappi** (Latin America, multi-vertical: food/grocery/pharmacy + cash
services like agent-assisted cash top-ups) — does well, as far as I know:
operates successfully in several cash-heavy, uneven-connectivity Latin
American markets, which is a closer structural analog to Palestine than
Gulf apps are. Not sure of specifics, but I recall Rappi built
cash-handling and informal-merchant onboarding (helping small shops that
don't have POS systems get listed) as first-class flows rather than
afterthoughts. Hurts: reportedly thin unit economics / heavy promotional
spend to acquire users (not sure of exact figures — flagging, not
asserting). Lesson: the "cash-heavy, small-merchant-heavy market" problem
has already been solved reasonably well elsewhere — look at *how* a
cash-first multi-vertical app handles onboarding and trust, not just at
Gulf apps that assume cards.

**Grab** (Southeast Asia super-app) — does well: built for markets with
genuinely unreliable roads/traffic/connectivity (not unlike checkpoint/
closure unpredictability in Palestine, though the cause differs), strong
driver-partner community tooling. Lesson: an app built for logistics
chaos treats ETA as a probabilistic, honestly-communicated thing rather
than a fake precise number — worth copying the *honesty* pattern, not
the surge-pricing pattern (see §5).

**Meituan** (China, hyperlocal) — does well, as far as I recall: strong
merchant-facing analytics/ops tooling (stock, demand patterns, menu
performance) that helps even small merchants run their business better,
not just take orders. Hurts: algorithmic micromanagement of couriers has
been widely criticized for pushing unsafe route/time pressure. Lesson:
merchant enablement tooling is worth studying; courier algorithmic
pressure is not — especially not in a context with checkpoints and road
closures outside anyone's control.

**Gopuff / Getir** (quick-commerce, own-inventory "dark stores") — does
well: very fast delivery via owned micro-fulfillment. Hurts/risk: capital-
intensive, inventory-risk model that is a poor fit for an asset-light,
many-small-independent-merchant platform like Elak; not sure of their
current financial health but the model is widely reported as
cash-burn-heavy. Lesson: do not copy the dark-store model — it competes
*with* merchants instead of enabling them, which conflicts with Elak's
whole premise.

**Instacart** (US grocery) — does well: a substitution/approval UX when
an item is out of stock (chat with the personal shopper about swaps).
Elak already has an `allow_substitution` flag and `substitution_notes`
at the order level, but — as far as I can tell from `SPEC_MULTISTORE.md`
— no granular per-item "here's what I'd substitute, approve?" loop, and
there's no in-app chat at all. Lesson: the *idea* (let the customer react
to a specific substitution before it happens) is worth a lightweight,
chat-free adaptation; the *mechanism* (live chat with a dedicated shopper)
is not something Elak's ops model (small merchant staff fulfilling their
own orders) can support without building chat infrastructure that isn't
there yet.

**Zomato/Swiggy** (India) — does well, as far as I recall: historically
operated successfully in markets with heavy cash-on-delivery use and
uneven connectivity, similar in that specific respect to Palestine.
Swiggy Instamart (quick commerce) is a newer vertical I'm less sure about.
Lesson: again, the "how do you run COD at real scale" problem has prior
art outside the Gulf-app frame Elak might default to copying.

## 3. Proposals (8–12), prioritized for differentiation over parity

Each: problem → how it works → uniqueness → effort → dependencies → risks
→ cheap validation.

**P1 — WhatsApp status fallback (not in-app chat, not push notifications)**
Problem: push notifications aren't built, and in a market where WhatsApp
is the dominant channel `[knowledge: stated in the brief as a Palestine
context hypothesis, treating as plausible but unverified by me]`, relying
on the customer opening the app to see order status is a weak link,
especially over 5s polling that assumes the app stays foregrounded.
How: on order placement/status change, server sends a WhatsApp Business
API template message ("your order from X is being prepared") with a
deep link back into the app, instead of (or until) building native push.
Uniqueness: 4/5 — no major competitor leads with WhatsApp as the primary
status channel in this market, as far as I know.
Effort: M (WhatsApp Business API account/approval process, template
message approval, server-side webhook).
Dependencies: a WhatsApp Business API provider account (owner must set
this up — it's an external account, same category as the Stripe-equivalent
decision already flagged in README.md).
Risks: WhatsApp Business API has message-template approval rules and per-
message cost; outbound-only template messages have strict content rules;
customer phone number must be WhatsApp-reachable (reasonable assumption
here, not verified). Also a privacy/ToS question — needs the same
lawyer review flagged elsewhere in `store/legal`.
Cheap validation: before building the API integration, manually send the
same status copy via `wa.me` deep links to 10 real pilot customers for a
few days and ask if they'd rather get this than open the app — no code
needed to test the *desirability*, only to test the *channel*.

**P2 — Honest, non-fake ETAs that account for checkpoints/closures**
Problem: Palestinian road travel time is unpredictable due to checkpoints
and closures `[knowledge, stated as Palestine-context hypothesis in the
brief, not independently verified]`. Competitor apps generally show a
confident-looking ETA number; if Elak does the same and is wrong often,
trust erodes fast in a market this small (word of mouth matters more than
in a huge city).
How: let couriers/merchants set a simple "road status" flag per area
(normal / delayed / closed) that the app surfaces as a banner
("deliveries in this area may be delayed") instead of inventing a fake
precise-looking ETA; store ETA as a range, not a single number.
Uniqueness: 4/5 — directly contradicts the industry-standard precise-ETA
pattern, which is the point.
Effort: S–M (new field on orders/areas, a courier/merchant toggle, UI
banner; no maps/routing engine required — this is deliberately *not* a
maps feature).
Dependencies: none beyond existing courier/merchant accounts.
Risks: if couriers mis-set or forget to set the flag it becomes noise;
needs a simple default (auto-clear after N hours) to avoid stale "closed"
flags permanently scaring customers away from a merchant.
Cheap validation: ask the pilot couriers directly whether checkpoint/
closure delays are actually a frequent real complaint from customers
today (I am not verifying this is even a real pain point — it's a
hypothesis from the brief, test it before building).

**P3 — Offline-tolerant order queue for customers and merchants**
Problem: power/internet cuts `[knowledge, brief hypothesis, unverified]`
mean an order attempt or a merchant's "mark ready" action can fail
mid-flight on both ends, with no existing retry/offline affordance (the
whole stack today assumes a live connection — confirmed by reading
`API.md`, there's no mention of offline queuing).
How: the mobile app queues the last attempted mutating action (place
order / update order status / toggle product availability) in local
storage and retries with exponential backoff when connectivity returns,
showing "will send when back online" instead of a hard failure.
Uniqueness: 3/5 — some competitors have *some* offline tolerance, but it
is not usually a headline feature; making it visible and explicit (not
silent) is the differentiator for a market where this is a frequent,
known condition rather than an edge case.
Effort: M (client-side queue + idempotency keys so a retried request
doesn't double-create an order — this needs a server-side idempotency key
on `POST /orders`, which does not exist today per `API.md`).
Dependencies: server change (idempotency key support) — this is a real
scope item, not UI-only.
Risks: queued stock-decrementing orders that go stale (product sold out
by the time connectivity returns) need a clear "sorry, no longer
available" resolution path, not a silent failure.
Cheap validation: log (client-side, no new infra) how often requests
currently fail outright during the pilot, before building the queue —
confirms whether this is worth M-effort before committing to it.

**P4 — Diaspora-funded orders ("order for family back home")**
Problem: cash dominates for the recipient, but much of the Palestinian
diaspora has card/foreign-payment access the local recipient doesn't
`[knowledge, brief hypothesis about "strong diaspora ties", unverified]`.
Today a diaspora relative cannot pay for groceries/medicine delivered to
family in Palestine without wiring cash through informal channels.
How: a diaspora sender creates an order (or tops up a small prepaid
balance) for a specific recipient phone number/address; the recipient
gets a WhatsApp/SMS link to confirm and receive, no card needed on the
recipient's end. Payment capture happens on the sender's side once a real
payment provider exists (this depends on the still-mocked payment layer
per `server/src/payments.js`).
Uniqueness: 5/5 — I'm not aware of a mainstream delivery competitor built
around this specific remittance-adjacent pattern; it directly targets a
need none of the Gulf/EU-origin apps are designed for.
Effort: L (new user relationship model — "send to", a balance/ledger
concept, payment provider integration which doesn't exist yet at all).
Dependencies: the real (non-mock) payment provider decision flagged
already in `README.md` ("a local payment gateway must be integrated");
this proposal cannot ship before that.
Risks: real money-transfer/remittance regulation may apply even if Elak
itself never touches foreign currency conversion — this needs lawyer
review specifically for cross-border payment-adjacent features, on top of
the existing legal-draft caveats. Fraud/chargeback risk on the sender
side.
Cheap validation: before any engineering, a simple interaction/question
to the owner or a handful of real diaspora-connected pilot families: would
they actually use this, and would they trust it with real money? This is
a demand question, not a technical one, and should be answered first.

**P5 — Verified-merchant trust badge instead of star ratings**
Problem: ratings/reviews aren't built, and star-rating systems on
competitor apps are widely known to be gameable (fake reviews, review-
bombing small competitors) — not something to copy as-is for a market of
small family merchants who can't absorb a bad-faith review campaign.
How: a lightweight, non-gameable trust signal set by the platform, not by
anonymous customer reviews: "verified" (admin confirmed the shop exists
and matches its listing), plus an objective, hard-to-game metric already
derivable from existing data — order-completion rate (orders not
cancelled/failed ÷ total), which `API.md`'s order status machine already
tracks.
Uniqueness: 3/5 — trust-without-reviews is not unheard of, but doing it
via operational metrics instead of a review system at all is a clear,
explainable departure from every competitor studied above.
Effort: S (a derived stat from existing order data + an admin-set boolean;
no new review UI/moderation system to build at all).
Dependencies: none new.
Risks: a low completion rate could unfairly penalize a merchant for
courier-side failures outside their control; needs the metric scoped
carefully (merchant-caused cancellations only) before surfacing it
publicly.
Cheap validation: compute the metric retroactively from pilot order data
and sanity-check it against what the team already knows about pilot
merchants' real reliability, before exposing it to customers.

**P6 — Mall-batched courier pickup**
Problem: Elak already models malls as a container of child stores
(`mall_id` in `SPEC_MULTISTORE.md`), but — per the current API contract —
a mall "cannot receive orders itself" and nothing indicates orders from
different child stores in the same mall get batched for one courier trip;
each order is presumably dispatched independently like a normal store.
How: when a customer's delivery area has multiple pending orders from
different stores inside the same mall, offer one courier a combined pickup
run (one trip into the mall, multiple store stops, one route out) instead
of N separate dispatches.
Uniqueness: 4/5 — competitors generally treat each store as an
independent dispatch unit even when co-located in a real-world mall;
Elak already has the mall/container data model as a head start most
competitors don't bother building.
Effort: M (dispatch logic needs to group open orders by mall before
offering a claim, and UI needs to show "2 stops in this mall" to the
courier).
Dependencies: none beyond existing mall/store model.
Risks: slightly longer per-order delivery time if a courier waits on a
second store's prep; needs a cutoff (e.g., only batch if both orders are
within X minutes of ready) to avoid making the first order wait too long.
Cheap validation: during the pilot, manually track how often two
independent orders to the same mall land close together in time — if rare,
this isn't worth building yet.

**P7 — Prescription-photo + pharmacist-approval flow**
Problem: `requires_prescription` products exist in the schema but per
`SPEC_MULTISTORE.md` they are "listed but not orderable in-app in v1" —
a real usability dead end for pharmacy customers who can see the item but
can't buy it through the app at all.
How: customer uploads a photo of a prescription against a specific
product; it goes into the merchant (pharmacist) inbox as a pending
approval; pharmacist approves/rejects via the existing merchant
orders-inbox pattern (not a new paradigm, reusing what's already built);
only on approval does the item become orderable for that customer for
that order.
Uniqueness: 4/5 — this is a genuinely hard compliance problem most
general-purpose delivery apps avoid entirely by just not carrying
prescription items; solving it (carefully) is a real differentiator for
a Palestine-specific pharmacy vertical.
Effort: M (image upload/storage — new infra not currently present per the
grep above; an approval state machine reusing existing merchant-inbox
patterns).
Dependencies: image storage/upload (new); this is explicitly a
pharmacy-compliance question, so it needs sign-off from whoever owns the
`store/compliance/` pharmacy research draft, not just an engineering
decision.
Risks: real legal/regulatory risk — dispensing medication based on an
app-reviewed photo is exactly the kind of thing flagged as needing
licensed-lawyer and pharmacist-board review, not an engineering call;
could also create liability if a pharmacist approves something they
shouldn't via a rushed in-app flow.
Cheap validation: ask a real pilot pharmacist merchant whether they would
even be willing to approve prescriptions this way under current
Palestinian pharmacy regulation — a policy question to answer *before*
writing any code, given the risk above.

**P8 — "Reserve & pay at store" instead of a hard COD-limit refusal**
Problem: `SPEC_MULTISTORE.md` already specifies that electronics/
mobile_shop orders over the COD limit get refused with a message to
"visit the store / contact it directly" — functionally correct but a
dead end inside the app (customer has to leave the flow entirely).
How: instead of a bare refusal, let the order go through as a
non-binding "reservation" (stock soft-held for e.g. 2 hours, no delivery
dispatched) that the customer can walk in and pay/pick up against, so the
app still captured the intent and the merchant knows to expect them.
Uniqueness: 3/5 — turns a current dead-end message into a small
retained-value interaction; not a widely marketed competitor feature as
far as I know, but a natural fit here specifically because the COD-limit
wall already exists in the schema.
Effort: S–M (a new lightweight order-like state that doesn't go through
the full delivery state machine; needs a stock soft-hold with expiry).
Dependencies: none beyond existing stock/order model.
Risks: soft-held stock that expires needs to reliably release back to
available inventory; must be very clearly labeled as "not a delivery" so
customers don't expect a courier.
Cheap validation: during the pilot, track how often the existing
COD-limit refusal message actually fires — if it's rare, the whole
feature is low-value regardless of how well-built it is.

**P9 — Multi-currency price display (ILS primary, JOD/USD shown)**
Problem: daily life in Palestine reportedly involves multiple currencies
in practice `[knowledge, brief hypothesis, unverified]`; today prices are
ILS-only per `SPEC_MULTISTORE.md`/`API.md`.
How: display-only secondary currency line under the ILS price (e.g.,
"₪45 (~ $12)"), using a manually admin-set exchange rate (not a live FX
API — no internet dependency, no payment-processing complexity, this is
purely cosmetic/informational).
Uniqueness: 2/5 — multi-currency *display* isn't a radical differentiator
on its own; it's a low-risk, low-effort nicety more than a headline
feature. Including it because it's cheap and plausibly useful for the
diaspora-adjacent proposal (P4), not as a standalone bet.
Effort: S (a settings field + a display computation, no payment changes
at all — Elak still only ever charges/settles in ILS).
Dependencies: none.
Risks: a stale manually-set rate could mislead if not updated; must be
labeled clearly as "approximate, for reference only."
Cheap validation: trivial to ship and observe if anyone even looks at it
(e.g., via basic screen-view tracking, if that exists) before
investing further.

**P10 — Ramadan/iftar order-ahead window**
Problem: seasonal demand spikes around iftar time are a real, predictable
pattern `[knowledge, brief hypothesis about Ramadan/Eid seasonality,
unverified by me as a hard fact but highly plausible given widely known
regional practice]`; generic "order ahead" (which competitors like
Deliveroo have in some markets) doesn't target this specific, high-value
local rush.
How: during Ramadan, merchants can offer specific iftar-time delivery
slots customers pick in advance, so merchants can batch-prep for a known
pickup wave instead of being blindsided by a demand spike at the same
few minutes every evening.
Uniqueness: 3/5 — scheduled ordering itself is not novel, but tuning it
specifically to the iftar rush (rather than generic "schedule for later")
is a seasonal, locally-specific framing competitors built for other
markets wouldn't bother with.
Effort: M (needs the scheduled-order concept, which per the brief's
"NOT built" list doesn't exist at all today — this is new, not an
extension).
Dependencies: none beyond new scheduling logic.
Risks: only valuable ~1 month/year (Ramadan) plus Eid — effort should be
weighed against that narrow window; could be deprioritized relative to
proposals that pay off year-round.
Cheap validation: ask pilot restaurant/bakery merchants whether iftar-
time order chaos is actually a problem worth solving before Ramadan next
comes around — timing-dependent, so validate well ahead of the season.

## 4. Top 3 to build first, and why

1. **P2 — Honest checkpoint/closure-aware ETAs.** Smallest effort of the
   high-uniqueness ideas (no maps/routing engine, no new external
   dependency), directly addresses a Palestine-specific trust problem that
   every studied competitor's "confident ETA" pattern gets wrong for this
   market, and is almost pure UI + a courier-set flag — low risk, fast to
   test, and immediately legible as "not a copy of Talabat/Glovo."

2. **P5 — Verified-merchant trust badge.** Also S-effort, builds entirely
   on data the system already has (order status history), and replaces a
   genuinely risky pattern (gameable star reviews on a platform of small
   family merchants who can't defend against review-bombing) with
   something safer *and* differentiated — a rare case where the cheaper
   option is also the better one.

3. **P1 — WhatsApp status fallback.** Addresses the single most-cited
   missing capability (no push notifications) using the channel the brief
   itself identifies as dominant locally, without needing to build or
   depend on a push-notification stack at all. M-effort and has an
   external dependency (WhatsApp Business API account), so it should
   start in parallel with P2/P5 rather than after them, given the
   account-setup lead time is outside engineering's control.

I would defer P4 (diaspora payments) despite its 5/5 uniqueness score,
specifically *because* it hard-depends on the still-mocked payment
provider decision (`server/src/payments.js`) that's already flagged
elsewhere as unresolved — building toward it is fine, but it cannot
actually ship before that dependency clears, so it shouldn't occupy a
"first" slot.

## 5. Things I recommend NOT copying

- **Dynamic/surge pricing** (Uber/Careem-style price spikes under high
  demand). In a cash-dominant, price-sensitive market, a delivery fee that
  changes unpredictably is a trust-breaker, not a revenue optimization —
  and is a much more visible, resented pattern in a small market where
  word of mouth travels fast.
- **Paid/sponsored search placement** (Talabat-style ads crowding organic
  results). Directly undermines the small-family-merchant-first premise
  the brief itself sets out; a merchant with no ad budget should not be
  buried under one that has one.
- **Gamified courier incentive/pressure systems** (Meituan-style algorithmic
  time pressure). Already risky for labor conditions in general, and
  actively dangerous layered on top of checkpoint/closure unpredictability
  that is genuinely outside a courier's control.
- **Dark-store / owned-inventory quick commerce** (Gopuff/Getir model).
  Capital-intensive, inventory-risk-heavy, and structurally *competes
  with* the small merchants Elak exists to serve rather than enabling
  them — the opposite direction from this app's premise.
- **Full super-app breadth before the core product is proven** (Careem-
  style rides+food+wallet bundling). Tempting but premature; Elak doesn't
  yet have a payment provider, maps, or push notifications — expanding
  scope outward before those fundamentals exist would be solving the
  wrong problem.
- **Live in-app chat with a dedicated personal shopper** (Instacart-style).
  The *substitution-approval idea* is worth a lightweight adaptation (see
  Instacart note in §2), but building real-time chat infrastructure from
  scratch, for an ops model where merchants fulfill their own orders
  rather than employing dedicated shoppers, is a mismatch of effort to
  payoff.
- **Subscription/"Pro" membership tiers requiring recurring card billing**
  (Talabat Pro-style). Card payment is off by default and not generally
  available to Palestinian merchants per the existing README — a
  recurring-billing business model has no rail to run on yet; revisit only
  after the real payment provider exists.

---

## الملخص بالعربية

لا يوجد لدي اتصال بالإنترنت في هذه البيئة (تحققت فعليًا بمحاولة فاشلة في
الوصول إلى الشبكة)، لذا كل ما ورد في هذا الملف عن تطبيقات مثل طلبات،
Glovo، Careem، Rappi، Grab، Meituan، Gopuff/Getir، Instacart، وZomato/
Swiggy هو من معرفتي العامة **غير موثّق** وقد يكون قديمًا أو غير دقيق —
لم أختلق أي أرقام أو إحصاءات.

تحققت مما هو مبني فعليًا في إلك عبر قراءة ملفات المواصفات والأكواد
(API.md، SPEC_MULTISTORE.md، وفحص الكود)، وأكدت أن قائمة الميزات غير
المبنية (خرائط، إشعارات push، تقييمات، عروض/ولاء، طلب مجدول، دردشة، لوحة
تحكم ويب للتاجر) صحيحة حتى الآن.

أهم 3 مقترحات أقدمها للبناء أولًا:
1. **وقت وصول صادق يراعي الحواجز وإغلاق الطرق** بدل رقم "دقيق" وهمي كما
   تفعل معظم التطبيقات المنافسة.
2. **شارة ثقة للتاجر مبنية على بيانات حقيقية** (معدّل إتمام الطلبات) بدل
   نظام تقييمات بالنجوم قابل للتلاعب، وهو مهم خصوصًا لحماية التجار
   العائليين الصغار من حملات تقييم سيئة النية.
3. **تنبيهات حالة الطلب عبر واتساب** كبديل عملي عن إشعارات push غير
   المبنية بعد، لأن واتساب هو قناة التواصل الأساسية محليًا (حسب فرضية
   موجزة البحث، غير مؤكدة مني).

أؤجل مقترح "الطلب الممول من المغتربين للعائلة" رغم تميّزه الكبير، لأنه
يعتمد بشكل مباشر على مزود دفع حقيقي غير موجود بعد (طبقة الدفع حاليًا
وهمية بالكامل).

ولا أنصح بنسخ: التسعير الديناميكي وقت الذروة، الإعلانات المدفوعة التي
تطمر التجار الصغار في نتائج البحث، أنظمة الضغط الخوارزمي على المندوبين،
نموذج "المتاجر المظلمة" ذات المخزون المملوك، التوسع المبكر لتطبيق شامل
قبل إثبات المنتج الأساسي، الدردشة المباشرة المعقدة مع متسوق مخصص، وأي
نظام اشتراك يعتمد على دفع متكرر بالبطاقة طالما الدفع بالبطاقة غير متاح
فعليًا للتجار الفلسطينيين حاليًا.
