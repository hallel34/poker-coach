// Haptics (stage 7): four feelings, through navigator.vibrate (Capacitor Haptics when the app is
// wrapped — same call sites). Respects the player's setting and reduced motion.
import { reducedMotion } from './motion'
export type Haptic = 'light' | 'medium' | 'success' | 'error' | 'wrongPair'
const PATTERN: Record<Haptic, number | number[]> = { light: 10, medium: 20, success: [10, 40, 18], error: [24, 60, 24], wrongPair: [30, 40, 30] }
let on = true
export function setHapticsEnabled(v: boolean): void { on = v }
export function hapticsEnabled(): boolean { return on }
export function haptic(h: Haptic): void {
  try {
    if (!on || reducedMotion() || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    navigator.vibrate(PATTERN[h])
  } catch { /* unsupported */ }
}
