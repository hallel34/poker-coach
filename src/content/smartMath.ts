// The numbers behind "כללי המשחק החכם" (2026-12-05). Pure, unit-tested.
// Every amount a player sees comes from THEIR blinds (stakes.ts) and is rounded to a whole
// shekel — never agorot, never a sum typed into the text.
import { STAKE, formatShekel } from '../stakes'


// one big blind in shekels, for the player's game (₪1, ₪2 or ₪4)
export const bbShekels = (bb: number = STAKE.bb): number => Math.max(1, Math.round(bb))
// n big blinds, rounded to a whole shekel (at least ₪1)
export function bbAmount(n: number, bb: number = STAKE.bb): number {
  return Math.max(1, Math.round(n * bb))
}
export const fmtShekels = (n: number): string => formatShekel(Math.round(n))

// Round 5: a pot is never typed — it is the sum of what was put in, in big blinds.
// "{pot:3+3+0.5}" = the open (3), the big blind's call (3) and the small blind's half that stayed in.
// Example: at ₪1/₪2, "פתחת ל־₪6 והביג בליינד עשה קול" → 6 + 6 + 1 = ₪13 (it used to say ₪14).
export function potBB(parts: number[]): number { return parts.reduce((a, b) => a + b, 0) }
export const HEADS_UP_OPEN_POT = potBB([3, 3, 0.5]) // open to 3, the big blind calls, the small blind folded
// "{bb}" → one big blind, "{bb*3}" → three, "{bb*2.5}" → two and a half (rounded to a whole shekel);
// "{pot:3+3+0.5}" → the pot those actions make
// Round 6: a placeholder that does not resolve (unknown name, empty, NaN) throws, so a sentence
// with a hole ("ומנצחים אותו בערך … בלבד") can never reach the screen; the content test catches it.
export function fillAmounts(text: string, bb: number = STAKE.bb): string {
  const out = text
    .replace(/\{pot:([\d.+]+)\}/g, (_m, sum: string) => fmtShekels(bbAmount(potBB(sum.split('+').map(Number)), bb)))
    .replace(/\{bb(?:\*(\d+(?:\.\d+)?))?\}/g, (_m, n: string | undefined) => fmtShekels(bbAmount(n ? Number(n) : 1, bb)))
  const hole = /\{[^}]*\}|NaN|undefined/.exec(out)
  if (hole) throw new Error(`template: unresolved "${hole[0]}" in "${text}"`)
  return out
}

// CALL-03: the share of the time a call must win = the call / (the pot after the bet + the call)
export function potOddsPct(potWithBet: number, call: number): number {
  return Math.round((100 * call) / (potWithBet + call))
}
// the same, as a ratio "x ל־1" (what the pot gives you against what you pay)
export function potOddsRatio(potWithBet: number, call: number): string {
  const r = potWithBet / call
  return `${Number.isInteger(r) ? r : r.toFixed(1)} ל־1`
}

// PRE-05: with limpers the raise grows — the usual base and about one big blind per limper
export const RAISE_BASE_BB = 3
export function raiseWithLimpersBB(limpers: number, base: number = RAISE_BASE_BB): number {
  return base + Math.max(0, limpers)
}

// PRE-06: a squeeze (re-raise after an opener and a caller) grows by 1–2 big blinds per caller.
// The usual re-raise is 3 times the open (the app's own re-raise: 30 → 90–100 chips).
export const RERAISE_TIMES = 3
export function squeezeRangeBB(openBB: number, callers: number): { lo: number; hi: number; mid: number } {
  const base = RERAISE_TIMES * openBB
  const lo = base + 1 * callers, hi = base + 2 * callers
  return { lo, hi, mid: (lo + hi) / 2 }
}

// CALL-09: (the pot you would win × your chance) − the call. Positive = the call earns on average.
export function allInEv(potToWin: number, equityPct: number, call: number): number {
  return (potToWin * equityPct) / 100 - call
}

// the bet-size band for a share of the pot, on a whole-shekel grid (step = one big blind in ₪)
export function potShareBand(pot: number, loShare: number, hiShare: number, step: number): { lo: number; hi: number; target: number } {
  const lo = Math.max(step, Math.ceil((pot * loShare) / step) * step)
  const hi = Math.max(lo, Math.floor((pot * hiShare) / step) * step)
  const target = Math.min(hi, Math.max(lo, Math.round((pot * (loShare + hiShare)) / 2 / step) * step))
  return { lo, hi, target }
}

// big / small bet thresholds used by the coach (the owner's notes): big ≥ 75% of the pot, small ≤ 33%
export const BIG_BET_SHARE = 0.75
export const SMALL_BET_SHARE = 0.33
export const isBigBet = (bet: number, potBeforeBet: number) => potBeforeBet > 0 && bet >= BIG_BET_SHARE * potBeforeBet
export const isSmallBet = (bet: number, potBeforeBet: number) => potBeforeBet > 0 && bet <= SMALL_BET_SHARE * potBeforeBet
