// Exercises for "כללי המשחק החכם" (2026-12-05). Pure — built on the existing exercise engine
// and its card components (no new UI). Every rule gets at least 2 exercises of different types,
// at least one interactive (drag the word, swipe, chip slider, odds dial, tap the moment, match
// pairs); text-only buttons stay at or under 30% of a lesson. A wrong answer shows the rule's
// common mistake and its "why". Amounts come from the player's blinds (smartMath.ts).
import type { Exercise, ExerciseType, Explanation } from '../exercises/model'
import { interleave, hasAdjacentRepeat, rngFrom, shuffled, pick } from '../exercises/model'
import type { ActKind, DecisionPayload, BetSizePayload, BetSizeAnswer, FillPayload, MatchPayload, MistakePayload, PotOddsPayload, SeatPayload } from '../exercises/gen'
import { seatAnswer, genWhoWins } from '../exercises/gen'
import { parseCards } from '../scenarios'
import { STAKE } from '../stakes'
import type { SmartRule } from './smartRules'
import { RULE_BY_ID, lessonById } from './smartRules'
import { fillAmounts, HEADS_UP_OPEN_POT, potBB, bbAmount, potOddsPct, potOddsRatio, raiseWithLimpersBB, squeezeRangeBB, potShareBand, allInEv, fmtShekels } from './smartMath'

// ---------- the second exercise of every rule ----------
type Swipe = { kind: 'swipe'; situation: string; hero: string; board?: string; pot: number; cost?: number; fold?: string; call?: string; raise?: string; answer: ActKind; point: string }
type Choice = { kind: 'choice'; situation: string; hero?: string; board?: string; pot?: number; options: string[]; point: string } // options[0] is right
type Story = { kind: 'story'; title: string; lines: string[]; mistake: number; options: string[]; point: string } // options[0] is right
type Size = { kind: 'size'; situation: string; hero: string; board?: string; pot: number; band: 'limpers' | 'squeeze' | [number, number]; limpers?: number; open?: number; callers?: number; point: string }
type Odds = { kind: 'odds'; pot?: number; bet?: number; point?: string } // pot (before the bet) and bet in big blinds; none = random
type Seat = { kind: 'seat' }
type Ev = { kind: 'ev' }
export type SecondSpec = Swipe | Choice | Story | Size | Odds | Seat | Ev

