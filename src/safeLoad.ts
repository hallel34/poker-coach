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
  /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Unable to preload|Failed to fetch/i.test(String((e as Error)?.message ?? e))

export function lazyRetry<T>(load: () => Promise<T>): Promise<T> {
  return load()
    .catch(() => new Promise(r => setTimeout(r, 700)).then(load))
    .catch(err => {
      recordError(err, 'load')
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
  window.addEventListener('error', e => recordError(e.error ?? e.message, 'window'))
  window.addEventListener('unhandledrejection', e => recordError(e.reason, 'promise'))
}
