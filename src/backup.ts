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
// round 14 (P0 item 2): the copy holds everything that is progress or a choice the player made — the
// lessons and XP (game), the path and chips (journey), mastery per idea, settings (stake, onboarding
// done), preferences, the Friday ladder / daily / group and the nickname. Never the account, the
// consent or the anonymous id.
const KEYS = [GAME_LS_KEY, JOURNEY_KEY, 'poker-coach-trainer-v1', 'poker-coach-recent-v1', 'poker-coach-settings-v1', 'poker-coach-prefs-v1', 'poker-coach-bot-names-v1', 'poker-coach-intro-v1', 'pokerbear-nick', 'pokerbear-friday-ladder-v1', 'pokerbear-friday-daily-v1', 'pokerbear-friday-group-v1', 'pokerbear-pro-v1']
export const BACKUP_KEYS: readonly string[] = KEYS
const PERSIST_KEY = 'poker-coach-persist-asked'
// final round (P0): the browser said no to keeping the storage → the backup code is offered ONCE
export const OFFER_KEY = 'poker-coach-backup-offer'
export const offerDue = (): boolean => { try { return localStorage.getItem(OFFER_KEY) === 'due' } catch { return false } }
export const offerDone = (): void => { try { localStorage.setItem(OFFER_KEY, 'shown') } catch { /* ignore */ } }
export const SAVED_AT_KEY = 'pokerbear-saved-at'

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
  try { localStorage.setItem(SAVED_AT_KEY, String(Date.now())) } catch { /* private mode */ }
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
    // final round (P0): a save with no progress never replaces a copy that has some
    if (!hasProgress(data[GAME_LS_KEY])) { const old = await readBackupFrom(db); if (old && hasProgress(old.data[GAME_LS_KEY])) return false }
    return await new Promise<boolean>(resolve => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ at: Date.now(), data }, 'progress')
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    })
  } catch { return false } finally { db.close() }
}
function readBackupFrom(db: IDBDatabase): Promise<{ at: number; data: Record<string, string> } | null> {
  return new Promise(resolve => {
    try {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).get('progress')
      r.onsuccess = () => resolve((r.result as { at: number; data: Record<string, string> } | undefined) ?? null)
      r.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
}
async function readBackup(): Promise<{ at: number; data: Record<string, string> } | null> {
  const db = await open()
  if (!db) return null
  try { return await readBackupFrom(db) } catch { return null } finally { db.close() }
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
    void st.persist().then(ok => { try { localStorage.setItem(PERSIST_KEY, ok ? 'granted' : 'denied'); if (!ok && !localStorage.getItem(OFFER_KEY)) { localStorage.setItem(OFFER_KEY, 'due'); window.dispatchEvent(new Event('pb-persist-offer')) } } catch { /* ignore */ } }).catch(() => {})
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

// ---------- round 14 (P0 item 2): what the settings show, and the backup code ----------
export interface StorageStatus { savedAt: number | null; persisted: boolean | null; backupAt: number | null }
export async function storageStatus(): Promise<StorageStatus> {
  let savedAt: number | null = null, persisted: boolean | null = null
  try { const v = Number(localStorage.getItem(SAVED_AT_KEY)); savedAt = v > 0 ? v : null } catch { /* ignore */ }
  try { const st = (navigator as Navigator & { storage?: StorageManager }).storage; if (st?.persisted) persisted = await within(st.persisted(), 800, null) } catch { /* ignore */ }
  const b = await within(readBackup(), 1200, null)
  return { savedAt, persisted, backupAt: b?.at ?? null }
}
// "נשמר לאחרונה: 14:32 · אחסון קבוע: כן · BUILD mxd…"
export function statusLine(s: StorageStatus, build: string, now = Date.now()): string {
  const t = (ms: number) => {
    const d = new Date(ms)
    const hm = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
    return new Date(now).toDateString() === d.toDateString() ? hm : `${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })} ${hm}`
  }
  const saved = s.savedAt ? t(s.savedAt) : 'עוד לא'
  const keep = s.persisted === null ? 'לא ידוע' : s.persisted ? 'כן' : 'לא'
  return `נשמר לאחרונה: ${saved} · אחסון קבוע: ${keep} · BUILD ${build}`
}
const PREFIX = 'PB1-'
const toB64 = (text: string): string => { const bytes = new TextEncoder().encode(text); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin) }
const fromB64 = (b64: string): string => { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes) }
// the whole progress as one line of text: "PB1-" + base64 of { v, at, data } — nothing leaves the device
export function exportCode(now = Date.now()): string {
  const data: Record<string, string> = {}
  for (const k of KEYS) { try { const v = localStorage.getItem(k); if (v !== null) data[k] = v } catch { /* ignore */ } }
  return PREFIX + toB64(JSON.stringify({ v: 1, at: now, data }))
}
export type ImportResult = { ok: true; xp: number; keys: number } | { ok: false; why: string }
export function readCode(code: string): ImportResult & { data?: Record<string, string> } {
  try {
    const clean = code.trim().replace(/\s+/g, '')
    if (!clean.startsWith(PREFIX)) return { ok: false, why: 'זה לא קוד גיבוי של PokerBear (הוא מתחיל ב־PB1-).' }
    const o = JSON.parse(fromB64(clean.slice(PREFIX.length))) as { v?: number; data?: Record<string, unknown> }
    if (o.v !== 1 || !o.data || typeof o.data !== 'object') return { ok: false, why: 'הקוד לא שלם. כדאי להעתיק אותו שוב.' }
    const data: Record<string, string> = {}
    for (const k of KEYS) { const v = o.data[k]; if (typeof v === 'string') data[k] = v } // some keys are plain text ("seen", a nickname)
    if (!data[GAME_LS_KEY]) return { ok: false, why: 'אין בקוד הזה התקדמות לשחזר.' }
    const g = JSON.parse(data[GAME_LS_KEY]) as { xp?: number }
    return { ok: true, xp: Math.max(0, Math.round(g.xp ?? 0)), keys: Object.keys(data).length, data }
  } catch { return { ok: false, why: 'הקוד לא שלם. כדאי להעתיק אותו שוב.' } }
}
// replaces the progress on this device with the code's, and the IndexedDB copy with it
export async function importCode(code: string): Promise<ImportResult> {
  const r = readCode(code)
  if (!r.ok || !r.data) return r.ok ? { ok: false, why: 'אין בקוד הזה התקדמות לשחזר.' } : r
  try {
    for (const k of KEYS) { if (r.data[k] !== undefined) localStorage.setItem(k, r.data[k]); else localStorage.removeItem(k) }
    localStorage.setItem(SAVED_AT_KEY, String(Date.now()))
  } catch { return { ok: false, why: 'הדפדפן לא מאפשר לשמור כרגע (אולי מצב גלישה פרטית).' } }
  await within(writeBackup(), 1500, false)
  return { ok: true, xp: r.xp, keys: r.keys }
}
