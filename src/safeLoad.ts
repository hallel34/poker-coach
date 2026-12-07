// Round 9 (P0): a screen that fails to load must never blank the app.
// What happened: every heavy screen (lesson, quick practice, tools) is a separate file loaded on
// first open. When that load failed — a deploy swapped the files while the app was open, or a weak
// connection dropped the request — React.lazy remembered the failure, React found no error boundary,
// and unmounted the WHOLE app: an empty green page, the same URL, no message, until a refresh.
// Now: (1) a failed load is tried once more, then the page reloads itself once (fresh file names);
// (2) error boundaries show "משהו השתבש" with a way back (ErrorBoundary.tsx);
// (3) the last error is kept on the device and shown in "המשחק שלי" (for debugging, never sent anywhere).
const LAST_ERROR_KEY = 'poker-coach-last-error-v1'

export const isChunkError = (e: unknown): boolean =>
  /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload|Failed to fetch|does not provide an export named|Failed to load module script|is not a valid JavaScript MIME type|Unexpected token '<'/i.test(String((e as Error)?.message ?? e))

// Round 11 (P0): ONE way to reload by itself, with ONE counter. Before, three mechanisms could
// reload the page (a new service worker taking over, a failed screen load, "files of two builds
// mixed"), each with its own sessionStorage key and window — and when one decided to reload it
// returned a Promise that never settled. If that reload did not happen, the splash stayed for ever.
// Now:
//  - at most ONE automatic reload per build per tab ('poker-coach-auto-reload' = this build id);
//  - a second need in the same tab (the reload did not help, or came back within 10 s) does not
//    reload: it shows the start-up error screen (index.html) at once — or the app's error screen;
//  - nothing waits for ever: a caller that reloads gets a Promise that gives up after 10 s.
// "לנקות ולרענן" / "לרענן" (a person's tap) always reload: force.
const AUTO_KEY = 'poker-coach-auto-reload'
type BootWin = Window & { __pbBoot?: (s: string, d?: string) => void; __pbBootErr?: (e: unknown) => void; __pbBootFail?: (why: string) => void; __pbRendered?: () => void }
const bw = (): BootWin | null => (typeof window === 'undefined' ? null : (window as BootWin))
export const bootStep = (step: string, detail?: string): void => { try { bw()?.__pbBoot?.(step, detail) } catch { /* the watchdog is optional */ } }
export const bootFail = (why: string): void => { try { bw()?.__pbBootFail?.(why) } catch { /* ignore */ } }
export const bootRendered = (): void => { try { bw()?.__pbRendered?.() } catch { /* ignore */ } }

async function dropOfflineCopy(): Promise<void> {
  const within = <T,>(p: Promise<T>) => Promise.race([p, new Promise<void>(r => setTimeout(r, 2500))])
  try {
    if ('serviceWorker' in navigator) await within(navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))))
  } catch { /* ignore */ }
  try {
    if ('caches' in window) await within(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))))
  } catch { /* ignore */ }
}
const buildId = (): string => (typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev')
export function autoReloadUsed(): boolean {
  try { return (JSON.parse(sessionStorage.getItem(AUTO_KEY) ?? 'null') as { build?: string } | null)?.build === buildId() } catch { return false }
}
// reason: what asked for it (kept in the start-up log). clear: drop the service worker + caches first.
// Returns true when the page is reloading; false when it may not (then the error screen shows).
export async function autoReload(reason: string, { clear = false, force = false } = {}): Promise<boolean> {
  if (!force && autoReloadUsed()) {
    bootStep('reload-refused', reason)
    bootFail(`reload already used (${reason})`)
    return false
  }
  try { sessionStorage.setItem(AUTO_KEY, JSON.stringify({ build: buildId(), at: Date.now(), reason })) } catch { /* private mode: the reload still happens once per page */ }
  bootStep('reload', reason)
  if (clear) await dropOfflineCopy()
  location.reload()
  return true
}
// kept for the error screen's "לרענן": always clears and reloads (a person asked)
export const hardReload = (force = false): Promise<boolean> => autoReload('hard', { clear: true, force })
// a reload is under way: give up after 10 s instead of waiting for ever (the error screen takes over)
const reloading = <T,>(err: unknown): Promise<T> => new Promise<T>((_, reject) => setTimeout(() => reject(err), 10_000))

export function lazyRetry<T>(load: () => Promise<T>): Promise<T> {
  return load()
    .catch(() => new Promise(r => setTimeout(r, 700)).then(load))
    .catch(async err => {
      recordError(err, 'load')
      bootStep('lazy-chunk', String((err as Error)?.message ?? err).slice(0, 80))
      if (await autoReload('lazy-chunk', { clear: isChunkError(err) })) return reloading<T>(err)
      throw err // already reloaded once in this tab for this build: the error screen takes over
    })
}

export interface LastError { at: string; where: string; message: string }
export function recordError(e: unknown, where: string): void {
  const err = e as Error
  const message = `${err?.name ?? 'Error'}: ${String(err?.message ?? e)}`.slice(0, 400) + (err?.stack ? `\n${err.stack.split('\n').slice(1, 4).join('\n')}` : '')
  try { localStorage.setItem(LAST_ERROR_KEY, JSON.stringify({ at: new Date().toISOString(), where, message })) } catch { /* ignore */ }
}
export function lastError(): LastError | null {
  try { const r = localStorage.getItem(LAST_ERROR_KEY); return r ? JSON.parse(r) as LastError : null } catch { return null }
}
export function clearLastError(): void { try { localStorage.removeItem(LAST_ERROR_KEY) } catch { /* ignore */ } }

let installed = false
export function installErrorLog(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('error', e => { const x = e.error ?? e.message; recordError(x, 'window'); if (isChunkError(x)) void autoReload('chunk-error', { clear: true }) })
  window.addEventListener('unhandledrejection', e => { recordError(e.reason, 'promise'); if (isChunkError(e.reason)) void autoReload('chunk-error', { clear: true }) })
}
