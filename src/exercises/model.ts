import { heartCost } from '../heartPolicy'
// Exercise engine (2026-12-02, "Duolingo-level" brief, stage 1). Pure — no DOM, unit-tested.
//
// A lesson is a run of 10–15 exercise CARDS of mixed types. Every type shares one shape
// (Exercise) and one life cycle:  idle → answering → checking → correct | incorrect → continue.
// The UI shows one "בדיקה" button at the bottom: disabled until there is an answer, then
// "המשך" after the check.
//
// Rules of a session (Duolingo):
//  - never two exercises of the same type in a row; at least 4 types in a lesson
//  - a missed exercise comes back at the END, as a fresh variant (other cards / numbers),
//    until it is answered right
//  - XP: 10 for a first-try right answer, 5 for a right retry, +5 for every right answer
//    while on a combo of 3+, +10 for a lesson with no miss
//  - hearts: only a wrong DECISION costs a heart (never a knowledge card, never a result)
export type ExerciseType =
  | 'build-hand' | 'who-wins' | 'order-hands' | 'bet-size' | 'decision' | 'find-outs'
  | 'match-terms' | 'fill-blank' | 'seat-pick' | 'pot-odds' | 'spot-mistake' | 'speed-round'

export interface Explanation { point: string; rule: string; whenDifferent?: string }

export interface Exercise<P = unknown, A = unknown> {
  id: string // unique in the lesson (a retry gets a new id)
  type: ExerciseType
  conceptId: string // spot-type key when it trains one (mastery), else a concept like 'hand-rank'
  idea?: string // the idea the concept belongs to (for mastery), when conceptId is a spot type
  prompt: string // one full Hebrew sentence (a template with values, never glued fragments)
  payload: P // what the card shows
  answer: A // the right answer, computed by the engine (never typed by hand)
  explanation: Explanation
  difficulty: 1 | 2 | 3
  decision?: boolean // a wrong answer is a wrong poker decision → costs a heart
  variantOf?: string // a retry: the id of the exercise it replaces
  nearMiss?: unknown[] | { within: number } // round 6: defined in content only; else no "כמעט"
}

export type Phase = 'idle' | 'answering' | 'checking' | 'correct' | 'incorrect'
export type Verdict = 'correct' | 'close' | 'incorrect' // "close": bet size / pot odds near the range

// ---------- ordering ----------
// Spread the types: greedy pick of the most-frequent remaining type that differs from the
// previous one (random among ties). Returns null when it cannot be done without a repeat.
export function interleave<T extends { type: string }>(items: T[], rng: () => number = Math.random): T[] {
  const pool = [...items]
  const out: T[] = []
  while (pool.length) {
    const prev = out[out.length - 1]?.type
    const counts = new Map<string, number>()
    for (const x of pool) counts.set(x.type, (counts.get(x.type) ?? 0) + 1)
    const cands = [...counts.entries()].filter(([t]) => t !== prev).sort((a, b) => b[1] - a[1])
    if (!cands.length) { out.push(pool.shift()!); continue } // only the same type is left
    const best = cands.filter(c => c[1] === cands[0][1]).map(c => c[0])
    const t = best[Math.floor(rng() * best.length)]
    const i = pool.findIndex(x => x.type === t)
    out.push(pool.splice(i, 1)[0])
  }
  return out
}
export function hasAdjacentRepeat(items: { type: string }[]): boolean {
  return items.some((x, i) => i > 0 && items[i - 1].type === x.type)
}
export const MIN_TYPES = 4
export function typeCount(items: { type: string }[]): number { return new Set(items.map(x => x.type)).size }

// ---------- session ----------
export interface Attempt { exId: string; root: string; conceptId: string; type: ExerciseType; verdict: Verdict; retry: boolean; xp: number; combo: number; heart: boolean }
export interface Session {
  queue: Exercise[] // everything still to play, the current one first
  done: number // exercises answered right (the progress bar)
  total: number // original lesson length (the bar's 100%)
  attempts: Attempt[]
  combo: number // right answers in a row right now
  bestCombo: number
  xp: number
  missed: string[] // conceptIds missed at least once
}
export const XP_FIRST = 10
export const XP_RETRY = 5
export const XP_COMBO = 5 // per right answer while the combo is 3 or more
export const COMBO_AT = 3
export const COMBO_GLOW = 5
export const XP_PERFECT = 10

export function startSession(exercises: Exercise[]): Session {
  return { queue: [...exercises], done: 0, total: exercises.length, attempts: [], combo: 0, bestCombo: 0, xp: 0, missed: [] }
}
export function current(s: Session): Exercise | null { return s.queue[0] ?? null }
export function finished(s: Session): boolean { return s.queue.length === 0 }
// the bar counts what is left, retries included (round 3: it lagged at 92% with cards to go)
export function progress01(s: Session): number { const all = s.done + s.queue.length; return all ? Math.min(1, s.done / all) : 0 }

