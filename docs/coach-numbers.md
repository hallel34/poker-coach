# "המספרים והחישוב": מאיפה כל מספר (27.12.2026)

הקוד: `src/numbers.ts` (חישוב), `src/Numbers.tsx` (מסך). מופיע בשולחן (לא בגביע), בניתוח היד לכל החלטה, ומתחת לטבלת טווחי הפתיחה.
המסך מציג מספרים ודרך חישוב בלבד. מה לעשות אומר המאמן (`src/coach.ts`), והוא לא השתנה.

| המספר | החישוב | מקור שמולו הושווה |
|---|---|---|
| הסיכוי לנצח | חלוקות אקראיות של הקלפים שלא רואים. בלי קלפי היריבים | חישוב שלנו |
| המחיר | תשלום / (קופה + תשלום) | https://www.pokernews.com/strategy/how-to-calculate-pot-odds-42847.htm |
| המחיר כשההימור גדול מהערימה | מכל שחקן נספר רק עד הסכום ששמת בעצמך | חוקי קופת צד (`splitPots`) |
| הסיכוי להשתפר | קלפים שעוזרים / קלפים שלא ראית; עד הסוף: 1 פחות הסיכוי לפספס פעמיים | https://www.thepokerbank.com/strategy/mathematics/pot-odds/4-2/ |
| קיצור כפול 2 וכפול 4 | הערכה; כפול 4 גבוה מדי עם הרבה קלפים | https://www.deucescracked.com/blog/rule-of-4-and-2-accuracy-exact-outs-data |
| כמה קיפולים הימור צריך | הימור / (קופה + הימור) | https://www.vip-grinders.com/poker-calculators/minimum-defense-frequency-mdf-calculator/ |
| ערימה מול קופה (SPR) | הערימה הקטנה / הקופה. הגבולות (3 ו־10) הם הקיימים באפליקציה; המדריכים חלוקים עליהם | https://www.thepokerbank.com/strategy/concepts/spr/ |
| פגיעה בפלופ | ספירה מדויקת של 19,600 פלופים | https://www.cardplayer.com/rules-of-poker/how-to-play-poker/poker-hands-odds |
| כמה נדירה היד | 6, 4 או 12 מתוך 1,326 | https://www.thepokerbank.com/strategy/mathematics/hand-combinations/ |
