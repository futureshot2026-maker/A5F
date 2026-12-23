# Content rating — draft answers for Apple and Google

Both stores ask a content questionnaire and compute a rating from your
answers — you don't pick a rating directly. These are draft answers based
on what the app actually contains: a food-ordering/delivery marketplace
with no games, no user profiles/photos, no chat, no user-generated media,
and no restaurant reviews or ratings feature.

## Apple age rating questionnaire (App Store Connect)

Answer **"None"/"No"** to all of the following, since none of this content
exists in the app:
- Cartoon or fantasy violence, realistic violence, graphic violence
- Sexual content or nudity, profanity or crude humor
- Alcohol, tobacco, or drug use/references (the app does not sell or
  reference alcohol — if a restaurant menu is later seeded with beer/wine
  and the app supports ordering it, this answer must change, and age
  verification for alcohol would become a real product requirement, not
  just a form answer)
- Mature/suggestive themes, horror/fear themes
- Gambling or contests involving real-money prizes (there is no gambling
  feature)
- Medical/treatment information

Relevant "Yes" answers:
- **Unrestricted web access** — No (the app does not embed a general
  web browser).
- **User-generated content that is not moderated** — the app does have
  user-entered free text (delivery notes, support/report messages, per
  JWA-39's `POST /reports`), but it is not public/shared content visible
  to other users browsing the app (it is only seen by the restaurant
  fulfilling that specific order, or by support) — answer according to
  Apple's exact current wording for this question, since Apple has changed
  how it defines "unrestricted" UGC.

Expected result: **4+** (no objectionable content). Re-run the actual
questionnaire in App Store Connect before submission — this document
predicts the outcome, it does not set it.

## Google Play content rating (IARC questionnaire, via Play Console)

Answer **"No"** to all of the following:
- Violence (any kind), scary/horror content
- Sexual content or nudity
- Profanity or crude humor
- References to alcohol, tobacco, or drugs
- Gambling (simulated or real money)
- User-generated content shared publicly with other users (notes/reports
  are private to the order/support context, not a public feed, profile, or
  chat visible to other users browsing the app)

Answer **"Yes"** to:
- **Users can interact and exchange information** — in a narrow sense:
  customers and couriers see each other's name/phone/location for the
  duration of a specific delivery, which IARC's questionnaire asks about
  under "users interact." There is no open chat, public profile, or
  content feed.
- **Shares location** — yes, as described in `google-data-safety.md`.
- **Digital purchases** — no, since there are no in-app purchases and
  payment is cash on delivery only.

Expected result: likely **PEGI 3 / ESRB Everyone**-equivalent (or each
region's lowest tier) given no objectionable content. Re-run the actual
IARC questionnaire in Play Console before submission.

## Caveat

These are predictions based on reading the app's current feature set, not
submitted answers — both stores require you to answer their live
questionnaire yourself, and the exact wording of questions changes over
time. Treat this file as a worksheet, not a substitute for doing that.
