// Small synthesized sound effects (Web Audio, no files). Nothing plays before
// the user has interacted with the page: the audio context is created on the
// first pointer/key event, and play() is a no-op until then or when muted.
// The on/off preference lives in the journey state (journey.ts) and is
// mirrored here by setSoundEnabled().
// 2026-12-02: + ding (soft right answer), low (gentle miss), combo, card (placing a card), node (a path node opens).
// Low volume by default; never a slot-machine sound.
export type Sfx = 'tap' | 'deal' | 'chip' | 'check' | 'fold' | 'correct' | 'wrong' | 'win' | 'unlock' | 'ding' | 'low' | 'combo' | 'card' | 'node'

let ctx: AudioContext | null = null
let enabled = true
let armed = false

export function setSoundEnabled(on: boolean): void { enabled = on }
export function soundEnabled(): boolean { return enabled }

function arm(): void {
  if (armed || typeof window === 'undefined') return
  armed = true
  const start = () => {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AC && !ctx) ctx = new AC()
      if (ctx && ctx.state === 'suspended') void ctx.resume()
    } catch { ctx = null }
  }
  window.addEventListener('pointerdown', start, { passive: true })
  window.addEventListener('keydown', start)
}
arm()

function tone(freq: number, at: number, dur: number, type: OscillatorType, gain: number, slideTo?: number): void {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(ctx.destination)
  o.start(at); o.stop(at + dur + 0.02)
}
function noise(at: number, dur: number, gain: number, hp: number): void {
  if (!ctx) return
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  src.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = gain
  src.connect(f).connect(g).connect(ctx.destination)
  src.start(at)
}

export function play(s: Sfx): void {
  if (!enabled || !ctx || ctx.state !== 'running') return
  const t = ctx.currentTime
  switch (s) {
    case 'tap': tone(520, t, 0.05, 'triangle', 0.05); break
    case 'deal': noise(t, 0.07, 0.12, 2200); break
    case 'chip': tone(2400, t, 0.05, 'square', 0.025); tone(3100, t + 0.03, 0.05, 'square', 0.02); noise(t, 0.04, 0.05, 4000); break
    case 'check': tone(330, t, 0.07, 'sine', 0.06); tone(330, t + 0.09, 0.07, 'sine', 0.05); break
    case 'fold': noise(t, 0.12, 0.06, 900); break
    case 'correct': tone(660, t, 0.1, 'triangle', 0.07); tone(990, t + 0.08, 0.16, 'triangle', 0.07); break
    case 'wrong': tone(300, t, 0.18, 'sine', 0.07, 200); break
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.22, 'triangle', 0.06)); break
    case 'unlock': [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.07, 0.3, 'sine', 0.05)); break
    case 'ding': tone(1320, t, 0.18, 'sine', 0.045); tone(1980, t + 0.02, 0.12, 'sine', 0.015); break
    case 'low': tone(220, t, 0.16, 'sine', 0.045, 185); break
    case 'combo': [880, 1175, 1480].forEach((f, i) => tone(f, t + i * 0.05, 0.14, 'triangle', 0.04)); break
    case 'card': noise(t, 0.035, 0.07, 3000); tone(900, t, 0.03, 'triangle', 0.02); break
    case 'node': tone(587, t, 0.12, 'sine', 0.04); tone(880, t + 0.1, 0.22, 'sine', 0.04); break
  }
}
