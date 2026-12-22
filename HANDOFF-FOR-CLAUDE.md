# Poker Coach — handoff for Claude Code

A Duolingo-style poker trainer (Hebrew, RTL) for home cash games. Content is written for the
reference game (₪50 = 500 chips, blinds 5/10 chips = ₪0.50/₪1, 50BB); the user picks his own
stake level (₪50 / ₪100 / ₪200, all 500 chips / 50BB) and every amount follows it.
Live (main link since 2026-12-13): https://poker-coach-hallels-projects-79be8cfa.vercel.app — Vercel builds it from `main` on every merge.
Old link (not updated, kept as is): https://poker-coach-levi.surge.sh

## Stack & commands
- Vite + React + TypeScript. `npm install`, `npm run dev`, `npm run build`.
- Tests: `node tests/compile-tests.mjs && node tests/run-tests.mjs` (unit + content lint, 79 tests).
- Smoke (after `npm run build`): `tests/smoke-v6.mjs` (main E2E: lesson → reviews →
  completion, hw6, midnight hearts refill, quick drill, exam, ₪100 stake level, game date), `tests/smoke-hands.mjs`,
  `tests/smoke.mjs` + `tests/ten-check.mjs` (these two need `python3 -m http.server 8931 -d dist`),
  `tests/smoke-journey.mjs` (quests, achievements, persistence, profile, adaptive review, layouts).
  smoke-v6 reads `PW_CORE` / `CHROME` env vars for the playwright-core and browser paths.
- `tests/legacy/` — smokes written for the pre-v6 spot-by-spot UI (`.fbanner`). They fail on
  the current UI by design; kept only for reference. Do not "fix" the app to satisfy them.
- Deploy: merging to `main` deploys to the main link on Vercel. Every PR gets its own Vercel preview.
  The old surge link is no longer updated.

## Structure (src/)
- `App.tsx` — shell, Duolingo path (13 nodes), XP/levels/streak/hearts, tools row.
- `Lesson.tsx` — lesson player (full-hands mode + idea intros).
- `hands.ts` + `hands-*.ts` — the scripted FULL HANDS (37 hands): decision trees across
  streets. One action per decision continues the hand; other actions end it with a
  scripted outcome. No feedback mid-hand; a review at hand end grades every decision.
- `scenarios.ts` — the older 120-spot bank (40 types × 3 deals), now "⚡ תרגול מהיר"
  via `Trainer.tsx`. Do not delete.
- `mastery.ts` — per-spot-type mastery: two clean passes to master; a missed type is
  re-asked only with unseen cards, never the same deal twice in a lesson.
- `Table.tsx` — practice table vs bots (free play). `data.ts` — full lessons, ranges,
  glossary, exam, Motzash checklist. `terms.ts` — tap-to-define terms. `Seats.tsx` —
  seat diagram. `poker.ts`/`game.ts`/`coach.ts`/`quizgen.ts` — engine + generated quizzes.
- `shuffle.ts` — shared Fisher–Yates `shuffleArr`. `skills.ts` — plain-Hebrew name per
  spot-type (`SPOT_LABEL`) and a status derived from `spotOf` (no stored stats).

## Hard rules (tests enforce most of these — keep them green)
1. **Copy style is user-approved, do not "improve" it casually:** plain Hebrew, one fact
   per line, zero poker jargon. Banned words include: השווה (use שילם), לימפ, קיקר
   (use הקלף השני), בזול, דליפה. A lint test scans all user-facing text.
2. **Spot c7's situation text is locked verbatim** by a unit test (the user approved
   that exact wording). Do not edit it.
3a. **Stake levels (stakes.ts):** write content in the reference game's amounts only. `money()`
   scales every "₪X" and the word "שקל" (= one big blind; plural "שקלים" is generic and left
   alone) at runtime; `fmtILS`/`shekel()` scale numbers. Scaled amounts carry an invisible
   U+2060 after ₪ so money() is idempotent — never strip it. New UI text with ₪ in a .tsx file
   must go through `money()` or `shekel()`. Unit tests check ×2/×4 conversion of all content.
