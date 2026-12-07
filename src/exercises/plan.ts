// Lesson plans (stage 8): every path lesson becomes 12 exercises of at least 5 types, built
// from the lesson's own spot types (decisions, bet sizes, the rule to complete) plus the
// skills the idea needs (reading hands, outs, pot odds, seats, words). Pure.
import type { IdeaId } from '../scenarios'
import type { Exercise, ExerciseType } from './model'
import { interleave, rngFrom, hasAdjacentRepeat, typeCount } from './model'
import { genBuildHand, genWhoWins, genOrderHands, genDecision, genBetSize, genMatch, genPotOdds, genFindOuts, genFill, genSeat, genSpotMistake, swipeable, sizedSpot } from './gen'
import { SCENARIOS } from '../scenarios'

type Mix = Partial<Record<ExerciseType, number>>
export const LESSON_MIX: Record<IdeaId, Mix> = {
  select: { 'decision': 4, 'seat-pick': 2, 'fill-blank': 1, 'build-hand': 1, 'match-terms': 1, 'bet-size': 1, 'order-hands': 1, 'who-wins': 1 },
  raise: { 'decision': 3, 'bet-size': 3, 'fill-blank': 1, 'match-terms': 1, 'build-hand': 1, 'pot-odds': 1, 'who-wins': 1, 'seat-pick': 1 },
  weakace: { 'decision': 4, 'who-wins': 2, 'build-hand': 1, 'spot-mistake': 1, 'order-hands': 1, 'fill-blank': 1, 'match-terms': 1, 'bet-size': 1 },
  reads: { 'decision': 4, 'bet-size': 1, 'fill-blank': 1, 'who-wins': 1, 'build-hand': 1, 'match-terms': 1, 'pot-odds': 1, 'spot-mistake': 1, 'seat-pick': 1 },
  draws: { 'decision': 3, 'find-outs': 2, 'pot-odds': 2, 'fill-blank': 1, 'match-terms': 1, 'build-hand': 1, 'bet-size': 1, 'who-wins': 1 },
}
export const LESSON_SIZE = 12

// final round (P1): from an idea's second lesson on, the hand replay ("עצור!") is in every lesson —
// it takes the place of one decision when the idea's mix has none
export function mixFor(idea: IdeaId, part = 1): Mix {
  const m = LESSON_MIX[idea]
  return part >= 2 && !m['spot-mistake'] ? { ...m, decision: (m.decision ?? 1) - 1, 'spot-mistake': 1 } : m
}
export function buildLesson(idea: IdeaId, types: string[], seed: number = Date.now(), part = 1): Exercise[] {
  const rng = rngFrom(seed)
  const mix = mixFor(idea, part)
  const out: Exercise[] = []
  const usedSpots: string[] = []
  const spot = (e: Exercise) => { const id = (e.payload as { spotId?: string }).spotId; if (id) usedSpots.push(id); return e }
  // decisions: each of the lesson's own swipeable types first, then the idea's
  const decTypes = types.filter(t => SCENARIOS.some(s => s.type === t && swipeable(s)))
  for (let i = 0; i < (mix.decision ?? 0); i++) {
    const t = decTypes[i % Math.max(1, decTypes.length)]
    out.push(spot(genDecision(rng, idea, t ? [t] : undefined, usedSpots)))
  }
  const sizeTypes = types.filter(t => SCENARIOS.some(s => s.type === t && sizedSpot(s)))
  for (let i = 0; i < (mix['bet-size'] ?? 0); i++) out.push(spot(genBetSize(rng, idea, sizeTypes.length ? [sizeTypes[i % sizeTypes.length]] : undefined, usedSpots)))
  for (let i = 0; i < (mix['fill-blank'] ?? 0); i++) out.push(genFill(rng, types))
  for (let i = 0; i < (mix['build-hand'] ?? 0); i++) out.push(genBuildHand(rng))
  for (let i = 0; i < (mix['who-wins'] ?? 0); i++) out.push(genWhoWins(rng))
  for (let i = 0; i < (mix['order-hands'] ?? 0); i++) out.push(genOrderHands(rng))
  for (let i = 0; i < (mix['match-terms'] ?? 0); i++) out.push(genMatch(rng))
  for (let i = 0; i < (mix['pot-odds'] ?? 0); i++) out.push(genPotOdds(rng))
  for (let i = 0; i < (mix['find-outs'] ?? 0); i++) out.push(genFindOuts(rng))
  for (let i = 0; i < (mix['seat-pick'] ?? 0); i++) out.push(genSeat(rng))
  for (let i = 0; i < (mix['spot-mistake'] ?? 0); i++) out.push(genSpotMistake(rng, idea))
  let lesson = interleave(out, rng)
  for (let k = 0; k < 20 && hasAdjacentRepeat(lesson); k++) lesson = interleave(out, rng)
  if (typeCount(lesson) < 4) throw new Error(`lesson ${idea} has ${typeCount(lesson)} types`)
  return lesson
}
