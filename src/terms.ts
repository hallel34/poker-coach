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
  short: string // a few words, shown inline the first times the term appears
  re: string // alternation pattern this term matches in Hebrew text
}

// Order matters: longer / more specific phrases come first, so the
// combined matcher prefers them over their shorter parts.
export const TERMS: TermDef[] = [
  { key: 'blinds', label: 'הימור חובה', def: 'סכום ששני שחקנים חייבים לשים לפני שמחלקים קלפים, כדי שיהיה כסף בקופה מההתחלה. הקטן שם ₪0.50 והגדול שם ₪1.', short: 'הכסף שחייבים לשים לפני החלוקה', re: 'הימורי החובה|הימורים החובה|הימור החובה|בליינדים|בליינד' },
  { key: 'outs', label: 'קלפים שמשפרים אותך', def: 'הקלפים שעוד לא יצאו, ואם אחד מהם יבוא — היד שלך תהפוך לחזקה.', short: 'קלפים שיהפכו את היד שלך לחזקה', re: 'הקלפים שמשפרים|קלפים שמשפרים|הקלפים המשפרים' },
  { key: 'turn', label: 'טרן', def: 'הקלף הרביעי שנפתח על הלוח, אחרי הפלופ (שלושת הקלפים הראשונים).\nהוא משותף לכל השחקנים.\nאחריו יש עוד סבב הימורים.', short: 'הקלף הרביעי שנפתח על הלוח, אחרי הפלופ', re: 'הקלף הרביעי|בטורן|טורן|טרן' },
  { key: 'river', label: 'ריבר', def: 'הקלף החמישי והאחרון שנפתח על הלוח, אחרי הטרן. הוא משותף לכל השחקנים, ואחריו אין עוד קלפים.', short: 'הקלף החמישי והאחרון שנפתח על הלוח', re: 'הקלף החמישי|הקלף האחרון|בריבר|ריבר' },
  { key: 'jack', label: 'נסיך', def: 'הקלף J. בעברית קוראים לו נסיך. הוא גבוה מ־10 ונמוך ממלכה (Q).', short: 'הקלף שבין 10 למלכה', re: 'נסיך' },
  { key: 'showdown', label: 'חשיפה', def: 'בסוף היד, מי שנשארו מראים את הקלפים, והיד הטובה לוקחת את הקופה.', short: 'כשמראים קלפים בסוף היד', re: 'בחשיפה|החשיפה|חשיפה' },
  { key: 'reraise', label: 'העלאה חוזרת', def: 'מישהו כבר העלה, ואתה מעלה מעליו. זה אומר בדרך כלל: יש לי יד חזקה באמת.', short: 'להעלות מעל מי שכבר העלה', re: 'העלאה חוזרת' },
  { key: 'flop', label: 'פלופ', def: 'שלושת הקלפים הראשונים שמניחים על הלוח. הם שייכים לכולם.', short: 'שלושת הקלפים הראשונים על הלוח', re: 'הפלופ|בפלופ|פלופ' },
  { key: 'pot', label: 'קופה', def: 'כל הכסף שכל השחקנים שמו ביד הזאת. מי שמנצח את היד לוקח את הקופה.', short: 'כל הכסף שבאמצע השולחן', re: 'בקופה|הקופה|קופה' },
  { key: 'call', label: 'קריאה', def: 'לשלם את הסכום שהיריב הימר, ולהישאר ביד.', short: 'לשלם כמו היריב ולהישאר', re: 'קריאה' },
  { key: 'raise', label: 'העלאה', def: 'להמר יותר מהסכום ששמו לפניך. היד ממשיכה, אבל במחיר גבוה יותר.', short: 'לשים יותר ממה ששמו לפניך', re: 'העלאה|להעלות|מעלים' },
  { key: 'fold', label: 'קיפול', def: 'לוותר על היד הזאת ולצאת ממנה. הכסף שכבר שמת נשאר בקופה.', short: 'לוותר על היד ולצאת', re: 'קיפול|מקפלים|מקפל|לקפל' },
  { key: 'check', label: 'צ׳ק', def: 'לדלג על התור בלי להמר ובלי לוותר על היד. אפשר רק כשאף אחד לא הימר לפניך בסיבוב הזה.', short: 'לדלג בלי לשים כסף', re: 'צ׳ק|דילג' },
  { key: 'button', label: 'הכפתור', def: 'המקום האחרון שמדבר אחרי שלושת הקלפים הראשונים. המקום הכי טוב בשולחן — רואים מה כולם עשו לפניך.', short: 'המקום שמדבר אחרון', re: 'הכפתור' },
  { key: 'allin', label: 'אול־אין', def: 'לשים את כל הכסף שנשאר לך ביד הזאת.', short: 'לשים את כל הכסף שלך', re: 'אול־אין' },
  { key: 'bluff', label: 'בלוף', def: 'הימור עם יד חלשה, כדי לגרום ליריב לוותר על יד טובה משלך.', short: 'להמר בלי יד כדי שיוותרו', re: 'בלוף' },
  { key: 'trips', label: 'שלישייה', def: 'שלושה קלפים עם אותו מספר, למשל שלושה אסים.', short: 'שלושה קלפים עם אותו מספר', re: 'שלישיית|שלישייה' },
  { key: 'flush', label: 'צבע', def: 'חמישה קלפים מאותו סמל — כולם לב, או כולם עלה, יהלום או תלתן.', short: 'חמישה קלפים מאותו סמל', re: '(?<!שני הקלפים באותו )צבע' },
  { key: 'straight', label: 'רצף', def: 'חמישה קלפים שעולים אחד אחרי השני במספרים, כמו 5, 6, 7, 8, 9.', short: 'חמישה מספרים ברצף', re: 'רצף' },
]

// A term is always a WHOLE word: attached prefix letters (ו/ה/ב/ל/מ/ש/כ) and suffix letters
// ("דילגו", "ההעלאה", "שמקפלים") belong to it. Matching only the core split words in two —
// on screen and in the read-aloud it came out as "דילג ו" and "ה העלאה" (user test 2026-12-01).
const HE = 'א-ת׳'
const COMBINED = new RegExp(TERMS.map(t => `((?<![${HE}])[ובהלמשכ]{0,3}(?:${t.re})[${HE}]*)`).join('|'), 'g')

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

// Terms that appear in any of the given texts, each once, in TERMS order.
export function termsIn(texts: string[]): TermDef[] {
  const found = new Set<string>()
  for (const tx of texts) for (const part of splitTerms(tx)) if (part.term) found.add(part.term.key)
  return TERMS.filter(t => found.has(t.key))
}

// The glossary page is built from every "new word" card (TERMS), plus the longer entries in
// data.ts that have no card. Nothing to keep in sync by hand (user test 2026-12-01, 4.1).
export function buildGlossary(extra: { term: string; plain: string }[]): { term: string; plain: string }[] {
  const fromCards = TERMS.map(t => ({ term: t.label, plain: t.def.replace(/\n/g, ' ') }))
  const have = new Set(fromCards.map(e => e.term))
  const rest = extra.filter(e => !have.has(e.term))
  return [...fromCards, ...rest].sort((a, b) => a.term.localeCompare(b.term, 'he'))
}
