// Where the hands and the numbers live: this device only (2026-12-22). Nothing here is sent anywhere, and
// the account sync does not know these keys. The numbers are counted once, when the hand ends, so they stay
// right after old hands are dropped from the list.
import type { HandRec } from './record'
import type { Judged } from './grade'
import type { ProStats } from './stats'
import { addHand, addJudged, sanitizeStats } from './stats'

export const HANDS_KEY = 'pokerbear-hands-v1'
export const STATS_KEY = 'pokerbear-pro-v1'
export const KEEP_HANDS = 60
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } }
const write = (k: string, v: unknown): boolean => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }

const okHand = (x: unknown): x is HandRec => { const r = x as HandRec; return !!r && typeof r.id === 'number' && Array.isArray(r.a) && Array.isArray(r.st) && r.st.length === 5 && typeof r.me === 'string' && typeof r.bd === 'string' && Array.isArray(r.sh) && Array.isArray(r.names) && Array.isArray(r.mk) && typeof r.net === 'number' }
export function loadHands(): HandRec[] { const v = read(HANDS_KEY); return Array.isArray(v) ? v.filter(okHand) : [] }
export function loadStats(): ProStats { return sanitizeStats(read(STATS_KEY)) }
export const findHand = (id: number): HandRec | null => loadHands().find(r => r.id === id) ?? null

// newest first. A full storage keeps the last few hands rather than none.
function saveHands(hs: HandRec[]): void { for (const n of [KEEP_HANDS, 20, 5]) if (write(HANDS_KEY, hs.slice(0, n))) return }
export function saveHand(r: HandRec): void {
  const hs = loadHands()
  if (hs.some(x => x.id === r.id)) return
  const stats = addHand(loadStats(), r) // first: a hand that cannot be counted is not kept either
  saveHands([r, ...hs])
  write(STATS_KEY, stats)
}
// the analysis is added once; a second one of the same hand changes nothing
export function saveJudged(id: number, js: Judged[]): void {
  const hs = loadHands(), i = hs.findIndex(x => x.id === id)
  if (i < 0 || hs[i].j) return
  hs[i] = { ...hs[i], j: js }
  saveHands(hs)
  write(STATS_KEY, addJudged(loadStats(), id, js))
}
