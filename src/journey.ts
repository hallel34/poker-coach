// The learning journey layer (2026-11-29): stats, spaced repetition, daily
// quests, the weekly challenge, achievements, skill rank and cosmetics.
// Pure logic, unit-tested. It never changes lesson/drill grading: it only
// LISTENS to the existing mastery data (mastery.ts) by diffing attempts and
// correct answers per spot-type, and to three app events (lesson finished,
// practice-table hand finished, exam finished).
// Storage: its own versioned key. Missing or malformed data is rebuilt from
// the existing game + mastery state, so upgrading users keep their history.
import type { IdeaId } from './scenarios'
import { IDEAS, spotTypesOfIdea } from './scenarios'
import type { TrainerProgress } from './mastery'
import { spotOf, isSettled } from './mastery'
import { guardedSet } from './safeStore'
import type { GameState } from './game'
import { PATH, todayKey, streakOf } from './game'
import { backupProgress } from './backup'
import type { DailyGoal } from './prefs'
import type { Wallet } from './coins'
import { emptyWallet, sanitizeWallet, SHOP } from './coins'

export const JOURNEY_KEY = 'poker-coach-journey-v1'
const DAY_MS = 86_400_000

// ---------------- spaced repetition (Leitner boxes) ----------------
// A spot-type sits in a box 0..5. A right answer moves it up one box, a
// wrong answer sends it back to box 0. It is due for review when the box's
// interval has passed since it was last answered. Box 0 = due now.
export const BOX_DAYS = [0, 1, 2, 4, 8, 16]
export interface SkillMem { last: number; box: number; seen: number; ok: number; wrong: number }
export const skillKey = (idea: IdeaId, type: string) => `${idea}/${type}`

export function dueAt(m: SkillMem): number { return m.last + BOX_DAYS[Math.min(m.box, BOX_DAYS.length - 1)] * DAY_MS }
export function isDue(m: SkillMem | undefined, now: number): boolean { return !!m && dueAt(m) <= now }
export function reviewAfter(m: SkillMem): number { return BOX_DAYS[Math.min(m.box, BOX_DAYS.length - 1)] }

export function applyAnswerMem(m: SkillMem | undefined, ok: boolean, now: number): SkillMem {
  const p = m ?? { last: now, box: 0, seen: 0, ok: 0, wrong: 0 }
  return {
    last: now,
    box: ok ? Math.min(BOX_DAYS.length - 1, p.box + 1) : 0,
    seen: p.seen + 1,
    ok: p.ok + (ok ? 1 : 0),
    wrong: p.wrong + (ok ? 0 : 1),
  }
}

// ---------------- state ----------------
export interface DayStat { dec: number; ok: number; lessons: number; hands: number; xp?: number } // xp: added 2026-11-29 (daily goal)
export interface Activity { t: number; text: string }
export type CardBack = 'midnight' | 'ruby' | 'emerald' | 'gold' | 'frost' | 'forest' | 'dune' | 'wave' | 'paws'
export type Felt = 'emerald' | 'navy' | 'burgundy' | 'frost' | 'forest' | 'dune' | 'wave' | 'slate' | 'royal'
// The arena (2026-12-21): looks won in cups and seasons. They are never sold, so they are kept apart from the shop's items.
export const PRIZE_BACKS: CardBack[] = ['frost', 'forest', 'dune', 'wave', 'paws']
export const PRIZE_FELTS: Felt[] = ['frost', 'forest', 'dune', 'wave', 'slate', 'royal']
export interface CupRecord { played: number; won: number; best: number; stars: number; paid: string } // best: the best place (0 = none yet); paid: the day (weekly cup: the week) of the last chips prize
export interface WeekCup { key: string; place: number; pct: number | null; hands: number } // this week's counted attempt
export interface ArenaState {
  cups: Record<string, CupRecord>
  week: WeekCup | null
  season: Record<string, number[]> // month -> the season steps already collected
  looks: string[] // 'felt:frost', 'cardBack:paws'…
  badges: string[] // months whose season was finished
}
export const emptyArena = (): ArenaState => ({ cups: {}, week: null, season: {}, looks: [], badges: [] })
export type Avatar = 'spade' | 'heart' | 'diamond' | 'club'
export type Trophies = [number, number, number] // weekly-table places 1, 2, 3 (gold, silver, bronze)
// The weekly table's prizes (2026-12-15): chips for the shop by last week's place. Kept here, not in
// league.ts, so the path screen can give them without loading the table's code.
export const PRIZE_CHIPS: Record<1 | 2 | 3, number> = { 1: 100, 2: 60, 3: 30 }
export const prizeChips = (place: number | null): number => (place === 1 || place === 2 || place === 3 ? PRIZE_CHIPS[place] : 0)
export function addTrophy(t: Trophies | undefined, place: number): Trophies {
  const n: Trophies = [...(t ?? [0, 0, 0])] as Trophies
  if (place >= 1 && place <= 3) n[place - 1]++
  return n
}
export interface Journey {
  v: 1
  days: Record<string, DayStat>
  skills: Record<string, SkillMem>
  counters: { lessons: number; perfect: number; hands: number; dec: number; ok: number }
  unlocked: Record<string, string> // achievement id -> day unlocked
  quests: { day: string; done: string[] } // quest ids completed (and rewarded) that day
  week: { key: string; types: string[]; done: boolean } // distinct types answered right this week
  activity: Activity[]
  look: { cardBack: CardBack; felt: Felt; avatar: Avatar }
  sound: boolean
  ideaExtra?: Record<string, { dec: number; ok: number }> // round 9: table / untyped decisions by idea
  daily: { day: string; done: boolean; tries: number } // daily challenge (added 2026-11-29)
  wallet: Wallet // PokerBear chips (added 2026-11-30)
  trophies: Trophies // weekly table prizes (added 2026-12-15)
  arena: ArenaState // cups, seasons and their prizes (added 2026-12-21)
  prizeWeek: string // the last week whose table place was asked for ('' = never)
}

