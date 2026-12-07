// Round 6 (item 8): ONE heart rule for the whole app — lessons, the smart-rules module, scripted
// hands and matching all ask this file. Every wrong answer costs one heart. The single exception:
// in matching, the first wrong pair is free (each wrong pair after it costs one).
// A right decision never costs a heart, whatever the cards did afterwards (luck is not a mistake),
// and a wrong decision costs one even when the hand was won.
export type HeartEvent =
  | { kind: 'answer'; verdict: 'correct' | 'close' | 'incorrect'; exType: string }
  | { kind: 'wrong-pair'; n: number } // the n-th wrong pair in a matching card
  | { kind: 'hand-decision'; correct: boolean }

export function heartCost(e: HeartEvent): number {
  switch (e.kind) {
    case 'answer': return e.exType === 'match-terms' ? 0 /* paid per wrong pair */ : e.verdict === 'correct' ? 0 : 1
    case 'wrong-pair': return e.n >= 2 ? 1 : 0
    case 'hand-decision': return e.correct ? 0 : 1
  }
}
export const HEART_RULE = 'כלל אחד: כל טעות מורידה לב אחד. בהתאמת מושגים הזוג השגוי הראשון חינם.'
