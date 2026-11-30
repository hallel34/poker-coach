# Analytics — what is collected

**Status: prepared, NOT enabled.** The production build has no PostHog key, so the consent card never
appears, the analytics library is never loaded, and nothing is sent. Turning it on needs the owner's
explicit go-ahead (see "Owner steps" below).

## How it works
- `src/analytics.ts` — `track(event, props)`. Off unless a sink is attached. Each event has a whitelist of
  props; string values must be short ids (`[a-z0-9_-]`), so free text cannot be sent.
- `src/posthog.ts` — the PostHog sink. It starts only when **both** hold: the build has `VITE_POSTHOG_KEY`
  **and** the user tapped "מסכים" on the consent card (`poker-coach-consent-v1` = `yes`). The library is
  loaded lazily, only after consent. Withdrawing consent (settings → "המשחק שלי") stops sending at once.
- Internal debug panel: open the app with `#debug`.

## What is sent (only after consent)
Four events — the experiment needs nothing else:

| event | when | our props |
|---|---|---|
| `app_open` | the app is opened (shows return visits) | `returning` |
| `lesson_start` | a lesson is opened | `node`, `idea` |
| `lesson_complete` | a lesson is finished | `node`, `idea`, `correct`, `decisions` |
| `decision_answered` | each graded decision | `correct`, `idea`, `spot_type`, `source` |

PostHog also attaches a random browser id (`distinct_id`/`$device_id`), a session id, OS and browser family,
and SDK technical fields. Everything else it adds by default is blocked (`DENIED_PROPS`: full user agent,
screen and viewport size, language, timezone, URL, referrer…). Checked by `tests/smoke-consent.mjs`, which
intercepts every request and fails on any other property.

**Not used:** autocapture of clicks, session recording, pageviews, heatmaps, surveys, feature flags,
external script loading. (Other events in `analytics.ts` — `heart_lost`, `table_sit`, … — stay local.)

## What we must NOT promise
A random id is **pseudonymous, not anonymous**: events of one browser are linked to each other, and the
IP address reaches PostHog's servers with each request. So the app and the policy say "בלי שם, בלי אימייל",
and "זה לא אנונימי לגמרי" — never "לא נאסף מידע אישי".

## Owner steps before turning it on
1. Create a PostHog Cloud project, **EU region** (`https://eu.i.posthog.com`); free tier is 1M events/month.
   No other analytics service is added.
2. Project settings: turn on **"Discard client IP data"**; turn off the GeoIP transformation if present
   (the app also sends `$geoip_disable: true`). Note: on the free plan retention is fixed at 1 year — see
   `docs/data-deletion.md` for the manual 30-day plan.
3. Approve and publish the privacy policy (`docs/privacy-draft.md`) at a public URL, linked in the app.
4. Build with `VITE_POSTHOG_KEY=<project key>` (and `VITE_POSTHOG_HOST` if not EU default). Never commit the key.
5. Check events in PostHog with one test device before inviting testers — the checklist in
   `docs/data-deletion.md` (no IP, no location, only 4 events, deletion works end to end).
6. Keep collection OFF (no key in the production build) until that checklist passes.

## Deletion id
Every event is sent under our own random id (`poker-coach-anon-id-v1`, made on first consent, passed to
PostHog as the bootstrap distinct id). "המשחק שלי" shows it with a copy button; it stays after withdrawing.
