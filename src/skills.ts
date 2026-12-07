// Per-spot-type skill view (Changes 3+4): plain-Hebrew names for every
// spot-type and a status derived from the EXISTING mastery data (spotOf).
// No second stats system: nothing here is stored.
import type { IdeaId } from './scenarios'
import { spotTypesOfIdea } from './scenarios'
import type { TrainerProgress } from './mastery'
import { spotOf, isSettled } from './mastery'
import { N } from './hebrew'

// One short line per spot-type: the situation, then what to do. No amounts
// (they would need stake scaling) and no poker jargon.
export const SPOT_LABEL: Record<string, string> = {
  // select
  'fold-junk-first': 'יד חלשה מהמקום הראשון — מקפלים',
  'weak-ace-vs-raise': 'אס עם קלף נמוך מול העלאה — מקפלים',
  'open-premium-first': 'יד מובילה מהמקום הראשון — מעלים',
  'open-pair-late': 'זוג קטן מהמקום האחרון — מעלים',
  'raise-dont-limp': 'יד טובה — מעלים, לא נכנסים רק בשקל',
  'play-suited-late': 'יד בינונית מהמקום האחרון — משחקים',
  'bb-free-check': 'כבר שילמת את השקל — רואים פלופ בחינם',
  'fold-suited-early': 'אותו צבע לא הופך יד חלשה לטובה',
  // raise
  'raise-over-limpers': 'כמה נכנסו רק בשקל — מעלים עם יד חזקה',
  'premium-reraise': 'זוג גבוה מול העלאה — מעלים מעליו',
  'dont-limp-premium': 'זוג גבוה — פותחים בהעלאה',
  'cheap-pair-vs-limpers': 'זוג קטן כשכמה כבר בפנים — נכנסים בשקל',
  'size-matters': 'העלאה צריכה להיות גדולה מספיק כדי לעלות להם כסף',
  'fold-junk-over-limpers': 'כסף בקופה לא הופך יד חלשה לטובה',
  'value-raise-ace-late': 'אס טוב מהמקום האחרון — מעלים',
  'call-pair-vs-raise': 'זוג בינוני מול העלאה — משלמים',
  // weakace
  'weak-ace-flop-check': 'זוג אסים עם קלף שני חלש — לא בונים קופה',
  'weak-ace-flop-fold': 'זוג אסים חלש מול הימורים — מקפלים',
  'top-pair-good-kicker-bet': 'זוג אסים עם קלף שני חזק — מהמרים',
  'weak-top-pair-turn-fold': 'זוג אסים חלש אחרי שני הימורים — מקפלים',
  'mid-pair-fold': 'זוג בינוני מול הימור — מקפלים',
  'kicker-wins-value': 'הקלף השני שלך גבוה משלו — מעלים',
  'trips-weak-kicker': 'שלישייה עם קלף שני נמוך — לא מגזימים',
  'top-pair-mid-ok-call': 'זוג אסים סביר ומחיר נמוך — משלמים',
  // reads
  'passive-raise-fold': 'שחקן שקט שמעלה — בדרך כלל יש לו יד',
  'station-value-bet': 'מול מי שלא מקפל — מהמרים גדול עם יד טובה',
  'station-never-bluff': 'מול מי שלא מקפל — לא מהמרים בלי יד',
  'station-value-raise': 'מול מי שמשלם על הכול — מעלים עם יד טובה',
  'limper-awakens': 'מי שתמיד נכנס בשקל ופתאום מעלה — מקפלים',
  'loose-raiser-raise': 'מול מי שמעלה כל הזמן — מעלים מעליו עם יד חזקה',
  'passive-minraise-fold': 'גם העלאה קטנה של שחקן זהיר היא יד חזקה',
  'station-cheap-call': 'מול מי שמהמר עם הכול, במחיר נמוך — משלמים',
  // draws
  'flush-cheap-call': 'חסר קלף אחד לצבע ומחיר נמוך — משלמים',
  'flush-expensive-fold': 'חסר קלף אחד לצבע ומחיר גבוה — מקפלים',
  'gutshot-fold': 'רק 4 קלפים עוזרים לך — מקפלים',
  'oesd-call': '8 קלפים עוזרים לך ומחיר סביר — משלמים',
  'flush-turn-fold': 'נשאר קלף אחד ומחיר גבוה — מקפלים',
  'combo-draw-raise': '15 קלפים עוזרים לך — מעלים',
  'pair-plus-draw-call': 'זוג ועוד סיכוי להשתפר — משלמים',
  'gutshot-cheap-call': '4 קלפים עוזרים לך, כמעט בחינם — משלמים',
}