3b. **Nothing personal or dated:** no fixed game night, date or "מוצ״ש". The optional game date
   (settings) drives the badge, the checklist title and the "היום שלך" tag.
3. **Money is always ₪** (chips only ever appear together with their ₪ value).
   A ten is displayed "10", never "T", everywhere user-facing.
4. Certainty is softened on purpose: reads are likelihoods ("סביר ש…"), profit claims
   are long-run averages. Do not make outcomes sound guaranteed.
5. **Fixed player profiles — never change, never mix:**
   דני = השקט (רק משלם; כשהוא מעלה או מהמר — חזק). יוסי = נכנס בשקל, נשאר עם כל אס, כמעט
   לא מעלה. רון = משלם על הכול, לא מקפל. אבי = מהמר/מעלה בגדול רק כשהוא חזק. גדי = מעלה
   הרבה, גם עם ידיים חלשות. A new hand/spot uses the name whose profile fits.
   22.12.2026 (Hallel approved): before the flop the table players use ranges by seat, limpers, raise and price
   (`bots.ts`). The characters are the same. They are home-game computer players: never call them professionals.
6. **One answer per spot type:** the quick drill (scenarios.ts) and the scripted hands
   must agree on the correct action for the same `type` (unit test enforces).
7. **Draw prices, one rule:** on the flop compare the price with outs×4 (two cards to
   come), on the turn with outs×2. Fold spots must be clearly above, call spots at or
   below; the % the copy states must match cost/(pot+cost) (unit test enforces).
8. Hands/lessons content: cards, amounts and correct answers are data — changing copy
   must not change them (there is an integrity diff test for the scenario bank).

## State
Hearts refill at local midnight, also while the app stays open (App.tsx interval +
visibilitychange).
Progress (XP, hearts, streak, mastery) persists in localStorage. No backend.
The user's next planned step (not yet approved): unguided trial games with a few
real players, per an external reviewer's suggestion.

## Changelog 2026-11-23
- Player profiles unified (hd5, hw7, d19 → גדי; d6 → יוסי; hw6 → דני).
- hw6 rewritten: trips with a 3 on A-A-K → fold on the flop (matches c8/c20/c21).
- Draw spots e2/e10/e11/hg2: bigger bets so the fold holds with two cards to come;
  hg1/hg3/hg4/hg5/hg7: stated % corrected to the real price.
- data.ts: "ישוו"→"ישלמו", "T נותן ברודווי" removed, ₪ added to chip amounts, exam range
  text matches facingRaiseAction. Lint now bans "ישוו".
- Hearts refill at midnight without reload. package-lock name fixed.
- New: smoke-v6.mjs; stale pre-v6 smokes moved to tests/legacy/.

## Changelog 2026-11-23 (later)
- Redesign: "card room" look — leather-dark rail, felt only where cards are played, brass
  accent, Frank Ruhl Libre + Assistant (bundled via @fontsource). No emoji, no mascot face,
  no confetti. Card runs inside Hebrew text are bidi-isolated.
- Generic product: stake levels (₪50/₪100/₪200), optional game date, setup card on the path,
  "המשחק שלי" settings page. All 28/11 / מוצ״ש references removed.
- v3 product UI: bottom tab bar (מסלול / תרגול מהיר / שולחן / כלים), continue card, path as
  section cards with mastery rings, Tools page, line-icon set (Icons.tsx). Lesson: situation
  card + felt table (hero cards, board, pot pill) + fixed bottom action dock (dot per action
  type: grey fold, blue call/check, gold bet/raise); review as cards with a fixed CTA.
  Tests updated for the tab bar (.tab-btn) and the dock (.action-dock .big-btn).

## Changelog — branch improve/lesson-feedback-loop (4 focused changes)
1. Lesson answer buttons are shuffled per decision (`Lesson.tsx`, presentation only).
   The scripted data still lists the correct action first; grading follows the action
   object. A unit test checks the shuffle keeps every action once and moves the right one.
2. Play/review use a fixed-height column: top bar, scrolling story, then the felt and the
   action dock in normal flow (`.play-layout`, `.play-scroll`, `.play-fixed`). The dock is
   no longer `position: fixed`. smoke-v6 section H checks bounding boxes at 390x844,
   360x740 and 1280x800.
