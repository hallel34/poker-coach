# Architecture — מאמן הפוקר

Vite + React 19 + TypeScript, no backend. Hebrew RTL. Deployed as static files (`dist/`).
Pure logic lives in `.ts` modules (unit-tested in Node via `tests/compile-tests.mjs` →
`tests/run-tests.mjs`); `.tsx` files render. Browser smokes (Playwright) live in `tests/smoke-*.mjs`.

## State (all in localStorage, versioned keys)
| key | module | what |
|---|---|---|
| `poker-coach-game-v1` | `game.ts` | xp, hearts + heartsDay (refill at local midnight), doneNodes (path), lessonDays (streak), reinforce |
| `poker-coach-trainer-v1` | `mastery.ts` | per idea → per spot-type: streak, attempts, correct, mastered |
| `poker-coach-journey-v1` | `journey.ts` | day stats, review memory (Leitner), quests, weekly, achievements, cosmetics, sound |
| `poker-coach-prefs-v1` | `prefs.ts` | level, read-aloud, terms seen, show odds |
| `poker-coach-settings-v1` | `stakes.ts` | stake level (₪50/100/200, page reloads), game date, setup card dismissed |

## Content model
- **Idea** (`scenarios.ts` `IDEAS`): 5 ideas = 5 days. Each has spot-**types** (40 in all).
- **Spot bank** (`scenarios.ts`): 120 short spots = 40 types × 3 deals → the quick drill (`Trainer.tsx`).
- **Scripted hands** (`hands-*.ts`, 37): full hands, decision tree per street; one right action
  continues, the rest end the hand. Used by lessons (`Lesson.tsx`).
- **Path** (`game.ts` `PATH`): 2 lesson nodes per idea (types split evenly) + table + exam + finish = 13 nodes.
- **Rules** (`rules.ts`): "הכלל / מתי זה אחרת" per type, numbers from the equity engine (`equity.ts`).

## Progress logic
- **Settled point ("יושבת")**: a spot-type answered right twice in a row (`mastery.ts`). A miss resets.
  Partial credit for display: right once = "בדרך" (`skills.ts` `typesProgress`).
- **XP**: +10 per right decision, +10 perfect hand (`Lesson.tsx`), node rewards (`game.ts`), plus
  one-time journey rewards (quests, weekly, achievements).
- **Hearts**: −1 per wrong decision, 5 max, refill at local midnight (also while open).
- **Streak**: consecutive days with a finished lesson (`streakOf`).
- **Spaced repetition** (`journey.ts`): Leitner boxes per type, 0/1/2/4/8/16 days. Right = up a box,
  wrong = box 0. "Due" types drive the home's adaptive review and the review note in lessons.
- **Hook**: every decision goes through App `saveTrainer` (mastery snapshot); the journey diffs
  snapshots (`answersBetween`) — grading code never calls the journey.

## Screens
`App.tsx` (shell, home/path, tools, routing by a `view` state + tab bar) · `Lesson.tsx` · `Trainer.tsx`
· `Table.tsx` (practice table; bots in `bots.ts`) · `Placement.tsx` · `Journey.tsx` (header, quests,
weekly, coach card, profile, celebrations) · `Seats.tsx`, `HandDemo.tsx`, `Odds.tsx`, `RuleBox.tsx`.

## Proposed structure (gradual, no rewrite)
When the store work starts: `src/content/` (ideas, hands, spots → JSON + schema), `src/logic/`
(game, mastery, journey, bots, equity, poker), `src/ui/` (screens/components), `src/i18n/he.ts`
(one strings file), `src/services/` (analytics, auth, sync, billing adapters behind flags).
Move one area per PR, keeping the tests green.
