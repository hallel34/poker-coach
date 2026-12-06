// Friday: "יד אחת ביום" and "ראש בראש". Pure — no DOM.
// The daily hand: one scripted full hand per date, the same for everyone (seed = the local date
// "YYYY-MM-DD"), one attempt. The score is the quality of the decisions street by street (0–100),
// never who won the pot: each decision on the main line is worth the same; a wrong choice ends
// the hand (hands.ts model) and the decisions not reached count 0.
import type { ScriptedHand, HandDecision } from '../hands'
import { ALL_HANDS, STREET_HE } from '../hands'
import { hash32 } from '../daily'
import { ideaOf } from '../scenarios'

export const dateKey = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const bank = (): ScriptedHand[] => [...ALL_HANDS].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
export function fridayHand(date: string): ScriptedHand {
  const b = bank()
  return b[hash32(`friday:${date}`) % b.length]
}
export const handById = (id: string): ScriptedHand | undefined => ALL_HANDS.find(h => h.id === id)

// choices[i] = the action index picked at decision i (shorter than the hand when it ended early)
export function scoreChoices(hand: ScriptedHand, choices: number[]): number {
  let good = 0
  for (let i = 0; i < choices.length && i < hand.decisions.length; i++) {
    const a = hand.decisions[i].actions[choices[i]]
    if (!a) break
    if (a.correct) good++
    if (a.end) break
  }
  return Math.round((100 * good) / hand.decisions.length)
}
export const correctIdx = (d: HandDecision): number => d.actions.findIndex(a => a.correct)

export interface StreetReview { street: string; situation: string; mine: string | null; best: string; good: boolean; why: string }
export function reviewChoices(hand: ScriptedHand, choices: number[]): StreetReview[] {
  const out: StreetReview[] = []
  for (let i = 0; i < hand.decisions.length; i++) {
    const d = hand.decisions[i]
    const best = d.actions[correctIdx(d)]
    const mine = i < choices.length ? d.actions[choices[i]] : undefined
    out.push({ street: STREET_HE[d.street], situation: d.situation, mine: mine?.label ?? null, best: best.label, good: !!mine?.correct, why: (mine && !mine.correct ? mine : best).why })
    if (!mine || mine.end) break
  }
  return out
}
// the rule this hand teaches: its idea in the path (title + one line)
export function handRule(hand: ScriptedHand): { title: string; line: string } {
  const idea = ideaOf(hand.idea)
  return { title: idea.title, line: idea.tagline }
}

// ---------- one attempt per day (local) ----------
export interface DailyResult { date: string; handId: string; choices: number[]; score: number }
export const FRIDAY_DAILY_KEY = 'pokerbear-friday-daily-v1'
export function loadDaily(get: (k: string) => string | null): Record<string, DailyResult> {
  try { return JSON.parse(get(FRIDAY_DAILY_KEY) ?? '{}') as Record<string, DailyResult> } catch { return {} }
}
export function recordDaily(all: Record<string, DailyResult>, r: DailyResult): Record<string, DailyResult> {
  if (all[r.date]) return all // one attempt: the first result stays
  // keep about two weeks
  const keep = Object.keys(all).sort().slice(-13)
  const out: Record<string, DailyResult> = {}
  for (const k of keep) out[k] = all[k]
  out[r.date] = r
  return out
}

// ---------- head to head on one phone ----------
// Two players decide on the same hand, one after the other, without seeing each other's choice.
// Each walks the hand on his own path; at the end the review shows who was right, and why.
export function h2hHand(seed: string): ScriptedHand {
  const b = bank()
  return b[hash32(`h2h:${seed}`) % b.length]
}
export interface H2HRow { street: string; best: string; a: string | null; b: string | null; aGood: boolean; bGood: boolean; why: string }
export function h2hCompare(hand: ScriptedHand, a: number[], b: number[]): { rows: H2HRow[]; scoreA: number; scoreB: number; winner: 'a' | 'b' | 'tie' } {
  const rows: H2HRow[] = []
  for (let i = 0; i < hand.decisions.length; i++) {
    const d = hand.decisions[i]
    const ca = i < a.length ? d.actions[a[i]] : undefined
    const cb = i < b.length ? d.actions[b[i]] : undefined
    if (!ca && !cb) break
    const best = d.actions[correctIdx(d)]
    rows.push({ street: STREET_HE[d.street], best: best.label, a: ca?.label ?? null, b: cb?.label ?? null, aGood: !!ca?.correct, bGood: !!cb?.correct, why: best.why })
  }
  const scoreA = scoreChoices(hand, a), scoreB = scoreChoices(hand, b)
  return { rows, scoreA, scoreB, winner: scoreA > scoreB ? 'a' : scoreB > scoreA ? 'b' : 'tie' }
}

// ---------- round 6: "X% מהשחקנים בחרו…" without a server ----------
// No real players' data exists (no server, no tracking). The line comes from a local simulation of
// 1,000 learners, the same for everyone on the same day: each learner has a skill level between
// 35% and 90% (seeded by the date and the hand), picks the best action with that chance, and
// otherwise one of the other actions at random. The screen says it is a simulation.
export const CROWD_SIZE = 1000
export function crowdShares(hand: ScriptedHand, decision: number, date: string): number[] {
  const d = hand.decisions[decision]
  const n = d.actions.length, best = correctIdx(d)
  const counts = new Array<number>(n).fill(0)
  let seed = hash32(`crowd:${date}:${hand.id}:${decision}`)
  const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917) >>> 0; return seed / 4294967296 }
  for (let p = 0; p < CROWD_SIZE; p++) {
    const skill = 0.35 + 0.55 * rnd()
    if (rnd() < skill || n === 1) { counts[best]++; continue }
    let k = Math.floor(rnd() * (n - 1)); if (k >= best) k++
    counts[k]++
  }
  return counts.map(c => Math.round((100 * c) / CROWD_SIZE))
}
export function crowdLine(hand: ScriptedHand, decision: number, date: string, mine?: number): string {
  const d = hand.decisions[decision]
  const sh = crowdShares(hand, decision, date)
  const best = correctIdx(d)
  const head = `בסימולציה של ${CROWD_SIZE.toLocaleString('he-IL')} שחקנים: ${sh[best]}% בחרו "${d.actions[best].label}"`
  return mine !== undefined && mine !== best && d.actions[mine] ? `${head}, ו־${sh[mine]}% בחרו כמוך "${d.actions[mine].label}".` : `${head}.`
}
