// Grading: one pure function per exercise type. The UI passes the player's answer; the
// verdict comes from the engine, never from the component (stage 1/8).
import type { CardT } from '../poker'
import { evaluate7, compareScores } from '../poker'
import type { Exercise, Verdict } from './model'
import type { BuildHandPayload, BuildHandAnswer, BetSizeAnswer, WhoWinsAnswer, ActKind, OutsPayload, SeatPayload } from './gen'

export interface BuildHandPick { picked: number[]; category: number | null } // indices into [...hole, ...board]
export function gradeBuildHand(ex: Exercise<BuildHandPayload, BuildHandAnswer>, a: BuildHandPick): Verdict {
  if (a.picked.length !== 5 || a.category === null) return 'incorrect'
  const all: CardT[] = [...ex.payload.hole, ...ex.payload.board]
  const s = evaluate7(a.picked.map(i => all[i]))
  return compareScores(s, ex.answer.score) === 0 && a.category === ex.answer.category ? 'correct' : 'incorrect'
}
export function gradeBetSize(ex: Exercise<unknown, BetSizeAnswer>, amount: number, pot: number): Verdict {
  const { lo, hi } = ex.answer
  if (amount >= lo - 1e-9 && amount <= hi + 1e-9) return 'correct'
  const slack = Math.max(0.15 * pot, (hi - lo) / 2)
  return amount >= lo - slack && amount <= hi + slack ? 'close' : 'incorrect'
}
// a bet-size "close" counts as not right (the retry comes back), but it is shown in yellow
export function gradePotOdds(ex: Exercise<unknown, number>, pct: number): Verdict {
  const d = Math.abs(pct - ex.answer)
  return d <= 3 ? 'correct' : d <= 6 ? 'close' : 'incorrect'
}
export const gradeDecision = (ex: Exercise<unknown, ActKind>, k: ActKind): Verdict => (k === ex.answer ? 'correct' : 'incorrect')
export const gradeWhoWins = (ex: Exercise<unknown, WhoWinsAnswer>, w: WhoWinsAnswer): Verdict => (w === ex.answer ? 'correct' : 'incorrect')
export const gradeOrder = (ex: Exercise<unknown, string[]>, order: string[]): Verdict => (order.join() === ex.answer.join() ? 'correct' : 'incorrect')
// match: every pair found = right, always (round 4: "כל הזוגות נמצאו!" was followed by "כמעט");
// the clock running out first = a miss. Wrong taps cost a heart from the second one (model.costsHeart).
export const gradeMatch = (r: { allFound: boolean; mistakes: number; timedOut: boolean }): Verdict => (r.allFound ? 'correct' : 'incorrect')
export function gradeOuts(ex: Exercise<OutsPayload, string[]>, picked: string[]): Verdict {
  const want = new Set(ex.answer)
  const got = new Set(picked)
  if (want.size === got.size && [...want].every(k => got.has(k))) return 'correct'
  const hit = [...got].filter(k => want.has(k)).length
  return hit >= want.size - 1 && got.size <= want.size + 1 ? 'close' : 'incorrect'
}
export const gradeMistake = (ex: Exercise<unknown, string>, a: { stoppedRight: boolean; pick: string | null }): Verdict => (a.stoppedRight && a.pick === ex.answer ? 'correct' : 'incorrect')
export const gradeFill = (ex: Exercise<unknown, string>, w: string): Verdict => (w === ex.answer ? 'correct' : 'incorrect')
export const gradeSeat = (ex: Exercise<SeatPayload, number>, seat: number): Verdict => (seat === ex.answer ? 'correct' : 'incorrect')
