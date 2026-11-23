// Tap-to-define terms for the lesson player (pure logic, unit-tested).
// The lesson renders situation text and action labels through splitTerms:
// every matched term becomes tappable and opens a one-line plain-Hebrew
// definition in a popup — without leaving the lesson. Definitions follow
// the same plain style as the rest of the app: no jargon inside the
// explanation itself, amounts always in shekels.
export interface TermDef {
  key: string
  label: string // the word shown as the popup title
  def: string // one plain sentence
  re: string // alternation pattern this term matches in Hebrew text
}

// Order matters: longer / more specific phrases come first, so the
// combined matcher prefers them over their shorter parts.
export const TERMS: TermDef[] = [
  { key: 'blinds', label: 'הימור חובה', def: 'סכום ששני שחקנים חייבים לשים לפני שמחלקים קלפים, כדי שיהיה כסף בקופה מההתחלה. הקטן שם ₪0.50 והגדול שם ₪1.', re: 'הימורי החובה|הימורים החובה|הימור החובה|בליינדים|בליינד' },
  { key: 'outs', label: 'קלפים שמשפרים אותך', def: 'הקלפים שעוד לא יצאו, ואם אחד מהם יבוא — היד שלך תהפוך לחזקה.', re: 'הקלפים שמשפרים|קלפים שמשפרים|הקלפים המשפרים' },
  { key: 'turn', label: 'הקלף הרביעי', def: 'הקלף הרביעי שמניחים על הלוח, אחרי שלושת הראשונים.', re: 'הקלף הרביעי|בטורן|טורן' },
  { key: 'river', label: 'הקלף האחרון', def: 'הקלף החמישי והאחרון שמניחים על הלוח. אחריו אין עוד קלפים.', re: 'הקלף החמישי|הקלף האחרון|בריבר|ריבר' },
  { key: 'reraise', label: 'העלאה חוזרת', def: 'מישהו כבר העלה, ואתה מעלה מעליו. זה אומר בדרך כלל: יש לי יד חזקה באמת.', re: 'העלאה חוזרת' },
  { key: 'flop', label: 'פלופ', def: 'שלושת הקלפים הראשונים שמניחים על הלוח. הם שייכים לכולם.', re: 'הפלופ|בפלופ|פלופ' },
  { key: 'pot', label: 'קופה', def: 'כל הכסף שכל השחקנים שמו ביד הזאת. מי שמנצח את היד לוקח את הקופה.', re: 'בקופה|הקופה|קופה' },
  { key: 'call', label: 'קריאה', def: 'לשלם את הסכום שהיריב הימר, ולהישאר ביד.', re: 'קריאה' },
  { key: 'raise', label: 'העלאה', def: 'להמר יותר מהסכום ששמו לפניך. היד ממשיכה, אבל במחיר גבוה יותר.', re: 'העלאה|להעלות|מעלים' },
  { key: 'fold', label: 'קיפול', def: 'לוותר על היד הזאת ולצאת ממנה. הכסף שכבר שמת נשאר בקופה.', re: 'קיפול|מקפלים|מקפל|לקפל' },
  { key: 'check', label: 'צ׳ק', def: 'לדלג על התור בלי להמר ובלי לוותר על היד. אפשר רק כשאף אחד לא הימר לפניך בסיבוב הזה.', re: 'צ׳ק|דילג' },
  { key: 'button', label: 'הכפתור', def: 'המקום האחרון שמדבר אחרי שלושת הקלפים הראשונים. המקום הכי טוב בשולחן — רואים מה כולם עשו לפניך.', re: 'הכפתור' },
  { key: 'allin', label: 'אול־אין', def: 'לשים את כל הכסף שנשאר לך ביד הזאת.', re: 'אול־אין' },
  { key: 'bluff', label: 'בלוף', def: 'הימור עם יד חלשה, כדי לגרום ליריב לוותר על יד טובה משלך.', re: 'בלוף' },
  { key: 'trips', label: 'שלישייה', def: 'שלושה קלפים עם אותו מספר, למשל שלושה אסים.', re: 'שלישיית|שלישייה' },
  { key: 'flush', label: 'צבע', def: 'חמישה קלפים מאותו סמל — כולם לב, או כולם עלה, יהלום או תלתן.', re: '(?<!שני הקלפים באותו )צבע' },
  { key: 'straight', label: 'רצף', def: 'חמישה קלפים שעולים אחד אחרי השני במספרים, כמו 5, 6, 7, 8, 9.', re: 'רצף' },
]

const COMBINED = new RegExp(TERMS.map(t => `(${t.re})`).join('|'), 'g')

export interface TextPart { text: string; term?: TermDef }

// Split a plain string into plain parts and term parts. Joining the
// `text` of all parts always gives back the original string.
export function splitTerms(text: string): TextPart[] {
  const parts: TextPart[] = []
  let last = 0
  COMBINED.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = COMBINED.exec(text)) !== null) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) })
    const gi = m.slice(1).findIndex(g => g !== undefined)
    parts.push({ text: m[0], term: TERMS[gi] })
    last = m.index + m[0].length
    if (m[0].length === 0) COMBINED.lastIndex++
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