export function emptyJourney(): Journey {
  return {
    v: 1, days: {}, skills: {},
    counters: { lessons: 0, perfect: 0, hands: 0, dec: 0, ok: 0 },
    unlocked: {}, quests: { day: '', done: [] }, week: { key: '', types: [], done: false },
    activity: [], look: { cardBack: 'midnight', felt: 'emerald', avatar: 'spade' }, sound: true,
    daily: { day: '', done: false, tries: 0 },
    wallet: emptyWallet(),
    trophies: [0, 0, 0], prizeWeek: '', arena: emptyArena(),
  }
}

// Upgrading users: totals come from the mastery data they already have, and
// every practised type starts in a box matching its mastery, reviewed today.
export function seedJourney(g: GameState, tp: TrainerProgress, now: number = Date.now()): Journey {
  const j = emptyJourney()
  for (const idea of IDEAS) {
    for (const t of spotTypesOfIdea(idea.id)) {
      const s = spotOf(tp, idea.id, t)
      if (!s.attempts) continue
      j.counters.dec += s.attempts
      j.counters.ok += s.correct
      j.skills[skillKey(idea.id, t)] = { last: now, box: isSettled(s) ? 2 : Math.min(1, s.streak), seen: s.attempts, ok: s.correct, wrong: s.attempts - s.correct }
    }
  }
  j.counters.lessons = g.doneNodes.filter(id => PATH.find(n => n.id === id)?.kind === 'idea').length
  return j
}

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {})
const strs = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string'))] : [])
function sanitizeArena(raw: unknown): ArenaState {
  const r = obj(raw), w = obj(r.week)
  return {
    cups: Object.fromEntries(Object.entries(obj(r.cups)).map(([k, v]) => { const c = obj(v); return [k, { played: num(c.played), won: num(c.won), best: num(c.best), stars: num(c.stars), paid: String(c.paid ?? '') }] })),
    week: typeof w.key === 'string' ? { key: w.key, place: num(w.place, 5), pct: typeof w.pct === 'number' ? w.pct : null, hands: num(w.hands) } : null,
    season: Object.fromEntries(Object.entries(obj(r.season)).map(([k, v]) => [k, Array.isArray(v) ? v.filter(x => typeof x === 'number') : []])),
    looks: strs(r.looks).filter(x => [...PRIZE_BACKS.map(b => `cardBack:${b}`), ...PRIZE_FELTS.map(f => `felt:${f}`)].includes(x)),
    badges: strs(r.badges),
  }
}
const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
// Accepts anything; returns a valid Journey (merging defaults field by field).
export function sanitizeJourney(raw: unknown): Journey | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<Journey>
  if (r.v !== 1) return null
  const e = emptyJourney()
  const look = { ...e.look, ...(r.look ?? {}) }
  return {
    v: 1,
    days: r.days && typeof r.days === 'object' ? r.days : {},
    skills: r.skills && typeof r.skills === 'object' ? r.skills : {},
    counters: { lessons: num(r.counters?.lessons), perfect: num(r.counters?.perfect), hands: num(r.counters?.hands), dec: num(r.counters?.dec), ok: num(r.counters?.ok) },
    unlocked: r.unlocked && typeof r.unlocked === 'object' ? r.unlocked : {},
    quests: { day: String(r.quests?.day ?? ''), done: Array.isArray(r.quests?.done) ? r.quests!.done : [] },
    week: { key: String(r.week?.key ?? ''), types: Array.isArray(r.week?.types) ? r.week!.types : [], done: !!r.week?.done },
    activity: Array.isArray(r.activity) ? r.activity.slice(0, 30) : [],
    ideaExtra: r.ideaExtra && typeof r.ideaExtra === 'object' ? r.ideaExtra : {},
    look,
    sound: r.sound !== false,
    // older saves have no daily challenge yet: start empty (migration, unit-tested)
    daily: { day: String(r.daily?.day ?? ''), done: !!r.daily?.done, tries: num(r.daily?.tries) },
    // older saves have no wallet yet: start empty (migration, unit-tested)
    wallet: sanitizeWallet(r.wallet),
    // older saves have no trophies yet: start at none (migration, unit-tested)
    trophies: Array.isArray(r.trophies) && r.trophies.length === 3 ? (r.trophies.map(x => Math.max(0, Math.floor(num(x)))) as Trophies) : [0, 0, 0],
    prizeWeek: typeof r.prizeWeek === 'string' ? r.prizeWeek : '',
    // older saves have no arena yet: start empty (migration, unit-tested)
    arena: sanitizeArena(r.arena),
  }
}

