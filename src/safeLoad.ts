// Round 9 (P0): a screen that fails to load must never blank the app.
// What happened: every heavy screen (lesson, quick practice, tools) is a separate file loaded on
// first open. When that load failed — a deploy swapped the files while the app was open, or a weak
// connection dropped the request — React.lazy remembered the failure, React found no error boundary,
// and unmounted the WHOLE app: an empty green page, the same URL, no message, until a refresh.
// Now: (1) a failed load is tried once more, then the page reloads itself once (fresh file names);
// (2) error boundaries show "משהו השתבש" with a way back (ErrorBoundary.tsx);
// (3) the last error is kept on the device and shown in "המשחק שלי" (for debugging, never sent anywhere).
const RELOAD_KEY = 'poker-coach-chunk-reload'
const LAST_ERROR_KEY = 'poker-coach-last-error-v1'

export const isChunkError = (e: unknown): boolean =>
  /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload|Failed to fetch|does not provide an export named|Failed to load module script|is not a valid JavaScript MIME type|Unexpected token '<'/i.test(String((e as Error)?.message ?? e))

// Round 10 (P0): files of two builds mixed (an old copy from the service worker's cache next to a
// new screen: "does not provide an export named 'a'"). A plain reload got the same old copy again,
// for ever. The way out: drop the service worker and its caches, then reload — once in 10 minutes
// (sessionStorage) so it can never loop. "לרענן" on the error screen does the same (always).
const HARD_KEY = 'poker-coach-hard-reload'
export async function hardReload(force = false): Promise<boolean> {
  if (!force) {
    let last = 0
    try { last = Number(sessionStorage.getItem(HARD_KEY) ?? 0) } catch { /* private mode */ }
    if (Date.now() - last < 600_000) return false
  }
  try { sessionStorage.setItem(HARD_KEY, String(Date.now())) } catch { /* ignore */ }
  try {
    if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister()
  } catch { /* ignore */ }
  try {
    if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k)
  } catch { /* ignore */ }
  location.reload()
  return true
}

export function lazyRetry<T>(load: () => Promise<T>): Promise<T> {
  return load()
    .catch(() => new Promise(r => setTimeout(r, 700)).then(load))
    .catch(async err => {
      recordError(err, 'load')
      // round 10: clear the service worker and its caches, then reload (once in 10 minutes)
      if (await hardReload()) return new Promise<T>(() => { /* the page is reloading */ })
      let last = 0
      try { last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) } catch { /* private mode */ }
      if (Date.now() - last > 30_000) {
        try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())) } catch { /* ignore */ }
        location.reload()
        return new Promise<T>(() => { /* the page is reloading */ })
      }
      throw err // reloaded a moment ago and still failing: the error screen takes over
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
  window.addEventListener('error', e => { const x = e.error ?? e.message; recordError(x, 'window'); if (isChunkError(x)) void hardReload() })
  window.addEventListener('unhandledrejection', e => { recordError(e.reason, 'promise'); if (isChunkError(e.reason)) void hardReload() })
}
