// The cups (2026-12-21): a real knock-out at the practice table. Five players, 500 chips each, the blinds
// go up every three hands, and whoever runs out of chips is out. Last one sitting takes the cup.
// The place is partly luck, so the stars are not: they come only from the quality of the decisions.
// "גביע השבוע" deals the same cards to everyone who plays it that week (a seed, no server).
// Pure — no DOM; the run in progress is saved after every move through an injectable store. Unit-tested.
import type { Journey, CupRecord } from '../journey'
import { weekKey } from '../journey'
import { todayKey } from '../game'
import { hash32 } from '../daily'
import { nextLive } from '../tableEngine'
import type { HeroAct } from '../tableEngine'
import type { Reward } from './season'
import { grant } from './season'

export type CupId = 'home' | 'city' | 'champ' | 'week'
export interface Cup { id: CupId; seats: string[]; prize: [number, number, number]; look?: Reward; needs?: CupId }
export const CUPS: Cup[] = [
  { id: 'home', seats: ['דני', 'אבי', 'יוסי', 'רון'], prize: [120, 60, 30], look: { kind: 'cardBack', id: 'paws' } },
  { id: 'city', seats: ['רון', 'שגיא', 'אבי', 'הדוד'], prize: [200, 100, 50], look: { kind: 'felt', id: 'slate' }, needs: 'home' },
  { id: 'champ', seats: ['שגיא', 'הדוד', 'אבי', 'האלוף'], prize: [300, 150, 75], look: { kind: 'felt', id: 'royal' }, needs: 'city' },
]
const WEEK_LINEUPS = [['דני', 'שגיא', 'יוסי', 'האלוף'], ['רון', 'הדוד', 'אבי', 'שגיא'], ['יוסי', 'אבי', 'הדוד', 'דני'], ['האלוף', 'רון', 'שגיא', 'אבי']]
export const weekCup = (d: Date = new Date()): Cup => ({ id: 'week', seats: WEEK_LINEUPS[hash32(`lineup:${weekKey(d)}`) % WEEK_LINEUPS.length], prize: [250, 120, 60] })
export const cupById = (id: CupId, d: Date = new Date()): Cup => (id === 'week' ? weekCup(d) : CUPS.find(c => c.id === id)!)
export const OPEN_PLACE = 2 // finishing first or second opens the next cup
export const record = (j: Journey, id: CupId): CupRecord => j.arena.cups[id] ?? { played: 0, won: 0, best: 0, stars: 0, paid: '' }
export const isOpen = (j: Journey, c: Cup): boolean => { if (!c.needs) return true; const b = record(j, c.needs).best; return b > 0 && b <= OPEN_PLACE }

// ---------- blinds ----------
export const START_CHIPS = 500
export const LEVEL_HANDS = 3
export const LEVELS = [10, 20, 30, 50, 80, 120, 200, 300, 500] // the big blind of each level; the small blind is half
export const levelOfHand = (handNo: number): number => Math.min(LEVELS.length - 1, Math.floor((handNo - 1) / LEVEL_HANDS))
export const bigBlind = (handNo: number): number => LEVELS[levelOfHand(handNo)]
export const handsToNext = (handNo: number): number | null => (levelOfHand(handNo) >= LEVELS.length - 1 ? null : LEVEL_HANDS - ((handNo - 1) % LEVEL_HANDS))