export function loadJourney(g: GameState, tp: TrainerProgress): Journey {
  try {
    const raw = localStorage.getItem(JOURNEY_KEY)
    const j = raw ? sanitizeJourney(JSON.parse(raw)) : null
    if (j) return j
  } catch { /* fall through to a fresh seed */ }
  const seeded = seedJourney(g, tp)
  saveJourney(seeded)
  return seeded
}
export function saveJourney(j: Journey): void {
  try { guardedSet(JOURNEY_KEY, JSON.stringify(j)) } catch { /* private mode */ }
  backupProgress()
}

// ---------------- calendar helpers ----------------
// Week key = the local date of that week's Sunday (the Israeli week).
export function weekKey(d: Date = new Date()): string {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  s.setDate(s.getDate() - s.getDay())
  return todayKey(s)
}
export function weekIdea(d: Date = new Date()): IdeaId {
  const s = new Date(weekKey(d) + 'T12:00:00')
  const n = Math.floor(s.getTime() / (7 * DAY_MS))
  return IDEAS[((n % IDEAS.length) + IDEAS.length) % IDEAS.length].id
}
function bumpDay(j: Journey, d: Date, f: Partial<DayStat>): Record<string, DayStat> {
  const k = todayKey(d)
  const cur = j.days[k] ?? { dec: 0, ok: 0, lessons: 0, hands: 0 }
  const next: DayStat = { ...cur, dec: cur.dec + (f.dec ?? 0), ok: cur.ok + (f.ok ?? 0), lessons: cur.lessons + (f.lessons ?? 0), hands: cur.hands + (f.hands ?? 0) }
  if (f.xp) next.xp = (cur.xp ?? 0) + f.xp
  const days = { ...j.days, [k]: next }
  const keys = Object.keys(days).sort()
  for (const old of keys.slice(0, Math.max(0, keys.length - 120))) delete days[old]
  return days
}
function rollPeriods(j: Journey, d: Date): Journey {
  const t = todayKey(d), w = weekKey(d)
  let out = j
  if (out.quests.day !== t) out = { ...out, quests: { day: t, done: [] } }
  if (out.week.key !== w) out = { ...out, week: { key: w, types: [], done: false } }
  return out
}
export function log(j: Journey, text: string, now: number = Date.now()): Journey {
  return { ...j, activity: [{ t: now, text }, ...j.activity].slice(0, 30) }
}