3. `REINFORCE_BELOW = 0.6` in `game.ts`. A lesson below it still completes; `GameState.reinforce`
   stores nodeId -> missed types. The map label clears when those types are mastered with
   the latest answer right, or the lesson is replayed at or above 60%. Never gates the path.
4. Lesson end screen: per-spot-type breakdown first, XP as a footnote; map: "מה יושב ומה עוד לא"
   per idea. Hearts unchanged (a proposal is in the PR description only).
Smoke helpers click path nodes through the DOM (a node can sit under the tab bar).

## Changelog — branch improve/easier-onboarding
- `prefs.ts` (key `poker-coach-prefs-v1`, no reload): level new/some/regular, autoSpeak,
  termsSeen. `TERM_HINT_TIMES` = 3/1/0 inline word hints per level.
- `game.ts`: `PLACEMENT_QUESTIONS = 6`, `PLACEMENT_PASS = 5`, `skippableIdea`, `skipIdea`
  (doneNodes only, no XP/streak), `pickPlacement`. UI: `Placement.tsx`, skip card on home
  (not for beginners).
- `terms.ts`: every term has `short`; `termsIn`. Shown as `.term-hint` under the situation.
- `speech.ts` + `Speak.tsx`: Web Speech API read-aloud, `speechText` converts cards/₪ to words.
- `demo.ts` + `HandDemo.tsx`: animated replay of one hand per idea, correct line only,
  built from hand data. Shown in the lesson intro.
- Lesson text folded: hand story behind `.hh-toggle`, review shows first sentence + `.review-more`.
- `RichText.tsx` now holds `withCards` / `TermText`.

## Changelog 2026-11-25 — "Midnight Salon" skin on the v3 UI (visual only)
- Fonts: Karantina (display titles/numbers), Suez One (headings, card ranks), Heebo (text),
  self-hosted via @fontsource. ₪ inside Suez One text comes from Heebo ("Shekel Sign" face).
- index.css: :root tokens re-themed + a skin layer at the end of the file (gold foil, casino-chip
  path markers, stitched emerald felt, card-stock cards with deal-in, foil pill buttons).
  Layout and the fixed play screen sizes are untouched; no markup, copy, data or logic changed.
- 68 tests + smoke-v6 / smoke-hands / smoke / ten-check green; no horizontal scroll at 360.

## Changelog 2026-11-26 — round practice table
- Table.tsx: the practice table is drawn top-down as an oval: five seats around the rail in deal
  order (hero at the bottom), hole cards above each seat plate, this round's chips (`ChipStack`)
  on the felt in front of each seat, board + pot (with a chip pile) in the middle, the acting seat
  glows. Game logic and all texts unchanged. Styles: "ROUND TABLE" block at the end of index.css.
- 68 tests + smoke-v6 / smoke-hands / smoke / ten-check green; no horizontal scroll at 360/390.

## Changelog 2026-11-29 — "דף עזר: המתמטיקה של פוקר" (Tools)
- New `src/cheatsheet.ts` + `CheatSheetPage` in App.tsx (Tools → second row). Ideas follow the
  PokerTheory cheat sheet (Substack, credited at the bottom of the page); wording is ours, plain
  Hebrew, fitted to the 50BB home game and mapped to the five fixed profiles.
- Source numbers fixed: AK v AQ is 74% (not 67%), AA v offsuit KJ 85%, and pot price is
  call ÷ (pot + bet + call) — ₪4 into ₪6+₪4 needs 29%, not 40%.
- New unit test re-checks every equity on the page against the engine (±2) and the price example.
  69 tests + smoke-v6 / smoke-hands / smoke / ten-check green.