// Apply a checked answer. `variant` makes the retry card for a miss (other cards/numbers);
// it is put at the END of the queue. Returns the new session and what happened.
export function applyVerdict(s: Session, verdict: Verdict, variant: (ex: Exercise) => Exercise, mistakes = 0): { session: Session; attempt: Attempt } {
  const ex = s.queue[0]
  if (!ex) throw new Error('no exercise to check')
  const retry = !!ex.variantOf
  const right = verdict === 'correct'
  const combo = right ? s.combo + 1 : 0
  const xp = right ? (retry ? XP_RETRY : XP_FIRST) + (combo >= COMBO_AT ? XP_COMBO : 0) : 0
  const root = ex.variantOf ?? ex.id
  const attempt: Attempt = { exId: ex.id, root, conceptId: ex.conceptId, type: ex.type, verdict, retry, xp, combo, heart: costsHeart(ex, verdict, mistakes) }
  const rest = s.queue.slice(1)
  // a miss comes back at the end, at most twice — and it may follow itself directly only once
  // (round 3: one card came back 4 times in a row)
  const misses = s.attempts.filter(a => a.root === root && a.verdict !== 'correct').length
  const again = !right && (rest.length > 0 ? misses < 2 : misses < 1)
  const queue = again ? [...rest, variant(ex)] : rest
  return {
    attempt,
    session: {
      ...s, queue, attempts: [...s.attempts, attempt], combo, bestCombo: Math.max(s.bestCombo, combo),
      xp: s.xp + xp, done: s.done + (right || !again ? 1 : 0),
      missed: right || s.missed.includes(ex.conceptId) ? s.missed : [...s.missed, ex.conceptId],
    },
  }
}
export function isPerfect(s: Session): boolean { return s.attempts.length > 0 && s.attempts.every(a => a.verdict === 'correct') }
export function totalXp(s: Session): number { return s.xp + (finished(s) && isPerfect(s) ? XP_PERFECT : 0) }
// Accuracy = right checks / all checks (the same records the profile adds up)
export function accuracy(s: Session): number {
  return s.attempts.length ? Math.round((100 * s.attempts.filter(a => a.verdict === 'correct').length) / s.attempts.length) : 0
}

// ---------- seeded randomness (variants are reproducible in tests) ----------
export function rngFrom(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function pick<T>(arr: readonly T[], rng: () => number): T { return arr[Math.floor(rng() * arr.length)] }
export function shuffled<T>(arr: readonly T[], rng: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// ---------- praise (10 rotating lines) ----------
// Hearts (round 3): every wrong answer costs one — except "close" on an amount, and the
// word-matching card (a wrong tap there only flashes red and vibrates).
// round 4: matching costs a heart on the second wrong pair in the same card (the first is a free
// slip); finding every pair is always right. Every other card: a wrong answer costs a heart.
// round 6: the one rule lives in heartPolicy.ts (matching pays per wrong pair, when it is tapped)
export function costsHeart(ex: Exercise, verdict: Verdict, mistakes = 0): boolean {
  return ex.type === 'match-terms' ? mistakes >= 2 : heartCost({ kind: 'answer', verdict, exType: ex.type }) > 0
}
// Praise that fits what was done (round 3: "יופי של קריאה!" came after a raise).
export const PRAISE = ['יפה!', 'בדיוק!', 'מעולה!', 'נכון מאוד!', 'כל הכבוד!', 'מדויק!', 'בול!', 'ככה עושים את זה!']
export const PRAISE_BY: Record<'fold' | 'call' | 'raise' | 'size', string[]> = {
  fold: ['קיפול חכם!', 'בדיוק, מוותרים כאן!', 'יפה, חסכת כסף!'],
  call: ['יופי של קריאה!', 'בדיוק, משלמים כאן!', 'קריאה נכונה!'],
  raise: ['העלאה נכונה!', 'בדיוק, מעלים!', 'יפה, לקחת את ההובלה!'],
  size: ['גודל מדויק!', 'בול בסכום!', 'סכום של מקצוען!'],
}
export function praiseOf(ex: Exercise, n: number): string {
  const list = ex.type === 'decision' ? PRAISE_BY[ex.answer as 'fold' | 'call' | 'raise'] ?? PRAISE : ex.type === 'bet-size' ? PRAISE_BY.size : PRAISE
  return list[((n % list.length) + list.length) % list.length]
}
export const CLOSE_LINE = 'קרוב! עוד קצת'
export const MISS_LINE = 'לא הפעם'
export const NEAR_LINE = 'כמעט'
// round 5: "כמעט" only when the answer really was near: fold ↔ call on a decision, or an amount
// within 25% of the right one. Every other miss says "לא הפעם".
// round 6 (item 7): "כמעט" ONLY when the content defines a near miss for this exercise
// (ex.nearMiss: the answers that count as almost, or a numeric distance). Every other wrong
// answer — lessons and the smart-rules module alike — says "לא הפעם".
export function nearMiss(ex: Exercise, value: unknown): boolean {
  const nm = ex.nearMiss
  if (!nm) return false
  if (Array.isArray(nm)) return nm.includes(value)
  if (typeof value === 'number' && typeof ex.answer === 'number') return Math.abs(value - ex.answer) <= nm.within
  return false
}
export function praiseFor(n: number): string { return PRAISE[((n % PRAISE.length) + PRAISE.length) % PRAISE.length] }