// ---------------- events ----------------
// "Meaningful" right answers feed the quests: a type that is not mastered
// yet, or one whose review is due. Replaying something already settled
// still trains, but it cannot farm quest progress.
export interface Answer { idea: IdeaId; type: string; ok: boolean; meaningful: boolean; due: boolean }

// Diff two mastery snapshots into individual answers (attempts only grow).
export function answersBetween(prev: TrainerProgress, next: TrainerProgress, j: Journey, now: number = Date.now()): Answer[] {
  const out: Answer[] = []
  for (const idea of IDEAS) {
    const n = next[idea.id]
    if (!n) continue
    for (const [type, s] of Object.entries(n)) {
      const p = spotOf(prev, idea.id, type)
      const dAtt = s.attempts - p.attempts
      if (dAtt <= 0) continue
      const dOk = Math.max(0, Math.min(dAtt, s.correct - p.correct))
      const mem = j.skills[skillKey(idea.id, type)]
      const due = isDue(mem, now)
      const meaningful = !isSettled(p) || due
      for (let i = 0; i < dAtt; i++) out.push({ idea: idea.id, type, ok: i < dOk, meaningful, due })
    }
  }
  return out
}

// Today's quest counters live alongside the day stats so they reset at midnight.
export type DayQuest = DayStat & { mok?: number; dok?: number; perf?: number }

// checkOnly: answers from the skip check (placement). They update the review
// memory only — no counters, quests or weekly progress, so a skip earns no XP.
export function recordAnswers(j0: Journey, answers: Answer[], d: Date = new Date(), checkOnly = false): Journey {
  if (!answers.length) return j0
  const now = d.getTime()
  let j = rollPeriods(j0, d)
  const skills = { ...j.skills }
  if (checkOnly) {
    for (const a of answers) { const k = skillKey(a.idea, a.type); skills[k] = applyAnswerMem(skills[k], a.ok, now) }
    return { ...j, skills }
  }
  let ok = 0, mok = 0, dok = 0
  const weekTypes = new Set(j.week.types)
  const wIdea = weekIdea(d)
  for (const a of answers) {
    const k = skillKey(a.idea, a.type)
    skills[k] = applyAnswerMem(skills[k], a.ok, now)
    if (a.ok) {
      ok++
      if (a.meaningful) mok++
      if (a.due) dok++
      if (a.idea === wIdea) weekTypes.add(a.type)
    }
  }
  const days = bumpDay(j, d, { dec: answers.length, ok })
  const t = todayKey(d)
  const dq = days[t] as DayQuest
  days[t] = { ...dq, mok: (dq.mok ?? 0) + mok, dok: (dq.dok ?? 0) + dok } as DayQuest
  j = { ...j, skills, days, counters: { ...j.counters, dec: j.counters.dec + answers.length, ok: j.counters.ok + ok }, week: { ...j.week, types: [...weekTypes] } }
  return j
}

export function recordLesson(j0: Journey, title: string, correct: number, decisions: number, d: Date = new Date()): Journey {
  let j = rollPeriods(j0, d)
  const perfect = decisions > 0 && correct === decisions
  const days = bumpDay(j, d, { lessons: 1 })
  if (perfect) { const t = todayKey(d); const dq = days[t] as DayQuest; days[t] = { ...dq, perf: (dq.perf ?? 0) + 1 } as DayQuest }
  j = { ...j, days, counters: { ...j.counters, lessons: j.counters.lessons + 1, perfect: j.counters.perfect + (perfect ? 1 : 0) } }
  return log(j, `סיימת שיעור: ${title} (${correct}/${decisions})`, d.getTime())
}

// Lesson decisions that train no single point (a hand's follow-up decisions) still count as
// decisions: the profile's "decisions / accuracy" equals the sum of the lesson summaries.
export function recordExtraDecisions(j0: Journey, dec: number, ok: number, d: Date = new Date(), idea?: string): Journey {
  if (dec <= 0) return j0
  const j = rollPeriods(j0, d)
  // round 9: a decision with an idea also counts in "דיוק לפי רעיון" (the table's decisions had none)
  const ideaExtra = idea ? { ...(j.ideaExtra ?? {}), [idea]: { dec: (j.ideaExtra?.[idea]?.dec ?? 0) + dec, ok: (j.ideaExtra?.[idea]?.ok ?? 0) + ok } } : j.ideaExtra
  return { ...j, ideaExtra, days: bumpDay(j, d, { dec, ok }), counters: { ...j.counters, dec: j.counters.dec + dec, ok: j.counters.ok + ok } }
}