export function spotLabel(type: string): string {
  return SPOT_LABEL[type] ?? type
}

// mastered: two right in a row and the latest answer right.
// progress: one right — one more right answer and it is mastered.
// missed: answered wrong (in this lesson when `missedNow`, otherwise the
//         latest answer was wrong).
// new: never answered yet.
export type SkillStatus = 'mastered' | 'progress' | 'missed' | 'new'

export function skillStatus(tp: TrainerProgress, idea: IdeaId, type: string, missedNow = false): SkillStatus {
  const sp = spotOf(tp, idea, type)
  if (missedNow && sp.streak < 2) return 'missed'
  if (isSettled(sp)) return 'mastered'
  if (sp.streak === 1) return 'progress'
  if (sp.attempts > 0) return 'missed' // latest answer was wrong
  return 'new'
}

export const STATUS_HE: Record<SkillStatus, string> = {
  mastered: 'יושב בראש',
  progress: 'עוד תשובה נכונה אחת',
  missed: 'כדאי לחזק',
  new: 'עוד לא תרגלת',
}

// Strengths/weaknesses of one idea, for the map.
export function ideaSkills(tp: TrainerProgress, idea: IdeaId): { type: string; status: SkillStatus }[] {
  return spotTypesOfIdea(idea).map(type => ({ type, status: skillStatus(tp, idea, type) }))
}

// Progress of a set of spot-types, partial credit included: a type answered
// right once (streak 1, not yet mastered) is "on the way" and counts half.
// Mastery itself is unchanged (two clean passes, mastery.ts).
// round 5: "back" = points that were answered right before but whose last answer was wrong, so
// they left "בדרך" (a mistake resets the streak). The path says so instead of a silent drop.
export function typesProgress(tp: TrainerProgress, idea: IdeaId, types: string[]): { mastered: number; onTheWay: number; back: number; total: number; pct: number } {
  let mastered = 0, onTheWay = 0, back = 0
  for (const t of types) {
    const s = spotOf(tp, idea, t)
    if (isSettled(s)) mastered++
    else if (s.streak > 0) onTheWay++
    else if (s.correct > 0) back++
  }
  const total = types.length
  return { mastered, onTheWay, back, total, pct: total ? Math.round((100 * (mastered + onTheWay / 2)) / total) : 0 }
}
export function progressLabel(p: { mastered: number; onTheWay: number; total: number }): string {
  return `${p.mastered} מתוך ${p.total} נקודות יושבות · ${p.onTheWay ?? 0} בדרך` // round 13 (item 9): the "בדרך" count always shows // round 6: "מתוך", on its own line
}
// Round 14 (item 6, the fourth round of it): "0% מהנקודות יושבות" read as a failure. With nothing
// settled yet the line says so in words, and what is on the way: "עוד אין נקודות יושבות · נקודה אחת בדרך".
export function settledLine(pct: number, way: number): string {
  const onWay = way > 0 ? ` · ${N.point(way)} בדרך: עוד תשובה נכונה ביום אחר` : ''
  return pct <= 0 ? `עוד אין נקודות יושבות${onWay}` : `${pct}% מהנקודות יושבות${way > 0 ? onWay : ` · ${N.point(0)} בדרך`}`
}
export function backLabel(back: number): string {
  return back === 1 ? 'נקודה אחת חזרה לחזרה' : `${back} נקודות חזרו לחזרה`
}

// One label model for a concept's accuracy (review 2026-11-30 #5b): the percentage always
// comes with a state word, and a concept flagged as a weak point can never read as strong.
export const STRONG_MIN = 70
export function strengthLabel(acc: number, flagged: boolean): string {
  return flagged || acc < STRONG_MIN ? `חלש · ${acc}% נכון` : `חזק · ${acc}% נכון`
}
// The coach's "your strength" slot shows an idea only if it really reads as strong.
export function showAsStrength(acc: number | null | undefined, flagged: boolean): boolean {
  return acc != null && !flagged && acc >= STRONG_MIN
}
