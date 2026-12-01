# PokerBear Pro: plan only, not built (user test round 2026-12-01, 5.4)

An experienced tester said they would pay ₪30–40 a month for two things:
1. Analysis of hands from their own home game.
2. EV math in shekels.

This is a plan for the owner. Nothing is built, and nothing is charged.

## What the player gets
1. **"היד שלי מהערב".** Enter a hand in under a minute:
   - Seats and position, your two cards, the board street by street.
   - Each action and its amount in ₪ (taps, not typing; the stake level is already known).
   - **Output:**
     - Each of your decisions is marked "נכון / סביר / יקר", with the rule behind it (the same `SPOT_RULES`).
     - Equity at each decision (`equity.ts`, already in the app).
     - The cost of the mistake in ₪.
2. **EV in shekels:**
   - "לשלם ₪6 לקופה של ₪18 עם 9 קלפים שעוזרים: בממוצע +₪1.40 לכל פעם."
   - The same calculator as the cheat sheet, attached to the player's own hand.
3. **A monthly report of my game:**
   - The 3 most expensive leaks in ₪, built from `classifyLeak` (`coach.ts`) over the hands entered.
   - A short weekly practice plan aimed at those leaks.
4. **Hand history:** search by date and by spot, and share one hand with a friend as an image (`share.ts`).

## What already exists and can be reused
- **Hand engine and checks:** `tableEngine.ts` (pot, side pots after the known fix), `equity.ts`, `coach.ts` (`classifyLeak`, `coachAdvice`), `rules.ts`.
- **Accounts and the cloud:** a Pro hand history needs the cloud, and `progress` already syncs JSON.
- **Scaling:** amounts by stake level (`stakes.ts`).

## What needs building (rough order)
1. Hand-entry screen (mobile, RTL, ~45 s per hand), stored locally first.
2. A pure analysis engine `analyzeHand(entry) → decisions[] { verdict, rule, equity, evIls }`, with unit tests on 30+ known hands.
3. The EV display with an honest-uncertainty line ("לפי הנחות על הטווח של היריב").
4. Paywall + store purchase (Play Billing / RevenueCat), behind a flag.
5. Hand history in Supabase (a new table, RLS like `progress`).

## Decisions for the owner (money and wording)
- **Price.** The earlier plan in `PROGRESS.md` says ₪19.90/month and ₪119/year; the tester said ₪30–40. A test is suggested: ₪24.90 vs ₪34.90, 7 days free.
- **What stays free:** the full learning path, the drill and the practice table. Pro = only the player's own hands and the shekel math.
- **Rules.** No promises of winnings, and no real-money play or prizes. Chips in the app stay virtual. The EV figures are explained as an average estimate.
- **A player to check the analysis** before launch (the same reviewer as the content).

## Size
About 3–4 work weeks to an internal test version (hand entry + engine + display, without payment). Payment and the store come on top: the store account and RevenueCat are on the owner's list.
