// Duolingo-style game shell (v4): learning path, XP, levels, hearts, streak.
// Pure logic lives here so it is unit-testable; React components only render.
// Persistence: a NEW localStorage key — v3 mastery progress (mastery.ts)
// is never touched by this module except to READ it for the one-time seed.
import type { IdeaId } from './scenarios'
import type { Scenario } from './scenarios'
import { IDEAS, spotTypesOfIdea, scenariosOfIdea } from './scenarios'
import type { TrainerProgress } from './mastery'
import { isMastered, isSettled } from './mastery'
import { backupProgress, askPersistOnce } from './backup'
import { guardedSet } from './safeStore'

// ---------------- path ----------------
export type NodeKind = 'idea' | 'table' | 'exam' | 'finish'
export interface PathNode {
  id: string
  kind: NodeKind
  idea?: IdeaId
  types?: string[] // spot-types covered by an idea node
  part: number // 1-based part number inside its idea (idea nodes only)
  title: string // short label under the circle
  icon: string
}

const IDEA_ICONS: Record<IdeaId, string> = {
  select: '🎯', raise: '💪', weakace: '🪤', reads: '👀', draws: '🎴',
}

// Split a list into k roughly-equal consecutive chunks.
export function chunkEvenly<T>(items: T[], k: number): T[][] {
  if (items.length === 0) return []
  const n = Math.max(1, Math.min(k, items.length))
  const out: T[][] = []
  const base = Math.floor(items.length / n)
  let rem = items.length % n
  let i = 0
  for (let c = 0; c < n; c++) {
    const size = base + (rem > 0 ? 1 : 0)
    if (rem > 0) rem--
    out.push(items.slice(i, i + size))
    i += size
  }
  return out
}

// 2–3 nodes per idea, each covering ~3–4 spot-types (a lesson queue of
// ~4–5 spots once retries/completion deals are added by the player).
export function nodesForIdea(idea: IdeaId): PathNode[] {
  const types = spotTypesOfIdea(idea)
  const k = Math.max(1, Math.round(types.length / 3.5))
  return chunkEvenly(types, k).map((chunk, i) => ({
    id: `${idea}-${i + 1}`,
    kind: 'idea' as NodeKind,
    idea,
    types: chunk,
    part: i + 1,
    title: `שיעור ${i + 1}`,
    icon: IDEA_ICONS[idea],
  }))
}

export const PATH: PathNode[] = [
  ...IDEAS.flatMap(idea => nodesForIdea(idea.id)),
  { id: 'table', kind: 'table', part: 0, title: 'שולחן אימון', icon: '🃏' },
  { id: 'exam', kind: 'exam', part: 0, title: 'מבחן מסכם', icon: '📝' },
  { id: 'finish', kind: 'finish', part: 0, title: 'מוכן לערב המשחק', icon: '🏆' },
]

export function nodeById(id: string): PathNode {
  return PATH.find(n => n.id === id)!
}
export function isFirstNodeOfIdea(node: PathNode): boolean {
  return node.kind === 'idea' && node.part === 1
}

export type NodeState = 'done' | 'current' | 'locked'
// Sequential unlock: the first not-completed node is "current"; everything
// after it is locked; completed nodes stay replayable.
export function nodeStates(doneNodes: string[]): NodeState[] {
  const done = new Set(doneNodes)
  let currentGiven = false
  return PATH.map(n => {
    if (done.has(n.id)) return 'done'
    if (!currentGiven) { currentGiven = true; return 'current' }
    return 'locked'
  })
}
export function currentNodeId(doneNodes: string[]): string | null {
  const states = nodeStates(doneNodes)
  const i = states.indexOf('current')
  return i >= 0 ? PATH[i].id : null
}

// One-time seed: an idea node counts as already done when EVERY spot-type
// it covers was mastered under the v3 trainer.
export function seedDoneFromMastery(tp: TrainerProgress): string[] {
  return PATH
    .filter(n => n.kind === 'idea' && n.types!.every(t => isMastered(tp, n.idea!, t)))
    .map(n => n.id)
}

// ---------------- game state ----------------
export const GAME_LS_KEY = 'poker-coach-game-v1'
export const MAX_HEARTS = 5
export const XP_PER_CORRECT = 10
export const PERFECT_BONUS = 10
export const EXAM_XP = 30
export const TABLE_XP = 20
export const FINISH_XP = 10

