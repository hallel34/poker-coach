import { streakDays } from './hebrew'
// One place for UI strings added from 2026-11-29 on (preparing an English
// version). Existing approved copy moves here gradually, word for word.
// Content (lessons, hands, spots, rules) stays in its data modules.
export const S = {
  tools: {
    nashTitle: 'מנהלים את ערב המשחק?',
    nashSub: 'PokerNash סופר צ׳יפים ומחשב התחשבנות מדויקת',
    opensOutside: '(נפתח בכרטיסייה חדשה)',
  },
  onboarding: {
    waitNote: 'שאר הכרטיסים (משימות, אתגר השבוע והמסלול) נפתחים אחרי שתי השאלות.',
    step: (n: number, of: number) => `שלב ${n} מתוך ${of}`,
    back: 'חזרה',
    changeLevel: 'לשנות את התשובה הקודמת',
  },
  table: {
    notCounted: 'היד הסתיימה לפני הפלופ, ולכן היא לא נספרת למשימה ולהתקדמות. כדי שיד תיחשב, צריך להישאר בה עד ששלושת הקלפים הראשונים יורדים על השולחן.',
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
    streakMilestone: (n: number) => `${streakDays(n)}!`,
    streakSub: 'רצף כזה הוא מה שהופך ידע להרגל בשולחן.',
  },
  hearts: {
    outBody: (n: number) => `טעויות הן חלק מהלמידה. כל מה שעשית בשיעור נשמר: ממשיכים מאותה נקודה עם ${n} לבבות.`,
    continue: 'להמשיך מאיפה שעצרתי',
  },
  seats: {
    button: 'כפתור (D) — האחרון לדבר אחרי הפלופ',
    sb: 'סמול בליינד',
    bb: 'ביג בליינד',
  },
  cards: {
    suit: { s: 'פיק', h: 'לב', d: 'יהלום', c: 'תלתן' } as Record<'s' | 'h' | 'd' | 'c', string>,
    faceDown: 'קלף הפוך',
  },
} as const