export const SECOND: Record<string, SecondSpec> = {
  'PRE-01': { kind: 'seat' },
  'PRE-02': { kind: 'swipe', situation: 'שחקן העלה ל־{bb*3}, ושחקן נוסף עשה קול.\nאתה בביג בליינד.', hero: 'J♣ 5♦', pot: potBB([0.5, 1, 3, 3]), cost: 2, fold: 'קיפול', call: 'קול ({bb*2})', raise: 'ריראייז ל־{bb*12}', answer: 'fold', point: 'J-5 לא באותו צבע מול העלאה וקולר: בסיר מרובה שחקנים היא תיתן זוג חלש, ולכן מקפלים.' },
  'PRE-03': { kind: 'swipe', situation: 'שחקן סולידי מעמדה מוקדמת העלה ל־{bb*5}.\nכולם קיפלו אליך, בביג בליינד.', hero: 'K♠ J♦', pot: potBB([0.5, 1, 5]), cost: 4, fold: 'קיפול', call: 'קול ({bb*4})', raise: 'ריראייז ל־{bb*15}', answer: 'fold', point: 'מול העלאה גדולה מעמדה מוקדמת K-J מהביג בליינד מתקפלת. קול מחוץ לעמדה הוא בדיוק הטעות.' },
  'PRE-04': { kind: 'odds', pot: 3, bet: 1, point: 'מול מיני־רייז צריך להשלים מעט, ולכן מספיק לנצח חלק קטן מהפעמים, וזה מה שמאפשר להגן רחב.' },
  'PRE-05': { kind: 'size', situation: 'שני שחקנים נכנסו ב־{bb} כל אחד.\nאתה בבאטון ורוצה להעלות.', hero: 'A♠ J♣', pot: potBB([0.5, 1, 1, 1]), band: 'limpers', limpers: 2, point: 'בסיס של 3 בליינדים גדולים ועוד אחד לכל לימפר: עם שני לימפרים מעלים לבערך 5 בליינדים גדולים.' },
  'PRE-06': { kind: 'size', situation: 'שחקן העלה ל־{bb*3}, ושחקן נוסף עשה קול.\nאתה בבאטון ועושה סקוויז.', hero: 'Q♠ Q♦', pot: potBB([0.5, 1, 3, 3]), band: 'squeeze', open: 3, callers: 1, point: 'ריראייז רגיל הוא פי 3 מההעלאה; עם קולר אחד מוסיפים עוד 1 עד 2 בליינדים גדולים.' },
  'PRE-07': { kind: 'swipe', situation: 'שחקן שמשלם על הכול העלה ל־{bb*3}.\nאתה בבאטון.', hero: 'Q♥ J♥', pot: potBB([0.5, 1, 3]), cost: 3, fold: 'קיפול', call: 'קול ({bb*3})', raise: 'ריראייז ל־{bb*9}', answer: 'raise', point: 'מול מי שלא מתקפל, ריראייז עם יד טובה כמו Q-J מרוויח מהקולים שלו.' },
  'PRE-08': { kind: 'story', title: 'ריראייז שלא היה לאן להמשיך איתו', lines: ['לכל אחד בשולחן {bb*50}.', 'שחקן מעמדה מוקדמת העלה ל־{bb*3}.', 'אתה בבאטון עם 9♦ 8♦.', 'הבחירה: ריראייז ל־{bb*9}.', 'הוא עשה ריראייז חוזר ל־{bb*25}, ואתה קיפלת.'], mistake: 3, options: ['קול או קיפול, לא ריראייז', 'ריראייז ל־{bb*9}', 'אול־אין מיד'], point: 'עם 9-8 אתה לא מוכן לשים את כל הערימה, אז ריראייז רק בונה סיר שלא תוכל לסיים.' },
  'PRE-09': { kind: 'choice', situation: 'לכולם {bb*100}. עשית ריראייז, והיריב עשה ריראייז רביעי ל־{bb*60}.', hero: 'K♣ K♦', pot: 75, options: ['ממשיכים: קול או אול־אין', 'קיפול, אולי יש לו A-A'], point: 'K-K בעומק של 100 בליינדים גדולים לא מתקפל לפני הפלופ.' },
  'PRE-10': { kind: 'swipe', situation: 'כולם קיפלו אליך בבאטון.\nבביג בליינד יושב שחקן פנאי.', hero: 'K♦ 8♣', pot: potBB([0.5, 1]), cost: 1, fold: 'קיפול', call: 'רק להשלים ({bb})', raise: 'העלאה ל־{bb*3}', answer: 'raise', point: 'שחקן פנאי בבליינדים משחק גרוע אחרי הפלופ, אז מהבאטון פותחים איתו רחב יותר, גם עם K-8.' },
  'PRE-11': { kind: 'swipe', situation: 'שחקן העלה ל־{bb*2}.\nאתה אחריו.', hero: '4♠ 4♥', pot: potBB([0.5, 1, 2]), cost: 2, fold: 'קיפול', call: 'קול ({bb*2})', raise: 'ריראייז ל־{bb*7}', answer: 'call', point: 'מול העלאה זעירה זוג קטן משלם בזול ומשחק על סט.' },

  'BOARD-01': { kind: 'choice', situation: 'פתחת ל־{bb*3}, והביג בליינד עשה קול. זה הפלופ. למי הלוח הזה טוב?', hero: 'A♥ Q♦', board: 'A♠ K♦ 4♣', pot: potBB([3, 3, 0.5]), options: ['למי שהעלה לפני הפלופ, כלומר לך', 'למי שעשה קול'], point: 'A ו־K על הלוח מתאימים לידיים של מי שהעלה.' },
  'BOARD-02': { kind: 'choice', situation: 'פתחת ל־{bb*3} וקיבלת קול. זה הפלופ. למי הלוח הזה טוב?', hero: 'A♣ K♦', board: '6♠ 7♠ 8♦', pot: potBB([3, 3, 0.5]), options: ['למי שעשה קול', 'למי שהעלה, כלומר לך'], point: 'לוח נמוך ומחובר מתאים לידיים של מי שעשה קול.' },
  'BOARD-03': { kind: 'story', title: 'הטרן ששינה את התמונה', lines: ['פתחת עם Q♠ Q♦, והביג בליינד עשה קול.', 'בפלופ 9♠ 4♦ 2♣ הימרת {bb*2}, והוא עשה קול.', 'בטרן 8♠: עכשיו 10-J ו־7-6 של הקולר השתפרו.', 'הבחירה: בט גדול של {bb*8}, כאילו כלום לא השתנה.', 'הוא עשה ריראייז, ונשארת עם החלטה קשה.'], mistake: 3, options: ['להאט: צ׳ק או בט קטן', 'בט גדול של {bb*8}', 'אול־אין'], point: 'הקלף בטרן עזר ליריב ולא לך, ולכן מאטים.' },
  'BOARD-04': { kind: 'swipe', situation: 'שחקן פנאי עשה קול בפלופ, ועכשיו בטרן הוא מהמר {bb*20} לקופה של {bb*20}.', hero: 'A♣ J♦', board: 'J♥ 10♥ 9♥ 2♣', pot: potBB([20, 20]), cost: 20, fold: 'קיפול', call: 'קול ({bb*20})', answer: 'fold', point: 'על J-10-9 עם שלושה לבבות הרבה ידיים מנצחות זוג עליון, וזוג עליון כבר לא חזק.' },
  'BOARD-05': { kind: 'story', title: 'טריפס עם קיקר חלש', lines: ['הלוח 9♠ 9♦ 4♣, ואתה עם 9♥ 5♥.', 'הימרת {bb*3} בפלופ ו־{bb*7} בטרן, והיריב עשה קול.', 'בריבר הוא מהמר {bb*15}.', 'הבחירה: אול־אין של כל הערימה.', 'הוא עשה קול עם 9 וקיקר גבוה ממך.'], mistake: 3, options: ['קול, כמו עם זוג עליון טוב', 'אול־אין', 'קיפול כבר בפלופ'], point: 'טריפס עם קיקר חלש משחקים כמו זוג עליון טוב, לא כמו מפלצת.' },
  'BOARD-06': { kind: 'swipe', situation: 'היריב מהמר {bb*4} לקופה של {bb*8}.', hero: 'A♠ A♦', board: '2♠ 4♦ 5♣', pot: potBB([8, 4]), cost: 4, fold: 'קיפול', call: 'קול ({bb*4})', answer: 'call', point: 'כדי שיהיה לו רצף הוא צריך בדיוק 3-6 או A-3, וזה נדיר. A-A לא מתקפל כאן.' },

  'CBET-01': { kind: 'size', situation: 'פתחת ל־{bb*3}, והביג בליינד עשה קול. בקופה {pot:3+3+0.5}.\nהוא עשה צ׳ק.', hero: 'K♠ Q♣', board: 'A♠ 7♦ 2♣', pot: HEADS_UP_OPEN_POT, band: [0.25, 0.4], point: 'הלוח הזה טוב למי שהעלה: בט קטן של בערך שליש קופה.' },
  'CBET-02': { kind: 'size', situation: 'פתחת ל־{bb*3} והביג בליינד עשה קול. בקופה {pot:3+3+0.5}.\nהוא עשה צ׳ק, והלוח מלא דרואים.', hero: 'A♠ A♦', board: 'J♥ 10♥ 8♣', pot: HEADS_UP_OPEN_POT, band: [0.6, 1], point: 'על לוח רטוב מהמרים גדול, כדי שהדרואים לא יקבלו מחיר זול.' },
  'CBET-03': { kind: 'size', situation: 'פתחת ל־{bb*3} והביג בליינד עשה קול. בקופה {pot:3+3+0.5}.\nהיריב עשה צ׳ק, והלוח מאוד יבש.', hero: 'A♣ K♦', board: 'K♣ 7♦ 2♠', pot: HEADS_UP_OPEN_POT, band: [0.25, 0.4], point: 'על לוח מאוד יבש מהמרים קטן.' },
  'CBET-04': { kind: 'swipe', situation: 'פתחת מעמדה מוקדמת ל־{bb*3}, והבאטון עשה קול.\nאתה ראשון לדבר בפלופ.', hero: 'A♠ K♦', board: '9♦ 8♣ 5♠', pot: potBB([3, 3, 0.5, 1]), call: 'צ׳ק', raise: 'בט {bb*5}', answer: 'call', point: 'מחוץ לעמדה, על לוח שלא פגעת בו, ברירת המחדל היא צ׳ק.' },
  'CBET-05': { kind: 'size', situation: 'בקופה {bb*8}. אתה רוצה להמר בגודל הקבוע שלך.', hero: 'Q♠ Q♥', board: 'J♣ 6♦ 3♠', pot: 8, band: [0.65, 0.85], point: 'הגודל הקבוע: בערך 75% קופה.' },
  'CBET-06': { kind: 'story', title: 'זוג שני וקופה מנופחת', lines: ['פתחת עם 9♥ 8♥, והבאטון עשה קול.', 'הפלופ K♠ 9♦ 4♣: יש לך זוג שני.', 'הבחירה: בט גדול של {bb*7}.', 'הוא עשה קול, ובטרן כבר לא ידעת מה לעשות.'], mistake: 2, options: ['צ׳ק או בט קטן של {bb*2}', 'בט גדול של {bb*7}', 'אול־אין'], point: 'יד בינונית כמו זוג שני מעדיפה צ׳ק או בט קטן.' },
  'CBET-07': { kind: 'story', title: 'כמה היד הזאת שווה?', lines: ['יש לך זוג עליון עם קיקר בינוני.', 'הימרת {bb*10} בפלופ, בלי לחשוב כמה היד שווה.', 'הבחירה: בטרן עוד {bb*25}.', 'בריבר נשארת עם כל הערימה בפנים, ויד בינונית.'], mistake: 2, options: ['לבחור גודל שמכניס בערך את השווי של היד עד הסוף', 'בט של {bb*25}', 'אול־אין'], point: 'קודם שואלים כמה היד שווה, ומכוונים את הגדלים לשם.' },

  'VALUE-01': { kind: 'swipe', situation: 'בפלופ שניכם עשיתם צ׳ק. בטרן שחקן הפנאי שוב עושה צ׳ק.', hero: '8♥ 7♥', board: '8♠ 8♦ 3♣ K♦', pot: 7, call: 'צ׳ק', raise: 'בט {bb*5}', answer: 'raise', point: 'מול שחקן פנאי עם יד חזקה מאוד אתה שם את הכסף בעצמך.' },
  'VALUE-02': { kind: 'swipe', situation: 'היריב עשה קול בפלופ ובטרן, ועכשיו בריבר עשה צ׳ק.', hero: 'A♠ K♥', board: 'K♣ 9♦ 4♠ 2♥ 6♣', pot: 20, call: 'צ׳ק', raise: 'בט {bb*8}', answer: 'raise', point: 'היד שלך מפסידה רק למפלצות שהוא היה מעלה איתן קודם, אז מהמרים לערך.' },
  'VALUE-03': { kind: 'size', situation: 'הריבר מפחיד, ובקופה {bb*20}. יש לך זוג עליון, והיריב עשה צ׳ק.', hero: 'A♦ K♣', board: 'K♠ 10♥ 6♥ 2♣ 9♥', pot: 20, band: [0.33, 0.5], point: 'בריבר מפחיד, שליש עד חצי קופה: גודל שזוגות חלשים יכולים לשלם.' },
  'VALUE-04': { kind: 'swipe', situation: 'הריבר, והיריב עשה צ׳ק אליך.', hero: '7♠ 7♣', board: 'A♠ K♦ Q♣ J♥ 2♦', pot: 12, call: 'צ׳ק', raise: 'בט {bb*6}', answer: 'call', point: 'אף יד גרועה מזוג 7 לא תשלם על הלוח הזה, ולכן עושים צ׳ק.' },
  'VALUE-05': { kind: 'swipe', situation: 'בטרן יריב אגרסיבי מהמר {bb*6} לקופה של {bb*10}.', hero: 'J♠ 10♠', board: '9♠ 8♦ 7♣ 2♥', pot: potBB([10, 6]), cost: 6, fold: 'קיפול', call: 'קול ({bb*6})', raise: 'ריראייז ל־{bb*18}', answer: 'call', point: 'עם הנאטס מול יריב אגרסיבי אפשר פשוט לעשות קול ולתת לו להמשיך להמר.' },
  'VALUE-06': { kind: 'story', title: 'יד בינונית בכל רחוב', lines: ['יש לך A-10 על 10♠ 7♦ 4♣.', 'הבחירה: בט של {bb*5} בפלופ, ועוד {bb*12} בטרן.', 'בריבר הקופה ענקית, ואתה לא יודע אם להמשיך.'], mistake: 1, options: ['צ׳ק בפלופ ובט אחד בטרן', 'בט בכל רחוב', 'אול־אין בפלופ'], point: 'עם יד בינונית לא ממהרים: מכניסים בט אחד, לא שלושה.' },

  'BLUFF-01': { kind: 'swipe', situation: 'הריבר, והיריב עשה צ׳ק אליך.', hero: '4♠ 4♦', board: 'K♣ J♦ 8♠ 6♥ 2♣', pot: 12, call: 'צ׳ק', raise: 'בלאף {bb*8}', answer: 'call', point: 'לזוג 4 יש ערך בשואודאון. בלאף רק יקפל ידיים שאתה ממילא מנצח.' },
  'BLUFF-02': { kind: 'swipe', situation: 'השחקן שמשלם על הכול עשה קול בכל רחוב. בריבר הוא עשה צ׳ק, והדרואו שלך לצבע החמיץ.', hero: '7♠ 6♠', board: 'A♠ 9♠ 3♦ J♣ 2♦', pot: 18, call: 'צ׳ק', raise: 'בלאף {bb*10}', answer: 'call', point: 'מול מי שמשלם על הכול לא מבלפים. מנצחים אותו רק בהימורי ערך: מהמרים עם יד טובה, והוא משלם.' },
  'BLUFF-03': { kind: 'swipe', situation: 'שחקן פנאי עשה צ׳ק בפלופ, וגם בטרן הוא עושה צ׳ק.', hero: '9♣ 9♥', board: 'Q♠ 7♦ 3♣ 2♥', pot: 7, call: 'צ׳ק', raise: 'בט {bb*4}', answer: 'raise', point: 'שחקן פנאי שעשה צ׳ק פעמיים בדרך כלל חלש, ו־9-9 כנראה מובילה.' },
  'BLUFF-04': { kind: 'choice', situation: 'היריב עשה צ׳ק בפלופ. האם היד הזאת היא בלאף טוב כאן?', hero: 'Q♦ J♦', board: 'K♠ 8♦ 3♣', pot: 7, options: ['כן: יש לה דרואו אחורי לצבע ולרצף', 'לא: לבלף עדיף עם יד בלי שום סיכוי'], point: 'בלאף טוב בא מיד שיכולה להשתפר. ל־Q-J באותו צבע יש דרואו אחורי.' },
  'BLUFF-05': { kind: 'story', title: 'מול השחקן הפרוע', lines: ['השחקן הפרוע מהמר {bb*5} בכל פלופ.', 'הפלופ J♣ 6♦ 2♠, ואתה עם 7♥ 6♥.', 'הבחירה: ריראייז בלאף ל־{bb*15}.', 'הוא עשה קול מיד, כרגיל.'], mistake: 2, options: ['קול או קיפול, בלי בלאף', 'ריראייז בלאף', 'אול־אין'], point: 'מול משתולל מפסיקים לבלף ומחכים ליד טובה.' },
  'BLUFF-06': { kind: 'swipe', situation: 'ארבעה שחקנים ראו את הפלופ. כולם עשו צ׳ק אליך.', hero: '6♠ 5♠', board: 'Q♦ 8♣ 4♥', pot: 12, call: 'צ׳ק', raise: 'בלאף {bb*8}', answer: 'call', point: 'בסיר של ארבעה שחקנים מישהו כמעט תמיד מחזיק משהו. בלי יד עושים צ׳ק.' },

  'CALL-01': { kind: 'swipe', situation: 'בריבר שחקן פנאי מהמר {bb*20} לקופה של {bb*20}.', hero: '9♣ 9♥', board: 'K♦ 10♣ 6♠ 3♥ 2♦', pot: potBB([20, 20]), cost: 20, fold: 'קיפול', call: 'קול ({bb*20})', answer: 'fold', point: 'שחקן פנאי שמהמר קופה מלאה כמעט לא מבלף. זוג 9 מתקפל.' },
  'CALL-02': { kind: 'odds', pot: 12, bet: 2, point: 'בט קטן נותן מחיר מצוין: מספיק לנצח מעט פעמים כדי שהקול ישתלם.' },
  'CALL-03': { kind: 'odds' },
  'CALL-04': { kind: 'swipe', situation: 'בריבר היריב מהמר {bb*8} לקופה של {bb*16}. הוא יכול להמר לערך עם K-Q או K-J.', hero: 'A♠ K♦', board: 'K♠ 9♦ 5♣ 3♥ 2♠', pot: potBB([16, 8]), cost: 8, fold: 'קיפול', call: 'קול ({bb*8})', answer: 'call', point: 'היד שלך מנצחת ידיים שהוא היה מהמר איתן לערך, אז עושים קול.' },
  'CALL-05': { kind: 'story', title: 'זוג בינוני שלא השתפר', lines: ['יש לך 8♥ 8♣. הפלופ Q♠ 6♦ 3♣.', 'הוא הימר {bb*3}, ועשית קול.', 'בטרן K♦, והוא מהמר {bb*8}.', 'הבחירה: עוד קול.', 'בריבר הוא מהמר שוב, ואתה תקוע.'], mistake: 3, options: ['קיפול בטרן', 'קול', 'ריראייז'], point: 'זוג בינוני: קול בפלופ, וקיפול בטרן אם לא השתפרת והוא ממשיך.' },
  'CALL-06': { kind: 'swipe', situation: 'שלושה שחקנים בריבר. הראשון מהמר {bb*10}, ואחריך עוד שני שחקנים.', hero: 'Q♣ 10♦', board: 'A♠ Q♦ 7♣ 4♥ 2♠', pot: 28, cost: 10, fold: 'קיפול', call: 'קול ({bb*10})', answer: 'fold', point: 'כשעוד שחקנים צריכים לפעול אחריך, זוג שני הוא תופס בלאף גרוע.' },
  'CALL-07': { kind: 'story', title: 'ריבר ריק ובט ענק', lines: ['יש לך זוג עליון עם קיקר חלש.', 'הריבר 2♣ לא שינה כלום.', 'היריב מהמר {bb*25} לקופה של {bb*20}.', 'הבחירה: קול, כי "יש לי זוג עליון".', 'הוא הראה שני זוגות.'], mistake: 3, options: ['קיפול: בט ענק על ריבר ריק', 'קול', 'ריראייז'], point: 'בט גדול בריבר שלא שינה כלום מגיע בדרך כלל מיד חזקה.' },
  'CALL-08': { kind: 'swipe', situation: 'עשית קול בפלופ, הוא עשה ריראייז בטרן, ועכשיו בריבר הוא מהמר {bb*40}.', hero: 'A♠ A♦', board: '9♥ 8♥ 7♣ 6♥ 2♠', pot: 80, cost: 40, fold: 'קיפול', call: 'קול ({bb*40})', answer: 'fold', point: 'הלוח והפעולה השתנו: A-A כאן הוא רק תופס בלאף מול שחקן שמראה כוח.' },
  'CALL-09': { kind: 'ev' },

  'BLOCK-01': { kind: 'choice', situation: 'דרואו ללב החמיץ, והיריב מהמר {bb*10} בריבר. מבין שתי הידיים עם זוג 9, האם זו תופס בלאף טוב?', hero: '9♣ 8♣', board: 'K♥ 9♥ 5♣ 2♦ 7♠', pot: 30, options: ['כן: אין לה לב, אז היא לא חוסמת את הבלאפים שלו', 'לא: עדיף תופס עם לב'], point: 'הבלאפים שלו מלאים בלבבות. יד בלי לב לא חוסמת אותם.' },
  'BLOCK-02': { kind: 'story', title: 'בלאף עם הדרואו הלא נכון', lines: ['הלוח Q♠ J♠ 4♦ 8♣ 2♥, ואתה עם A♠ 3♠.', 'הדרואו שלך לצבע החמיץ.', 'הבחירה: בלאף, "כי החמצתי".', 'הוא עשה קול עם זוג, כי הדרואים שהיו מתקפלים אצלך ביד.'], mistake: 2, options: ['לבלף רק עם יד שחוסמת את ידיי הקול שלו', 'בלאף עם כל דרואו שהחמיץ', 'אול־אין'], point: 'A♠ 3♠ חוסמת את הדרואים שלו לצבע, ואלה הידיים שהיו מתקפלות.' },
  'BLOCK-03': { kind: 'choice', situation: 'מתי חוסמים חשובים הכי הרבה?', options: ['בריבר, מול בט גדול וטווחים צרים', 'לפני הפלופ, מול לימפ', 'בפלופ, מול בט קטן'], point: 'בריבר הטווחים צרים, וקלף אחד מוריד חלק גדול מהשילובים.' },

  'READ-01': { kind: 'story', title: 'שחקן חדש בשולחן', lines: ['שחקן שלא הכרת התיישב לשולחן.', 'הוא הימר {bb*6} בפלופ.', 'הבחירה: קיפלת יד טובה, "כי הוא נראה רציני".', 'בהמשך התברר שהוא נכנס עם כל יד.'], mistake: 2, options: ['להתייחס אליו כשחקן פנאי עד שיוכיח אחרת', 'לקפל מולו כל יד', 'לבלף אותו בכל יד'], point: 'כשלא בטוחים, מתייחסים לשחקן כשחקן פנאי.' },
  'READ-02': { kind: 'swipe', situation: 'ביד הראשונה של הערב שחקן נכנס ב־{bb}.\nאתה בבאטון.', hero: 'A♣ 9♦', pot: potBB([0.5, 1, 1]), cost: 1, fold: 'קיפול', call: 'רק להשלים ({bb})', raise: 'העלאה ל־{bb*4}', answer: 'raise', point: 'לימפ ביד הראשונה מסמן שחקן פסיבי. מעלים עליו רחב.' },
  'READ-03': { kind: 'story', title: 'מה ראית בשואודאון?', lines: ['בשואודאון שחקן הראה K♣ 9♦, שפתח איתם מעמדה מוקדמת.', 'הבחירה: "סתם יד", והמשכת לחשוב שהוא פותח משם רק ידיים חזקות.', 'שלוש ידיים אחר כך קיפלת מולו יד טובה.'], mistake: 1, options: ['לעדכן: הוא פותח גם כל מה שטוב מ־K-9', 'להתעלם', 'להניח שזה היה בלאף'], point: 'כל שואודאון הוא מידע על כל הטווח של השחקן.' },
  'READ-04': { kind: 'swipe', situation: 'שחקן פנאי עשה קול בפלופ, ועכשיו בטרן עשה ריראייז ל־{bb*24}.', hero: 'A♠ Q♦', board: 'Q♣ 8♦ 4♠ 7♦', pot: 40, cost: 16, fold: 'קיפול', call: 'קול ({bb*16})', answer: 'fold', point: 'שחקן פנאי ישיר: ריראייז בטרן אומר בדרך כלל יד חזקה.' },
  'READ-05': { kind: 'choice', situation: 'שחקן שמהמר לתוכך רק עם יד חזקה מהמר {bb*3} בפלופ. מה עושים עם זוג בינוני?', hero: '8♣ 8♦', board: 'Q♠ 6♦ 3♣', pot: 10, options: ['שמים מעט כסף: קול קטן או קיפול', 'ריראייז גדול', 'קוראים עד הסוף עם כל יד'], point: 'מול הדונק הישיר שמים מעט כסף, ותוקפים כשהוא עושה צ׳ק.' },
  'READ-06': { kind: 'swipe', situation: 'השחקן ממול הפסיד {bb*50} ביד הקודמת, ועכשיו העלה ל־{bb*8}.', hero: 'A♠ J♦', pot: potBB([0.5, 1, 8]), cost: 8, fold: 'קיפול', call: 'קול ({bb*8})', raise: 'ריראייז ל־{bb*24}', answer: 'call', point: 'שחקן בטילט משחק פרוע. עם A-J ממשיכים יותר בקלות מהרגיל.' },
  'READ-07': { kind: 'story', title: 'מחכים לוודאות?', lines: ['בחצי השעה הראשונה שיחקת סולידי והסתכלת.', 'ראית ששחקן מקפל לכל בט המשך, שלוש פעמים ברצף.', 'הבחירה: "עוד מוקדם לדעת", והמשכת לעשות צ׳ק מולו.', 'הוא לקח בחינם עוד שתי קופות.'], mistake: 2, options: ['להתחיל להמר נגדו יותר', 'לחכות לוודאות מלאה', 'לקפל מולו הכול'], point: 'לא צריך ודאות כדי לנצל טעות שחוזרת על עצמה.' },
  'READ-08': { kind: 'story', title: 'השחקן עם משקפי השמש', lines: ['שחקן עם משקפי שמש וכובע הצטרף.', 'הוא מהמר {bb*6}, ואתה עם זוג עליון.', 'הבחירה: קיפלת, "כי הוא נראה מקצוען".', 'בשואודאון של יד אחרת הוא הראה יד חלשה.'], mistake: 2, options: ['לשחק לפי מה שראית ממנו, לא לפי איך שהוא נראה', 'לקפל מול כל מי שנראה מקצוען', 'לבלף אותו'], point: 'לא נותנים קרדיט יתר על מהלכים שלא ראית.' },
  'READ-09': { kind: 'story', title: 'לשים לב', lines: ['שחקן עשה צ׳ק פעמיים, והבלאף שלך עבד.', 'בפעם השנייה זה שוב עבד.', 'בפעם השלישית הוא עשה קול מהר, וראית שהוא שם לב.', 'הבחירה: עוד בלאף, בפעם הרביעית.'], mistake: 3, options: ['להפסיק לבלף אותו', 'עוד בלאף', 'בלאף גדול יותר'], point: 'תשומת לב אומרת לך מתי להפסיק לבלף מול מישהו.' },

  'MIND-01': { kind: 'story', title: 'קול נכון שהפסיד', lines: ['עשית קול נכון בריבר, לפי החשבון.', 'היריב הראה יד חזקה, והפסדת {bb*20}.', 'הבחירה: "מעכשיו לא משלמים בריבר".', 'בערב הבא קיפלת שוב ושוב ידיים טובות.'], mistake: 2, options: ['ההחלטה הייתה טובה. ממשיכים לשחק אותו דבר', 'לא לשלם יותר בריבר', 'לשחק רק ידיים מושלמות'], point: 'שופטים את ההחלטה, לא את התוצאה של יד אחת.' },
  'MIND-02': { kind: 'story', title: 'הרגע של התסכול', lines: ['הפסדת שתי ידיים גדולות ברצף.', 'עכשיו, עם זוג אמצעי, היריב מהמר {bb*10}.', 'הבחירה: אול־אין, "נמאס לי".', 'הוא עשה קול עם יד חזקה.'], mistake: 2, options: ['לעצור: קול או קיפול, בראש שקט', 'אול־אין', 'ריראייז קטן'], point: 'להפוך החלטה של קול או קיפול לאול־אין מתוך תסכול זה טילט. עוצרים.' },
  'MIND-03': { kind: 'story', title: 'אחרי הסיר הגדול', lines: ['הפסדת סיר של {bb*40} בריבר.', 'הבחירה: ישר לחלוקה הבאה, עוד כועס.', 'שלוש ידיים אחר כך הפסדת עוד {bb*20}.'], mistake: 1, options: ['נשימה והפסקה קצרה, ורק אז ממשיכים', 'ישר ליד הבאה', 'להעלות סכומים'], point: 'אחרי הפסד גדול לוקחים הפסקה קצרה לפני שממשיכים.' },
  'MIND-04': { kind: 'story', title: 'K-K נגד A-A', lines: ['הכנסת {bb*100} לפני הפלופ עם K-K.', 'היריב הראה A-A, והפסדת.', 'הבחירה: "שיחקתי גרוע, מעכשיו מקפלים K-K".'], mistake: 2, options: ['זה חלק מהמשחק, לא טעות', 'לקפל K-K מעכשיו', 'לשחק רק A-A'], point: 'כשהכסף היה נכנס בכל מקרה, קולר כמו K-K נגד A-A הוא לא טעות.' },
  'MIND-05': { kind: 'choice', situation: 'שתיים בלילה, אחרי ארבע שעות משחק. בריבר היריב מהמר {bb*20} לקופה של {bb*20}, ויש לך יד בינונית.', hero: 'J♠ J♦', board: 'A♣ K♦ 8♠ 5♥ 3♣', pot: potBB([20, 20]), options: ['משחקים פשוט: מקפלים', 'קריאת גבורה: קול', 'בלאף מתוחכם: ריראייז'], point: 'כשעייפים משחקים פשוט, בלי קריאות גבורה.' },
  'MIND-06': { kind: 'story', title: 'החלטה באמצע הלחץ', lines: ['עם A-Q על Q♣ 8♦ 4♠ הימרת בפלופ, בלי לחשוב על הטרן.', 'בטרן הגיע ריראייז גדול.', 'הבחירה: לחשוב רק עכשיו מה עושים, בלחץ, עם {bb*40} בקופה.'], mistake: 2, options: ['להחליט כבר בפלופ מה תעשה בטרן', 'להחליט כל רחוב מחדש', 'לסמוך על התחושה'], point: 'מתכננים מראש, כדי שהרגש לא יחליט בסיר גדול.' },
  'MIND-07': { kind: 'choice', situation: 'הפסדת {bb*100} בערב אחד, אחרי שלושה ערבים טובים. איך שופטים את המשחק שלך?', options: ['לאורך חודשים, לא לפי ערב אחד', 'לפי הערב הזה בלבד', 'לפי היד הגדולה שהפסדת'], point: 'במשחק חי יש מעט ידיים, ולכן שופטים לאורך חודשים.' },
  'MIND-08': { kind: 'story', title: 'סכומים גבוהים מדי', lines: ['הפסדת {bb*60} בתחילת הערב.', 'הבחירה: עברת לשולחן עם סכומים כפולים, "כדי להחזיר".', 'כל החלטה הרגישה כבדה, והפסדת עוד.'], mistake: 1, options: ['להישאר בסכומים שנוח לך להפסיד', 'להכפיל סכומים', 'לשחק רק ידיים גדולות'], point: 'משחקים בסכומים שנוח להפסיד, כי לחץ על כסף פוגע בהחלטות.' },

  'STUDY-01': { kind: 'story', title: 'אחרי הערב', lines: ['בסוף הערב היו שתי ידיים שבהן לא ידעת מה לעשות.', 'הבחירה: סיפרת לחברים רק על הבד ביט הגדול, ושכחת אותן.', 'בשבוע הבא אותן שתי החלטות חזרו.'], mistake: 1, options: ['לסמן אותן ולעבור עליהן אחר כך', 'לספר רק על הבד ביט', 'לשכוח מהערב'], point: 'מסמנים ידיים שלא היית בטוח בהן ועוברים עליהן אחר כך.' },
  'STUDY-02': { kind: 'story', title: 'החלטה בלי הנתונים', lines: ['בטרן היריב מהמר.', 'הבחירה: החלטת רק לפי שני הקלפים שלך.', 'לא בדקת כמה בקופה, כמה נשאר לכל אחד ומה הוא פתח.'], mistake: 1, options: ['לבדוק קופה, כסף שנשאר וטווחים', 'להחליט לפי הקלפים בלבד', 'להחליט לפי התחושה'], point: 'כל מצב מתחיל בגודל הקופה, הכסף שנשאר והטווחים.' },
  'STUDY-03': { kind: 'story', title: 'מהלך מוזר שניצח', lines: ['שחקן הימר {bb*15} בריבר עם יד שלא ציפית לה, וניצח אותך.', 'הבחירה: אמרת "הוא פשוט גרוע", והמשכת הלאה.', 'ביד דומה הוא עשה את זה שוב.'], mistake: 1, options: ['לשאול: הבט שלו מקפל טובות יותר או מקבל קול מגרועות?', 'לקרוא לו גרוע', 'לא לחשוב על זה'], point: 'במקום לבטל מהלך מוזר, שואלים מה הוא השיג.' },
  'STUDY-04': { kind: 'choice', situation: 'למדת ש"עם זוג קטן משלמים העלאה זעירה". מה הדרך הנכונה לזכור את זה?', options: ['להבין למה: המחיר זול ואתה משחק על סט', 'לשנן את המשפט', 'לשלם עם זוג קטן תמיד'], point: 'כשאתה יודע למה, אתה יודע גם מתי זה לא עובד.' },
  'STUDY-05': { kind: 'story', title: 'הריבר שהציל', lines: ['עשית קול גדול בטרן עם דרואו.', 'הריבר השלים לך, וניצחת.', 'הבחירה: "הקול היה מצוין", בלי לבדוק.'], mistake: 2, options: ['לשאול: ואם הריבר לא היה עוזר?', 'להסיק שהקול היה מצוין', 'לעשות אותו קול תמיד'], point: 'שואלים מה היה קורה בלי המזל.' },
}

