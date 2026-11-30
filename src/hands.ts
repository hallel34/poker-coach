// Scripted FULL HANDS for the lesson player (v6, user request 2026-11-22):
// a lesson no longer asks isolated spots with instant feedback. The user
// plays a real hand decision by decision; nothing is graded mid-hand; at
// the END of the hand a review walks every decision with its verdict.
//
// Engine model (kept deliberately rigid so the math is testable):
// - A hand is a fixed list of decisions along the "main line" — the line
//   where the hero stays in the hand.
// - At each decision exactly ONE action continues to the next decision,
//   and it is the correct one. Every other action ENDS the hand with a
//   scripted outcome (a fold, or a narrated runout to a showdown). That
//   keeps the pot arithmetic exact on every possible path: the next
//   decision's potBefore only ever follows the continuing action.
// - Money flow per action: pot += heroAdds + villainAdds. villainAdds on
//   the continuing action also covers any bet the hero faces at the NEXT
//   decision (it is narrated in the action's lines).
// - The final pot of a path = last decision's potBefore + heroAdds +
//   villainAdds of the action that ended the hand.
import type { IdeaId, SeatInfo } from './scenarios'
import type { TrainerProgress } from './mastery'
import { isMastered } from './mastery'
import { applyMoneyDeep, FACTOR } from './stakes'
import { HANDS_SELECT } from './hands-select'
import { HANDS_RAISE } from './hands-raise'
import { HANDS_WEAKACE } from './hands-weakace'
import { HANDS_READS } from './hands-reads'
import { HANDS_DRAWS } from './hands-draws'

export type StreetName = 'preflop' | 'flop' | 'turn' | 'river'
export const STREET_HE: Record<StreetName, string> = {
  preflop: 'לפני הפלופ', flop: 'בפלופ', turn: 'בקלף הרביעי', river: 'בקלף האחרון',
}

export interface HandEnd {
  winner: 'hero' | 'villain'
  showdown?: boolean // the cards were shown at the end
  villainHand?: string // "A♠ K♦ — זוג אסים..." when shown or revealed
  villainName?: string
  lines: string[] // narration appended to the hand history
}

export interface HandAction {
  label: string
  correct: boolean
  heroAdds: number // what the hero puts in NOW with this action
  villainAdds: number // what the others put in after it (calls, or the next bet the hero faces)
  lines: string[] // hand-history lines right after the action
  end?: HandEnd // present = the hand ends here; absent = next decision
  why: string // review: why this choice was right or wrong
  money: string // review: the money consequence, one short sentence
}

export interface HandDecision {
  type: string | null // spot-type key for mastery; null = continuation decision
  street: StreetName
  situation: string // one fact per line, plain Hebrew
  board?: string
  seats?: SeatInfo
  potBefore: number // pot when the hero must act (includes any bet he faces)
  cost?: number // what staying in costs right now, when he faces a bet
  actions: HandAction[]
}

export interface ScriptedHand {
  id: string
  idea: IdeaId
  title: string
  hero: string // "A♠ K♦"
  intro: string[] // setup lines shown before the first decision
  startPot: number // pot at the first decision (= decisions[0].potBefore)
  heroInvestedStart: number // hero money already in the pot before decision 1
  decisions: HandDecision[]
}

export const ALL_HANDS: ScriptedHand[] = [
  ...HANDS_SELECT, ...HANDS_RAISE, ...HANDS_WEAKACE, ...HANDS_READS, ...HANDS_DRAWS,
]
// the hands load with the lesson chunk, so they get the user's stake level here
// (the rest of the content is converted in applyStakes.ts, before the first render)
if (FACTOR !== 1) applyMoneyDeep(ALL_HANDS)

export function handsOfIdea(idea: IdeaId): ScriptedHand[] {
  return ALL_HANDS.filter(h => h.idea === idea)
}

// The spot-types this hand tests, in decision order (typed decisions only).
export function handTypes(hand: ScriptedHand): string[] {
  const out: string[] = []
  for (const d of hand.decisions) if (d.type && !out.includes(d.type)) out.push(d.type)
  return out
}

export interface PlayedStep {
  decision: HandDecision
  action: HandAction
  actionIdx: number
  potAfter: number
}
export interface PlayResult {
  steps: PlayedStep[]
  end: HandEnd
  finalPot: number
  heroInvested: number
}

// Walk a hand with a chooser: (decisionIndex, decision) -> action index.
// Pure — the unit tests walk EVERY path of every hand through this.
export function playHand(hand: ScriptedHand, choose: (di: number, d: HandDecision) => number): PlayResult {
  let pot = hand.startPot
  let heroInvested = hand.heroInvestedStart
  const steps: PlayedStep[] = []
  for (let di = 0; di < hand.decisions.length; di++) {
    const d = hand.decisions[di]
    const ai = choose(di, d)
    const action = d.actions[ai]
    pot += action.heroAdds + action.villainAdds
    heroInvested += action.heroAdds
    steps.push({ decision: d, action, actionIdx: ai, potAfter: pot })
    if (action.end) return { steps, end: action.end, finalPot: pot, heroInvested }
  }
  throw new Error(`hand ${hand.id}: ran out of decisions without an end`)
}

// ---------- lesson queue building ----------
// Greedy coverage: pick hands until every node type is covered by at
// least one typed decision. Prefer hands covering more still-uncovered
// types; among equals prefer hands whose types are not yet mastered.
export function pickHandsForNode(
  idea: IdeaId, nodeTypes: string[], progress: TrainerProgress,
  rng: () => number = Math.random,
): ScriptedHand[] {
  const pool = handsOfIdea(idea)
  const uncovered = new Set(nodeTypes)
  const picked: ScriptedHand[] = []
  const used = new Set<string>()
  while (uncovered.size > 0) {
    let best: ScriptedHand | null = null
    let bestScore = -1
    for (const h of pool) {
      if (used.has(h.id)) continue
      const types = handTypes(h)
      const fresh = types.filter(t => uncovered.has(t)).length
      if (fresh === 0) continue
      const unmastered = types.filter(t => nodeTypes.includes(t) && !isMastered(progress, idea, t)).length
      const score = fresh * 10 + unmastered + rng() * 0.5
      if (score > bestScore) { bestScore = score; best = h }
    }
    if (!best) break
    picked.push(best)
    used.add(best.id)
    for (const t of handTypes(best)) uncovered.delete(t)
  }
  return picked
}

// A later hand that re-tests a type missed (or passed only once) earlier
// in this lesson. Never a hand already played in this lesson.
export function findRetestHand(
  idea: IdeaId, wantedTypes: string[], usedHandIds: ReadonlySet<string>,
  rng: () => number = Math.random,
): ScriptedHand | null {
  const cands = handsOfIdea(idea).filter(h => !usedHandIds.has(h.id) && handTypes(h).some(t => wantedTypes.includes(t)))
  if (cands.length === 0) return null
  return cands[Math.floor(rng() * cands.length)]
}