export interface GameState {
  xp: number
  hearts: number
  heartsDay: string // local date key the hearts belong to
  doneNodes: string[]
  lessonDays: string[] // local date keys with >= 1 completed lesson
  frozenDays?: string[] // days covered by a streak freeze — keep the streak, are not lesson days (added 2026-11-30)
  // Lessons whose last play ended below REINFORCE_BELOW: nodeId -> the
  // spot-types missed in that play. A label only — it never gates the path.
  reinforce: Record<string, string[]>
  extras?: string[] // path extras done: 'chest:1', 'challenge:select' (2026-12-02)
  heartAt?: number // round 4: when the 30-minute refill clock started (ms); unset at full hearts
}

export function todayKey(d: Date = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function dayBefore(key: string): string {
  const [y, m, dd] = key.split('-').map(Number)
  const d = new Date(y, m - 1, dd)
  d.setDate(d.getDate() - 1)
  return todayKey(d)
}

export function emptyGame(d: Date = new Date()): GameState {
  return { xp: 0, hearts: MAX_HEARTS, heartsDay: todayKey(d), doneNodes: [], lessonDays: [], reinforce: {} }
}

// Hearts refill fully each new calendar day, and one heart comes back every 30 minutes
// (round 4: the path stayed on "לב אחד" all day). Returns the same object when nothing changed.
export const HEART_EVERY_MS = 30 * 60 * 1000
export function refreshHearts(g: GameState, d: Date = new Date()): GameState {
  const t = todayKey(d)
  if (g.heartsDay !== t) { const { heartAt: _drop, ...rest } = g; void _drop; return { ...rest, hearts: MAX_HEARTS, heartsDay: t } }
  if (g.hearts >= MAX_HEARTS) return g.heartAt === undefined ? g : (({ heartAt: _h, ...rest }) => { void _h; return rest })(g)
  const start = g.heartAt ?? d.getTime()
  const gained = Math.floor((d.getTime() - start) / HEART_EVERY_MS)
  if (gained <= 0) return g.heartAt === undefined ? { ...g, heartAt: start } : g
  const hearts = Math.min(MAX_HEARTS, g.hearts + gained)
  if (hearts >= MAX_HEARTS) { const { heartAt: _x, ...rest } = g; void _x; return { ...rest, hearts } }
  return { ...g, hearts, heartAt: start + gained * HEART_EVERY_MS }
}
// minutes until the next heart (null at full hearts) — for "לב חדש בעוד 12 דקות"
export function minutesToNextHeart(g: GameState, d: Date = new Date()): number | null {
  if (g.hearts >= MAX_HEARTS) return null
  const start = g.heartAt ?? d.getTime()
  return Math.max(1, Math.ceil((start + HEART_EVERY_MS - d.getTime()) / 60000))
}

export function loadGame(): GameState {
  try {
    const raw = localStorage.getItem(GAME_LS_KEY)
    if (!raw) return emptyGame()
    const parsed = JSON.parse(raw) as GameState
    return refreshHearts({ ...emptyGame(), ...parsed })
  } catch { return emptyGame() }
}
export function gameStored(): boolean {
  try { return localStorage.getItem(GAME_LS_KEY) !== null } catch { return false }
}
export function saveGame(g: GameState): void {
  try { if (!guardedSet(GAME_LS_KEY, JSON.stringify(g))) return } catch { /* private mode */ }
  // round 13 (item 4): a copy in IndexedDB; after the first lesson, ask the browser to keep the storage
  backupProgress()
  if (g.doneNodes.length > 0) askPersistOnce()
}

export function loseHeart(g: GameState, d: Date = new Date()): GameState {
  // the refill clock starts with the first heart lost from full
  return { ...g, hearts: Math.max(0, g.hearts - 1), heartAt: g.hearts >= MAX_HEARTS || g.heartAt === undefined ? d.getTime() : g.heartAt }
}
export function refillHearts(g: GameState, d: Date = new Date(), n: number = MAX_HEARTS): GameState {
  return { ...g, hearts: Math.max(g.hearts, Math.min(MAX_HEARTS, n)), heartsDay: todayKey(d) }
}
// Out of hearts mid-lesson: the lesson is NOT restarted (user test 2026-12-01: "the hearts
// reset — people won't come back"). The player continues from the same hand with a few hearts.
export const CONTINUE_HEARTS = 3

// Record a completed node: XP, node done, and today counts for the streak.
export function awardCompletion(g: GameState, nodeId: string, xpGain: number, d: Date = new Date()): GameState {
  const t = todayKey(d)
  return {
    ...g,
    xp: g.xp + xpGain,
    doneNodes: g.doneNodes.includes(nodeId) ? g.doneNodes : [...g.doneNodes, nodeId],
    lessonDays: g.lessonDays.includes(t) ? g.lessonDays : [...g.lessonDays, t],
  }
}

// ---------------- needs reinforcement (a label, never a gate) ----------------
// A lesson finished with accuracy below this share of correct decisions
// still COMPLETES (the next lesson unlocks as always) but is labelled
// "כדאי לחזק" on the map until its missed spot-types are settled again or
// the lesson is replayed at or above the threshold.
export const REINFORCE_BELOW = 0.6

export function lessonNeedsReinforcement(correct: number, decisions: number): boolean {
  return decisions > 0 && correct / decisions < REINFORCE_BELOW
}

// Store the outcome of one finished play of an idea lesson. Touches ONLY
// `reinforce` — doneNodes, xp, hearts and lessonDays are left as they are.
export function recordLessonResult(g: GameState, nodeId: string, correct: number, decisions: number, missedTypes: string[]): GameState {
  const prev = g.reinforce ?? {}
  if (lessonNeedsReinforcement(correct, decisions)) {
    const node = PATH.find(n => n.id === nodeId)
    const types = missedTypes.length ? [...new Set(missedTypes)] : [...(node?.types ?? [])]
    return { ...g, reinforce: { ...prev, [nodeId]: types } }
  }
  if (!(nodeId in prev)) return g
  const rest = { ...prev }
  delete rest[nodeId]
  return { ...g, reinforce: rest }
}

// A missed type counts as settled again when it is mastered AND its latest
// answer was right (a mastered type keeps its flag after a miss, but the
// miss resets the streak to 0 — so it must be answered right once more).
export function typeSettled(tp: TrainerProgress, idea: IdeaId, type: string): boolean {
  return isSettled(tp[idea]?.[type])
}

// The reinforcement labels still worth showing: nodeId -> missed types not
// yet settled. Derived on read from mastery; nothing is recounted.
export function activeReinforcement(g: GameState, tp: TrainerProgress): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [id, types] of Object.entries(g.reinforce ?? {})) {
    const node = PATH.find(n => n.id === id)
    if (!node || node.kind !== 'idea') continue
    const open = types.filter(t => !typeSettled(tp, node.idea!, t))
    if (open.length) out[id] = open
  }
  return out
}

