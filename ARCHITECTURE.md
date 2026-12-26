# Architecture — מאמן הפוקר

> **26.12.2026, store app:** the same code is also an Android app. `npm run build:app` builds with `--mode app` into `dist-app/` (`IN_APP` in `src/appMode.ts` is fixed at build time) and copies it into `android/` (Capacitor 8). `src/native.ts` holds everything native. No accounts, no friends' group and no analytics in that build. Release steps: `docs/store/release.md`.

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
· `Table.tsx` (practice table; bots in `bots.ts`; what is in the player's hand and not on the board: `ownHand.ts`) · `Placement.tsx` · `Journey.tsx` (header, quests,
weekly, coach card, profile, celebrations) · `Seats.tsx`, `HandDemo.tsx`, `Odds.tsx`, `RuleBox.tsx`.

## The arena (`src/arena`, 2026-12-21)
- `cup.ts`, `season.ts`: pure rules, unit-tested. `Arena.tsx`, `CupPlay.tsx`, `Art.tsx`, `arena.css`, `strings.ts`: a lazy chunk.
- State: `arena` inside the journey; a cup in progress in `pokerbear-cup-run-v1:<cup>`.
- `Table.tsx` plays a cup through its `cup` prop. All cup randomness is seeded, so a hand is restored by replaying the player's moves (`replayHand`).

## The hand analysis (`src/pro`, 2026-12-22)
- Pure, unit-tested: `record.ts` (a hand as its action list, replayed by the engine), `analyse.ts` (ranges from the bots' fixed styles + simulation), `grade.ts`, `stats.ts`, `drills.ts`. `run.ts` runs it in 9 ms slices.
- State: `pokerbear-hands-v1` (last 60 hands, device only), `pokerbear-pro-v1` (cumulative numbers, in the backup code). Not in the account sync.
- Screens, all lazy: `HandReview`, `HandPage`, `MyGame`, `Lab`. Cup and match hands are not recorded.
- Method and open questions: `docs/audit-2026-12-22.md`.

## Proposed structure (gradual, no rewrite)
When the store work starts: `src/content/` (ideas, hands, spots → JSON + schema), `src/logic/`
(game, mastery, journey, bots, equity, poker), `src/ui/` (screens/components), `src/i18n/he.ts`
(one strings file), `src/services/` (analytics, auth, sync, billing adapters behind flags).
Move one area per PR, keeping the tests green.

## Findings for the exercise engine (2026-12-02)
- **Framework:** React 19 + Vite + TS, no router (a `view` state in `App.tsx`), plain CSS (`index.css`, tokens on `:root`). There are no animation or gesture libraries: pointer events + CSS transitions only.
- **State:**
  - All of it is in localStorage (table above).
  - Every decision still goes through `saveTrainer` (mastery), and the journey diffs snapshots.
  - Decisions that train no single spot type go through `recordExtraDecisions`. That keeps one source for the stats.
- **Lessons today:** a path node = one or more scripted full hands (`hands-*.ts`) played as text with 3–4 option buttons (`Lesson.tsx`). The drill uses the 120-spot bank (`scenarios.ts`).
- **XP / hearts / streak / spaced repetition:** see "Progress logic" above. The scoring rules for result vs decision are in `scoring.ts`.
- **Brand:** the gold/green/ivory tokens in `index.css`, the bear renders in `src/assets/bear/*.webp` (poses wave, celebrate, thumbs, think, crown, rest), and the Heebo + Outfit fonts. None of these change.

### What was added (stage 1)
- **`src/exercises/model.ts`** (pure):
  - The `Exercise` shape `{ id, type, conceptId, prompt, payload, answer, explanation{point, rule, whenDifferent}, difficulty, decision? }`.
  - Its phases.
  - `interleave`: no type twice in a row.
  - The session: a queue; a miss returns at the end as a variant until it is right.
  - XP (10 first try / 5 retry / +5 while on a combo of 3+ / +10 for a perfect lesson), accuracy, a seeded rng, and 10 praise lines.
- **`src/exercises/gen.ts`** (pure): one generator per type. Every answer comes from an engine: the hand evaluator (`bestFive`, `evaluate7`), pot math, seat math, and the approved spot bank for decisions and bet sizes. `variantOf` makes the retry card.
- **`src/exercises/grade.ts`** (pure): one grading function per type.
- **`src/exercises/plan.ts`** (pure): `buildLesson(idea, types, seed)` makes 12 exercises with ≥ 5 types, from the node's own spot types plus the idea's skills (`LESSON_MIX`).
- **`src/motion.ts`** (durations fast 150 / base 250 / slow 400, spring/out easings, reduced motion → 100 ms fade), **`src/haptics.ts`** (light / medium / success / error), and in **`src/sound.ts`**: ding, low, combo, card, node.
