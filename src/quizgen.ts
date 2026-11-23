import { money, FACTOR } from './stakes'
// Generated quiz questions: numbers are randomized on every draw, so a
// second attempt can never be answered from memory — only from understanding.
import type { QuizQ } from './data'
import { potOddsPct, plainify } from './poker'

// How a quiz string is shown on screen. Generated questions (templateId set)
// are already written in plain Hebrew and carry live numbers that must reach
// the screen byte-for-byte — running them through plainify() once mangled
// "360" into "36 (3 ו־6)0" and turned ₪36/₪360 into near-duplicate options.
// Static questions (from data.ts) may contain bare hand codes, so they still
// get the spelling-out treatment.
export function quizDisplay(q: QuizQ, s: string): string {
  return q.templateId ? s : plainify(s)
}

export interface GenQ { templateId: string; make: () => QuizQ }

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]
const ri = (min: number, max: number, step = 1): number =>
  min + step * Math.floor(Math.random() * (Math.floor((max - min) / step) + 1))

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Build a QuizQ from a correct answer + distractors, with shuffled options.
function build(q0: string, correct0: string, distractors0: string[], why0: string, templateId: string): QuizQ {
  // amounts follow the user's stake level (identity at the ₪50 level)
  const q = money(q0), correct = money(correct0), why = money(why0)
  const distractors = distractors0.map(money)
  const uniq = [...new Set(distractors.filter(d => d !== correct))]
  const opts = shuffle([correct, ...uniq].slice(0, 4))
  return { q, options: opts, answer: opts.indexOf(correct), why, templateId }
}
const pct = (n: number) => `כ־${n}%`

