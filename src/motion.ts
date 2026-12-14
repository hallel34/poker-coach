// Motion tokens (stage 7). Every animation in the exercise screens goes through these, so a
// single place decides speed and feel. Transform and opacity only (60 fps on mid Android).
// Under prefers-reduced-motion every move becomes a 100 ms fade: no confetti, no shake.
export const DURATION = { fast: 150, base: 250, slow: 400, reduced: 100 } as const
export const EASE = {
  spring: 'cubic-bezier(.34, 1.56, .64, 1)', // overshoot: pops, presses, the progress bar
  out: 'cubic-bezier(.16, 1, .3, 1)', // entries
  inOut: 'cubic-bezier(.65, 0, .35, 1)',
} as const
export function reducedMotion(): boolean {
  try { return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}
export function dur(k: keyof typeof DURATION): number { return reducedMotion() ? DURATION.reduced : DURATION[k] }
// the CSS custom properties the stylesheet reads (set once on <html>)
export function applyMotionTokens(el: HTMLElement = document.documentElement): void {
  el.style.setProperty('--m-fast', `${DURATION.fast}ms`)
  el.style.setProperty('--m-base', `${DURATION.base}ms`)
  el.style.setProperty('--m-slow', `${DURATION.slow}ms`)
  el.style.setProperty('--e-spring', EASE.spring)
  el.style.setProperty('--e-out', EASE.out)
}
// A count-up frame: from → to with ease-out-cubic. Progress is clamped to 0..1, so a frame
// timestamp that comes before the start (requestAnimationFrame can report an earlier time,
// most of all in a throttled or background tab) never turns +180 XP into a negative number.
export function countFrame(from: number, to: number, elapsedMs: number, durMs: number): number {
  const k = durMs > 0 ? Math.max(0, Math.min(1, elapsedMs / durMs)) : 1
  return Math.round(from + (to - from) * (1 - (1 - k) ** 3))
}
