# Data deletion and retention — procedure (prepared, not in use)

Sources: posthog.com/docs/data/events-retention · posthog.com/docs/privacy/data-deletion (→ data-storage).

## Facts that shape the plan (PostHog, checked 29/11/2026)
- **Retention on the free plan is fixed at 1 year and cannot be shortened** ("Customizable data retention is
  not available on the Free plan"). On paid plans it is an org setting (owners/admins), with a project override.
- Expired events are removed only at the **monthly** cleanup — up to ~2 months after the retention date.
- Our events have **no person profile** (`person_profiles: 'never'`), so "delete person" alone deletes nothing.
  The documented route: `$set` for the id → person appears → `bulk_delete` with `delete_events: true`.
- Event deletion is **asynchronous** (batches at quiet times, weekends on Cloud; cutoff two days before a batch).
  Done only when `deletion_status` shows `delete_verified_at`.
- Not covered by deletion: data already exported elsewhere; PostHog backups (~2 weeks).
- Events captured in the seconds before a tester withdraws consent may still be sent in PostHog's next batch
  (a few seconds). They are deleted the same way.

## The tester's side
"המשחק שלי" shows **המזהה שלך לבקשת מחיקה** — the random id every event was sent under, with a copy button.
It stays visible after withdrawing consent. The tester sends it to the contact address in the policy.

## The owner's side (`scripts/posthog-delete.mjs`)
1. `node scripts/posthog-delete.mjs <id>` — dry run, shows the plan.
2. With `POSTHOG_PROJECT_KEY`, `POSTHOG_PERSONAL_API_KEY` (person:write), `POSTHOG_PROJECT_ID` set:
   `node scripts/posthog-delete.mjs <id> --execute`.
3. Poll `deletion_status` until `delete_verified_at` is set; only then reply "נמחק".
4. Keep a short log: request date, id, verified date. (No other personal details in the log.)

## Proposed retention for the experiment (owner's proposal — NOT a setting that exists)
"Data kept up to 30 days after the experiment ends." On the free plan this can only be done by hand:
on day 30 run the deletion for **all** tester ids. Decide **who** runs it and **on which date** before writing
it in the policy. Alternative: a paid plan with a short project retention (then the monthly-cleanup delay applies).

## Must be verified on a real event BEFORE promising anything (one test device, owner's project)
- [ ] Project setting "Discard client IP data" is ON → the stored event has no `$ip`.
- [ ] No location: the event has no `$geoip_*` properties (we send `$geoip_disable: true`; also turn off the
      project's GeoIP transformation if it adds them).
- [ ] Only the 4 events and the agreed properties arrive (same as `tests/smoke-consent.mjs`, but on PostHog).
- [ ] Deletion end to end: run the script for the test id, wait for `delete_verified_at`, confirm the events
      are gone in the PostHog UI.
Until every box is checked, the policy must not promise IP discarding, no location, or deletion.