export function recordHand(j0: Journey, d: Date = new Date()): Journey {
  const j = rollPeriods(j0, d)
  return { ...j, days: bumpDay(j, d, { hands: 1 }), counters: { ...j.counters, hands: j.counters.hands + 1 } }
}

// ---------------- daily quests ----------------
export interface Quest { id: string; title: string; target: number; xp: number; progress: (q: DayQuest) => number }
export const QUEST_POOL: Record<string, Quest> = {
  lessons: { id: 'lessons', title: 'לסיים 2 שיעורים', target: 2, xp: 15, progress: q => q.lessons },
  correct: { id: 'correct', title: '5 החלטות נכונות בנקודות שעוד לא יושבות', target: 5, xp: 15, progress: q => q.mok ?? 0 },
  hand: { id: 'hand', title: 'לשחק יד מלאה בשולחן האימון', target: 1, xp: 10, progress: q => q.hands },
  review: { id: 'review', title: 'לענות נכון על 3 נקודות שהגיע זמן לחזור עליהן', target: 3, xp: 15, progress: q => q.dok ?? 0 },
  perfect: { id: 'perfect', title: 'לסיים שיעור בלי אף טעות', target: 1, xp: 20, progress: q => q.perf ?? 0 },
}
// Three quests a day: two fixed learning goals plus one rotating goal.
export function questsFor(d: Date = new Date()): Quest[] {
  const rot = ['hand', 'review', 'perfect']
  const n = Math.floor(new Date(todayKey(d) + 'T12:00:00').getTime() / DAY_MS)
  return [QUEST_POOL.lessons, QUEST_POOL.correct, QUEST_POOL[rot[((n % 3) + 3) % 3]]]
}
export function questProgress(j: Journey, d: Date = new Date()): { quest: Quest; value: number; done: boolean; claimed: boolean }[] {
  const t = todayKey(d)
  const q = (j.days[t] ?? { dec: 0, ok: 0, lessons: 0, hands: 0 }) as DayQuest
  const claimed = j.quests.day === t ? j.quests.done : []
  return questsFor(d).map(quest => {
    const value = Math.min(quest.target, quest.progress(q))
    return { quest, value, done: value >= quest.target, claimed: claimed.includes(quest.id) }
  })
}

// ---------------- weekly challenge ----------------
export const WEEK_TARGET = 4
export const WEEK_XP = 50
export function weeklyChallenge(j: Journey, d: Date = new Date()): { idea: IdeaId; value: number; target: number; done: boolean; claimed: boolean } {
  const idea = weekIdea(d)
  const same = j.week.key === weekKey(d)
  const value = Math.min(WEEK_TARGET, same ? j.week.types.length : 0)
  return { idea, value, target: WEEK_TARGET, done: value >= WEEK_TARGET, claimed: same && j.week.done }
}