// ---------- builders ----------
let seq = 0
const nextId = (t: string) => `${t}-r${++seq}`
const BB = () => STAKE.bb
const F = (s: string) => fillAmounts(s, BB())
const amt = (nbb: number) => bbAmount(nbb, BB())

export function ruleExplanation(r: SmartRule, point?: string): Explanation & { mistake: string; why: string } {
  return { point: point ? F(point) : F(r.example), rule: r.rule, mistake: r.commonMistake, why: r.why }
}

// fill-blank on the rule sentence (or on its "why"): the word is dragged into the gap
export function genRuleFill(r: SmartRule, rng: () => number, onWhy = false, distractors?: string[]): Exercise<FillPayload, string> {
  const text = onWhy ? r.why : r.rule
  const word = onWhy ? r.whyKey : r.key[0]
  const at = text.indexOf(word)
  if (at < 0) throw new Error(`${r.id}: "${word}" is not in the sentence`)
  const wrong = onWhy ? (distractors ?? []) : r.key.slice(1)
  return {
    id: nextId('fill-blank'), type: 'fill-blank', conceptId: r.id, difficulty: 1,
    prompt: onWhy ? `למה? השלם את ההסבר לכלל "${r.title}": גרור את המילה החסרה.` : `השלם את הכלל "${r.title}": גרור את המילה החסרה.`,
    payload: { before: text.slice(0, at), after: text.slice(at + word.length), chips: shuffled([word, ...wrong.slice(0, 3)], rng) },
    answer: word, explanation: ruleExplanation(r),
  }
}

