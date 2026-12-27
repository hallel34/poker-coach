import { streakDays, N, tpl } from './hebrew'
// One place for UI strings added from 2026-11-29 on (preparing an English
// version). Existing approved copy moves here gradually, word for word.
// Content (lessons, hands, spots, rules) stays in its data modules.
export const S = {
  tools: {
    nashTitle: 'מנהלים את ערב המשחק?',
    nashSub: 'PokerNash סופר צ׳יפים ומחשב התחשבנות מדויקת',
    privacy: 'מדיניות פרטיות',
    opensOutside: '(נפתח בכרטיסייה חדשה)',
  },
  // the store app has no friends' group (src/friday/Friday.tsx says why)
  fridayInApp: {
    open: "שישה חבר'ה, יד יומית וראש בראש",
    locked: 'ראש בראש ויד יומית · נפתח אחרי השיעור הראשון',
  },
  onboarding: {
    waitNote: 'שאר הכרטיסים (משימות, אתגר השבוע והמסלול) נפתחים אחרי שתי השאלות.',
    step: (n: number, of: number) => `שלב ${n} מתוך ${of}`,
    back: 'חזרה',
    changeLevel: 'לשנות את התשובה הקודמת',
  },
  daily: {
    // round 11 (item 3): the fixed line after the daily challenge's answer — no made-up numbers
    crowd: 'כמה שחקנים בחרו כמוך? את זה לא נדע: התשובות שלך נשארות במכשיר ולא נשלחות לשום מקום, אז אין כאן נתונים של שחקנים אחרים.',
  },
  // 2026-12-22: the few texts of "הניתוח שלי" that screens outside src/pro need
  pro: {
    you: 'אתה',
    entry: 'הניתוח שלי',
    entrySub: 'הרמה שלך, המספרים, וניתוח של כל יד',
    analyse: 'ניתוח היד',
    numbers: 'המספרים והחישוב',
    numbersSub: 'כל מספר, ואיך מגיעים אליו. ההחלטה עצמה נשארת שלך.',
    shortPot: 'ההימור גדול ממה שנשאר לך, ולכן נספר רק החלק בקופה שאפשר לזכות בו.',
    howCount: 'איך מחשבים?',
    pickHand: 'לחיצה על יד בטבלה מציגה את המספרים שלה.',
    winOne: 'לנצח מול יד אקראית אחת',
    winFour: 'לנצח מול 4 ידיים אקראיות',
    lab: 'חדר האימונים',
    labSub: 'לשלם או לקפל, מה הוא מחזיק, והטעויות שלך',
  },
  table: {
    out: 'בחוץ',
    cupResult: 'לתוצאות הגביע',
    // a cup's blinds go up, so the amount is the real one, in chips only; with two left the dealer also posts the small blind
    cupSeat: (pos: string, two: boolean, paid: number): string => (two && pos === 'btn' ? 'הכפתור — ראשון לדבר לפני הפלופ ואחרון אחריו'
      : pos === 'bb' ? `ביג בליינד — כבר שמת ${paid} צ׳יפים` : pos === 'sb' ? `סמול בליינד — כבר שמת ${paid} צ׳יפים` : pos === 'btn' ? 'הכפתור — אחרון לדבר אחרי הפלופ' : pos === 'mp' ? 'עמדה אמצעית' : 'לפני הכפתור'),
    // round 4: say WHO ended it — after a fold the hand may still run to the river without you
    notCounted: 'היד הסתיימה לפני הפלופ, ולכן היא לא נספרת למשימה ולהתקדמות. כדי שיד תיחשב, צריך להישאר בה עד ששלושת הקלפים הראשונים יורדים על השולחן.',
    notCountedFolded: 'קיפלת לפני הפלופ, ולכן היד לא נספרת למשימה. כדי שיד תיחשב, צריך להישאר בה עד הפלופ.',
    // round 4: one unit, both shown — "500 צ׳יפים (₪100)" — like the stacks on the table
    intro: (names: string, chips: number, buyIn: string) => tpl('מולך {names}, כל אחד בסגנון שלו. לכל אחד {chips} צ׳יפים ({buyIn}).\nנתקעת? "מה המאמן אומר?" עוזר בכל החלטה.', { names, chips, buyIn }),
    introLater: (names: string) => tpl('מולך {names}. נתקעת? "מה המאמן אומר?" עוזר בכל החלטה.', { names }),
    // round 4: shown as its own explained toast, so it never reads as a prize for a lost hand
    rewardTitle: 'פרס תרגול',
    reward: '+5 צ׳יפים לחנות, על שנשארת ביד עד הפלופ. הפרס הוא על התרגול, לא על התוצאה של היד.',
    sit: 'שב לשולחן',
    sitAgain: 'חזור לשולחן',
    more: 'עוד',
    less: 'פחות',
    infoArea: 'מה קרה ביד — אפשר לגלול',
  },
  date: {
    placeholder: 'יי/חח/שששש',
    hint: 'בפורמט יום/חודש/שנה, למשל 05/12/2026',
    pick: 'בחירה מלוח שנה',
    invalid: 'התאריך לא תקין. כותבים יום/חודש/שנה.',
  },
  nav: { back: 'חזרה' },
  // weekly table with friends (15.12.2026, League.tsx)
  league: {
    title: 'הטבלה של השבוע',
    you: '(אתה)',
    alone: 'עוד אין חברים בטבלה. שלח קישור לחבר, וכשהוא ייכנס תראו כאן אחד את השני.',
    invite: 'הזמנת חבר',
    added: (nick: string) => tpl('{nick} נוסף לטבלה שלך.', { nick }),
    shareFailed: 'לא הצלחנו להכין את הקישור כרגע. אפשר לנסות שוב בעוד רגע.',
    nickHint: 'החברים רואים אותך בטבלה לפי הכינוי.',
    nickBtn: 'לשנות כינוי',
    guestTitle: 'להתחרות עם החברים?',
    guestSub: 'כל XP שצוברים השבוע נכנס לטבלה עם החברים, וביום ראשון מתחילים מחדש. נכנסים בלחיצה אחת, בלי מייל ובלי סיסמה.',
    invitedTitle: (name: string | null) => (name ? tpl('{name} הזמין אותך לטבלה השבועית', { name }) : 'הזמינו אותך לטבלה השבועית'),
    invitedSub: 'בטבלה רואים מי צבר יותר XP השבוע. נכנסים בלחיצה אחת, בלי מייל ובלי סיסמה.',
    join: 'להיכנס לטבלה',
    haveAccount: 'כבר יש לי חשבון',
    later: 'לא עכשיו',
    prizeTitle: (place: number) => ['זכית במקום הראשון בטבלה!', 'זכית במקום השני בטבלה!', 'זכית במקום השלישי בטבלה!'][place - 1] ?? '',
    prizeSub: (chips: number) => tpl('{chips} לחנות וגביע. השבוע הטבלה מתחילה מחדש.', { chips: N.chip(chips) }),
  },
  // a player who joined the table without an email (Account.tsx)
  guestAccount: {
    sub: 'נכנסת לטבלה בלי מייל. ההתקדמות נשמרת, אבל אפשר להגיע אליה רק מהמכשיר הזה. כדי להמשיך גם ממכשיר אחר, מוסיפים מייל:',
    add: 'להוסיף מייל',
    sent: (email: string) => tpl('שלחנו קישור אישור ל־{email}. לחיצה עליו מחברת את המייל לחשבון, והחברים וההתקדמות נשארים.', { email }),
  },
  consent: {
    title: 'עוזרים לנו לשפר את PokerBear?',
    body: 'אם תסכים, האפליקציה תשלח לנו רק ארבעה דברים: מתי התחלת שיעור, מתי סיימת, אם החלטה הייתה נכונה, ומתי חזרת לאפליקציה. בלי שם, בלי אימייל, בלי הקלטת מסך ובלי מעקב אחרי לחיצות. הנתונים מזוהים במספר אקראי — זה לא אנונימי לגמרי.',
    yes: 'מסכים',
    no: 'לא, תודה',
    policy: 'מה בדיוק נאסף',
    setting: 'לשלוח נתוני שימוש בסיסיים לשיפור PokerBear',
    idTitle: 'המזהה שלך לבקשת מחיקה',
    idHelp: 'זה המספר האקראי שתחתיו נשלחו הנתונים מהמכשיר הזה. כדי לבקש מחיקה, מעתיקים אותו ומצרפים לבקשה.',
    copy: 'העתקה',
    copied: 'הועתק',
    noId: 'עדיין לא נשלחו נתונים מהמכשיר הזה.',
  },
  complete: {
    next: (title: string) => `לשיעור הבא: ${title}`,
    replay: 'לשחק שוב את השיעור',
    home: 'חזרה למסלול',
    answeredRight: 'ענית נכון',
    settleNote: 'נקודה "יושבת" אחרי שתי תשובות נכונות ברצף. הנקודות האלה יחזרו בתרגול ובשיעורים הבאים, עם קלפים אחרים.',
    streakMilestone: (n: number) => `${streakDays(n)}!`,
    streakSub: 'רצף כזה הוא מה שהופך ידע להרגל בשולחן.',
  },
  hearts: {
    outBody: (n: number) => `טעויות הן חלק מהלמידה. כל מה שעשית בשיעור נשמר: ממשיכים מאותה נקודה עם ${N.heart(n)}.`,
    continue: 'להמשיך מאיפה שעצרתי',
    lost: (n: number) => (n === 1 ? 'ירד לב אחד' : `ירדו ${N.heart(n)}`),
  },
  stats: {
    explain: 'דיוק: כמה מההחלטות שלך היו נכונות. נספרות החלטות מהשיעורים, מהתרגול, מהסבב המהיר ומהשולחן. נקודה יושבת: ענית עליה נכון פעמיים ברצף, בשני ימים שונים. טעות מחזירה אותה לתרגול.',
  },
  result: {
    luckyTitle: 'הפעם הצלחת, אבל בטווח הארוך זה עולה כסף',
    luckyBody: 'לקחת את הקופה, אבל ההחלטה לא הייתה הכי טובה. ביד אחת יש גם מזל. מה שנמדד כאן הוא ההחלטה, ולכן לא ירד לב.',
    forgivenSizing: 'בחרת נכון להמר. רק הסכום לא היה מדויק, ובשיעורים הראשונים זה לא עולה לב.',
  },
  seats: {
    button: 'כפתור — האחרון לדבר אחרי הפלופ',
    sb: 'סמול בליינד',
    bb: 'ביג בליינד',
  },
  cards: {
    suit: { s: 'פיק', h: 'לב', d: 'יהלום', c: 'תלתן' } as Record<'s' | 'h' | 'd' | 'c', string>,
    faceDown: 'קלף הפוך',
  },
} as const