// ---------------- achievements ----------------
export interface AchContext { j: Journey; g: GameState; tp: TrainerProgress; now: Date }
export interface Achievement {
  id: string; icon: string; title: string; desc: string; xp: number
  reward?: { kind: 'cardBack'; id: CardBack } | { kind: 'felt'; id: Felt } | { kind: 'avatar'; id: Avatar }
  test: (c: AchContext) => boolean
}
const allMastered = (tp: TrainerProgress, idea: IdeaId) => spotTypesOfIdea(idea).every(t => isSettled(spotOf(tp, idea, t)))
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-lesson', icon: 'play', title: 'השיעור הראשון', desc: 'לסיים שיעור ראשון במסלול', xp: 10, test: c => c.j.counters.lessons >= 1 },
  { id: 'first-hand', icon: 'cards', title: 'יד ראשונה בשולחן', desc: 'לשחק יד מלאה בשולחן האימון', xp: 10, reward: { kind: 'avatar', id: 'heart' }, test: c => c.j.counters.hands >= 1 },
  { id: 'perfect', icon: 'star', title: 'שיעור מושלם', desc: 'לסיים שיעור בלי אף טעות', xp: 20, reward: { kind: 'cardBack', id: 'ruby' }, test: c => c.j.counters.perfect >= 1 },
  { id: 'streak-3', icon: 'flame', title: '3 ימים ברצף', desc: 'שיעור ביום, שלושה ימים רצוף', xp: 20, test: c => streakOf(c.g, c.now) >= 3 },
  { id: 'streak-5', icon: 'flame', title: '5 ימים ברצף', desc: 'שיעור ביום, חמישה ימים רצוף', xp: 30, reward: { kind: 'felt', id: 'navy' }, test: c => streakOf(c.g, c.now) >= 5 },
  { id: 'ok-25', icon: 'check', title: '25 החלטות נכונות', desc: 'בשיעורים ובתרגול המהיר', xp: 15, test: c => c.j.counters.ok >= 25 },
  { id: 'ok-100', icon: 'check', title: '100 החלטות נכונות', desc: 'בשיעורים ובתרגול המהיר', xp: 40, reward: { kind: 'felt', id: 'burgundy' }, test: c => c.j.counters.ok >= 100 },
  { id: 'preflop', icon: 'target', title: 'מומחה לפני הפלופ', desc: 'כל הנקודות של "אילו ידיים משחקים" יושבות', xp: 40, reward: { kind: 'avatar', id: 'diamond' }, test: c => allMastered(c.tp, 'select') },
  { id: 'raise', icon: 'bolt', title: 'מעלה בגודל הנכון', desc: 'כל הנקודות של רעיון ההעלאה יושבות', xp: 40, test: c => allMastered(c.tp, 'raise') },
  { id: 'reads', icon: 'eye', title: 'קורא שחקנים', desc: 'כל הנקודות של קריאת היריבים יושבות', xp: 40, reward: { kind: 'avatar', id: 'club' }, test: c => allMastered(c.tp, 'reads') },
  { id: 'potodds', icon: 'percent', title: 'מומחה מחיר וסיכוי', desc: 'כל הנקודות של ההשלמות יושבות', xp: 40, reward: { kind: 'cardBack', id: 'emerald' }, test: c => allMastered(c.tp, 'draws') },
  { id: 'hands-10', icon: 'cards', title: 'עשר ידיים מלאות', desc: 'לשחק 10 ידיים בשולחן האימון', xp: 30, test: c => c.j.counters.hands >= 10 },
  { id: 'exam', icon: 'book', title: 'עברת את המבחן', desc: 'לסיים את המבחן המסכם', xp: 30, test: c => c.g.doneNodes.includes('exam') },
  { id: 'path', icon: 'trophy', title: 'כל המסלול', desc: `לסיים את כל המסלול: ${PATH.filter(n => n.kind === 'idea').length} השיעורים, שולחן האימון והמבחן המסכם` /* round 12 (item 13): the words the path uses, not "13 שלבים" */, xp: 60, reward: { kind: 'cardBack', id: 'gold' }, test: c => PATH.every(n => c.g.doneNodes.includes(n.id)) },
]
export function newlyUnlocked(c: AchContext): Achievement[] {
  return ACHIEVEMENTS.filter(a => !c.j.unlocked[a.id] && a.test(c))
}

// ---------------- rewards: what is unlocked ----------------
export function owned(j: Journey): { cardBack: CardBack[]; felt: Felt[]; avatar: Avatar[] } {
  const o = { cardBack: ['midnight'] as CardBack[], felt: ['emerald'] as Felt[], avatar: ['spade'] as Avatar[] }
  for (const a of ACHIEVEMENTS) {
    if (!j.unlocked[a.id] || !a.reward) continue
    if (a.reward.kind === 'cardBack') o.cardBack.push(a.reward.id)
    if (a.reward.kind === 'felt') o.felt.push(a.reward.id)
    if (a.reward.kind === 'avatar') o.avatar.push(a.reward.id)
  }
  // won in the arena
  for (const id of j.arena?.looks ?? []) {
    const [kind, v] = id.split(':')
    if (kind === 'cardBack') o.cardBack.push(v as CardBack)
    if (kind === 'felt') o.felt.push(v as Felt)
  }
  // bought in the shop
  for (const id of j.wallet?.items ?? []) {
    const it = SHOP.find(s => s.id === id)
    if (it?.kind === 'cardBack' && !o.cardBack.includes(it.value)) o.cardBack.push(it.value)
    if (it?.kind === 'felt' && !o.felt.includes(it.value)) o.felt.push(it.value)
    if (it?.kind === 'avatar' && !o.avatar.includes(it.value)) o.avatar.push(it.value)
  }
  return o
}

