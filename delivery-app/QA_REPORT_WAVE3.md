# QA_REPORT_WAVE3.md — Elak (إلك) Wave 3 abuse review

Author: Dany (agent 490b7bd3), issue JWA-75. Date: 2026-12-25.
Scope per `WAVE3_BRIEF.md`: "review all wave-3 diffs for abuse (fake
reports, spam, ETA manipulation, stamp fraud), add abuse tests, write
QA_REPORT_WAVE3.md honestly." Covers Rewan's server work (JWA-72:
road reports + merchant-funded stamp card), Pup's courier/merchant UI
(JWA-74), Rose's customer UI (eta_reason/stamp display — landed in
`mobile/src/app/(customer)/{index,store/[id],cart,account}.tsx`, no
`TEAM_LOG.md` entry yet as of this review but file mtimes confirm it
shipped), and Scope's docs pass (JWA-76). No git repo exists here
(`git status` fails with "not a git repository"), so, same as every
prior wave report in this file, this reviews current file contents
against the brief, not a diff against a prior commit.

## Verdict: Found and fixed one real app-wide bug (rate limiting was
silently inert everywhere) and hardened one theoretical race in the
stamp-reward path. No fake-report or stamp-farming exploit found that
bypasses server-side validation. Two design-level gaps left
**unmitigated and flagged below** (road-report geographic fabrication,
self-delivery stamp collusion) — these are judgment calls for
product/Rewan, not bugs I could safely one-line fix.

## 1. Automated gates actually run

| Check | Before this review | After this review |
|---|---|---|
| `cd server && npm test` | 54/54 pass | **57/57 pass** (3 new abuse tests added) |
| `cd mobile && npx tsc --noEmit` | clean | clean (unchanged — no mobile edits) |
| `node --check` on every server file I touched | — | clean |

I did not revert any of this — both fixes below are small, verified
against the full suite, and I'm logging them here and in `TEAM_LOG.md`
precisely because they go beyond "review only," which the brief didn't
explicitly authorize. I judged a real, verified bug was worth fixing on
the spot rather than just describing it and leaving it broken.

## 2. FOUND AND FIXED: rate limiting was a no-op on every endpoint, app-wide

This is the most important finding and it is **not** Wave-3-specific —
it affects every `config: { rateLimit: {...} }` route that has ever
existed in this codebase (`/auth/register`, `/auth/login`, `/reports`,
`/road-reports`, `/orders`, `/courier/state`, `/courier/available`,
`/courier/orders/:id/claim`, `/courier/location`), but I'm reporting it
here because it directly defeats the one throttle Wave 3 #1 relies on
to cap road-report spam, and I found it while specifically testing that
throttle for this review.

