// Round 6 (item 11) / round 8 (item 2): a dialog closes with its X, with Escape, and with Android /
// browser back. Opening it adds one history entry; back closes the dialog instead of leaving the
// screen. The dialog's own "back" never reaches the app's screen router (App.tsx listens to
// popstate too): a capture-phase listener consumes it first. A dialog that unmounts some other way
// (a button inside it navigated) drops its history entry, and that pop is consumed as well.
import { useEffect, useRef } from 'react'

let swallow = 0 // pops that belong to dialogs, not to the screen router
let orphans = 0 // history entries of dialogs that unmounted without their "back"
export const takeOrphans = (): number => { const n = orphans; orphans = 0; return n }
const handlers: Array<() => void> = [] // open dialogs, top last
let installed = false
function install() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('popstate', e => {
    if (swallow > 0) { swallow--; e.stopImmediatePropagation(); return }
    const top = handlers[handlers.length - 1]
    if (top) { e.stopImmediatePropagation(); top() }
  }, true)
}
// Installed when this module loads — BEFORE App.tsx adds its own popstate listener. At the window
// (the event's target) Chrome runs listeners in the order they were added, capture flag or not, so
// a listener added on the first dialog open came too late: App's router saw the dialog's "back" and
// left the lesson (round 8, found by smoke-r8).
install()
export const dialogOpen = (): boolean => handlers.length > 0

export function useDismiss(open: boolean, close: () => void, staysOpen = false): () => void {
  const pushed = useRef(false)
  const closeRef = useRef(close)
  closeRef.current = close
  const stayRef = useRef(staysOpen)
  stayRef.current = staysOpen
  useEffect(() => {
    if (!open) return
    install()
    let alive = true
    const arm = () => { try { history.pushState({ dlg: 1 }, ''); pushed.current = true } catch { /* ignore */ } handlers.push(onPop) }
    // round 10: a dialog that says it stays on screen after its close (staysOpen) (the speed round: X ends the round and
    // shows "הסבב נגמר!" in the same dialog) takes a history entry again, so X / Escape / back keep working
    const onPop = () => { const stay = stayRef.current; pushed.current = false; remove(); closeRef.current(); if (stay) window.setTimeout(() => { if (alive && !handlers.includes(onPop)) arm() }, 0) }
    const remove = () => { const i = handlers.indexOf(onPop); if (i >= 0) handlers.splice(i, 1) }
    arm()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && handlers[handlers.length - 1] === onPop) { e.preventDefault(); e.stopPropagation(); dismiss() } }
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      window.removeEventListener('keydown', onKey)
      remove()
      // closed by something else (a button inside navigated): our history entry is left behind.
      // The screen router (App.tsx) runs right after this in the same commit and takes it over
      // (takeOrphans: it reuses the entry or steps back over it in its own single traversal). Two
      // traversals at once (our back + the router's go) overshot — the app went to about:blank.
      // If the router doesn't take it (the dialog closed and the screen stayed), we step back here.
      if (pushed.current) {
        pushed.current = false; orphans++
        window.setTimeout(() => { if (orphans > 0) { const n = orphans; orphans = 0; swallow += n; try { history.go(-n) } catch { swallow -= n } } }, 0)
      }
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  // closing from inside (X, tap, Escape): back out of our history entry; the pop closes the dialog
  const dismiss = () => {
    if (pushed.current) { try { history.back() } catch { pushed.current = false; closeRef.current() } }
    else closeRef.current()
  }
  return dismiss
}