// one match card per lesson: rule titles and their short versions
export function genRuleMatch(rules: SmartRule[], rng: () => number): Exercise<MatchPayload, string[]> {
  const rs = shuffled(rules, rng).slice(0, 5)
  return {
    id: nextId('match-terms'), type: 'match-terms', conceptId: 'rules-match', difficulty: 1,
    prompt: 'התאם כל כלל לתקציר שלו.',
    payload: { pairs: rs.map(r => ({ id: r.id, term: r.title, def: r.short })), seconds: 40 }, answer: rs.map(r => r.id),
    explanation: { point: rs.map(r => `${r.title}: ${r.short}`).join('. ') + '.', rule: 'כל כלל הוא החלטה אחת שחוזרת שוב ושוב בשולחן.' },
  }
}

// "איזה כלל מתאים?": the rule's example, and the lesson's rule titles to choose from (text buttons)
export function genWhichRule(r: SmartRule, lessonRules: SmartRule[], rng: () => number): Exercise<DecisionPayload, string> {
  const others = shuffled(lessonRules.filter(x => x.id !== r.id), rng).slice(0, 2)
  return {
    id: nextId('decision'), type: 'decision', conceptId: r.id, difficulty: 1,
    prompt: 'איזה כלל מתאים למצב הזה?',
    payload: { situation: F(r.example), hero: [], board: [], pot: 0, cost: 0, labels: {}, spotId: r.id, choices: shuffled([r.title, ...others.map(o => o.title)], rng) },
    answer: r.title, explanation: ruleExplanation(r),
  }
}

