// Round 5: rewards (quest / achievement toasts) wait while a lesson card or the speed round is on
// screen, and show on the summary instead. ExerciseLesson opens the gate; App reads it.
import { useSyncExternalStore } from 'react'
let busy = false
const subs = new Set<() => void>()
export function setInLesson(on: boolean) { if (busy === on) return; busy = on; subs.forEach(f => f()) }
export function useInLesson(): boolean {
  return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => busy, () => false)
}
