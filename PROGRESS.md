# PROGRESS

## Stage 0 — know the code ✅ (2026-11-29)
- `ARCHITECTURE.md` written (state, content model, progress logic, proposed structure).
- Single source of truth: the repo `hallel34/poker-coach` `main` is what runs live. Every deploy since
  2026-11-25 is built from `main` and checked: the live `index-*.js/css` names equal the build.
- Progress logic already covered by unit tests (mastery, XP/levels, hearts, streak, reinforcement,
  journey: Leitner, quests, weekly, achievements, migration). Added: partial progress, settings memory.

## Stage 1 — P0 launch blockers ✅ (2026-11-29)
1. Stake card came back after lesson 1 — `SETTINGS` was read once; saves without reload did not update
   it. Fixed in `stakes.ts` (`saveSettings` updates memory).
2. "0/8 / 0/4 יושבות" did not move — by rule a point settles after 2 right in a row; one lesson asks each
   once. Now partial progress: "0/4 יושבות · 2 בדרך", ring counts "on the way" as half. Mastery unchanged.
3. "החלטה נכונה · +10 XP" came back at the next hand (remount replayed it). Cleared on every new hand + timer.
4. An answer looked pre-chosen — raise/call buttons had gold/blue tints. Buttons are neutral; colour only
   in the dot; buttons remount per decision.
5. Practice table locked on the path but open from the tab bar — now open on the path: "פתוח · מומלץ אחרי יום 3".
- Acceptance: `tests/smoke-p0.mjs` (Playwright 390x844) onboarding + lesson 1 checks all five.
  It fails on the previous build and passes now.

## Stage 2 — P1 polish ✅ (2026-11-29)
6. Onboarding: step dots ("שלב 1/2 מתוך 2"), back from the stake step, the earlier answer shown and changeable.
7. RTL: percent figures isolated as LTR (`<bdi>`) wherever lesson/drill/quiz/checklist text renders.
8. Seat map: the button (D) and both blinds marked on the felt.
9. Table tab: one intro; CTA "שב לשולחן" (new) / "חזור לשולחן" (returning).
10. Game date: dd/mm/yyyy, right-aligned, calendar button; invalid dates refused.
11. Back: Android/browser back goes one level up (History API); on-screen back uses the same history.
12. Lesson end: light confetti, sound (by setting), XP count-up, streak milestone at 3/7/14/30.
13. Tablet/wide: two-column home from 820px; wider pages from 768px.
14. Accessibility: AA contrast for muted text, 44px+ touch targets (incl. path chips), card names ("אס פיק").
- New UI text goes through `src/strings.ts` (one strings file; approved copy moves there gradually).
- Acceptance: `tests/smoke-p1.mjs` checks 6–14.

## Phase 1 — fix and measure (branch feat/phase-1-polish-measure, owner's plan of 29/11) ✅
- T1 analytics wrapper `track()` — off by default and in tests; whitelisted id-only props; `#debug` panel;
  `docs/analytics.md`. No provider connected, nothing leaves the device.
- T2 lesson complete: primary "לשיעור הבא", secondary "חזרה למפה", replay as a link; guarded haptic.
- T3 home: continue CTA first and above the fold at 320x640 … 1280x800; onboarding below it; chips wrap.
- T4 table: hand review is a scroll region ending above "יד הבאה"; status/coach lines expand ("עוד").
- T5 a11y: axe-core — no violations on home, lesson, review, table, profile; text ≥12px (one 11px tag);
  glossary chips restyled; 44px targets.
- T6 `docs/content-review.md` (185 items) via `npm run content-review`; C1 (c8, c20, c21, hw6) and C2
  (b1, b2, b24, hr1) marked needs-review. No answer or text changed.
- Acceptance: `tests/smoke-phase1.mjs`. Screenshots 320/390/1280 before/after in `docs/phase1/`.

## Tests
83 unit tests · smokes: smoke-v6, smoke-hands, smoke, ten-check, smoke-journey, smoke-p0, smoke-p1,
smoke-phase1, smoke-consent — all green. Lint (oxlint src tests scripts): 0 errors, 3 warnings.

## Phase 2 prep (branch feat/phase-2-prep) — prepared, nothing enabled
Owner's answers (29/11): reviewer = an experienced player who can explain decisions; PostHog, consent-first,
4 events, no recording/autocapture, don't promise "no personal data"; 8–12 adult testers, 10-min session,
2 days without reminder, then one reminder to opt-ins. Not an approval to merge, publish or collect data.
- PostHog sink behind consent (`src/posthog.ts`), inert without a build key. `tests/smoke-consent.mjs`.
- `docs/analytics.md` (pseudonymous wording, owner steps), `docs/privacy-draft.md` (Hebrew, not published).
- Content: everything marked **unverified**; `docs/content-review-batch1.md` = 8 flagged + 15 sample.
- `docs/phase2-experiment.md` — the test plan.

### Update after the owner's second round (29/11, 19:17) — still nothing enabled
- Deletion id: our own random id, shown and copyable in "המשחק שלי", kept after withdrawing; every event is
  sent under it (PostHog bootstrap distinct id). Location enrichment off on every event (`$geoip_disable`).
- Events from the moment of consent are queued until the library loads (none lost); withdrawing pauses
  sending, re-consent resumes.
- `scripts/posthog-delete.mjs` (dry run by default) + `docs/data-deletion.md`: the documented PostHog route
  for profile-less events, the free-plan retention limit (1 year, not adjustable), the 30-day proposal as a
  manual step, and the real-event checklist that must pass before anything is promised.