**Repro** (`server/src/app.js:37` before the fix, `await`-less):
```js
app.register(rateLimit, { global: false });
// ...then many app.post()/app.get() calls follow, synchronously...
```
I wrote a minimal, isolated Fastify app with the exact same two lines
and confirmed 11 requests against a `max: 2` route all returned `200`,
never `429`. Root cause: `fastify.register()` only *queues* a plugin;
it does not run it. `@fastify/rate-limit` attaches its throttle via an
`onRoute` hook, which only applies to routes declared *after* the hook
exists. Since every route in `app.js` is declared synchronously, in the
same tick, right after the un-awaited `register()` call, none of them
ever got the hook — confirmed by checking response headers
(`x-ratelimit-limit`/`x-ratelimit-remaining` were `undefined` on every
request). The project's own README shows the fix: `await
fastify.register(...)` before declaring routes. I verified that one
`await` alone makes the same minimal repro correctly return `429` on
request 3 of a `max: 2` route.

**Fix applied** (`server/src/app.js`, `src/index.js`,
`test/api.test.js`, `test/palestine.test.js`): made `buildApp` async,
added the missing `await`, and updated the three call sites
(`index.js`'s one real call, and the two test files' `setup()` helpers
— ~52 call sites across both test files, all inside `async` test
callbacks already, so this was a mechanical `setup()` → `await
setup()` change, not a logic change). Added
`test('abuse/JWA-75: POST /road-reports rate limit (10/min) is the
only throttle on report volume, confirmed enforced', ...)` in
`test/api.test.js`, which fires 11 requests and asserts exactly 10
succeed and the 11th gets `429` — this test **fails without the fix**
(I confirmed it: before the `await`, it got 11×`201`) and **passes
with it**.

**What this means for Wave 3 abuse specifically**: before this fix, a
single courier/merchant/admin account could have posted unlimited fake
road-report spam (no documented cap existed beyond the 10/min rate
limit, and that limit wasn't actually running), and `/auth/login` had
zero brute-force protection despite looking rate-limited in the code.

## 3. FOUND AND HARDENED (with an honest caveat): stamp-reward check-then-act race

While reviewing the stamp-card redemption path (`app.js`, `POST
/orders`) for "stamp fraud," I noticed the eligibility check — read the
customer's current stamp count, decide if the goal is reached, compute
`loyaltyDiscountCents` — ran *before* `await charge(...)`, and the
actual reset of the stamp count only happened later, inside the DB
transaction. Between those two points the handler yields the event
loop once (the `await`). In principle, two concurrent `POST /orders`
calls from the same customer could both read the stamp count before
either's reset commits, and both get the discount — redeeming one
earned reward cycle twice.

I confirmed the underlying mechanism is real with an isolated, minimal
Fastify route reproducing the exact same `read -> await -> write`
shape: two concurrent `app.inject()` calls via `Promise.all` *did*
interleave and both saw the stale read.

**Honest limitation**: I could **not** reproduce this end-to-end
through the real `/orders` handler under the same
`Promise.all`+`app.inject()` approach. I added debug logging and
confirmed the two injected requests run fully serialized through this
specific route's actual preHandler/hook chain — the second request's
eligibility read only ever happens after the first request's `COMMIT`.
So the abuse test I added
(`'abuse/JWA-75: firing two orders at once right after reaching the
stamp goal cannot double-redeem the same reward cycle'`) passes
identically whether the fix is present or not — it pins the
correctness invariant (at most one reward redeemed per cycle,
confirmed by both the sequential-redemption test that already existed
and this new concurrent one), but it is **not**, by itself, proof that
the fix changed real behavior through this endpoint. I'm not claiming
more than I verified.

I applied the fix anyway (re-verify eligibility atomically, with no
intervening `await`, immediately before the DB write, inside the
transaction — `app.js` around the stock-decrement loop) because: it's
a few lines, it cannot regress the non-concurrent path (full 57/57
suite still green), and it removes a real theoretical opening that
would matter the moment anything in this flow gains a genuine `await`
with real I/O (e.g., a real card-payment gateway, which
`CARD_PAYMENTS_ENABLED` currently keeps disabled by default — this is
exactly the kind of latent bug that becomes exploitable later if
nobody re-checks it when that flag flips).

## 4. Tested and confirmed protected: customers cannot forge stamp progress

`canTransition()` (`domain.js`) only allows `picked_up -> delivered`
for `courier`/`admin` roles. Added
`test('abuse/JWA-75: a customer cannot self-mark their own order
delivered to farm stamp progress', ...)`: a customer attempting `POST
/orders/:id/status` with `{status: 'delivered'}` (or `picked_up`) on
their own order gets `409 invalid_transition`, and `GET /me/stamps`
confirms no progress was recorded. No finding here — existing
role-transition enforcement already covers this Wave-3-specific
fraud path.

## 5. Unmitigated design gaps (flagged, not fixed — these need a product
call, not a QA patch)

- **Road-report location is never tied to the reporter's actual
  position.** `POST /road-reports` validates `lat`/`lng` are *inside
  Palestine* (`isInPalestine`) and nothing else — any courier,
  merchant, or admin account can report a "closure" anywhere in the
  country, including right outside a competitor's store, with no
  check against the reporter's own GPS (`courier_state.lat/lng`) or any
  proximity requirement. Combined with `eta_reason` being shown
  directly to customers (`store.eta_reason`, surfaced in the mobile UI
  reviewed in §6), a malicious merchant could fabricate a
  `checkpoint_delay` report centered on a competitor's delivery area to
  make that store look slower, or a courier could do the same to
  discourage orders into an area they don't want to deliver to. This is
  honest in the sense that the *mechanism* (haversine-to-midpoint,
  worst-case-wins) does exactly what the brief asked and never
  fabricates false precision — but the *input* to that mechanism is
  unverified. Mitigating this (e.g., requiring the report's lat/lng be
  within some radius of the reporter's last known `courier_state`
  location, or at minimum timestamping+displaying "reported by" to
  admins so patterns are auditable) is a product/Rewan decision, not
  something I'm comfortable one-lining in a QA pass.
- **No cap on simultaneously-active reports per reporter.** The only
  throttle is the (now actually-enforced, see §2) 10/minute creation
  rate. Since each report can stay active for up to
  `MAX_ROAD_REPORT_TTL_MINUTES` (240 minutes), a single account posting
  at the rate limit could still accumulate dozens of simultaneously
  active reports blanketing a wide area. `DELETE /road-reports/:id` is
  admin-only (tested, confirmed), so cleanup is manual/reactive only —
  there's no automatic flagging of a reporter with an unusually high
  number of concurrently active reports.
- **`GET /road-reports` is public and returns `reporter_id`** (plain
  `SELECT *`). Not a serious leak (a bare numeric id, no name/contact),
  but it's more than a customer-facing endpoint needs, and an
  unauthenticated client could correlate ids against report patterns.
  Cheap future fix: project the response to the fields customers
  actually use (`city_id, lat, lng, radius_m, kind, extra_minutes,
  expires_at`), dropping `reporter_id`/`id`/`created_at`. I did not
  make this change myself since it is `API.md`-contract-affecting and
  outside this review's "add tests, don't redesign the endpoint" scope.
- **Stamp fraud via self-delivery collusion.** `stamps.count` increments
  on *any* authorized transition to `delivered` (§4 confirms only
  courier/admin can do this), but for store categories that don't set
  `requires_delivery_code` (most non-pharmacy categories), there is no
  verification tying the courier physically to the delivery — a
  courier can call `POST /orders/:id/status {status: 'delivered'}`
  immediately after `picked_up` with zero proximity/time check. This
  gap pre-dates Wave 3 (it already existed for payment-status/cash-
  ledger purposes), but Wave 3's stamp card is the first feature where
  it has direct monetary value: a customer and a colluding courier
  account (even a second account the same person controls) could cycle
  through minimum-value orders, instantly "deliver" them, and farm a
  merchant-funded discount. The damage is bounded per cycle by the
  store's own `stamp_reward_cents` (merchant sets their own exposure,
  same spirit as `min_order_cents`), but it's repeatable indefinitely
  and I found no additional safeguard specific to the stamp feature
  itself. Not fixing this myself — it would require either a
  GPS-proximity-at-delivery check (a meaningfully larger feature, not a
  QA-scope patch) or a judgment call from the team about acceptable
  risk given the capped exposure.

