// The numbers of the player's game (2026-12-22), counted from real hands of the practice table and from
// nothing else. A number is shown only when there are enough cases behind it (ENOUGH); until then the
// screen says how many are missing. Pure.
import type { HandRec } from './record'
import { replay } from './record'
import type { Grade, Judged } from './grade'
import { GRADE_POINTS } from './grade'
import { posOf } from '../poker'
import type { Position } from '../poker'

export type Pos = Exclude<Position, 'co'> // five players: early, mp, btn, sb, bb
export const POSITIONS: Pos[] = ['early', 'mp', 'btn', 'sb', 'bb']
export interface Count { of: number; n: number }
export interface ProStats {
  v: 1
  hands: number; net: number; sq: number // chips won / lost, and the sum of squares (for the honest margin)
  vpip: Count; pfr: Count; tb: Count; f3: Count; wtsd: Count; wsd: Count
  up: number; calls: number // bets + raises, and calls, after the flop
  pos: Record<Pos, { hands: number; played: number; net: number }>
  dec: [day: string, grade: Grade, loss: number, pre: 0 | 1][] // the last decisions, oldest first
  decAll: number
  days: Record<string, { hands: number; net: number }>
}
export const KEEP_DECISIONS = 600
export const KEEP_DAYS = 90
const zero = (): Count => ({ of: 0, n: 0 })
export const emptyStats = (): ProStats => ({
  v: 1, hands: 0, net: 0, sq: 0, vpip: zero(), pfr: zero(), tb: zero(), f3: zero(), wtsd: zero(), wsd: zero(), up: 0, calls: 0,
  pos: { early: { hands: 0, played: 0, net: 0 }, mp: { hands: 0, played: 0, net: 0 }, btn: { hands: 0, played: 0, net: 0 }, sb: { hands: 0, played: 0, net: 0 }, bb: { hands: 0, played: 0, net: 0 } },
  dec: [], decAll: 0, days: {},
})

// what one hand adds to every counter
export interface HandFacts { vpip: boolean | null; pfr: boolean | null; tb: boolean | null; f3: boolean | null; wtsd: boolean | null; wsd: boolean | null; up: number; calls: number }
export function factsOf(r: HandRec): HandFacts {
  const f: HandFacts = { vpip: null, pfr: null, tb: null, f3: null, wtsd: null, wsd: null, up: 0, calls: 0 }
  const st = replay(r) // the real engine says which street it is and what the bet was
  let mineRaised = false
  r.a.forEach(([i, k, to], n) => {
    if (i !== 0) return
    const h = st[n], up = to > h.currentBet && (k === 'bet' || k === 'raise' || k === 'shove')
    const pays = up || k === 'call' || k === 'shove'
    if (h.street === 'preflop') {
      f.vpip = !!f.vpip || pays
      f.pfr = !!f.pfr || up
      if (h.raises === 1 && !mineRaised) f.tb = !!f.tb || up
      if (h.raises >= 2 && mineRaised && f.f3 === null) f.f3 = k === 'fold'
      if (up) mineRaised = true
    } else if (up) f.up++
    else if (pays) f.calls++
  })
  if (r.bd && r.out !== 'preflop') { f.wtsd = r.end === 'showdown' && !r.out; if (f.wtsd) f.wsd = !!r.won }
  return f
}
const add = (c: Count, x: boolean | null): Count => (x === null ? c : { of: c.of + 1, n: c.n + (x ? 1 : 0) })
export const dayKey = (t: number): string => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function addHand(s: ProStats, r: HandRec): ProStats {
  const f = factsOf(r), p = posOf(0, r.btn) as Pos, day = dayKey(r.id)
  const days = { ...s.days, [day]: { hands: (s.days[day]?.hands ?? 0) + 1, net: (s.days[day]?.net ?? 0) + r.net } }
  for (const k of Object.keys(days).sort().slice(0, -KEEP_DAYS)) delete days[k]
  return {
    ...s, hands: s.hands + 1, net: s.net + r.net, sq: s.sq + r.net * r.net, days,
    vpip: add(s.vpip, f.vpip), pfr: add(s.pfr, f.pfr), tb: add(s.tb, f.tb), f3: add(s.f3, f.f3), wtsd: add(s.wtsd, f.wtsd), wsd: add(s.wsd, f.wsd),
    up: s.up + f.up, calls: s.calls + f.calls,
    pos: { ...s.pos, [p]: { hands: s.pos[p].hands + 1, played: s.pos[p].played + (f.vpip ? 1 : 0), net: s.pos[p].net + r.net } },
  }
}
export function addJudged(s: ProStats, t: number, js: Judged[]): ProStats {
  const day = dayKey(t)
  return { ...s, decAll: s.decAll + js.length, dec: [...s.dec, ...js.map(j => [day, j.g, j.loss, j.pre ? 1 : 0] as ProStats['dec'][number])].slice(-KEEP_DECISIONS) }
}

