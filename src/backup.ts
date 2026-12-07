// Round 13 (P0 4): progress opened at 0 in the test browsers (localStorage came back empty).
// Two layers, both on this device only — nothing is sent anywhere:
//  - after the first lesson the app asks the browser to keep its storage (navigator.storage.persist()),
//    so the browser does not clear it under storage pressure;
//  - every save of the game (xp, lessons done, hearts…) and of the journey is copied to IndexedDB.
//    On start, if localStorage has no game save but IndexedDB has one, it is put back before any
//    screen reads it.
// the keys of game.ts and journey.ts (written out here: those modules import this one)
const GAME_LS_KEY = 'poker-coach-game-v1'
const JOURNEY_KEY = 'poker-coach-journey-v1'

const DB = 'pokerbear-backup'
const STORE = 'kv'
const KEYS = [GAME_LS_KEY, JOURNEY_KEY]
const PERSIST_KEY = 'poker-coach-persist-asked'

function open(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => resolve(null)
      r.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
}
const within = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> => Promise.race([p, new Promise<T>(r => setTimeout(() => r(fallback), ms))])

let timer: ReturnType<typeof setTimeout> | null = null
// called by every save; writes once things are quiet (300 ms)
export function backupProgress(): void {
  if (typeof indexedDB === 'undefined' || typeof localStorage === 'undefined') return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { timer = null; void writeBackup() }, 300)
}
export async function writeBackup(): Promise<boolean> {
  const db = await open()
  if (!db) return false
  try {
    const data: Record<string, string> = {}
    for (const k of KEYS) { const v = localStorage.getItem(k); if (v !== null) data[k] = v }
    if (!data[GAME_LS_KEY]) return false
    return await new Promise<boolean>(resolve => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ at: Date.now(), data }, 'progress')
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    })
  } catch { return false } finally { db.close() }
}
async function readBackup(): Promise<{ at: number; data: Record<string, string> } | null> {
  const db = await open()
  if (!db) return null
  try {
    return await new Promise(resolve => {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).get('progress')
      r.onsuccess = () => resolve((r.result as { at: number; data: Record<string, string> } | undefined) ?? null)
      r.onerror = () => resolve(null)
    })
  } catch { return null } finally { db.close() }
}
const hasProgress = (raw: string | undefined): boolean => {
  try { const g = JSON.parse(raw ?? 'null') as { xp?: number; doneNodes?: unknown[] } | null; return !!g && ((g.xp ?? 0) > 0 || (g.doneNodes?.length ?? 0) > 0) } catch { return false }
}
// on start: localStorage lost the game save but IndexedDB still has it → put it back. Gives up after 1.5 s.
export async function restoreIfEmpty(): Promise<string[]> {
  try {
    if (typeof localStorage === 'undefined' || hasProgress(localStorage.getItem(GAME_LS_KEY) ?? undefined)) return []
    const b = await within(readBackup(), 1500, null)
    if (!b || !hasProgress(b.data[GAME_LS_KEY])) return []
    const put: string[] = []
    for (const k of KEYS) if (b.data[k] && !hasProgressOrSave(k)) { localStorage.setItem(k, b.data[k]); put.push(k) }
    return put
  } catch { return [] }
}
const hasProgressOrSave = (k: string): boolean => (k === GAME_LS_KEY ? hasProgress(localStorage.getItem(k) ?? undefined) : localStorage.getItem(k) !== null)

// after the first lesson: ask the browser once to keep this site's storage
export function askPersistOnce(): void {
  try {
    if (localStorage.getItem(PERSIST_KEY)) return
    const st = (navigator as Navigator & { storage?: StorageManager }).storage
    if (!st?.persist) return
    localStorage.setItem(PERSIST_KEY, new Date().toISOString())
    void st.persist().then(ok => { try { localStorage.setItem(PERSIST_KEY, ok ? 'granted' : 'denied') } catch { /* ignore */ } }).catch(() => {})
  } catch { /* ignore */ }
}

// "איפוס התקדמות": the copy goes too, or the old progress would come back on the next start
export async function clearBackup(): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null }
  try {
    if (typeof indexedDB === 'undefined') return
    await within(new Promise<void>(resolve => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => resolve() }), 1500, undefined)
  } catch { /* ignore */ }
}
