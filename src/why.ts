// The numbers behind "למה?" (Phase 3, 2026-12-05): the seat, the pot odds as a percent and as a
// ratio, and the SPR (the stack left against the pot). Pure, unit-tested; amounts are in chips at
// the table (10 = one big blind) or in shekels in an exercise — the ratio does not care.
import type { Position } from './poker'
import { POSITION_HE } from './poker'

export interface WhyFacts { position?: string; oddsPct?: number; ratio?: string; spr?: number }
// pot = everything in the middle now (the bet included), call = what it costs to stay in
export function whyFacts(o: { pos?: Position; pot: number; call: number; stack?: number; price?: { pot: number; call: number } }): WhyFacts {
  const f: WhyFacts = {}
  if (o.pos) f.position = POSITION_HE[o.pos]
  const { pot, call } = o.price ?? o // `price`: what a short all-in really costs and can win (numbers.ts priceAt)
  if (call > 0 && pot > 0) {
    f.oddsPct = Math.round((100 * call) / (pot + call))
    const r = pot / call
    f.ratio = `${Number.isInteger(r) ? r : r.toFixed(1)} ל־1`
  }
  if (o.stack !== undefined && o.pot > 0) f.spr = Math.round((10 * o.stack) / o.pot) / 10
  return f
}
export const sprNote = (spr: number): string => (spr < 3 ? 'נמוך: עם יד טובה כבר מוכנים לשים הכול.' : spr > 10 ? 'גבוה: יש הרבה מקום לשחק, זהירות עם זוג אחד.' : 'בינוני: זוג טוב עדיין שווה הרבה.')
// the same facts as short Hebrew lines (one per fact)
export function whyLines(f: WhyFacts): string[] {
  const out: string[] = []
  if (f.position) out.push(`המקום שלך: ${f.position}.`)
  if (f.oddsPct !== undefined) out.push(`סיכויי קופה: צריך לנצח לפחות ${f.oddsPct}% מהפעמים (${f.ratio}).`)
  if (f.spr !== undefined) out.push(`יחס ערימה לקופה (SPR): ${f.spr}. ${sprNote(f.spr)}`)
  return out
}