export const GEN_TEMPLATES: GenQ[] = [
  {
    templateId: 'chip-value',
    make: () => {
      const chips = ri(3, 40) * 10
      const shekels = chips / 10
      return build(
        `כמה שווים ${chips} צ׳יפים בשקלים? (כל צ׳יפ שווה 10 אגורות)`,
        `₪${shekels}`,
        [`₪${shekels * 10}`, `₪${shekels / 2}`, `₪${shekels + 5}`],
        FACTOR === 1
          ? `כל צ׳יפ הוא 10 אגורות, כלומר עשירית שקל. לכן מחלקים את מספר הצ׳יפים ב־10: ${chips} צ׳יפים הם ₪${shekels}.`
          : `כל צ׳יפ הוא 10 אגורות במשחק שלך. לכן מכפילים: ${chips} צ׳יפים כפול 10 אגורות הם ₪${shekels}.`,
        'chip-value',
      )
    },
  },
  {
    templateId: 'stack-bb',
    make: () => {
      const stack = ri(20, 120) * 10
      const bb = stack / 10
      return build(
        `יש לך ערימה של ${stack} צ׳יפים. הביג בליינד (הימור החובה הגדול) הוא 10 צ׳יפים. כמה ביג־בליינדים יש לך?`,
        `${bb}`,
        [`${bb * 2}`, `${Math.max(2, Math.floor(bb / 2))}`, `${bb + 10}`],
        `מחלקים את הערימה בגודל הביג בליינד: ${stack} חלקי 10 = ${bb}. המספר הזה אומר כמה "סיבובי חובה" הערימה שלך שווה, והוא קובע כמה מרווח יש לך לשחק.`,
        'stack-bb',
      )
    },
  },
  {
    templateId: 'orbit-cost',
    make: () => {
      const rounds = ri(4, 20)
      const chips = rounds * 15
      return build(
        `בכל סיבוב מלא של השולחן אתה משלם פעם אחת 5 ופעם אחת 10 על ההימורי חובה (הבליינדים) — יחד 15 צ׳יפים. כמה יעלו לך ${rounds} סיבובים?`,
        `${chips} צ׳יפים = ₪${(chips / 10).toFixed(1)}`,
        [`${rounds * 10} צ׳יפים = ₪${rounds}`, `${rounds * 25} צ׳יפים = ₪${(rounds * 2.5).toFixed(1)}`, `${rounds * 5} צ׳יפים = ₪${(rounds / 2).toFixed(1)}`],
        `סיבוב אחד עולה 15 צ׳יפים, אז מכפילים: ${rounds} כפול 15 = ${chips} צ׳יפים. זה מעט מאוד — לכן אין סיבה למהר לשחק ידיים חלשות "כי משעמם".`,
        'orbit-cost',
      )
    },
  },
  {
    templateId: 'pot-odds',
    make: () => {
      const pot = ri(6, 24) * 10 // pot before the bet, e.g. 60..240
      const bet = pick([20, 25, 30, 40, 50, 60, 75])
      const need = potOddsPct(bet, pot + bet) // pot incl. bet, then call
      return build(
        `בקופה יש ${pot} צ׳יפים. יריב הימר ${bet}. כדי להישאר ביד אתה צריך לשים ${bet}. באיזה אחוז מהפעמים היד שלך צריכה לנצח כדי שהקריאה תשתלם?`,
        pct(need),
        [pct(need + 8), pct(Math.max(3, need - 7)), pct(need + 17)],
        `החישוב: מה שאתה שם, חלקי כל מה שיהיה בקופה אחרי הקריאה שלך — ${bet} חלקי (${pot} + ${bet} + ${bet}) = ${need}%. אם היד שלך מנצחת לעיתים קרובות יותר מזה, הקריאה מרוויחה כסף לאורך זמן; אם פחות — היא מפסידה.`,
        'pot-odds',
      )
    },
  },
  {
    templateId: 'outs-pct',
    make: () => {
      const outs = pick([4, 8, 9, 12, 15])
      const toRiver = Math.random() < 0.5
      const ans = toRiver ? outs * 4 : outs * 2
      const drawName = outs === 4 ? 'רצף פנימי (חסר קלף אחד באמצע הרצף)' : outs === 8 ? 'רצף פתוח (רצף שיכול להיסגר משני הצדדים)' : outs === 9 ? 'השלמה לצבע (ארבעה קלפים מאותו צבע, חסר אחד)' : outs === 12 ? 'השלמה לצבע עם עוד אפשרות' : 'השלמה חזקה במיוחד (צבע + רצף)'
      return build(
        `יש לך ${drawName} — ${outs} קלפים בחפיסה משפרים אותך (אלה ה"אאוטים" שלך). מה הסיכוי בערך ${toRiver ? 'לשפר עד הקלף האחרון (עוד שני קלפים יבואו)' : 'לשפר בקלף הבא שיוצא'}?`,
        pct(ans),
        [pct(ans + 10), pct(Math.max(2, ans - 8)), pct(ans + 22)],
        `כלל אצבע פשוט: מכפילים את מספר האאוטים (הקלפים שמשפרים אותך) ב־2 לסיכוי בקלף אחד, וב־4 לסיכוי עד הקלף האחרון. כאן: ${outs} כפול ${toRiver ? 4 : 2} = ${ans}%.`,
        'outs-pct',
      )
    },
  },
  {
    templateId: 'outs-count',
    make: () => {
      const draws: [string, number][] = [
        ['השלמה לצבע — יש לך ארבעה קלפים מאותו צבע וחסר לך אחד כדי להשלים צבע', 9],
        ['רצף פתוח — יש לך ארבעה קלפים ברצף, והרצף יכול להיסגר בקלף גבוה או בקלף נמוך', 8],
        ['רצף פנימי ("בטן") — חסר לך בדיוק קלף אחד באמצע הרצף', 4],
        ['השלמה לצבע וגם רצף פתוח יחד', 15],
      ]
      const [desc, outs] = pick(draws)
      return build(
        `כמה קלפים בחפיסה משפרים אותך (כמה "אאוטים" יש לך)? ${desc}.`,
        `${outs} אאוטים`,
        [`${outs + 4} אאוטים`, `${Math.max(1, outs - 3)} אאוטים`, `${outs + 8} אאוטים`],
        `סופרים את הקלפים שעוד לא יצאו ועושים אותך יד חזקה: ${desc.split(' — ')[0]} נותן ${outs} קלפים כאלה. ככל שיש יותר קלפים משפרים, ככה מותר לשלם יותר כדי להישאר ביד.`,
        'outs-count',
      )
    },
  },
  {
    templateId: 'budget',
    make: () => {
      const entries = ri(2, 5)
      return build(
        `כל כניסה למשחק עולה ₪50. החלטת בבית שזהו, לא קונים יותר מ־${entries} כניסות בערב אחד. מה התקציב הכי גדול שאתה יכול להפסיד הערב?`,
        `₪${entries * 50}`,
        [`₪${entries * 50 + 50}`, `₪${entries * 10}`, `₪${entries * 100}`],
        `מכפילים: ${entries} כניסות כפול ₪50 = ₪${entries * 50}, וזה הסכום הכי גדול שהערב יכול לעלות. מחליטים על זה בבית, בשקט — כי בשולחן, אחרי הפסד, תמיד מתחשק "עוד כניסה אחת כדי להחזיר".`,
        'budget',
      )
    },
  },
  {
    templateId: 'open-size',
    make: () => {
      const mult = pick([2.5, 3])
      const chips = Math.round(10 * mult)
      return build(
        `הביג בליינד הוא 10 צ׳יפים. פתיחה רגילה (ההימור הראשון ביד) היא ${mult} פעמים הביג בליינד. לכמה צ׳יפים פותחים?`,
        `${chips} צ׳יפים`,
        [`${chips - 10} צ׳יפים`, `${chips + 20} צ׳יפים`, `${chips * 2} צ׳יפים`],
        `מכפילים את הביג בליינד: 10 כפול ${mult} = ${chips}. פותחים תמיד באותו גודל, עם יד חזקה וגם עם יד בינונית־טובה — אחרת היריבים ינחשו מה יש לך לפי גודל ההימור.`,
        'open-size',
      )
    },
  },
]

// Draw n generated questions, no repeated template if avoidable.
export function drawGenerated(n: number, pool: GenQ[] = GEN_TEMPLATES): QuizQ[] {
  const order = shuffle(pool)
  const out: QuizQ[] = []
  for (let i = 0; i < n; i++) out.push(order[i % order.length].make())
  return out
}

export function freshVariant(templateId: string): QuizQ | null {
  const t = GEN_TEMPLATES.find(g => g.templateId === templateId)
  return t ? t.make() : null
}