## Changelog 2026-11-29 — seated (first-person) practice table
- Table.tsx: the practice table is now a first-person view. `.rt-surface` is the table top tilted
  in CSS 3D (`--tilt`); `.rt-flat` children lie on it (board, opponents' cards, dealer button),
  `.rt-stand` children stand up facing you (name plates, chip stacks, pot label) and shrink with
  distance. You sit at the near rail: big hole cards, your chips split by colour
  (black 100 / green 25 / blue 10 / red 5). Text is Heebo bold on solid plates for readability.
- Game logic and all texts unchanged. Styles: "SEATED TABLE" block in index.css (replaces ROUND TABLE).
- 69 tests + smoke-v6 / smoke-hands / smoke / ten-check green; no horizontal scroll at 360/390.

## Changelog 2026-11-29 — practice table as a full game screen
- Table.tsx: after "שב לשולחן" the table opens as a full-screen game view (`.game-screen`, fixed,
  page scroll locked): top bar (✕ back to the intro, hand number, "היסטוריה" sheet with the hand log
  and the session's mistakes), the table filling the space (portrait table, round avatars with name +
  stack plates, last-action tag, cards, bet chips, dealer button, pot + board in the middle; you at the
  bottom with big cards and your chips by colour), a short info area (.status-line, coach, hint,
  result), and the action bar at the bottom like a poker app (fold red / check grey / call green /
  raise gold / all-in black). Seat spots are fixed per seat index (SEAT/BET/DEALER arrays).
- Smoke selectors kept: `.actions button` texts, `.status-line`, "יד הבאה"/"קנייה חוזרת".
  Copy unchanged; new UI labels only (היסטוריה, חזרה לשולחן, חושב…, חזרה למשחק).
- Styles: "GAME SCREEN" block in index.css (replaces SEATED TABLE). 69 tests + all smoke tests green.

## Changelog 2026-11-29 — premium polish (table + lesson materials)
- Table.tsx (display only): 5 board slots (`.card-slot`) for cards not yet dealt, board cards flip in;
  a short Hebrew position badge per seat (`.gt-pos`, from `posOf`; plain words, no BTN/SB jargon);
  winner highlight (`.winner` + "זוכה" tag) from a display-only ref of each seat's chips at hand start.
- Seats.tsx: diagram gets a leather rail, gradient felt, inner line and seat shadows (colours only).
- index.css "PREMIUM POLISH" block: card stock + geometric backs, leather rail with stitching and deep
  inset, felt noise + inner betting line, ambient light, pot capsule, 3D dealer token, turning halo for
  the acting seat, grayscale fold, tactile action buttons. Lesson screens get paint only (no size
  changes — smoke-v6 H passes at 390x844, 360x740, 1280x800). Short-screen (≤780px) compact rules
  for the game screen.

## Changelog 2026-11-29 — table v3 (no overlaps, badges, chips, one status bar)
- Table.tsx (display only): each opponent is cards (fanned ±6°) ABOVE a HUD pill (avatar + name,
  position, stack), then a dark action badge (`.gt-badge k-call|raise|blind|check|fold|allin|think|win`,
  full text, no ellipsis). Hero: cards above, plate below, never overlapping. Chips are round tokens
  (`.chip-pile` / `.chip-token`, red ≤10, blue ≤30, green ≤100, gold above). Board slots have card
  proportions. The two info boxes are one status bar (`button.status-line`, 2 lines, tap to expand; the
  seat explanation from POSITION_HE leads it) next to "מה המאמן אומר?". Table cards render
  rank / corner suit (`.pc-suit`, shown on hero cards) / big suit — the FIRST span stays the rank only
  (ten-check reads it).
- Styles: "TABLE v3" block at the end of index.css. Lesson screens unchanged.
- 69 tests + all smoke tests green (smoke-v6 H at 390x844, 360x740, 1280x800).

## Changelog 2026-11-29 — practice table: percentages + compact buttons
- Table.tsx: an odds line above the action buttons (`.dock-meta.gt-odds`): the price and "צריך לנצח X%"
  from `tableOdds` (same function and wording as the lessons' dock-meta), "סיכוי לשפר" when drawing,
  and "סיכוי לנצח מול ידיים מקריות" — `winVsRandom()`, a seeded 700-run sample against random hands
  of everyone still in (ties count half). It never reads the bots' real cards; cached per
  hand/street/opponents in a ref (no hook after the early return).
- Action buttons are compact (46px, caption hidden on short screens); status text clamps via
  `.gt-status-text`. 69 tests + all smoke tests green.

## Changelog 2026-11-29 — the learning journey (progression layer)
Audit first: `docs/audit-2026-11-29.md` (state model + what must not break).
- `journey.ts` (pure, unit-tested; key `poker-coach-journey-v1`, seeded from existing mastery on
  first run, malformed data rebuilt). It LISTENS only: App `saveTrainer` diffs mastery snapshots into
  answers (`answersBetween`), plus lesson-finished / table-hand / exam events. Grading, hearts,
  path unlock and lesson XP are unchanged.
  - Spaced repetition: Leitner boxes per spot-type, intervals 0/1/2/4/8/16 days; right = up one box,
    wrong = box 0. `coaching()` = strongest/weakest idea by accuracy (≥4 answers), recommended drill =
    idea with most due types (ties: more mistakes). Deterministic; explained on the card. No "AI".
  - Daily quests (3: two fixed + one rotating), reset at local midnight. Only "meaningful" right
    answers count (type not mastered, or due) — no farming. Weekly challenge: 4 distinct types of the
    week's idea (rotates, week starts Sunday), +50 XP.
  - 14 achievements; rewards are cosmetic only (card backs, felt, avatars → `data-cardback` /
    `data-felt` on <html>). Skill rank (`rankOf`) = mastered spot-types, not XP.
  - Skip-check (placement) answers update review memory only — a skip still earns no XP.
  - Rewards are granted once (journey records it; a ref guards a double effect run) and the XP goes
    into game.xp in the same app session.
- `Journey.tsx`: PlayerHeader (keeps .stat-pill / .hearts-pill), CoachCard, QuestsCard, WeeklyCard,
  ProfilePage (stats, charts, achievements, customization, sound, activity), Celebrations (top toast,
  pointer-events none), `reviewNote`.
- Home: player header → continue card (duration, XP preview, %) → side column (coach, quests, weekly)
  → path (per-idea colour identity, per-node "x/y יושבות" + XP preview). ≥1024px: two columns.
- Lesson: a "החלטה נכונה · +10 XP" flash when the right action continues a hand (only the right
  action continues, so nothing is revealed); review shows the spot-type and when it comes back.
  Optional props only (`reviewNote`); Trainer gets optional `focusTypes` (due types first).
- `sound.ts`: synthesized Web Audio sfx, armed on the first user gesture, on/off in journey + the
  table top bar + profile. Table: sounds per event, pot bump, badge pop.

## Changelog 2026-11-29 — practice-table bots follow the fixed profiles
- `bots.ts` (pure, unit-tested): one style per fixed profile (דני quiet — pays, bets only trips+;
  יוסי — limps, stays with any ace, almost never raises; רון — pays almost everything; אבי — raises
  and bets only when strong). After the flop bots think in made-hand categories: two pair+ never
  folds to a bet; a real pair pays (top pair only for דני/אבי). The old shared rule folded ~59% of
  hands to one big blind and folded every pair (and two pair) to any bet over a quarter pot.
- Seat badges use the app's own words: הכפתור / סמול בליינד / ביג בליינד / ראשון לדבר / אמצע.

## Changelog 2026-11-29 — practice-table copy pass + odds by the cards
- `describeScore` uses `PLURAL_HE` (from PAIR_HE): "שני זוגות — שמיניות ושישיות", "שלישיית עשיריות",
  "פול האוס — שלישיית מלכות וזוג שניות" (was "8ים ו־6ים"). Unit test guards it.
- Table copy: result lines by person/number (`resultLine`: "זכית", "דני זכה", "...מתחלקים"), every chip
  amount with its ₪ (`chipsILS`), short action badges ("שילם 10 (₪1)", "העלה ל־30 (₪3)", "צ׳ק", "קיפל",
  "אול־אין — …"), status line "דני העלה / דני ואבי הימרו או העלו", intro names the four players.
  Keywords that code reads (חובה/קיפל/צ׳ק/שילם/העלה/הימר/אול־אין) are kept.
- Odds by the cards: a tag beside your cards with your made hand and win chance vs random hands of the
  players still in (never their real cards). At showdown each revealed seat's badge shows its hand
  ("זוכה · …" for the winner); after the hand the pot shows who took it instead of "קופה: 0".