- `docs/consent-copy.md`: the full consent-card and settings text for approval; invitation/reminder are
  placeholders (the owner's drafts were not in the material received).

## Needs you before Phase 2 can start
1. A content reviewer for batch 1.
2. PostHog EU project + "Discard client IP data" + retention; then the key for a test build (never in git).
3. Privacy policy: fill the [[…]] fields, approve, publish at a URL (needs a domain or a page on the site).
4. Approve the consent text, the reminder text and the tester list.

## Needs you (manual / decisions) — before Stage 3+
- Firebase project (Analytics, Crashlytics, Auth, Firestore, Remote Config): create it and share the web
  config; choose the data region.
- Google Play developer account (personal accounts: closed test 14 days with 12+ testers).
- RevenueCat account + Play Billing products (pro_monthly ₪19.90, pro_yearly ₪119, 7-day trial).
- Domain (instead of surge.sh) — needed for App Links and the privacy/terms pages.
- Android signing key (upload key) — kept by you, never in the repo.

## User test round 2026-12-01 (branch `fix/user-test-round`)
Built on `fix/path-labels` (PR #33), so merging this PR brings both.

### 0 — Owner's two screenshots ✅
- **Hearts:**
  - Running out no longer restarts the lesson. "להמשיך מאיפה שעצרתי" gives 3 hearts (`CONTINUE_HEARTS`) and carries on from the next hand.
  - Everything already scored in the lesson stays.
- **Lost half-sentence:**
  - "50 לא מוציא אף אחד" was the tail of "₪2 לקופה של ₪13.50 …". The lesson's sentence splitter broke at the decimal point and dropped the head.
  - Now there is one splitter, `sentences` / `leadSentence` / `restAfterLead` in `hebrew.ts`.
  - A unit test checks that lead + rest rebuild every "why" in the hand bank.
- **Rewording:** the five "לא מוציא אף אחד" lines now say "הימור של ₪2 קטן מדי: אף אחד לא מוותר בגללו". Same meaning, no strategy change.
- **Tests:**
  - `tests/smoke-usertest.mjs` (new; grows with each stage) checks hearts out → continue.
  - 110 unit tests pass.

### Stage 1 — trust and punishment (P0) ✅
1. **Result vs decision** (`src/scoring.ts`, pure):
   - A wrong decision in a hand the player **won** costs no heart. The review shows the card "הפעם הצלחת, אבל בטווח הארוך זה עולה כסף".
   - "Never played" players in lessons 1–3 lose no heart for a **bet-size** miss (they bet or raised, which was right, but the amount was off). It still counts as a wrong decision.
2. **One source of stats:**
   - The lesson summary = the sum of `scoreHand` over its hands.
   - Follow-up decisions (no spot type) are now added to the journey counters and paid in coins too (`recordExtraDecisions`). Before, the profile saw only typed decisions: "5/7" vs "4 · 75%".
   - **"יושבת"** has one definition (`isSettled`: two right in a row, still true now), used by the path banners, lesson end, drill, profile rank, achievements and reinforcement.
     - The old bug: mastered once, then one right after a miss, read as "יושב בראש".
   - Unit tests cover all these cases.
3. **"שליטה" is gone.** Screens say "X% מהנקודות יושבות". The profile explains in one line what דיוק is and what נקודה יושבת is.
4. **Lesson end:**
   - A point answered right shows "ענית נכון" plus one note on how a point settles, instead of "עוד תשובה נכונה אחת".
   - The drill counter reads "נקודה n מתוך N · c מתוך a נכונות".
- **Tests:** 115 unit tests. `smoke-usertest` checks that the lesson summary = profile decisions and accuracy, and that there is no "עוד תשובה נכונה אחת". smoke-hands was updated for the lucky-win rule.

### Stage 2 — Hebrew (P0) ✅
1. **Broken fragments.** "דני ואבי דילג ו", "ה העלאה", "פלופ ." and "מעלים ," came from the glossary highlight, which split words in two ("[דילג]ו", "ה[העלאה]"). A highlighted term is now always the whole word, prefix and suffix letters included.
   - The table's "אתה יושב ב: …" now reads "המקום שלך: …".
2. **`plural(n, one, many)` / `N.*` / `unitOf`** (`hebrew.ts`) for every counter: "ירד לב אחד", "שיעור אחד", "יד אחת בשולחן", "משימה אחת פתוחה", and table chips.
3. **Colons.** No case without a space found, in the content or in the JSX. The lint checks it everywhere.
4. **Terms.** The table's raise button says "העלאה ל־30", like the coach (no "פתיחה" left in the table, the coach or its feedback). Once "מה המאמן אומר?" is asked in a hand, the coach line follows every street of that hand.
5. **Bot names.** Bots never carry the player's name. The signed-in nickname is kept on the device (`pokerbear-nick`). A clashing bot gets a spare name and keeps its playing style.
6. **Lint:**
   - A unit test walks every content and UI string: space before punctuation, a lone letter, no space after ":", "1 + plural".
   - `smoke-usertest` runs the same lint on the text on screen (home, today, lesson play and review, profile, table intro, four table hands).

### Stage 3 — onboarding for absolute beginners ✅
1. **"Never played" skips the stake question.** The game is ₪50 with blinds of ₪0.50/₪1, and the stake card says it can be changed in settings.
2. **Players who are asked about the stake** get one line per word ("כניסה: …", "הימורי חובה: …").
3. **The stake step waits for a tap.** Picking a stake no longer closes the card; the "להוסיף תאריך משחק / אחר כך" step waits for a choice. A different stake reloads (amounts are scaled once) and the card returns with it selected.
4. **"דלג" on the intro** sits top-right (`inset-inline-start`), like every close button in RTL.
- **Tests:** smoke-onboarding (beginner path + waiting step), smoke-p1, smoke-v6, smoke-brand and smoke-usertest (skip-button position) updated.

### Stage 4 — glossary and content ✅
1. **The glossary is built from every "new word" card** (`buildGlossary` in `terms.ts`), plus the longer entries in `data.ts`, sorted and with no duplicates.
   - Fold, call, raise, check and trips are now in it.
   - Added "נסיך" (a card and a glossary line) and a "שמות הקלפים" line.
2. **Turn and river.**
   - "טרן: הקלף הרביעי שנפתח על הלוח, אחרי הפלופ"; "ריבר" the same way. The test forbids defining a word by its own name.
   - The table's status line says "הטרן — …" and "הריבר — …".
3. **"מתי זה אחרת: אין יוצא מן הכלל" is removed.** `unless` is optional, and the review hides the field (and its button) when a rule has no real exception.
4. **Poker content** → `docs/content-todo-2026-12-01.md` (3-bet size, K4s, A-9 vs the rule, the skip-test pot). Nothing was changed.
   - **New test:** every drill pot is computed from its actions, and every full hand's pot from startPot + actions.
   - It found `a9` (₪3.50 written, the actions add up to ₪4.50), reported as a known bug until approved.

### Stage 5 — gamification for experienced players ✅
1. **A passed skip check now counts:**
   - XP: 15 per skipped lesson (`SKIP_XP_PER_LESSON`).
   - Today counts for the streak.
   - The daily goal (it is recorded as a lesson), and its answers count as decisions.
2. **Tapping the achievement** closes it and does not open the next lesson. The overlay stays as an invisible shield for 400 ms, catching the phone's delayed "ghost" click. Smoke: two taps where the next-lesson button is → still on the lesson end.
3. **Decision bank:**
   - The drill already has 24 deals per idea (8 points × 3). A unit test guards ≥ 20.
   - A new round prefers deals not served recently (`leastRecent`, the last 60 ids on the device). The second round serves other deals of the same points.
   - Full lesson hands are 7–8 per idea. More of them is new poker content and waits for the reviewer.
4. **Pro track: plan only** → `docs/pro-track-plan.md` (hand analysis from the home game, EV in ₪, decisions for the owner).

### Stage 6 — layout and mobile ✅
1. **The "משימה הושלמה" toast** never blocks a tap: it stays at the top, it and its contents have `pointer-events: none`, and it is gone after 2.5 s (`TOAST_MS`). Smoke: with a toast on screen, "כלים" opens.
2. **Lesson end at 390×844:** the three buttons sit in a dock pinned to the bottom, and the head is smaller. Measured: every button ends ≤ 818 px (it used to be 884).
   - "ליד הבאה" was already pinned in the review; the smoke checks it on every hand.
3. **Table intro** is three lines, with the bots' current names (never the player's). "שב לשולחן" until the player has really sat down (`poker-coach-table-sat-v1`, or hands already played); then "חזור לשולחן".

### Acceptance — `tests/acceptance-usertest.mjs` ✅
Two full runs at 390×844:
- **A — absolute beginner:** all 10 lessons.
  - The sum of the lesson summaries = the profile's decisions and accuracy.
  - XP is the same on the home and in the profile.
  - "יושבות" is the same on the home banners and in the profile.
- **B — experienced:** all 5 ideas skipped with the check.
  - XP is on the home and in the profile, 30 decisions are counted, and today counts for the streak.
- **Both runs:** the Hebrew lint on every screen ("1 ימים", a space before punctuation, a lone letter) finds nothing.

**Totals:** 123 unit tests (3 known bugs reported: 2 table engine, 1 drill a9). 18 smokes plus the acceptance run. tsc, oxlint and the size budget pass.

## Interactive lessons — "Duolingo level" (branch `feat/exercise-engine`, 2026-12-02)

### E1 — exercise engine ✅
- **Pure engine in `src/exercises/`:** model, generators, grading, lesson plans. See ARCHITECTURE.md → "Findings for the exercise engine".
- **Rules:**
  - Never two of the same type in a row; ≥ 4 types (path lessons: 12 exercises, ≥ 5 types).
  - A miss returns at the end as a fresh variant until it is answered right.
  - XP: 10 first try / 5 retry / +5 on a combo of 3+ / +10 for a perfect lesson.
  - Only a wrong *decision* costs a heart.
- **Every answer comes from an engine:** the best 5 of 7, who wins, the order of hands, outs, the pot odds %, the seat and the spot bank. A unit test fails if an exercise's stored answer differs from what the engine computes.
- **Design-system files:** `motion.ts`, `haptics.ts`, and 5 new soft sounds in `sound.ts` (no slot-machine sounds).
- **Tests:** 8 new unit tests (sequence, retry, XP, combo, accuracy, grading per type, variants). 131 pass. The test compiler now handles sub-folders.

### E2 — twelve exercise types ✅
All of them live in `src/exercises/ui/`, plus `SpeedRound.tsx`. Each has a sound, a vibration, an animation and a tap-only path. Screenshots at 390×844 are in `docs/interactive/`.
1. **Build the hand** (`04-build-hand`): tap 5 of 7, the cards land in the row above, then pick the name from 3 chips.
2. **Who wins?** (`07-who-wins`): swipe the winning hand to the middle, or tap "תיקו".
3. **Order the hands** (`08-order`): drag with snap, plus ▲/▼. It never starts already in order.
4. **Bet size** (`03-bet-size`):
   - A chip stack and an RTL slider (a real range input); the amount updates live in ₪ and as % of the pot.
   - Green = in the band, yellow = close, red = far.
   - The band is shown after the check.
5. **The decision** (`01-decision`):
   - Swipe right = raise, left = fold, tap = call/check. The label grows in while dragging, with a stamp.
   - Three buttons in tap-only mode, and always for screen readers.
6. **Find the outs**: a compact 13×4 deck. The count and the 2-and-4 rule show after the check.
7. **Match terms** (`06-match`): 5 pairs, a green flash and they disappear. A calm 30 s bar.
8. **Fill the blank** (`05-fill-blank`): drag a word chip into the gap (tapping works too).
9. **Seat at the table** (`02-seat`): 6 seats, with the button and both blinds animated in and the turn direction shown.
10. **Pot odds**: drag the needle on an RTL dial; ±3% counts.
11. **Spot the mistake** (`09-spot-mistake`): the hand is replayed line by line. "עצור!" at the moment of the mistake, then pick what was right.
12. **Speed round** (`18-speed`, `19-speed-end`):
    - A bonus after the lesson: 60 s of preflop swipes, multiplier ×2/×3/×4.
    - No hearts.

### E3 — the feedback loop ✅ (`ExerciseLesson.tsx`, `exercises.css`)
- **One bottom button:** "בדיקה" (off until there is an answer), then "המשך".
- **The sheet slides up** after the check:
  - Green: 10 rotating lines ("יפה!", "בדיוק!", …).
  - Red: "כמעט" plus the right answer.
  - "הנקודה" in one line, and "למה?" opens the rule plus when it differs (`10-sheet-right`, `11-sheet-wrong`).
- **Right answer:** pop (spring), a green flash, 10 ms vibration, a soft "ding".
- **Wrong answer:** a 300 ms shake, a double vibration, a low gentle tone.
- **Combo** (`12-combo`): 3 in a row → a flame on the bar and "3 ברצף!", 5 → the bar glows, and +5 XP per answer while on a combo.
- **Progress bar and exit:** a spring progress bar; ✕ asks "בטוח? תאבד את ההתקדמות בשיעור" (`14-exit`).
- **The bear in the corner:** idle / thinking (while choosing) / happy / disappointed (gently) / celebrating. These are the brand's own renders, with pop and bob transitions; no GIF.
- **Hearts:**
  - Only a wrong *decision* costs one: the swipe, bet size and spot-the-mistake cards. "Never played" players lose no heart for a bet-size miss in lessons 1–3.
  - At 0 hearts: "תרגל כדי להחזיר לב" (`13-hearts-practice`). One right review card = one heart, then the lesson continues; there is no paywall.
- **Celebrations wait:** quest toasts and achievements wait until the lesson is over (they used to cover the lesson header).

### E4 — the lesson end ✅ (`LessonEnd.tsx`)
1. **Score:** the bear celebrates; then XP (counts up), accuracy (a ring fills) and time come in one after the other. 100% → a "שיעור מושלם" badge and light confetti in brand colours (`15-end-score`).
2. **Streak:** the flame with "+1", only on the first lesson of the day (`16-end-streak`).
3. **Daily goal:** the goal ring plus the quests, each with an animated check (`17-end-goal`).
- **Then:** "המשך: שיעור 2", "סבב מהיר בונוס", and share.
- **Limits:** at most three screens; a tap anywhere skips ahead.

### E5 — the path map ✅
- **Units:** "יחידה 1: לא כל יד משחקים" … each with its own colour. The final section is "יחידה 6: הגמר".
- **Node states:**
  - locked (grey), done (gold)
  - available: pulsing, with the bear standing beside it
  - in progress: a green ring with the share of points on the way or settled (`20-map`)
- **Extras** (they never gate the path; `21-map-extras`, `23-chest`, `24-challenge`):
  - A **unit challenge** after each unit: 5 full hands against the bots at the practice table, with a counter in the table header; +30 XP.
  - After units 2 and 4: a **treasure chest** (XP + chips, once) and a **review node** (the spaced-repetition review of the points that are due).
- **Skip icon** on every unit not started (not for beginners): the short check, which gives XP and the streak day.
- **Arrival:** a smooth scroll to the current node, and an **unlock animation** with the "node" sound when you come back from a finished lesson.
- **Header:**
  - Streak (opens the calendar).
  - Hearts and XP open a short explanation.
  - The XP pill has a ring for **today's goal** and says "היום: X XP · היעד: …" (`22-header-tip`).

### E6 — habits ✅
- **Daily goal in onboarding:** chips קל 5 דק׳ / רגיל 10 / רציני 20 on the first card, "רגיל" preselected (`25-onboarding-goal`). A lesson is about 5 minutes.
- **Streak freeze:** earned at 7, 14, … days in a row (once per milestone, max 2), with a toast. It is used up automatically on a missed day (as before).
- **Reminder** (`reminders.ts`, settings → "תזכורת יומית מהדוב"):
  - The player chooses the time, and the lines rotate in the bear's voice with no guilt.
  - When wrapped with Capacitor it is a real local notification.
  - **Limit:** in the browser it only works while the app is open. A web page cannot wake itself without a push server.
- **Daily hand:** the existing daily challenge (the same hand for everyone, shareable).

### E7 — motion, sound, haptics ✅ (see E1)
- **Motion:** every exercise animation uses the tokens; transform/opacity only.
- **Reduced motion:** everything becomes a 100 ms fade; no confetti, no shake. Exercises switch to tap-only.
- **Settings:** a "תרגילים בהקשה בלבד" switch.

### E8 — content ✅
- **Every path lesson** = 12 exercises of ≥ 5 types, built from its own spot types plus the idea's skills (`LESSON_MIX`). Each idea has two lessons, so ≥ 24 exercises per idea.
- **Every answer comes from an engine:** best five, who wins, order, outs, pot odds, seats, and the approved spot bank for decisions and sizes.
- **`npm run build` now runs the unit tests first** (`prebuild`): a stored answer that disagrees with the engine fails the build.
- **Strings:** all of them are full templates with values plus `plural()`.

### The full scripted hands
They moved to Tools → "ידיים מלאות" (practice; they do not complete path nodes). Nothing was deleted.

### Acceptance (2026-12-02)
- **A full 12-card lesson at 390×844** (`smoke-exercises`): no screen where the only action is three text buttons, and every type is answered by touch.
- **Response time:** the sheet appears right after the check. The tests check < 1.5 s end to end; the UI reacts in the same frame (state + CSS).
- **Same numbers everywhere:**
  - Lesson end → path → the next node opens with the animation.
  - XP and hearts are the same on the lesson end, the home and the profile (`smoke-exercises`, `acceptance-usertest`: 10 beginner lessons, the profile = the sum of the lesson summaries).
- **Accessibility:**
  - Reduced motion and tap-only work. Exercise screens pass axe (no serious or critical issues).
  - Screen readers get radio groups and labels for every card.
  - Muting is the existing sound switch.
- **Lighthouse mobile** (simulated 4× CPU, slow 4G, gzip as on surge):
  - Performance **86**, Accessibility **100**.
  - FCP 2.6 s, LCP 3.6 s, TBT 80 ms, CLS 0.008.
  - Without compression (python http.server): 56.
- **Video:** `docs/interactive/lesson-60s.webm`, a 57 s screen recording of a full lesson (`tests/record-video.mjs`).
- **Tests:**
  - 135 unit tests (3 known bugs reported).
  - 20 browser tests, including the new `smoke-exercises` and the updated older ones.
  - The size budget is 223/250 KB.

---

## Final round (fix/final, 2026-12-07)

**Run it:** `npm run build && npm run e2e` (`REPEAT=3` for three runs in a row, `ONLY=text-scan` for one suite). Screenshots go to `tests/e2e/screenshots`.

### Stage 0: e2e suites (`tests/e2e`, Playwright Chromium, 390×844, he-IL)

| Suite | What it checks |
|---|---|
| `persona-new` | onboarding, lesson 1 to the end, "עצור!", one-tap exit, 0 hearts, today, profile |
| `persona-regular` | skip option, 30 table hands with 4 rebuys, side pot, slider max, toast, speed round, daily challenge, daily hand |
| `persistence` | build A → build B with a service worker, IDB restore, empty save, backup, persist denied |
| `invariants` | 20,000 deals and 20,000 table hands (chips conserved), side pot, showdown log, order-hands and who-wins 1,000 each |
| `text-scan` | every screen, innerText plus accessible names (CDP), all the rules in the prompt; **0 findings** |
| `no-crash` | a new player, a seasoned player, broken data; any page or console error = fail |

The suites run in CI after the smoke tests (`npm run e2e`).

### P0

| Item | Fix | Test |
|---|---|---|
| Progress lost between builds | `safeStore.ts`: a stable key plus `pokerbear-schema` v1; `guardedSet` refuses an empty write over progress, including old keys and `.backup`; migrate keeps the original (a `.backup-<time>` copy, never deletes); the SW doesn't touch storage on activate; `persist()` after the first lesson; if it's denied, the backup code is offered once | `persistence` (6/6), unit "final round" |
| order-hands: the answer key doesn't match the cards | the five hands are dealt from one deck (a card could appear in two hands before) | `invariants`: order-hands 1,000 runs |
| Showdown log: a board pair credited to the losers | `playedHand()`: "זוג X על הלוח, קיקר Y" / "שני זוגות על הלוח…", in the log and the badge | `invariants`: winLine plus 3,000 showdowns |

### P1

| Item | Fix | Test |
|---|---|---|
| "המשחק שלי" → "הגדרות" | title, tab and the onboarding line "אפשר לשנות אחר כך בהגדרות" | `text-scan` (a reference to a screen that doesn't exist), smoke tests updated |
| Lesson exit | one tap, no question | `persona-new`: "leaving a lesson takes one tap", smoke-r8 |
| Text at the source | "!." "..", a lone dot, "4פעמים", "+15 XP", "♠ ♥ ♣ ♦" (CSS alt ''), " ,", trailing commas on labels, "א . " (Sep inline font-size 0, aria-label on the day cards, list roles) | `text-scan`: 0 findings |
| "עצור!" | a hand replay in every lesson from part 2; an early tap = "עוד לא…", nothing revealed | `persona-new` lesson 2 |
| "פרס תרגול" toast | top corner at the table, 2.5 s, not over the actions | `persona-regular`: toast |
| 0 hearts | opens in "מצב החזרת לב" | `persona-new`: 0 hearts |
| Wording | "עם מלך ו־9: …" and the duplicate "יש לך אס ומלכה" removed; the ace-queen vs "יוסי" test still passes | unit "final round (wording)" |

### Defaults (as given)
- "כניסה 4 · מעבר לתקציב הערב (3)"
- speed round: 60 s, ×2 at 3 in a row, ×3 at 6
- "ביד אחת ביום" stays
- "בדיקה קצרה ודילוג" in onboarding for anyone who isn't a beginner

### Decisions
- **text-scan, borders between blocks:** the DOM (flatGlue) decides whether two blocks are glued together. Container names in the accessibility tree ("main>", "region>") are filtered out as noise. Controls are read by their computed name.
- **Allowed English:** poker terms, hand codes (AKs, TT, 50BB) and source names (PokerNash, PokerTheory, Substack, WhatsApp).
- **"קיקר":** allowed in the lint only for the showdown line the user asked for.
- **`<title>`** is now Hebrew: "PokerBear — לשחק חכם, לחשוב עמוק".
- **Speed-round multiplier:** the separator inside it is hidden from the eye, so the test strips it.

### Not touched (as asked)
Pot math, side pot, slider, ₪ (10 chips = ₪1), chips breakdown at lesson end, backup code, shop counter, profile title, preflop bubble, "ראשון לדבר", the equity engine, 3-bet to ₪18, the daily challenge (K♠9♠3♦7♣ with A♠4♠ = fold), accounts/Supabase, analytics.

### Old smoke tests updated to the new behaviour
- **smoke-r8, smoke-r9, smoke-exercises:** leaving a lesson takes one tap (no "לצאת מהשיעור?" question).
- **smoke-r13b:** the table toast is at the top; the test now checks that it isn't over the pot line or the action dock. That replaces "not over the seats", per the prompt's requirement.
- **glue-scan (smoke-glue):** the flat reading puts a space at the border of every element that isn't inline. Borders between blocks are checked by flatGlue against what's drawn on screen.
- **smoke-r11:** failed once while two suites ran side by side on the same CPU (2 folds in 900 rounds). It passes 3 times out of 3 when run alone; nothing in the code changed.

- **smoke-r12:** failed in CI because the dock was checked only 5 times. The table loop calls every hand, so the stack runs out, and the loop had no rebuy step, so it waited on the rebuy screen until it timed out. It now taps "חוזרים לשולחן", like smoke-r8.

### Results
- **`REPEAT=3 npm run e2e`:** all 6 suites green in all three runs (31/31 steps each run). text-scan: 0 findings.
- **Smoke tests:** all green.
- **Unit tests:** 252 tests (1 known bug).

### Not done
- Nothing from the prompt is left open.

## Table phone round (fix/table-phone, 2026-12-07)

Build reported: `finala905f69`. Worked autonomously; the defaults from the prompt were taken as written.

| # | Item | Fix | Test |
|---|---|---|---|
| 0.1 | Labels overlap on the felt at 360/390/412 | New e2e `layout.spec` (40 hands per width: all-ins, side pots, showdowns, preflop folds, decisions facing a raise). Every label's box is checked against the *text* of every other label (getBoundingClientRect + text rects), and nothing may leave the screen. A failure saves `layout-fail-*` | `tests/e2e/layout.spec.mjs` |
| 0.2 | "!." after praise, ".." in order-hands, trailing commas ("כללי המשחק החכם", "מלכה ו־10,"), "מדויקת(נפתח…", intro "חכםלומדים", "דיוק 0%, עוד אין נקודות יושבות" | text-scan now reads the raw innerText, the accessibility tree (names + block-border glue in a name) and the DOM text inside one reading unit (`domGlue`), and visits the opening dialog (`#intro`). New rules: `[!?][.,]`, Hebrew glued to "(", 0% next to "עוד אין". On the main build it finds 1,534 problems; on this branch 0 | `tests/e2e/text-scan.spec.mjs`, `textscan.mjs` |
| 0.3 | "SyntaxError: missing ) after argument list · promise" in the debug panel after a build switch | Reproduced exactly: with the SW active, the old tab asks for a screen file of the old build and gets it cut. The clean reload already fixed the app, but the error was written to "התקלה האחרונה". Now a chunk error that the one automatic clean reload is about to fix is kept as *recovered* (`poker-coach-recovered-error-v1`), never in the panel. Only an error the reload could not fix shows there | `no-crash`: "a build switch with an active service worker…" (fails on the main code, passes here) |
| 1.1 | Overlaps on the table | The felt is a grid: top seats, the board with a fixed zone under it (pot banner, winner tags with the hand), then a side seat, you, a side seat. Showdown cards and badges sit inside the seat; edge seats sit inside a 3px gutter | layout.spec |
| 1.1b | (addendum) Cards under the table stack on each other | Under the table is one flex column with a gap: no absolute positions and no negative margins. During a decision there are only two cards: the status line, and one coach card that holds the odds as a line ("30% לנצח · צריך 19%") plus "מה המאמן אומר?" and its answer. Rule cards ("העמדה קובעת…") show only at the end of the hand. The scroll area ends with padding for the safe area and never runs under the action row. While the bet size is being picked, the area under the table steps aside so the confirm button is always on screen | layout.spec `underTable()`: at every decision facing a raise, as is, after "מה המאמן אומר?" and after every "עוד": no two rectangles overlap (between cards and inside a card), every card can be read whole (or scrolled to its end), and nothing lies under the action row |
| 1.2 | "(9-9, 2-2)" breaks in RTL | `WithCodes` (src/HandCode.tsx): every hand code — digits or letters, "(A-A, K-K)", "(6-6-6)" — is wrapped in `<bdi dir="ltr" class="hand-code">`, in the felt labels, the winner tags, the result line, the coach lines, the coach's answer, the status line and the dock line. The PR screenshots showed the result line still turned ("(8-J-J, 8") before this | layout.spec: on every state, any hand code on the table screen outside a `bdi` is a failure |
| 1.3 | Stale coach line above the buttons | When a new decision opens, the previous coach line moves to the hand history (`h.log`) and isn't shown during your turn | existing smoke tests (r13) |
| 1.4 | Odds vs. coach contradiction | Facing a preflop raise, the equity is computed against the raiser's opening range from his seat (a tight range after a re-raise) and labelled "מול טווח ההעלאה של X". When the coach says fold although the chance beats the price, one line explains why (`foldDespite`) | unit test "a fold against a good-looking price says why" |
| 1.5 | "ראשון לדבר" when others already acted | The tag shows the position ("עמדה מוקדמת"); "ראשון לדבר" appears only when no one has acted yet | layout/text-scan screens |
| 1.6 | All-in excess | "195 צ׳יפים חזרו אליך (אף אחד לא השווה)." is added to the result, and the "אול־אין" tag is dropped when chips came back | unit test "the uncalled excess comes back in words"; the 2,000-hand pot test checks the refund note against `h.refunds` |
| 1.7 | Kicker between equal hands | `showdownLabels`: when two shown hands have the same name and different scores, the deciding kickers are named up to the first that differs ("זוג אסים, קיקר מלכה ונסיך" vs "…מלכה ו־9"), in the badge, the winner tag and the result line | unit test with the user's exact example |
| 1.8 | "כללים מהיד הזאת" | Rule hits merge only within the same hand and street, so the summary lists only rules tied to decisions actually made in the hand | existing rule tests |
| 2 | Progress across builds | persistence.spec: (a) a new context with the same storageState (localStorage + IndexedDB) on the new build, like a new tab after closing the browser; (b) an old file that throws a SyntaxError during the switch. In both: XP and chips are kept, no onboarding, and the debug panel is empty | `tests/e2e/persistence.spec.mjs` |
| extra | After you fold, "את\|ה" under the chip piles | The hero's plate keeps its text on one line; the chip piles shrink and clip; the hero row never grows past the seat. The side seats' tilted cards got 6px above them so they never touch the winner tags | layout.spec: a word broken across lines in a plate/badge, text out of its box, and the chip piles are now measured |
| extra | The daily hand scrolls sideways at 360 | Found by smoke-friday on 08.12: the daily hand is seeded by the date, and that day's spot is on the river — 5 board cards + your 2 are wider than 360px. Old, not from this round; the felt row now wraps (your hand goes under the board) | smoke-friday "no horizontal scroll: daily" |
| extra | Crash after "מה המאמן אומר?" | If the hand ended before the flop after the coach was opened, the advice was computed for an empty board and the screen crashed ("משהו השתבש"). The advice now exists only on your turn. Found by the new layout test | layout.spec (opens the coach at every decision facing a bet) |

### Decisions
- **Sep:** the separator's mark (`, . · :`) is drawn by CSS (`::before` + `data-sep`). The reader tree reads it; innerText and copy do not. The space after it stays real text, so no copy reads two words glued. `after` drops the mark when the text before it already ends in `. ! ? … :`.
- **The felt is a grid**, not absolute points. Each seat carries its own bet, badge and dealer button.
- **Range equity:** the raiser's opening range for his seat; after a re-raise, a tight range (big pairs, AK/AQ).
- **Position tag:** "עמדה מוקדמת"; "ראשון לדבר" only when it is literally true.
- **The coach line goes to the history** when the next decision opens.
- **"קיקר" and "השווה"** are allowed in the lint only for the two strings the user wrote ("…, קיקר מלכה ונסיך" and "(אף אחד לא השווה)").
- **Recovered errors:** an old-build file that the one clean reload fixes is not a fault the player met, so it doesn't go to the debug panel. It is kept on the device as "recovered", in its own key.
- **Round 13's "התקלה האחרונה names the file"** now reads the recovered record: the file name is still kept (in `poker-coach-recovered-error-v1`), and the panel stays empty because the reload fixed it.
- **Invariants:** the hand-name check compares the result line with the engine's `showdownLabels` (it was `playedHand`), because equal names with different hands now carry the deciding kicker (item 1.7). The fixed board-pair case ("זוג מלכים על הלוח, קיקר מלכה") still passes.

- **Side pot in layout.spec:** random play doesn't always make one in 40 hands (0 at 360 in two runs), so past 40 hands the test keeps playing, calling every bet, until a side pot shows (at most 120 hands), and asserts it. The PR pictures close a passing achievement toast first; failure pictures do not.

### Older tests updated
- `smoke-r12`: the value in the profile card ends with a space separator (not ". "), so no lone "." is read on its own.
- `smoke-r13`: the chunk item reads the recovered record and checks that the panel key is empty; item 9 reads the separator marks from `data-sep`.
- `smoke-r13b`: the won-pot line got a narrower max width (the pot "bump" animation scales it to 106%, which pushed it off a 360 screen).
- `smoke-glue`: the profile separator is a space.

### CI follow-up (2026-12-08)
Fixes to the tests themselves. The app is unchanged, and no test is skipped or loosened beyond the cause of its own failure.
- `layout.spec`, overlap measure: boxes are clipped by their scroll area. CI reported «result × plate» at hand 70 (360). That result line was scrolled up out of `.gt-info` and hidden, so nothing was actually covered on screen. The off-screen check still uses the full box.
- `layout.spec`, side-pot count: the end of each hand is read again before counting. The text from the start of the loop could be the state before the result line, so a real side pot went uncounted (412: "0 side pots in 120 hands").
- `layout.spec`, seeded table: random play gives a side pot in about 1 hand in 100. Past 40 hands without one, a new player sits at a table where `Math.random` is seeded (seed 6) and calls every bet. The shuffle and the bots' choices are the table's only randomness, so the side pot comes on the 9th hand at 360, 390 and 412.
- `persona-regular`: the table runs on a seeded `Math.random` (seed 3), giving 4 rebuys and a side pot within 30–51 hands.
- `smoke-r14`, kicker check: the regex now accepts a hand type with a comma («לשניהם שני זוגות, שישיות ורביעיות, הקלף הבא…»). The wording is unchanged.
- `smoke-r11`: it takes the rebuy when the player goes bust instead of idling on that screen. `smoke-r13b`: the rebuy loop runs on a time budget.
- `lib.home()`: it waits out the app's one reload after a deploy (ERR_ABORTED).
- Result: all 7 e2e suites passed 3× in a row on the final code. layout had 0 problems at all 3 widths, with a side pot every pass.

### Results (final build)
- Unit: 256 passed.
- e2e: all 7 suites (invariants, persona-new, persona-regular, persistence, text-scan, no-crash, layout) passed 3× in a row; then once more on the final build.
- layout.spec: 360 / 390 / 412, 40 hands each (more until a side pot shows), 0 problems — overlaps on the felt and under the table, at every decision facing a raise, after "מה המאמן אומר?" and after every "עוד", a word broken in a plate, a hand code outside `bdi`.
- text-scan: 0 findings (main: 1,534).
- Smoke (CI's 11): all green on the final build.
- Screenshots (360): `tests/e2e/screenshots/layout-360x780-facing-raise.png`, `…-side-pot.png`, `…-two-pair.png`.

### Not touched (as asked)
Pot and side-pot math (1605 for גדי, 340 for איתי), the slider, ₪, the equity engine itself, strategy content, the previous round's defaults.

## Table phone verify (Hark, 2026-12-08)
Checked by hand on the Vercel preview of fix/table-phone, 14 hands: the overlaps, bdi, kicker, position tag, stale coach and odds-vs-range fixes all hold.
- **Call for less than the bet:** facing 195 with 135 behind, the button said "קריאה (195)" next to a separate "אול־אין (135)". Now, when the call takes your whole stack, there is one button, "קריאה באול־אין (135)", the price line reads "כל ה־135 שלך", and the price % is computed on what you can actually put in (`callAmt`).
- **Status strip vs seat badge:** your own pair plus a pair on the board showed "יש לך זוג תשיעיות (9-9)" while the badge said "שני זוגות". The table now says "…ועוד זוג שישיות (6-6) על הלוח" (`ownPairWithBoard`; the lessons keep the short form).
- **Fold-despite line:** a real separator before it, so the reader doesn't read "יותר.36%".

## The arena (2026-12-21, branch feat/season)
A fifth tab, "זירה". Virtual prizes only; nothing is random or sold, and there is no new tracking or server call.
- **Cups** (`src/arena/cup.ts`): a five-player knock-out at the practice table, 500 chips each, blinds up every 3 hands. Three cups open one after the other, and a weekly cup deals the same cards to everyone (seed = the week). Stars come from decisions only; the place pays chips once a day (weekly: first try). In a cup the coach, the win % and ₪ are hidden. Every move is saved: leaving in the middle of a hand goes back to the same hand.
- **Season** (`src/arena/season.ts`): a calendar month, 12 steps, points = that month's XP. Reached prizes that were not collected are collected for the player next month.
- **Cabinet** and looks: 5 card backs, 6 felts; faces for the players at the table.
- Found on the way: the position line said "כבר שמת 10 צ׳יפים (₪…)" for every blind; in a cup it is now the real amount, in chips.
- Tests: 13 unit tests, `tests/smoke-arena.mjs` (in CI). Results: STATUS.md, 21.12.

### The players, redrawn (2026-12-21)
- Hallel: the flat faces were not good enough; "tougher", then "more human, less robotic". The seven players are
  now rendered 3D people on an anatomical base (MakeHuman, CC0 data), each with his own face, age, hair and clothes,
  and four moods. Everything needed to change one is in `tools/cast` (README there). Nobody real is depicted.
- `src/cast/*.webp`: a full bust for the cards in the cup page, a close-up for the round avatars.
- Phone header at 400 px and less: the logo no longer covers the sound button.

## PokerBear PRO (2026-12-22, branch feat/pro, on top of feat/season)
Audit first (`docs/audit-2026-12-22.md`), then the three gaps it found: no hand history, no analysis of a decision, no numbers.
- **Hand analysis**: after every practice hand, "ניתוח היד": step through the hand, a grade per decision, what each move brings on average, the main mistake.
- **"הניתוח שלי"** (table tab): level by decision quality, VPIP / PFR / AF / WTSD / 3-Bet / Fold to 3-Bet / BB per 100, by position, the last 60 hands. A number is shown only with enough hands behind it.
- **Training room** (practice tab): the player's own mistakes, pay or fold, what does he hold. Questions are dealt and checked by the engine.
- **Engine**: a raise without an amount can no longer be smaller than the legal minimum.
- **Computer**: the table and the coach side by side from 900 px.
- Tests: 9 unit tests, `tests/smoke-pro.mjs` (in CI). Results: STATUS.md, 22.12.

### The board pair, and opponents with ranges (2026-12-22, approved by Hallel)
- **Coach**: `evaluate7` was right; the coach read a pair on the board as the player's. `src/ownHand.ts` separates them, for the coach,
  the smart rules, Friday, the opponents after the flop and the hand analysis. New advice for a board that plays, the low end of a
  straight / flush / full house, and a re-raise before the flop (top hands only).
- **Opponents before the flop**: ranges by seat; limp, call, raise and re-raise are separate; price, size and the raiser's seat count;
  a mix at the edge. Three levels (1 יוסי, רון · 2 דני, אבי, שגיא, הדוד · 3 האלוף). An open over limpers is one blind bigger per limper.
- **First load** went down (247.1 KB): the leak texts moved to `src/leaks.ts`, so the coach is loaded with the table.
- Tests: 9 new unit tests. The two seeded browser tests look for a side pot by paying before the flop and going all-in after it: the
  opponents no longer pay an all-in with anything, so side pots are rarer. The assertions are the same.

## Store app (2026-12-26, branch `feat/store`)
- Hallel asked to prepare the app for the store. Android app with Capacitor 8 (`android/`), target API 36.
- `npm run build:app` builds a version with nothing online: no account, no weekly league, no friends' group, no PokerNash link, no analytics.
  Why: the email sign-in link does not lead back into the app, a friend's group link opens in the browser, and PokerNash settles real money.
- Privacy page (`public/privacy.html`, contact address missing), Hebrew listing, 8 pictures, feature graphic, icon, release guide in `docs/store/`.
- New checks: `tests/smoke-app.mjs`, `scripts/store-check.mjs`, `tests/android-app.mjs` (emulator, GitHub Actions `android`).