// ---------------- skill rank: genuine learning, not XP ----------------
export const RANKS: { min: number; title: string }[] = [
  { min: 0, title: 'מתחיל' },
  { min: 5, title: 'מכיר את הבסיס' },
  { min: 12, title: 'שחקן מחושב' },
  { min: 20, title: 'קורא שולחן' },
  { min: 30, title: 'מקצוען של שולחן ביתי' },
]
export function masteredCount(tp: TrainerProgress): { done: number; total: number } {
  let done = 0, total = 0
  for (const idea of IDEAS) for (const t of spotTypesOfIdea(idea.id)) { total++; if (isSettled(spotOf(tp, idea.id, t))) done++ }
  return { done, total }
}
// Round 10: the starting rank follows what the player said in onboarding ("משחק באופן קבוע" is not
// "מתחיל"); settled points only move it up from there.
export const LEVEL_FLOOR: Record<string, number> = { new: 0, some: 1, regular: 2 }
// Round 11 (item 4): THE one source of the player's rank title — the profile header, the home card and
// the ladder's "current" step all read this. `earned` = the step reached by settled points alone; steps
// above it up to `idx` were reached by the level chosen at the start (the ladder says so instead of a
// points number, so "שחקן מחושב" never sits next to "0 נקודות").
export function rankOf(tp: TrainerProgress, level?: string | null): { title: string; next: { min: number; title: string } | null; done: number; total: number; idx: number; earned: number; fromLevel: boolean } {
  const { done, total } = masteredCount(tp)
  let earned = 0
  RANKS.forEach((r, i) => { if (done >= r.min) earned = i })
  const floor = Math.min(RANKS.length - 1, LEVEL_FLOOR[level ?? ''] ?? 0)
  const idx = Math.max(earned, floor)
  const cur = RANKS[idx]
  const next = RANKS[idx + 1] ?? null
  const master = done === total && total > 0
  return { title: master ? 'מאסטר PokerBear' : cur.title, next: master ? null : next, done, total, idx: master ? RANKS.length : idx, earned, fromLevel: floor > earned }
}

// ---------------- personalised: "what to improve today" ----------------
// Deterministic, explained in the UI: accuracy per idea from the skill
// memory (right answers ÷ answers, ideas with at least 4 answers), the
// weakest idea is the lowest accuracy; the recommended drill is the idea
// with the most spot-types due for review, ties broken by more past mistakes.
export interface IdeaStat { idea: IdeaId; seen: number; ok: number; acc: number | null; due: number; wrong: number }
export function ideaStats(j: Journey, now: number = Date.now()): IdeaStat[] {
  return IDEAS.map(idea => {
    let seen = 0, ok = 0, due = 0, wrong = 0
    for (const t of spotTypesOfIdea(idea.id)) {
      const m = j.skills[skillKey(idea.id, t)]
      if (!m) continue
      seen += m.seen; ok += m.ok; wrong += m.wrong
      if (isDue(m, now)) due++
    }
    const x = j.ideaExtra?.[idea.id]
    if (x) { seen += x.dec; ok += x.ok; wrong += x.dec - x.ok }
    return { idea: idea.id, seen, ok, acc: seen ? Math.round((ok / seen) * 100) : null, due, wrong }
  })
}
export function dueTypes(j: Journey, idea: IdeaId, now: number = Date.now()): string[] {
  return spotTypesOfIdea(idea)
    .map(t => ({ t, m: j.skills[skillKey(idea, t)] }))
    .filter(x => x.m && isDue(x.m, now))
    .sort((a, b) => (b.m!.wrong - a.m!.wrong) || (a.m!.box - b.m!.box))
    .map(x => x.t)
}
export interface Coaching { strongest: IdeaStat | null; weakest: IdeaStat | null; recommended: IdeaStat | null; recent: { thisWeek: number | null; lastWeek: number | null } }
export function coaching(j: Journey, d: Date = new Date()): Coaching {
  const st = ideaStats(j, d.getTime())
  const rated = st.filter(s => s.seen >= 4 && s.acc !== null)
  const strongest = rated.length ? [...rated].sort((a, b) => b.acc! - a.acc! || b.seen - a.seen)[0] : null
  const weakest = rated.length >= 2 ? [...rated].sort((a, b) => a.acc! - b.acc! || b.wrong - a.wrong)[0] : null
  const withDue = st.filter(s => s.due > 0)
  const recommended = withDue.length ? [...withDue].sort((a, b) => b.due - a.due || b.wrong - a.wrong)[0] : null
  const acc = (from: number, to: number) => {
    let dec = 0, ok = 0
    for (let i = from; i < to; i++) { const s = j.days[todayKey(new Date(d.getTime() - i * DAY_MS))]; if (s) { dec += s.dec; ok += s.ok } }
    return dec >= 5 ? Math.round((ok / dec) * 100) : null
  }
  return { strongest, weakest: weakest && strongest && weakest.idea === strongest.idea ? null : weakest, recommended, recent: { thisWeek: acc(0, 7), lastWeek: acc(7, 14) } }
}

