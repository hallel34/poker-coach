// Mastery & retry-queue logic for the decision trainer (pure, testable).
// A spot-TYPE is mastered after TWO CONSECUTIVE correct answers ("two clean
// passes"). A wrong answer resets that type's streak to zero. Progress is
// kept per idea, per type, and persists across sessions — so a missed spot
// comes back this session (as a different deal of the same type when one
// exists) and again next session, until it is mastered.
import type { IdeaId, Scenario } from './scenarios'
import { scenariosOfIdea, spotTypesOfIdea } from './scenarios'
import { guardedSet } from './safeStore'

export interface SpotProgress {
  streak: number // consecutive correct answers right now
  attempts: number
  correct: number
  mastered: boolean
  okDays?: string[] // round 4: the days (YYYY-MM-DD) of the right answers in the current streak, last two
  placed?: boolean // settled by a passed skip check
}
export type TrainerProgress = Partial<Record<IdeaId, Record<string, SpotProgress>>>

export const TRAINER_LS_KEY = 'poker-coach-trainer-v1'

export function emptySpot(): SpotProgress {
  return { streak: 0, attempts: 0, correct: 0, mastered: false }
}
export function spotOf(p: TrainerProgress, idea: IdeaId, type: string): SpotProgress {
  return p[idea]?.[type] ?? emptySpot()
}
// ONE definition of "יושבת" (settled), used by every screen (user test 2026-12-01): two right
// answers in a row, and still true now. A wrong answer unsettles the point; it settles again
// after two more right in a row. `mastered` on the record only remembers "was settled once".
// Round 4: and on two DIFFERENT days (two right answers in one sitting settled a point — the text
// promised "פעמיים ברצף", the player saw it after what felt like one). Records from before round 4
// have no okDays and keep their old state.
export const SETTLE_STREAK = 2
export function isSettled(sp: SpotProgress | undefined): boolean {
  if (!sp || sp.streak < SETTLE_STREAK) return false
  return sp.placed === true || sp.okDays === undefined || sp.okDays.length >= 2
}
const localDay = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function isMastered(p: TrainerProgress, idea: IdeaId, type: string): boolean {
  return isSettled(spotOf(p, idea, type))
}

// Record one answer. Returns a NEW progress object (does not mutate).
export function recordAnswer(p: TrainerProgress, idea: IdeaId, type: string, ok: boolean, day: string = localDay()): TrainerProgress {
  const prev = spotOf(p, idea, type)
  const streak = ok ? prev.streak + 1 : 0
  const okDays = ok ? [...new Set([...(prev.okDays ?? []), day])].slice(-2) : []
  const next: SpotProgress = {
    streak,
    attempts: prev.attempts + 1,
    correct: prev.correct + (ok ? 1 : 0),
    mastered: false,
    okDays,
    ...(ok && prev.placed ? { placed: true } : {}),
  }
  next.mastered = prev.mastered || isSettled(next)
  return { ...p, [idea]: { ...(p[idea] ?? {}), [type]: next } }
}

// Mastery % of an idea = mastered spot-types / all spot-types in the idea.
// A passed skip check settles every point of the idea (round 3: the banner still read
// "0/8 יושבות" after the unit was skipped). Attempts are not touched — nothing is counted twice.
export function settleIdea(p: TrainerProgress, idea: IdeaId): TrainerProgress {
  const next: Record<string, SpotProgress> = { ...(p[idea] ?? {}) }
  for (const t of spotTypesOfIdea(idea)) { const sp = next[t] ?? emptySpot(); next[t] = { ...sp, streak: Math.max(sp.streak, 2), mastered: true, placed: true } }
  return { ...p, [idea]: next }
}
export function masteryPct(p: TrainerProgress, idea: IdeaId): number {
  const types = spotTypesOfIdea(idea)
  if (types.length === 0) return 0
  const done = types.filter(t => isMastered(p, idea, t)).length
  return Math.round((done / types.length) * 100)
}

// Round 11 (item 8): "0% מהנקודות יושבות" after 8 out of 8 looked broken. A point sits after right
// answers on two different days, so a perfect first session is 0% settled — but its points are on the
// way: right in a row today, waiting for one more day. Counted here, so the screen can say so.
export function onTheWay(p: TrainerProgress, idea: IdeaId): number {
  return spotTypesOfIdea(idea).filter(t => { const sp = spotOf(p, idea, t); return !isSettled(sp) && (sp?.streak ?? 0) >= SETTLE_STREAK }).length
}

function shuffleWith<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Build a session queue: one deal per spot-type, types NOT yet mastered
// first (shuffled), mastered types after (as review). A type with several
// deals contributes a random one.
export function buildSessionQueue(idea: IdeaId, p: TrainerProgress, rng: () => number = Math.random, recent: readonly string[] = []): Scenario[] {
  const all = scenariosOfIdea(idea)
  const byType = new Map<string, Scenario[]>()
  for (const s of all) {
    const a = byType.get(s.type) ?? []
    a.push(s); byType.set(s.type, a)
  }
  const fresh: Scenario[] = []
  const review: Scenario[] = []
  for (const [type, deals] of byType) {
    const pick = leastRecent(deals, recent, rng)
    ;(isMastered(p, idea, type) ? review : fresh).push(pick)
  }
  return [...shuffleWith(fresh, rng), ...shuffleWith(review, rng)]
}