// Drop labels whose types are all settled (persisted cleanup after any
// mastery change). Returns the SAME object when nothing changes.
export function clearSettledReinforcement(g: GameState, tp: TrainerProgress): GameState {
  const active = activeReinforcement(g, tp)
  const before = Object.keys(g.reinforce ?? {})
  if (before.length === Object.keys(active).length) return g
  const kept: Record<string, string[]> = {}
  for (const id of before) if (id in active) kept[id] = g.reinforce[id]
  return { ...g, reinforce: kept }
}

// ---------------- levels: skip an idea after a short check ----------------
// An experienced player can pass a short check on the idea that is next on
// the path and skip its lessons. Skipped lessons count as done (the path
// moves on) but earn no XP and no streak day.
export const PLACEMENT_QUESTIONS = 6
export const PLACEMENT_PASS = 5

export function placementPassed(correct: number, total: number = PLACEMENT_QUESTIONS): boolean {
  return total >= PLACEMENT_QUESTIONS && correct >= PLACEMENT_PASS
}

// The idea a check can skip right now: the one holding the current node.
// The skip-test is offered only for an idea the user has not started (no lesson of it
// done) and not mastered (review 2026-11-30 #5a).
export function skippableIdea(doneNodes: string[], isMastered: (idea: IdeaId) => boolean = () => false): IdeaId | null {
  const cur = PATH.find(n => !doneNodes.includes(n.id))
  if (!cur || cur.kind !== 'idea') return null
  const started = PATH.some(n => n.kind === 'idea' && n.idea === cur.idea && doneNodes.includes(n.id))
  return started || isMastered(cur.idea!) ? null : cur.idea!
}

// One deal from each of PLACEMENT_QUESTIONS different spot-types of the idea.
export function pickPlacement(idea: IdeaId, rng: () => number = Math.random): Scenario[] {
  const types = [...spotTypesOfIdea(idea)]
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [types[i], types[j]] = [types[j], types[i]] }
  return types.slice(0, PLACEMENT_QUESTIONS).map(t => {
    const deals = scenariosOfIdea(idea).filter(s => s.type === t)
    return deals[Math.floor(rng() * deals.length)]
  })
}

// A passed skip check is real work (user test 2026-12-01, stage 5): XP per lesson skipped,
// and today counts for the streak — like finishing a lesson.
export const SKIP_XP_PER_LESSON = 15
export function skipIdea(g: GameState, idea: IdeaId, d: Date = new Date()): GameState {
  const ids = PATH.filter(n => n.kind === 'idea' && n.idea === idea).map(n => n.id)
  const add = ids.filter(id => !g.doneNodes.includes(id))
  if (!add.length) return g
  const t = todayKey(d)
  return {
    ...g,
    doneNodes: [...g.doneNodes, ...add],
    xp: g.xp + SKIP_XP_PER_LESSON * add.length,
    lessonDays: g.lessonDays.includes(t) ? g.lessonDays : [...g.lessonDays, t],
  }
}