export function genSecond(r: SmartRule, rng: () => number): Exercise {
  const spec = SECOND[r.id]
  if (!spec) throw new Error(`${r.id}: no second exercise`)
  const cards = (s?: string) => (s ? parseCards(s) : [])
  const base = { conceptId: r.id, difficulty: 2 as const }
  switch (spec.kind) {
    case 'swipe': {
      const labels: Partial<Record<ActKind, string>> = {}
      if (spec.fold) labels.fold = F(spec.fold)
      if (spec.call) labels.call = F(spec.call)
      if (spec.raise) labels.raise = F(spec.raise)
      const cost = spec.cost ? amt(spec.cost) : 0
      return {
        ...base, id: nextId('decision'), type: 'decision', decision: true,
        prompt: `מה עושים? החלק ימינה ל${spec.raise?.startsWith('בט') || spec.raise?.startsWith('בלאף') ? 'בט' : 'העלאה'}${spec.fold ? ', שמאלה לקיפול' : ''}, או הקש ל${cost > 0 ? 'קול' : 'צ׳ק'}.`,
        payload: { situation: F(spec.situation), hero: cards(spec.hero), board: cards(spec.board), pot: amt(spec.pot), cost, labels, spotId: r.id, toCall: cost } satisfies DecisionPayload,
        answer: spec.answer, explanation: ruleExplanation(r, spec.point),
      }
    }
    case 'choice': {
      const opts = spec.options.map(F)
      return {
        ...base, id: nextId('decision'), type: 'decision', decision: true,
        prompt: 'מה נכון כאן? בחר תשובה.',
        payload: { situation: F(spec.situation), hero: cards(spec.hero), board: cards(spec.board), pot: spec.pot ? amt(spec.pot) : 0, cost: 0, labels: {}, spotId: r.id, choices: shuffled(opts, rng) } satisfies DecisionPayload,
        answer: opts[0], explanation: ruleExplanation(r, spec.point),
      }
    }
    case 'story': {
      const opts = spec.options.map(F)
      return {
        ...base, id: nextId('spot-mistake'), type: 'spot-mistake', difficulty: 3,
        prompt: 'הסיפור מתגלגל שורה אחרי שורה. לחץ "עצור!" ברגע של הטעות, ואז בחר מה היה נכון.',
        payload: { title: spec.title, lines: spec.lines.map((t, i) => ({ text: F(t), mistake: i === spec.mistake })), options: shuffled(opts, rng) } satisfies MistakePayload,
        answer: opts[0], explanation: ruleExplanation(r, spec.point),
      }
    }
    case 'size': {
      const step = amt(1)
      const pot = amt(spec.pot)
      let band: BetSizeAnswer
      if (spec.band === 'limpers') {
        const t = raiseWithLimpersBB(spec.limpers ?? 1)
        band = { lo: amt(t - 0.5), hi: amt(t + 1), target: amt(t) }
      } else if (spec.band === 'squeeze') {
        const s = squeezeRangeBB(spec.open ?? 3, spec.callers ?? 1)
        band = { lo: amt(s.lo), hi: amt(s.hi), target: amt(s.mid) }
      } else band = potShareBand(pot, spec.band[0], spec.band[1], step)
      const max = Math.max(Math.ceil((pot * 1.5) / step) * step, band.hi * 2)
      return {
        ...base, id: nextId('bet-size'), type: 'bet-size', decision: true,
        prompt: 'גרור את הצ׳יפים לקופה: כמה להמר כאן?',
        payload: { situation: F(spec.situation), hero: cards(spec.hero), board: cards(spec.board), pot, cost: 0, min: step, max, step, spotId: r.id } satisfies BetSizePayload,
        answer: band, explanation: ruleExplanation(r, spec.point),
      }
    }
    case 'odds': {
      const before = spec.pot ?? pick([4, 6, 8, 10, 12, 16, 20], rng)
      const betBB = spec.bet ?? Math.max(1, Math.round(before * pick([1 / 4, 1 / 3, 1 / 2, 3 / 4, 1], rng)))
      const pot = amt(before) + amt(betBB), call = amt(betBB)
      const need = potOddsPct(pot, call)
      return {
        ...base, id: nextId('pot-odds'), type: 'pot-odds',
        prompt: `בקופה ${fmtShekels(pot)}, כולל הבט של היריב. כדי להישאר צריך לשים ${fmtShekels(call)}. גרור את המחוג: כמה אחוז מהפעמים צריך לנצח?`,
        payload: { pot, call } satisfies PotOddsPayload, answer: need,
        explanation: { ...ruleExplanation(r, spec.point), point: `${fmtShekels(call)} מתוך קופה של ${fmtShekels(pot + call)} אחרי הקול: צריך לנצח לפחות ${need}% מהפעמים (הקופה נותנת ${potOddsRatio(pot, call)}).${spec.point ? ` ${spec.point}` : ''}` },
      }
    }
    case 'seat': {
      const payload: SeatPayload = { seats: 6, button: Math.floor(rng() * 6), ask: 'best-medium' }
      return {
        ...base, id: nextId('seat-pick'), type: 'seat-pick', difficulty: 1,
        prompt: 'איפה הכי טוב לשבת עם יד בינונית? הקש על הכיסא.', payload, answer: seatAnswer(payload),
        explanation: ruleExplanation(r, 'הכפתור מדבר אחרון אחרי הפלופ, ורואה מה כולם עשו.'),
      }
    }
    case 'ev': {
      // a big all-in: the pot you would win × your chance − the call. Never a tie at zero.
      for (let k = 0; k < 50; k++) {
        const potBefore = pick([40, 50, 60, 80], rng), callBB = pick([30, 40, 50], rng), eq = pick([30, 35, 40, 45, 50, 55], rng)
        const potToWin = amt(potBefore) + amt(callBB), call = amt(callBB)
        const ev = allInEv(potToWin, eq, call)
        if (Math.abs(ev) < amt(2)) continue
        const good = ev > 0
        return {
          ...base, id: nextId('decision'), type: 'decision', decision: true,
          prompt: 'מה עושים? החלק שמאלה לקיפול, או הקש לקול.',
          payload: { situation: `היריב דחף את כל הערימה. בקופה ${fmtShekels(amt(potBefore))}, ואתה צריך לשלם ${fmtShekels(call)}. הסיכוי שלך לנצח: ${eq}%.`, hero: [], board: [], pot: amt(potBefore), cost: call, labels: { fold: 'קיפול', call: `קול (${fmtShekels(call)})` }, spotId: r.id, toCall: call } satisfies DecisionPayload,
          answer: (good ? 'call' : 'fold') as ActKind,
          explanation: { ...ruleExplanation(r), point: `${fmtShekels(potToWin)} כפול ${eq}% פחות ${fmtShekels(call)} = ${good ? '' : 'מינוס '}${fmtShekels(Math.abs(Math.round(ev)))} בממוצע, ולכן ${good ? 'קול' : 'קיפול'}.` },
        }
      }
      throw new Error('no deal for ev')
    }
  }
}

