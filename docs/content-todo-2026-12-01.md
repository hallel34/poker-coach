# Poker content to check — user test round 2026-12-01

Marked **TODO for a player's check**. Nothing here has been changed: strategy content changes
only with the owner's approval. Each item lists where it is and what is being asked.

| # | Where | What the testers said | Proposal (not applied) |
|---|---|---|---|
| 1 | `src/scenarios.ts`: actions "העלאה ל־₪18" (lines ~575, 951, 1014, 1185, 1194) | A 3-bet to ₪18 at ₪1/₪2 with ₪100. In a live home game people usually raise to ₪25–35. | Decide whether the size should fit live play (≈ 4× the raise in position, 5× out of position). The pinned c7 text is not touched. |
| 2 | The K4-suited fold on the button when 22% is needed | Maybe too tight. | **Not found in the hand bank by search.** The closest is `e7` (Q♠J♠ flush draw, "המחיר דורש כ־22%", answer: call). Please send a screenshot of the spot. |
| 3 | `b8` (A♦ 9♣, type `value-raise-ace-late`) vs the rule in `src/rules.ts` "אס עם 10 ומעלה … מעלים" | The hand plays A-9, the rule says 10 and up. | Either the rule says "אס עם 9 ומעלה" for the last seat against one limper, or b8 gets A-10. |
| 4 | The skip test, question 4: "בקופה: ₪7" while the actions add up to ₪8–9 | The pot is written by hand. | A new test computes every drill pot from its actions (preflop: blinds + every ₪1 call + the raise; postflop: the pot in the text = pot or pot − the bet). It found **`a9`** (big blind, three players called ₪1: the pot is ₪4.50, written as ₪3.50); a9 is reported as a known bug until approved. The test found no "₪7" mismatch in the drill bank, so please send a screenshot of question 4. |

Already done in this round (wording only, same meaning):
- The "לא מוציא אף אחד" explanations now read "הימור של ₪2 קטן מדי: אף אחד לא מוותר בגללו".
- `dont-limp-premium`: the "מתי זה אחרת: אין יוצא מן הכלל" line is removed; the field is hidden when a rule has no real exception.