// ---------- seeded randomness ----------
export function rngOf(seed: string): () => number {
  let a = hash32(seed)
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export const weekSeed = (d: Date = new Date()): string => `week:${weekKey(d)}`

// ---------- a run ----------
export interface Out { seat: number; place: number }
export interface Run {
  v: 1; cup: CupId; seed: string; day: string
  handNo: number; button: number; stacks: number[] // the hand about to be played
  acts: HeroAct[] // the player's moves in the current hand, for coming back in the middle of it
  outs: Out[]
  good: number; graded: number // the decisions that count for the stars
  counts: boolean // false: a second try at this week's cup (practice)
}
export function newRun(j: Journey, id: CupId, now: Date = new Date(), seed = `${id}:${now.getTime()}`): Run {
  const s = id === 'week' ? weekSeed(now) : seed
  return { v: 1, cup: id, seed: s, day: id === 'week' ? weekKey(now) : todayKey(now), handNo: 1, button: hash32(`button:${s}`) % 5, stacks: [START_CHIPS, START_CHIPS, START_CHIPS, START_CHIPS, START_CHIPS], acts: [], outs: [], good: 0, graded: 0, counts: id !== 'week' || j.arena.week?.key !== weekKey(now) }
}
export const playersLeft = (r: Run): number => r.stacks.filter(x => x > 0).length
export const heroPlace = (r: Run): number | null => r.outs.find(o => o.seat === 0)?.place ?? (playersLeft(r) === 1 && r.stacks[0] > 0 ? 1 : null)
export const runOver = (r: Run): boolean => heroPlace(r) !== null
// A hand ended: who is out (two at once: the one who started the hand with more chips is placed higher), and the next hand.
export function afterHand(r: Run, end: number[]): Run {
  if (runOver(r)) return r
  const fell = end.map((_, i) => i).filter(i => end[i] <= 0 && r.stacks[i] > 0).sort((a, b) => r.stacks[a] - r.stacks[b] || b - a)
  let place = playersLeft(r)
  const outs = [...r.outs, ...fell.map(seat => ({ seat, place: place-- }))]
  return { ...r, stacks: end, outs, acts: [], handNo: r.handNo + 1, button: nextLive(end, r.button) }
}
export const addAct = (r: Run, a: HeroAct): Run => ({ ...r, acts: [...r.acts, a] })
export const addDecision = (r: Run, ok: boolean): Run => ({ ...r, graded: r.graded + 1, good: r.good + (ok ? 1 : 0) })
// The rules the app teaches before the flop are for a full table and deep stacks. With three players or
// fewer, or under 15 big blinds, a preflop decision is not graded; after the flop it always is.
export const GRADE_BB = 15
export const isGraded = (street: string, left: number, stack: number, bb: number): boolean => street !== 'preflop' || (left >= 4 && stack >= GRADE_BB * bb)

// ---------- the result ----------
export const MIN_GRADED = 5
export const STAR_AT = [60, 75, 88]
export const STAR_CHIPS = [0, 10, 25, 50]
export const quality = (r: Run): number | null => (r.graded >= MIN_GRADED ? Math.round((100 * r.good) / r.graded) : null)
export const starsOf = (pct: number | null): number => (pct === null ? 0 : STAR_AT.filter(x => pct >= x).length)
export interface Result { place: number; pct: number | null; stars: number; hands: number; chips: number; starChips: number; look: Reward | null; opened: CupId | null; practice: boolean; paidBefore: boolean }
// Chips are paid once a day for each cup (the weekly cup: once a week), so nobody has to grind; a
// better place, the stars and the look count at any time.
export function finishCup(j: Journey, r: Run, now: Date = new Date()): { j: Journey; result: Result } {
  const cup = cupById(r.cup, now), place = heroPlace(r) ?? 5, pct = quality(r), stars = starsOf(pct)
  const old = record(j, r.cup), when = r.cup === 'week' ? r.day : todayKey(now)
  const paidBefore = !r.counts || old.paid === when
  const chips = paidBefore ? 0 : cup.prize[place - 1] ?? 0, starChips = paidBefore ? 0 : STAR_CHIPS[stars]
  const base: Result = { place, pct, stars, hands: r.handNo - 1, chips, starChips, look: null, opened: null, practice: !r.counts, paidBefore }
  if (!r.counts) return { j, result: base }
  const next = CUPS.find(c => c.needs === r.cup)
  const wasOpen = next ? isOpen(j, next) : true
  let n = grant(j, { kind: 'coins', n: chips + starChips })
  let look: Reward | null = null
  if (place === 1 && cup.look && (cup.look.kind === 'felt' || cup.look.kind === 'cardBack') && !n.arena.looks.includes(`${cup.look.kind}:${cup.look.id}`)) { look = cup.look; n = grant(n, look) }
  n = { ...n, arena: { ...n.arena,
    cups: { ...n.arena.cups, [r.cup]: { played: old.played + 1, won: old.won + (place === 1 ? 1 : 0), best: old.best ? Math.min(old.best, place) : place, stars: Math.max(old.stars, stars), paid: chips + starChips > 0 ? when : old.paid } },
    week: r.cup === 'week' ? { key: r.day, place, pct, hands: base.hands } : n.arena.week } }
  return { j: n, result: { ...base, look, opened: next && !wasOpen && isOpen(n, next) ? next.id : null } }
}

// ---------- the run in progress (one for each cup) ----------
export const RUN_KEY = 'pokerbear-cup-run-v1'
export interface KV { get(k: string): string | null; set(k: string, v: string): void; del(k: string): void }
export const localKV: KV = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
  del: k => { try { localStorage.removeItem(k) } catch { /* private mode */ } },
}
export function loadRun(cup: CupId, now: Date = new Date(), kv: KV = localKV): Run | null {
  try {
    const r = JSON.parse(kv.get(`${RUN_KEY}:${cup}`) ?? 'null') as Run | null
    const sum = r?.stacks?.reduce((a, b) => a + b, 0)
    if (!r || r.v !== 1 || r.stacks.length !== 5 || sum !== START_CHIPS * 5 || r.cup !== cup || !Array.isArray(r.acts) || runOver(r)) return null
    if (r.cup === 'week' && r.day !== weekKey(now)) return null // last week's cup is over
    return r
  } catch { return null }
}
export const saveRun = (r: Run, kv: KV = localKV): void => kv.set(`${RUN_KEY}:${r.cup}`, JSON.stringify(r))
export const dropRun = (cup: CupId, kv: KV = localKV): void => kv.del(`${RUN_KEY}:${cup}`)
