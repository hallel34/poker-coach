import { heartCost } from './heartPolicy'
// One place for how a lesson hand is scored (user test 2026-12-01, stage 1). Pure, unit-tested.
// - A decision is right or wrong; that never depends on how the cards fell.
// - Hearts are about trust, not luck: a wrong decision in a hand the player WON costs no heart
//   (the review shows "this time it worked, but in the long run…" instead).
// - Absolute beginners ("never played") lose no heart for a bet-SIZE miss in lessons 1–3
//   (they chose to bet/raise, which was right; only the amount was off).
// - Every decision counts once in the totals — the lesson summary, the profile and the day
//   stats all add up the same records.
export interface ScoredAction { label: string; correct: boolean; end?: { winner: 'hero' | 'villain' } }
export interface ScoredRecord { decision: { type: string | null; actions: ScoredAction[] }; action: ScoredAction }

const BET_LIKE = /הימור|העלאה|פתיחה|אול[ -]?אין/
export const isBetLike = (label: string) => BET_LIKE.test(label)

// wrong only in the amount: a bet/raise was picked and the right answer is also a bet/raise
export function isSizingMiss(r: ScoredRecord): boolean {
  return !r.action.correct && isBetLike(r.action.label) && r.decision.actions.some(a => a.correct && isBetLike(a.label))
}
export function handWon(recs: ScoredRecord[]): boolean {
  return recs[recs.length - 1]?.action.end?.winner === 'hero'
}
export interface HandScore {
  decisions: number
  correct: number
  wrong: number
  hearts: number // hearts this hand costs
  luckyWin: boolean // won the pot despite a wrong decision
  forgivenSizing: number // beginner bet-size misses that cost no heart
  untyped: { decisions: number; correct: number } // decisions that train no single point
}
export function scoreHand(recs: ScoredRecord[], opts: { gentleSizing?: boolean } = {}): HandScore {
  const correct = recs.filter(r => r.action.correct).length
  const wrong = recs.length - correct
  const won = handWon(recs)
  void opts // round 6: no beginner exception any more — one heart rule for the whole app
  const hearts = recs.reduce((n, r) => n + heartCost({ kind: 'hand-decision', correct: r.action.correct }), 0)
  const forgivenSizing = 0
  const un = recs.filter(r => !r.decision.type)
  return {
    decisions: recs.length, correct, wrong, hearts,
    luckyWin: won && wrong > 0,
    forgivenSizing,
    untyped: { decisions: un.length, correct: un.filter(r => r.action.correct).length },
  }
}
// The lesson's totals are the sum of its hands — nothing else.
export function sumHands(hands: HandScore[]): { decisions: number; correct: number; wrong: number } {
  return hands.reduce((a, h) => ({ decisions: a.decisions + h.decisions, correct: a.correct + h.correct, wrong: a.wrong + h.wrong }), { decisions: 0, correct: 0, wrong: 0 })
}
// lessons 1–3 of the path count as "first lessons"
export const GENTLE_LESSONS = 3
