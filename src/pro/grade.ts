// The quality of one decision (2026-12-22). Two sources, and which one speaks is fixed:
//  - before the flop: only the coach's hand tables (the approved strategy). The simulation is NOT asked:
//    against these passive players it likes almost any two cards, and that is a bad habit to teach.
//  - after the flop: what the decision cost against the best option (analyse.ts), after taking off the
//    sampling error, next to the size of the pot.
// Two promises: doing what the coach advised is never graded below "good", and a move the coach marked as
// a mistake at the table is never graded above "not exact" — the screens never contradict each other.
import type { CardT } from '../poker'
import type { CoachAdvice, DecisionInput } from '../coach'
import { coachAdvice } from '../coach'
import type { HSB, HandAct } from '../tableEngine'
import { seatPos, totalPot } from '../tableEngine'
import { priceAt } from '../numbers'
import type { Mark } from './record'
import type { Option, SpotStudy } from './analyse'

export type Grade = 0 | 1 | 2 | 3 // mistake, not exact, good, excellent
export const GRADE_POINTS = [0, 40, 80, 100] as const
export interface Judged {
  g: Grade
  pre: boolean // judged by the hand tables, not by the simulation
  loss: number // chips the decision cost in the long run, noise taken off (0 before the flop)
  eq: number // chance to win if everybody sees all five cards (0–100)
  o: [kind: Option['kind'], to: number, ev: number][] // the options and what each one brings, in chips
  best: number // index in o
}
export function inputOf(h: HSB): DecisionInput {
  const s = h.seats[0], price = priceAt(h)
  return {
    street: h.street as DecisionInput['street'], hole: s.hole as [CardT, CardT], board: h.board, potBefore: price.pot, toCall: price.call, // the same price as at the table (numbers.ts)
    currentBet: h.currentBet, heroIn: s.cRound, pos: seatPos(h, 0), raiserPos: h.raises > 0 && h.currentBet >= 90 ? 'early' : 'co',
    limpers: h.street === 'preflop' && h.currentBet <= 10 ? h.seats.filter((x, i) => i > 0 && !x.folded && x.acted && x.cRound === 10).length : 0,
  }
}
type Family = 'fold' | 'check' | 'call' | 'up'
export const familyOf = (k: Option['kind']): Family => (k === 'bet' || k === 'raise' || k === 'shove' ? 'up' : k)
export function adviceFamily(a: CoachAdvice): Family[] {
  const f: [string, Family][] = [['קיפול', 'fold'], ['צ׳ק', 'check'], ['קריאה', 'call'], ['העלאה', 'up'], ['הימור', 'up']]
  return f.filter(([w]) => a.action.includes(w)).map(x => x[1])
}
export function judge(h: HSB, act: HandAct, mark: Mark, s: SpotStudy | null): Judged {
  if (h.street === 'preflop' || !s) return { g: mark === 'mistake' ? 0 : mark === 'fine' ? 2 : 3, pre: true, loss: 0, eq: s ? Math.round(s.eq * 100) : 0, o: [], best: -1 }
  const pot = totalPot(h), loss = Math.max(0, s.loss - 2 * s.se), share = loss / pot
  // both the share of the pot and the size in big blinds (10 chips) have to matter
  let g: Grade = loss < 5 || share < 0.05 ? 3 : loss < 15 || share < 0.15 ? 2 : loss < 30 || share < 0.4 ? 1 : 0
  const advised = adviceFamily(coachAdvice(inputOf(h))).includes(familyOf(act[1] === 'shove' && act[2] <= h.currentBet ? 'call' : act[1]))
  if (advised && g < 2) g = 2
  if (mark === 'mistake' && g > 1) g = 1
  return { g, pre: false, loss: g >= 3 ? 0 : Math.round(loss), eq: Math.round(s.eq * 100), o: s.options.map(o => [o.kind, o.to, Math.round(o.ev)]), best: s.options.indexOf(s.best) }
}
