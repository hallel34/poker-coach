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

## Tests
81 unit tests · smokes: smoke-v6, smoke-hands, smoke, ten-check, smoke-journey, smoke-p0 — all green.

## Next: Stage 2 (P1 polish) — in code, no outside accounts needed.

## Needs you (manual / decisions) — before Stage 3+
- Firebase project (Analytics, Crashlytics, Auth, Firestore, Remote Config): create it and share the web
  config; choose the data region.
- Google Play developer account (personal accounts: closed test 14 days with 12+ testers).
- RevenueCat account + Play Billing products (pro_monthly ₪19.90, pro_yearly ₪119, 7-day trial).
- Domain (instead of surge.sh) — needed for App Links and the privacy/terms pages.
- Android signing key (upload key) — kept by you, never in the repo.