// ---------- reading them ----------
// how many cases a number needs before it is shown at all
export const ENOUGH = { vpip: 30, pfr: 30, tb: 15, f3: 8, af: 20, wtsd: 20, win: 100, pos: 10, quality: 20 } as const
export const pct = (c: Count, need: number): number | null => (c.of >= need ? Math.round((100 * c.n) / c.of) : null)
export function aggression(s: ProStats): number | null { return s.up + s.calls >= ENOUGH.af && s.calls > 0 ? Math.round((10 * s.up) / s.calls) / 10 : null }
// big blinds won per 100 hands, with the 95% margin: luck is large, and the margin says how large
export function winRate(s: ProStats): { bb: number; margin: number } | null {
  if (s.hands < ENOUGH.win) return null
  const mean = s.net / s.hands, sd = Math.sqrt(Math.max(0, s.sq / s.hands - mean * mean))
  return { bb: Math.round(mean * 10), margin: Math.round((1.96 * sd * 10) / Math.sqrt(s.hands)) }
}
export function quality(dec: ProStats['dec'], need: number = ENOUGH.quality): number | null {
  return dec.length < need ? null : Math.round(dec.reduce((a, d) => a + GRADE_POINTS[d[1]], 0) / dec.length)
}
// chips each decision after the flop costs on average, in the kept window
export function avgLoss(dec: ProStats['dec']): number | null {
  const post = dec.filter(d => !d[3])
  return post.length < ENOUGH.quality ? null : Math.round((10 * post.reduce((a, d) => a + d[2], 0)) / post.length) / 10
}
// The level of the player's game: the quality of the last decisions, never the result. A higher level also
// asks for more decisions behind it, so a short lucky streak does not reach it.
// Measured on simulated players (200 deals a decision): random moves score 66, paying everything 64, a player who
// drops the coach's advice a third of the time 86, following it 98.
export interface Level { id: number; at: number; need: number }
export const LEVELS: Level[] = [{ id: 0, at: 0, need: 20 }, { id: 1, at: 75, need: 40 }, { id: 2, at: 83, need: 100 }, { id: 3, at: 90, need: 200 }, { id: 4, at: 95, need: 400 }]
export const LEVEL_WINDOW = 400
export function levelNow(s: ProStats): { level: Level; next: Level | null; q: number; missing: number } | null {
  const dec = s.dec.slice(-LEVEL_WINDOW), q = quality(dec, LEVELS[0].need)
  if (q === null) return null
  const reached = LEVELS.filter(l => q >= l.at && s.decAll >= l.need)
  const level = reached[reached.length - 1], next = LEVELS[level.id + 1] ?? null
  return { level, next, q, missing: next ? Math.max(0, next.need - s.decAll) : 0 }
}
// this many decisions against the same number before them: is the game getting better?
export function trend(s: ProStats, n = 60): { now: number; before: number } | null {
  if (s.dec.length < 2 * n) return null
  return { now: quality(s.dec.slice(-n))!, before: quality(s.dec.slice(-2 * n, -n))! }
}
export function sanitizeStats(raw: unknown): ProStats {
  const e = emptyStats()
  if (!raw || typeof raw !== 'object') return e
  const o = raw as Record<string, unknown>, num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  const count = (x: unknown): Count => { const c = (x ?? {}) as Count; return { of: Math.max(0, num(c.of)), n: Math.max(0, Math.min(num(c.of), num(c.n))) } }
  const pos = (o.pos ?? {}) as Record<string, { hands: number; played: number; net: number }>
  return {
    v: 1, hands: num(o.hands), net: num(o.net), sq: num(o.sq), vpip: count(o.vpip), pfr: count(o.pfr), tb: count(o.tb), f3: count(o.f3), wtsd: count(o.wtsd), wsd: count(o.wsd),
    up: num(o.up), calls: num(o.calls), decAll: num(o.decAll),
    pos: Object.fromEntries(POSITIONS.map(p => [p, { hands: num(pos[p]?.hands), played: num(pos[p]?.played), net: num(pos[p]?.net) }])) as ProStats['pos'],
    dec: (Array.isArray(o.dec) ? o.dec : []).filter((d): d is ProStats['dec'][number] => Array.isArray(d) && typeof d[0] === 'string' && [0, 1, 2, 3].includes(d[1]) && typeof d[2] === 'number').slice(-KEEP_DECISIONS),
    days: Object.fromEntries(Object.entries((o.days ?? {}) as Record<string, { hands: number; net: number }>).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v && typeof v.hands === 'number' && typeof v.net === 'number')),
  }
}
