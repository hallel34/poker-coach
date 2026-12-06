// Round 5: a short explanation the FIRST time a poker word shows up in a lesson
// ("קול = משלמים כדי להישאר"). Pure, unit-tested. Whole words only: Hebrew prefix letters
// (ו/ה/ב/ל/מ/ש/כ) may come before the word, no letter after it.
export interface Jargon { key: string; word: string; short: string; re: string }
export const JARGON: Jargon[] = [
  { key: 'bigblind', word: 'ביג בליינד', short: 'מי שיושב שני אחרי הכפתור ושם את הימור החובה הגדול', re: 'ביג בליינד' },
  { key: 'smallblind', word: 'סמול בליינד', short: 'מי שיושב מיד אחרי הכפתור ושם את הימור החובה הקטן', re: 'סמול בליינד' },
  { key: 'call', word: 'קול', short: 'משלמים כדי להישאר', re: 'קול' },
  { key: 'reraise', word: 'ריראייז', short: 'מעלים מעל מי שכבר העלה', re: 'ריראייז' },
  { key: 'squeeze', word: 'סקוויז', short: 'ריראייז אחרי העלאה ושחקן ששילם', re: 'סקוויז' },
  { key: 'bet', word: 'בט', short: 'הימור, כשאף אחד עוד לא הימר ברחוב הזה', re: 'בט' },
  { key: 'check', word: 'צ׳ק', short: 'לא מהמרים ונשארים ביד', re: 'צ׳ק' },
  { key: 'draw', word: 'דרואו', short: 'יד שעוד חסר לה קלף כדי להיות חזקה', re: 'דרואו|דרואים' },
  { key: 'button', word: 'באטון', short: 'הכפתור: המקום שמדבר אחרון אחרי הפלופ', re: 'באטון' },
  { key: 'kicker', word: 'קיקר', short: 'הקלף השני שלך, שמכריע כשלשניים יש אותו זוג', re: 'קיקר' },
  { key: 'set', word: 'סט', short: 'שלישייה עם זוג שבידך וקלף אחד מהלוח', re: 'סט' },
  { key: 'showdown', word: 'שואודאון', short: 'בסוף היד מראים קלפים, והיד הטובה לוקחת', re: 'שואודאון' },
  { key: 'limper', word: 'לימפר', short: 'שחקן שרק השלים לביג בליינד בלי להעלות', re: 'לימפר|לימפרים' },
  { key: 'caller', word: 'קולר', short: 'שחקן ששילם את ההעלאה', re: 'קולר|קולרים' },
]
const RX = JARGON.map(j => new RegExp(`(?<![א-ת׳])[ובהלמשכ]{0,2}(?:${j.re})(?![א-ת׳])`))
// the words in these texts, in list order, each once (multi-word terms first, so "ביג בליינד" wins)
export function jargonIn(texts: string[]): Jargon[] {
  const all = texts.join('\n')
  return JARGON.filter((_, i) => RX[i].test(all))
}
// every string inside an exercise (prompt, story, labels, options), to look for words in
export function textsOf(x: unknown): string[] {
  const out: string[] = []
  const walk = (v: unknown) => { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk) }
  walk(x)
  return out
}
