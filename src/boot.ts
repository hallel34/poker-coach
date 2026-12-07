// Round 11 (P0): the first thing main.tsx runs, before any screen module reads the device's save.
// A save written by an older version (or cut short) must never stop the app from starting:
// every PokerBear key is checked here, inside try. A value that cannot be read is copied to
// '<key>.backup' (once; an existing backup is kept) and then repaired or dropped, and the app goes on.
// Nothing is sent anywhere. Steps are written to the start-up log (index.html watchdog).
import { bootStep, recordError } from './safeLoad'
import { schemaVersion, stampSchema, SCHEMA_VERSION } from './safeStore'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const arrOfStr = (v: unknown) => Array.isArray(v) && v.every(x => typeof x === 'string')
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
// per key: return the value to keep (repaired), or null to drop the key
const FIX: Record<string, (v: unknown) => unknown> = {
  'poker-coach-game-v1': v => {
    if (!isObj(v)) return null
    const g = { ...v }
    for (const k of ['doneNodes', 'lessonDays', 'frozenDays']) if (k in g && !arrOfStr(g[k])) delete g[k]
    for (const k of ['xp', 'hearts']) if (k in g && !num(g[k])) delete g[k]
    if ('reinforce' in g && !isObj(g.reinforce)) delete g.reinforce
    return g
  },
  'poker-coach-journey-v1': v => (isObj(v) ? v : null), // sanitizeJourney (journey.ts) repairs the fields
  'poker-coach-prefs-v1': v => {
    if (!isObj(v)) return null
    const p = { ...v }
    if ('termsSeen' in p && !isObj(p.termsSeen)) delete p.termsSeen
    return p
  },
  'poker-coach-trainer-v1': v => (isObj(v) ? v : null),
  'poker-coach-settings-v1': v => (isObj(v) ? v : null),
}
export interface MigrateResult { checked: number; repaired: string[]; dropped: string[] }
export function migrateStorage(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage): MigrateResult {
  const out: MigrateResult = { checked: 0, repaired: [], dropped: [] }
  for (const [key, fix] of Object.entries(FIX)) {
    try {
      const raw = store.getItem(key)
      if (raw === null) continue
      out.checked++
      let value: unknown, ok = true
      try { value = JSON.parse(raw) } catch { ok = false }
      const fixed = ok ? fix(value) : null
      const same = fixed !== null && JSON.stringify(fixed) === JSON.stringify(value)
      if (same) continue
      // final round (P0): nothing is ever lost — the original is kept before any change (a second copy
      // gets its own name rather than replacing the first), and if it cannot be kept the key is left as is
      let kept = false
      try {
        const b = store.getItem(`${key}.backup`)
        if (b === null || b === raw) { store.setItem(`${key}.backup`, raw); kept = true } else { store.setItem(`${key}.backup-${Date.now()}`, raw); kept = true }
      } catch { /* storage full */ }
      if (!kept) continue
      if (fixed === null) { store.removeItem(key); out.dropped.push(key) } else { store.setItem(key, JSON.stringify(fixed)); out.repaired.push(key) }
    } catch { /* one key never stops the others, or the start */ }
  }
  return out
}

// Round 12 (P0 item 2): a progress key that was there on the last start and is gone now is written
// to the start-up log and the error log (Settings → "שגיאה אחרונה"), so a lost save is never silent.
// The app itself never deletes these keys (only "איפוס התקדמות" in Settings, which says so twice).
export const WATCHED = ['poker-coach-game-v1', 'poker-coach-journey-v1', 'poker-coach-trainer-v1']
export const SEEN_KEY = 'poker-coach-keys-seen'
export function missingKeys(store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): string[] {
  let seen: string[] = []
  try { const v = JSON.parse(store.getItem(SEEN_KEY) ?? '[]'); if (Array.isArray(v)) seen = v.filter(x => typeof x === 'string') } catch { /* unreadable: start over */ }
  const now = WATCHED.filter(k => store.getItem(k) !== null)
  const gone = seen.filter(k => WATCHED.includes(k) && !now.includes(k))
  try { store.setItem(SEEN_KEY, JSON.stringify([...new Set([...now, ...(gone.length ? [] : seen.filter(k => now.includes(k)))])])) } catch { /* storage full */ }
  return gone
}

bootStep('storage-migrate')
try {
  // final round (P0): a save written by a NEWER build (higher schema) is left exactly as it is
  if (schemaVersion() > SCHEMA_VERSION) throw new Error(`schema ${schemaVersion()} is newer than ${SCHEMA_VERSION}: not migrated`)
  const r = migrateStorage()
  stampSchema()
  if (r.repaired.length || r.dropped.length) bootStep('storage-migrate', `repaired ${r.repaired.join(',') || '-'}; dropped ${r.dropped.join(',') || '-'}`)
} catch (e) { bootStep('storage-migrate', `failed: ${String(e).slice(0, 60)}`) }
try {
  const gone = missingKeys()
  if (gone.length) { bootStep('storage-missing', gone.join(',')); recordError(new Error(`progress keys missing since the last start: ${gone.join(', ')}`), 'boot') }
} catch { /* never stops the start */ }