export const SECOND_TYPE: Record<SecondSpec['kind'], ExerciseType> = { swipe: 'decision', choice: 'decision', story: 'spot-mistake', size: 'bet-size', odds: 'pot-odds', seat: 'seat-pick', ev: 'decision' }
// text-only buttons (a list of sentences to tap) — kept at or under 30% of a lesson
export const isTextOnly = (ex: Exercise) => ex.type === 'decision' && !!(ex.payload as DecisionPayload).choices

// ---------- a lesson: 3–5 rules, 10–15 exercises ----------
export const MIN_EXERCISES = 10, MAX_EXERCISES = 15, MAX_TEXT_SHARE = 0.3
export function buildRuleLesson(lessonId: string, seed: number = Date.now()): Exercise[] {
  const lesson = lessonById(lessonId)
  if (!lesson) throw new Error(`no rule lesson ${lessonId}`)
  const rng = rngFrom(seed)
  const rules = lesson.rules.map(id => RULE_BY_ID[id])
  const out: Exercise[] = []
  for (const r of rules) { out.push(genRuleFill(r, rng)); out.push(genSecond(r, rng)) }
  out.push(genRuleMatch(rules, rng))
  // round 8: every unit also reads hands — one "מי מנצח?" dealt from one deck, answered by the evaluator
  out.push(genWhoWins(rng))
  // fill up to 10: "which rule fits?" while text stays ≤ 30%, else a "why" sentence to complete
  const whyWords = rules.map(r => r.whyKey)
  let k = 0
  while (out.length < MIN_EXERCISES && k < rules.length * 2) {
    const r = rules[k % rules.length]
    const text = out.filter(isTextOnly).length
    const fills = out.filter(e => e.type === 'fill-blank').length
    if (k < rules.length && (text + 1) / MIN_EXERCISES <= MAX_TEXT_SHARE + 1e-9) out.push(genWhichRule(r, rules, rng))
    else if (fills < MIN_EXERCISES / 2) out.push(genRuleFill(r, rng, true, shuffled(whyWords.filter(w => w !== r.whyKey && !r.why.includes(w)), rng)))
    k++
  }
  let plan = interleave(out, rng)
  for (let t = 0; t < 30 && hasAdjacentRepeat(plan); t++) plan = interleave(out, rng)
  return plan.slice(0, MAX_EXERCISES)
}