## 6. Mobile (Rose's customer UI, Pup's courier/merchant UI) — reviewed, no new abuse surface found

- **Customer display** (`mobile/src/app/(customer)/{index,store/[id],
  cart,account}.tsx`): `eta_reason` and stamp progress/count are purely
  rendered from server responses (`GET /stores`, `POST /orders`, `GET
  /me/stamps`) — no client-computed amount, discount, or ETA is ever
  sent back to the server to influence anything. Same pattern as every
  prior wave: server is the only source of truth for money and timing.
- **Courier one-tap report** (`mobile/src/app/(courier)/index.tsx`,
  reviewed via `TEAM_LOG.md`'s JWA-74 entry and the file itself): fixed
  per-kind defaults (`extra_minutes`/`radius_m`/`ttl_minutes`) are sent
  as-is to the server, which independently re-validates every field
  against the same bounds (`domain.js` `MAX_ROAD_REPORT_*` constants) —
  a modified/rooted client sending arbitrary values is still fully
  constrained server-side; I did not find a path where the client is
  trusted for anything the server doesn't re-check.
- **Merchant stamp settings** (`mobile/src/app/(merchant)/account.tsx`):
  sets `stamp_goal`/`stamp_reward_cents` via `PATCH /stores/:id`, which
  is `ownsStore`-gated and bounds-checked server-side
  (`STAMP_GOAL_MIN..MAX`, tested in §existing `api.test.js` test
  "PATCH /stores/:id validates and sets stamp_goal..."). A merchant can
  only ever spend their *own* money on their *own* store's reward —
  no cross-store or platform-funded exposure.

## 7. What I did not check

No device/simulator run (static review only, same limitation every
prior QA pass in this file has logged). Did not attempt to find a way
to defeat `isInPalestine`'s bounding-box check itself (e.g., crafted
coordinates just inside the box but geographically implausible) — out
of scope for this wave's stated abuse categories. Did not load-test
the now-actually-enforced rate limits under real concurrent traffic
beyond the 11-request unit test. The two unmitigated gaps in §5 are
reported, not exploited further (no working end-to-end fraud script
written against a running server) — this was a code-level review, not
a live penetration test, consistent with every QA pass in `TEAM_LOG.md`
to date.

Marking JWA-75 **done**.