// Consecutive days with a completed lesson, ending today — or yesterday
// (today is still playable, the streak is not broken yet).
export function streakOf(g: GameState, d: Date = new Date()): number {
  const days = new Set([...g.lessonDays, ...(g.frozenDays ?? [])])
  let cursor = todayKey(d)
  if (!days.has(cursor)) {
    cursor = dayBefore(cursor)
    if (!days.has(cursor)) return 0
  }
  let n = 0
  while (days.has(cursor)) { n++; cursor = dayBefore(cursor) }
  return n
}

// ---------------- levels ----------------
export interface Level { min: number; title: string }
// Round 12 (item 4): the XP ladder is a NUMBER ("רמה 3"). Rank names belong to one ladder only — the
// skill rank (journey.ts rankOf: "מתחיל", "שחקן מחושב"…) — so the profile never shows two names.
export const LEVELS: Level[] = [
  { min: 0, title: 'רמה 1' },
  { min: 100, title: 'רמה 2' },
  { min: 250, title: 'רמה 3' },
  { min: 450, title: 'רמה 4' },
  { min: 700, title: 'רמה 5' },
]
export function levelOf(xp: number): { level: Level; next: Level | null; intoLevel: number; span: number } {
  let cur = LEVELS[0]
  for (const l of LEVELS) if (xp >= l.min) cur = l
  const next = LEVELS[LEVELS.indexOf(cur) + 1] ?? null
  return { level: cur, next, intoLevel: xp - cur.min, span: next ? next.min - cur.min : 0 }
}

// Encouragement bubbles next to the mascot on the path (plain Hebrew).
export const CHEERS: string[] = [
  'יאללה, עוד שיעור אחד וזה נכנס לראש.',
  'כל החלטה נכונה כאן היא כסף אמיתי בערב המשחק.',
  'לאט ובטוח — ככה בונים שחקן.',
  'היום מתאמנים, בערב המשחק קוטפים.',
  'טעות באימון היא שיעור זול. טעות בשולחן עולה כסף.',
  'אתה מתקדם יפה — תמשיך בדיוק ככה.',
]
export function cheerFor(dayIndex: number): string {
  return CHEERS[Math.abs(dayIndex) % CHEERS.length]
}

// ---------------- path extras (2026-12-02, stage 5) ----------------
// Each idea is a UNIT: its lessons, then the unit challenge (5 full hands against the bots at
// the practice table). After units 2 and 4: a treasure chest and a review node (spaced
// repetition). Extras never gate the path — they are rewards and practice along the way.
export const CHALLENGE_HANDS = 5
export const CHALLENGE_XP = 30
export const CHESTS: { id: string; afterUnit: number; xp: number; coins: number }[] = [
  { id: 'chest:1', afterUnit: 1, xp: 25, coins: 20 },
  { id: 'chest:2', afterUnit: 3, xp: 40, coins: 40 },
]
export const REVIEW_AFTER_UNITS = [1, 3]
// Round 12 (item 12): has the player opened any lesson of this idea? If not, its numbers come from the table.
export function ideaStarted(doneNodes: string[], idea: IdeaId): boolean {
  return PATH.some(n => n.kind === 'idea' && n.idea === idea && doneNodes.includes(n.id))
}
export function unitDone(doneNodes: string[], idea: IdeaId): boolean {
  return PATH.filter(n => n.kind === 'idea' && n.idea === idea).every(n => doneNodes.includes(n.id))
}
export function extraDone(g: GameState, id: string): boolean { return (g.extras ?? []).includes(id) }
export function markExtra(g: GameState, id: string, xp = 0): GameState {
  return extraDone(g, id) ? g : { ...g, extras: [...(g.extras ?? []), id], xp: g.xp + xp }
}
// a chest opens once, when the unit before it is done
export function chestState(g: GameState, chest: { afterUnit: number; id: string }, unitIdeas: IdeaId[]): 'locked' | 'ready' | 'opened' {
  if (extraDone(g, chest.id)) return 'opened'
  return unitDone(g.doneNodes, unitIdeas[chest.afterUnit]) ? 'ready' : 'locked'
}
export function challengeState(g: GameState, idea: IdeaId): 'locked' | 'ready' | 'done' {
  if (extraDone(g, `challenge:${idea}`)) return 'done'
  return unitDone(g.doneNodes, idea) ? 'ready' : 'locked'
}