// Less repetition (user test 2026-12-01): prefer a deal not served recently; among the
// unseen ones pick at random; if all were seen, the one seen longest ago.
export function leastRecent(deals: Scenario[], recent: readonly string[], rng: () => number = Math.random): Scenario {
  const unseen = deals.filter(d => !recent.includes(d.id))
  if (unseen.length) return unseen[Math.floor(rng() * unseen.length)]
  return [...deals].sort((a, b) => recent.lastIndexOf(a.id) - recent.lastIndexOf(b.id))[0]
}
export const RECENT_LS_KEY = 'poker-coach-recent-v1'
export const RECENT_MAX = 60
export function loadRecent(): string[] {
  try { const r = JSON.parse(localStorage.getItem(RECENT_LS_KEY) ?? '[]'); return Array.isArray(r) ? r.filter(x => typeof x === 'string') : [] } catch { return [] }
}
export function pushRecent(ids: string[]): void {
  try { const r = loadRecent().filter(x => !ids.includes(x)); localStorage.setItem(RECENT_LS_KEY, JSON.stringify([...r, ...ids].slice(-RECENT_MAX))) } catch { /* private mode */ }
}

// Build a lesson queue for ONE path node: one random deal per given
// spot-type, unmastered types first (shuffled), mastered after (review).
export function buildNodeQueue(idea: IdeaId, types: string[], p: TrainerProgress, rng: () => number = Math.random): Scenario[] {
  const all = scenariosOfIdea(idea)
  const fresh: Scenario[] = []
  const review: Scenario[] = []
  for (const type of types) {
    const deals = all.filter(s => s.type === type)
    if (deals.length === 0) continue
    const pick = deals[Math.floor(rng() * deals.length)]
    ;(isMastered(p, idea, type) ? review : fresh).push(pick)
  }
  return [...shuffleWith(fresh, rng), ...shuffleWith(review, rng)]
}

// A deal of the same spot-type whose id is NOT in the exclude set (for
// re-asking a missed spot with new cards/numbers). Returns null when every
// deal of the type is excluded — the caller then defers the re-ask to a
// later lesson instead of repeating a deal the player already saw.
export function variantExcluding(idea: IdeaId, type: string, exclude: ReadonlySet<string>, rng: () => number = Math.random): Scenario | null {
  const deals = scenariosOfIdea(idea).filter(s => s.type === type && !exclude.has(s.id))
  if (deals.length === 0) return null
  return deals[Math.floor(rng() * deals.length)]
}

// A different deal of the same spot-type. Returns null when the type has
// only the excluded deal.
export function variantFor(idea: IdeaId, type: string, excludeId: string, rng: () => number = Math.random): Scenario | null {
  return variantExcluding(idea, type, new Set([excludeId]), rng)
}

export function loadTrainerProgress(): TrainerProgress {
  try {
    const raw = localStorage.getItem(TRAINER_LS_KEY)
    return raw ? (JSON.parse(raw) as TrainerProgress) : {}
  } catch { return {} }
}
export function saveTrainerProgress(p: TrainerProgress): void {
  try { guardedSet(TRAINER_LS_KEY, JSON.stringify(p)) } catch { /* private mode */ }
}

// Quick-drill counter: "נקודה n מתוך N" counts only the round's fixed points
// (N is set when the round starts); re-asks and "one more right" deals are
// shown as a repeat and never change N. Pure, unit-tested (preview report P2-2).
export type RoundCounter = { kind: 'point'; n: number; of: number } | { kind: 'repeat' }
export function roundCounter(queueIds: string[], idx: number, originalIds: ReadonlySet<string>): RoundCounter {
  if (!originalIds.has(queueIds[idx])) return { kind: 'repeat' }
  return { kind: 'point', n: queueIds.slice(0, idx + 1).filter(id => originalIds.has(id)).length, of: originalIds.size }
}

// "חיזוק אישי" (Phase 3, 2026-12-05): the idea and the up-to-3 points the player misses most.
// Order: lowest accuracy among points tried (at least 2 tries), then points tried but not settled.
// null = nothing tried yet (the drill then starts from the first idea as usual).
export function personalFocus(p: TrainerProgress, ideas: IdeaId[]): { idea: IdeaId; types: string[] } | null {
  const rows: { idea: IdeaId; type: string; acc: number; tries: number }[] = []
  for (const idea of ideas) for (const [type, s] of Object.entries(p[idea] ?? {})) {
    if (!s || s.attempts === 0 || s.placed) continue
    if (s.attempts >= 2 && s.correct / s.attempts >= 0.9 && s.streak >= 2) continue // solid: skip
    rows.push({ idea, type, acc: s.correct / s.attempts, tries: s.attempts })
  }
  if (!rows.length) return null
  rows.sort((a, b) => a.acc - b.acc || b.tries - a.tries)
  const idea = rows[0].idea
  return { idea, types: rows.filter(r => r.idea === idea).slice(0, 3).map(r => r.type) }
}
