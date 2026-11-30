// Daily challenge (brief task 3): one quick-drill point per day, the same for
// everyone on that date. Chosen deterministically from the existing point bank
// by a hash of the date (seed = "YYYY-MM-DD", the user's local day — it changes
// at local midnight, like the daily quests). Pure, unit-tested.
import type { Scenario } from './scenarios'
import { SCENARIOS } from './scenarios'

export const DAILY_XP = 15
// Content flagged for expert review is not used as the day's challenge until it is approved.
const HELD_TYPES = new Set(['trips-weak-kicker', 'raise-over-limpers'])
const HELD_IDS = new Set(['c8', 'c20', 'c21'])

export function dailyBank(): Scenario[] {
  return SCENARIOS.filter(s => !HELD_TYPES.has(s.type) && !HELD_IDS.has(s.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
// FNV-1a, 32 bit: stable across devices and browsers
export function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h >>> 0
}
export function dailySpot(dateKey: string): Scenario {
  const bank = dailyBank()
  return bank[hash32(`daily:${dateKey}`) % bank.length]
}