// Weekly series for the profile charts (oldest first).
export function weeklySeries(j: Journey, weeks = 6, d: Date = new Date()): { label: string; dec: number; ok: number; acc: number | null }[] {
  const out = []
  for (let w = weeks - 1; w >= 0; w--) {
    let dec = 0, ok = 0
    for (let i = 0; i < 7; i++) { const s = j.days[todayKey(new Date(d.getTime() - (w * 7 + i) * DAY_MS))]; if (s) { dec += s.dec; ok += s.ok } }
    out.push({ label: w === 0 ? 'השבוע' : w === 1 ? 'שבוע שעבר' : `לפני ${w} שבועות`, dec, ok, acc: dec ? Math.round((ok / dec) * 100) : null })
  }
  return out
}

// ---------------- daily challenge + XP per day (brief tasks 2 and 3) ----------------
export function dailyOf(j: Journey, d: Date = new Date()): { done: boolean; tries: number } {
  return j.daily.day === todayKey(d) ? { done: j.daily.done, tries: j.daily.tries } : { done: false, tries: 0 }
}
// One answer to today's challenge. `first` = this answer completes it (the XP is given once).
export function recordDaily(j: Journey, ok: boolean, d: Date = new Date()): { j: Journey; first: boolean } {
  const cur = dailyOf(j, d)
  const first = ok && !cur.done
  return { j: { ...j, daily: { day: todayKey(d), done: cur.done || ok, tries: cur.tries + 1 } }, first }
}
// XP earned today, for the daily goal. Fed by every XP gain (App watches game.xp).
export function recordXp(j: Journey, gain: number, d: Date = new Date()): Journey {
  if (!(gain > 0)) return j
  return { ...j, days: bumpDay(j, d, { xp: gain }) }
}

// Daily goal (brief task 2): progress comes from the same day stats the rest of
// the app records — lessons finished, XP earned (every source), answers given.
export const GOAL_HE: Record<DailyGoal, { title: string; target: number; unit: string }> = {
  easy: { title: 'קל · 5 דקות ביום (שיעור אחד)', target: 1, unit: 'שיעורים' },
  regular: { title: 'רגיל · 10 דקות ביום (2 שיעורים)', target: 2, unit: 'שיעורים' },
  serious: { title: 'רציני · 20 דקות ביום (4 שיעורים)', target: 4, unit: 'שיעורים' },
  lesson: { title: 'לסיים שיעור אחד', target: 1, unit: 'שיעורים' },
  xp30: { title: 'לצבור 30 XP', target: 30, unit: 'XP' },
  answers10: { title: 'לענות על 10 שאלות תרגול', target: 10, unit: 'תשובות' },
}
export function goalProgress(goal: DailyGoal, j: Journey, d: Date = new Date()): { value: number; target: number; done: boolean } {
  const day = j.days[todayKey(d)]
  const target = GOAL_HE[goal].target
  const raw = goal === 'lesson' || goal === 'easy' || goal === 'regular' || goal === 'serious' ? (day?.lessons ?? 0) : goal === 'xp30' ? (day?.xp ?? 0) : (day?.dec ?? 0)
  return { value: Math.min(raw, target), target, done: raw >= target }
}

// Month grid for the streak calendar: weeks Sunday→Saturday, null = outside the month.
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1)
  const days = new Date(year, month + 1, 0).getDate()
  const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null)
  for (let dd = 1; dd <= days; dd++) cells.push(todayKey(new Date(year, month, dd)))
  while (cells.length % 7) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
