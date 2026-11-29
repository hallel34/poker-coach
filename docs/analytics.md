# Analytics — what is collected (Phase 1, T1)

**Status:** a wrapper only. It is **off** in production and in tests. It turns on only in a build made with
`VITE_ANALYTICS=debug` (dev/staging), where events go to an in-memory list shown in the internal debug
panel (open the app with `#debug`). **Nothing is sent anywhere**: no provider is connected. Connecting one
(e.g. Firebase) is a later step that needs the owner's approval and an updated privacy policy.

**Never collected:** names, emails, phone numbers, ad IDs, device IDs, location, free text, hand histories.
Props are a fixed whitelist per event (`ALLOWED_PROPS` in `src/analytics.ts`); string values must be short
ids (`[a-z0-9_-]`) or they are dropped.

| event | when | props |
|---|---|---|
| `app_open` | app loads | `returning` (bool) |
| `onboarding_level` | level chosen (onboarding or settings) | `level` (new/some/regular) |
| `lesson_start` | a lesson node is opened | `node`, `idea` |
| `lesson_complete` | lesson finished | `node`, `idea`, `correct`, `decisions` |
| `decision_answered` | each graded decision (lesson, quick drill, skip check) | `correct`, `idea`, `spot_type`, `source` |
| `heart_lost` | a wrong decision costs a heart | `hearts_left` |
| `hearts_empty` | hearts reach 0 | `node` |
| `table_sit` | practice table started | `returning` |
| `table_hand_end` | a practice-table hand ends | `hero_won`, `showdown` |
| `tool_open` | a tool page opened | `tool` |

What this enables once a provider is connected (Phase 2 E1): D1/D7, lesson-1 completion, drop-off step.
