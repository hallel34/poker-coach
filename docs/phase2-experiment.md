# Phase 2 — first product test (plan, not started)

**What this is:** a small product test with 8–12 people, to see whether people understand the app, finish a
lesson, and come back on their own. **It is not a statistical result**, and it does **not** replace the
closed test Google Play requires (12+ testers for 14 days). Nothing starts until the owner approves.

## Who (8–12 adults, 18+)
| group | how many | why |
|---|---|---|
| home-game players | ~5 | the core audience |
| beginners | 2–3 | is the Hebrew simple enough, is the first lesson clear |
| one strong player | 1 | does the content hold up (also a candidate content reviewer) |
| not only friends | — | at least half should not be close friends, to avoid "everything is great" |

## Before
1. Owner approves: this plan, the consent text in the app, `docs/privacy-draft.md` (published at a URL).
2. Analytics on only if the owner turns on PostHog (see `docs/analytics.md`). Without it, the test still
   works with the observation sheet below + a 3-question message.
3. Each tester: age 18+, agrees to the test, and separately says whether they want **one** reminder (yes/no).

## Day 0 — first session (10 minutes)
- Send the link with one line: "תפתח, תעשה שיעור אחד, ותגיד לי מה לא היה ברור". No explanation of the app.
- If possible watch (in person / screen share) and write down — do not help unless stuck for > 1 minute.

Observation sheet per tester:
| question | note |
|---|---|
| found where to start within 30 s? | |
| finished lesson 1? how many hearts lost? | |
| where did they hesitate / read twice? | |
| understood the review at the end of a hand? | |
| one thing they liked / one that annoyed | |

## Days 1–2 — no reminder
Nobody gets a message. This shows who returns on their own (PostHog `app_open` with `returning`, or ask on day 3).

## Day 3 — one reminder, only to those who said yes
One message, the same text for all (owner approves the text). Then nothing more.

## What we look at (small numbers — read them as stories, not percentages)
- How many finished lesson 1 on day 0 (`lesson_complete`).
- How many came back on day 1–2 without a reminder; how many after the reminder (within 24 h).
- Where people dropped (last `lesson_start` without `lesson_complete`).
- Decisions most often wrong (`decision_answered` by `spot_type`) → check those first with the content reviewer.

## After
A one-page summary in the PR: what we saw, quotes, the 3 biggest problems, and a proposal. No changes to
hearts, progression or answers come from this test without the owner's decision.
