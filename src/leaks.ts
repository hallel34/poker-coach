// The leak texts, apart from coach.ts: applyStakes.ts rewrites their amounts at start, and importing them from the
// coach pulled the whole table coach into the first load.
export type LeakType = 'junk' | 'limp' | 'weak-call-raise' | 'weak-top-pair' | 'folded-draw'

export const LEAK_SUMMARY: Record<LeakType, string> = {
  'junk': 'פתחת עם ידיים חלשות מדי למקום שלך בשולחן',
  'limp': 'נכנסת רק ב־10 צ׳יפים (₪1) בלי להעלות במקום לפתוח או לקפל',
  'weak-call-raise': 'שילמת מול העלאות עם ידיים חלשות',
  'weak-top-pair': 'שילמת ביוקר עם זוג גבוה וקלף שני חלש',
  'folded-draw': 'קיפלת סיכויים טובים במחיר נמוך',
}
export const LEAK_TAKEAWAY: Record<LeakType, string> = {
  'junk': 'פתחת עם יד חלשה מדי למקום שלך בשולחן — ברעיון א׳: מהמקום הזה משחקים רק ידיים חזקות.',
  'limp': 'נכנסת רק ב־10 צ׳יפים (₪1) בלי להעלות במקום לפתוח או לקפל — יד ששווה כניסה שווה העלאה, ויד שלא, מקפלים.',
  'weak-call-raise': 'שילמת מול העלאה עם יד חלשה — מול העלאה, ידיים בינוניות הן כמעט תמיד שנייה.',
  'weak-top-pair': 'שילמת ביוקר עם זוג גבוה וקלף שני חלש — בדיוק המלכודת מרעיון ג׳: מול הימור גדול, הזוג הזה הוא קיפול.',
  'folded-draw': 'קיפלת סיכוי טוב כשהמחיר היה נמוך — ברעיון ה׳: סופרים את הקלפים המשפרים ובודקים את המחיר לפני שמקפלים.',
}
