// Final round (P0): progress is never lost across builds.
//  - one stable key per kind of progress (poker-coach-game-v1, …-journey-v1, …-trainer-v1) and a
//    schema version (pokerbear-schema). A build never lowers the version and never "migrates" a save
//    written by a newer build;
//  - a save that holds no progress is never written over one that does (the key itself, or its
//    `.backup` copy). Only "איפוס התקדמות" in Settings removes progress, and it does not come here.
export const SCHEMA_KEY = 'pokerbear-schema'
export const SCHEMA_VERSION = 1
export const GAME_KEY = 'poker-coach-game-v1'
export const JOURNEY_KEY = 'poker-coach-journey-v1'
export const TRAINER_KEY = 'poker-coach-trainer-v1'

type Obj = Record<string, unknown>
const parse = (raw: string | null | undefined): Obj | null => { try { const v = JSON.parse(raw ?? 'null'); return v && typeof v === 'object' ? v as Obj : null } catch { return null } }
const len = (v: unknown) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0)
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
// how much progress a saved value holds (0 = none)
export function progressScore(key: string, raw: string | null | undefined): number {
  const v = parse(raw)
  if (!v) return 0
  if (key === GAME_KEY) return n(v.xp) + 10 * len(v.doneNodes) + len(v.lessonDays)
  if (key === JOURNEY_KEY) { const c = (v.counters ?? {}) as Obj; return n(c.lessons) + n(c.hands) + n(c.dec) + len(v.days) + len(v.unlocked) }
  if (key === TRAINER_KEY) return len(v)
  return 0
}
export const GUARDED = [GAME_KEY, JOURNEY_KEY, TRAINER_KEY]
let refused = 0
export const refusedWrites = () => refused
// write `value` unless it would put an empty save over progress. Returns whether it was written.
export function guardedSet(key: string, value: string, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): boolean {
  if (GUARDED.includes(key) && progressScore(key, value) === 0) {
    const had = Math.max(progressScore(key, store.getItem(key)), progressScore(key, store.getItem(`${key}.backup`)))
    if (had > 0) { refused++; return false }
  }
  store.setItem(key, value)
  return true
}
// the schema version: written once; a newer one on this device is left as it is
export function schemaVersion(store: Pick<Storage, 'getItem'> = localStorage): number {
  const v = Number(store.getItem(SCHEMA_KEY) ?? '0')
  return Number.isFinite(v) ? v : 0
}
export function stampSchema(store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): void {
  if (schemaVersion(store) < SCHEMA_VERSION) store.setItem(SCHEMA_KEY, String(SCHEMA_VERSION))
}