// the retry of a missed rule exercise: the same exercise kind for the same rule (new numbers
// where the rule has them, new order of the words and options)
export function ruleVariant(ex: Exercise, seed: number): Exercise {
  const rng = rngFrom(seed)
  const r = RULE_BY_ID[ex.conceptId]
  const keep = (e: Exercise): Exercise => ({ ...e, variantOf: ex.variantOf ?? ex.id })
  if (ex.conceptId === 'rules-match') {
    const ids = (ex.payload as MatchPayload).pairs.map(p => p.id)
    return keep(genRuleMatch(ids.map(id => RULE_BY_ID[id]), rng))
  }
  if (!r) return keep({ ...ex, id: nextId(ex.type) })
  if (ex.type === 'fill-blank') {
    const onWhy = (ex.answer as string) === r.whyKey && !r.rule.includes(r.whyKey)
    const chips = (ex.payload as FillPayload).chips.filter(c => c !== ex.answer)
    return keep(genRuleFill(r, rng, onWhy, chips))
  }
  if (isTextOnly(ex) && ex.prompt.startsWith('איזה כלל')) {
    const titles = (ex.payload as DecisionPayload).choices!.filter(t => t !== r.title)
    const others = titles.map(t => Object.values(RULE_BY_ID).find(x => x.title === t)!).filter(Boolean)
    return keep(genWhichRule(r, [r, ...others], rng))
  }
  return keep(genSecond(r, rng))
}
export const isRuleExercise = (ex: Exercise) => ex.conceptId === 'rules-match' || ex.conceptId in RULE_BY_ID
// the rules an answer counts for (a match card counts for each rule on it)
export function rulesOfExercise(ex: Exercise): string[] {
  if (ex.conceptId === 'rules-match') return (ex.payload as MatchPayload).pairs.map(p => p.id)
  return ex.conceptId in RULE_BY_ID ? [ex.conceptId] : []
}
