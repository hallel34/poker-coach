// Round 6 (item 11): a small dialog closes with its X, with Escape, and with Android / browser
// back. Opening it adds one history entry; back closes the dialog instead of leaving the screen.
import { useEffect, useRef } from 'react'

export function useDismiss(open: boolean, close: () => void): () => void {
  const pushed = useRef(false)
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!open) return
    try { history.pushState({ dlg: 1 }, ''); pushed.current = true } catch { /* ignore */ }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); dismiss() } }
    const onPop = () => { pushed.current = false; closeRef.current() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  // closing from inside (X, tap): drop our history entry too
  const dismiss = () => {
    if (pushed.current) { pushed.current = false; try { history.back() } catch { closeRef.current() } }
    else closeRef.current()
  }
  return dismiss
}
