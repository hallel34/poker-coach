// The season (2026-12-21): one calendar month, twelve steps, every prize shown in advance. The points
// ARE the XP earned that month (journey.days), so nothing new is counted and nothing can be bought.
// Nothing is lost at the end of a month: a step that was reached and not collected is collected for the
// player the next time the arena opens (settleSeason). Pure, unit-tested.
import type { Journey, CardBack, Felt } from '../journey'
import { earn, FREEZE_MAX } from '../coins'

export type Theme = 'frost' | 'forest' | 'dune' | 'wave'
export type Reward = { kind: 'coins'; n: number } | { kind: 'freeze' } | { kind: 'cardBack'; id: CardBack } | { kind: 'felt'; id: Felt } | { kind: 'badge'; id: string }
export const FULL_FREEZE_COINS = 50 // the freezes are full: chips instead

export const seasonKey = (d: Date = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const THEMES: Theme[] = ['frost', 'forest', 'dune', 'wave']
// December = frost, then forest, dune, wave; a theme comes back every four months
export const themeOf = (key: string): Theme => THEMES[Number(key.slice(5, 7)) % 4]
export const prevSeason = (key: string): string => { const [y, m] = key.split('-').map(Number); return seasonKey(new Date(y, m - 2, 1)) }
export const daysLeft = (d: Date = new Date()): number => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1

export interface Step { n: number; at: number; reward: Reward }
export function seasonSteps(key: string): Step[] {
  const th = themeOf(key), c = (n: number): Reward => ({ kind: 'coins', n })
  const list: [number, Reward][] = [
    [40, c(30)], [100, c(40)], [180, { kind: 'cardBack', id: th }], [280, c(50)], [400, { kind: 'freeze' }], [540, c(70)],
    [700, c(80)], [880, { kind: 'felt', id: th }], [1080, c(100)], [1300, { kind: 'freeze' }], [1550, c(150)], [1800, { kind: 'badge', id: key }],
  ]
  return list.map(([at, reward], i) => ({ n: i + 1, at, reward }))
}
export const seasonXp = (j: Journey, key: string): number => Object.entries(j.days).reduce((a, [d, s]) => a + (d.startsWith(key) ? s.xp ?? 0 : 0), 0)
export const collected = (j: Journey, key: string): number[] => j.arena.season[key] ?? []
export function ready(j: Journey, key: string = seasonKey()): Step[] {
  const xp = seasonXp(j, key), got = collected(j, key)
  return seasonSteps(key).filter(s => s.at <= xp && !got.includes(s.n))
}
export const nextStep = (j: Journey, key: string): Step | null => seasonSteps(key).find(s => s.at > seasonXp(j, key)) ?? null

export function hasReward(j: Journey, r: Reward): boolean {
  if (r.kind === 'cardBack' || r.kind === 'felt') return j.arena.looks.includes(`${r.kind}:${r.id}`)
  return r.kind === 'badge' ? j.arena.badges.includes(r.id) : false
}
export function grant(j: Journey, r: Reward): Journey {
  switch (r.kind) {
    case 'coins': return { ...j, wallet: earn(j.wallet, r.n) }
    case 'freeze': return j.wallet.freezes >= FREEZE_MAX ? { ...j, wallet: earn(j.wallet, FULL_FREEZE_COINS) } : { ...j, wallet: { ...j.wallet, freezes: j.wallet.freezes + 1 } }
    case 'badge': return hasReward(j, r) ? j : { ...j, arena: { ...j.arena, badges: [...j.arena.badges, r.id] } }
    // a theme that came back and is already owned pays chips instead
    default: return hasReward(j, r) ? { ...j, wallet: earn(j.wallet, 100) } : { ...j, arena: { ...j.arena, looks: [...j.arena.looks, `${r.kind}:${r.id}`] } }
  }
}
// what the player will really get (a full freeze box or an owned look turns into chips): the reveal shows this
export function actual(j: Journey, r: Reward): Reward {
  if (r.kind === 'freeze' && j.wallet.freezes >= FREEZE_MAX) return { kind: 'coins', n: FULL_FREEZE_COINS }
  if ((r.kind === 'cardBack' || r.kind === 'felt') && hasReward(j, r)) return { kind: 'coins', n: 100 }
  return r
}
export function collect(j: Journey, key: string, n: number): Journey {
  const s = ready(j, key).find(x => x.n === n)
  if (!s) return j
  const g = grant(j, s.reward)
  return { ...g, arena: { ...g.arena, season: { ...g.arena.season, [key]: [...collected(j, key), n] } } }
}
// last month's reached steps, collected for the player. The first season is December 2026.
export const FIRST_SEASON = '2026-12'
export function settleSeason(j: Journey, now: Date = new Date()): { j: Journey; got: Reward[] } {
  const key = prevSeason(seasonKey(now))
  if (key < FIRST_SEASON) return { j, got: [] }
  const got: Reward[] = []
  let n = j
  for (const s of ready(j, key)) { got.push(actual(n, s.reward)); n = collect(n, key, s.n) }
  return { j: n, got }
}
