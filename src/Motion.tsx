// PokerBear motion moments (brand guide v2 §05). CSS-driven, transform/opacity only,
// and prefers-reduced-motion shows the end frame only.
// - CorrectBurst (3.5 s): the bear pops in (ease-out-back), emerald glow pulse,
//   gold particle burst, Hebrew confirmation + gold XP pill. Never blocks taps.
// - AchievementBurst (4 s): rotating gold rays, crown pose pop, particle burst,
//   gold headline + underline draw. Tap to close.
// - Intro (7.5 s, first launch only): slow push-in on the emblem, diagonal gold
//   light sweep, staggered wordmark reveal, gold underline draw, taglines fade in.
import { useEffect, useState } from 'react'
import { BRAND } from './brand'
import { Dialog } from './Dialog'
import { PlusXp, Sep } from './Stat'
import { BrandEmblem, BrandWordmark, Bear } from './Brand'

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const PARTICLES = Array.from({ length: 14 }, (_, i) => i)

function Particles({ kind = 'gold' }: { kind?: 'gold' | 'coin' }) {
  return (
    <span className={`mo-particles ${kind}`} aria-hidden="true">
      {PARTICLES.map(i => <i key={i} style={{ ['--a' as string]: `${(360 / PARTICLES.length) * i + (i % 2 ? 9 : -9)}deg`, ['--d' as string]: `${90 + (i % 4) * 22}px`, ['--t' as string]: `${(i % 3) * 60}ms` }} />)}
    </span>
  )
}

export function CorrectBurst({ xp, text = 'נכון!', onDone, ms = 3500 }: { xp?: number; text?: string; onDone: () => void; ms?: number }) {
  useEffect(() => { const t = window.setTimeout(onDone, reduced() ? 1200 : ms); return () => window.clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mo-correct" role="status" aria-live="polite" style={{ ['--ms' as string]: `${ms}ms` }}>
      <span className="mo-glow emerald" aria-hidden="true" />
      {' '}<Particles />
      {' '}<Bear pose="celebrate" size={150} eager className="mo-pop" />
      {' '}<b className="mo-word">{text}</b>
      {xp ? <><Sep t=" " />{' '}<PlusXp className="mo-xp" n={xp} /></> : null}
    </div>
  )
}

export function AchievementBurst({ title, sub, xp, onDone }: { title: string; sub?: string; xp: number; onDone: () => void }) {
  // A tap closes it — and must never reach what is underneath (user test 2026-12-01: tapping
  // the achievement opened the next lesson). The overlay stays as an invisible shield for a
  // moment after closing, so the phone's delayed "ghost" click lands on it, not on a button.
  const [closing, setClosing] = useState(false)
  const close = () => { if (closing) return; setClosing(true); window.setTimeout(onDone, 400) }
  useEffect(() => { const t = window.setTimeout(close, reduced() ? 2400 : 4000); return () => window.clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const stop = (e: { stopPropagation: () => void; preventDefault: () => void }) => { e.stopPropagation(); e.preventDefault() }
  return (
    <Dialog className={`mo-ach${closing ? ' closing' : ''}`} labelledBy="ach-h ach-t" onClose={close}
      onClick={e => { stop(e); close() }}>
      <div className="mo-ach-shield" onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()} onTouchEnd={e => { stop(e); close() }}>
      <div className="mo-ach-stage">
        <span className="mo-rays" aria-hidden="true" />
        {' '}<span className="mo-glow gold" aria-hidden="true" />
        {' '}<Particles kind="coin" />
        {' '}<Bear pose="crown" size={190} eager className="mo-pop" />
      </div>
      {' '}<b className="mo-ach-h" id="ach-h">הישג חדש!<Sep t=" " /></b>
      {' '}<span className="mo-underline" aria-hidden="true" />
      {' '}<span className="mo-ach-title" id="ach-t">{title}</span>
      {' '}{sub && <><Sep t=" · " />{' '}<span className="mo-ach-sub">{sub}</span></>}
      <Sep t=" · " />{' '}<PlusXp className="mo-xp" n={xp} />
      {' '}<span className="mo-tap">נגיעה לסגירה</span>
      </div>
    </Dialog>
  )
}

// ---------- first-launch intro ----------
export const INTRO_KEY = 'poker-coach-intro-v1' // only remembers that the intro was seen
export function introWanted(): boolean {
  if (typeof location !== 'undefined' && location.hash === '#intro') return true
  if (typeof navigator !== 'undefined' && navigator.webdriver) return false // automated test runs
  try { return !localStorage.getItem(INTRO_KEY) } catch { return false }
}
export const INTRO_MS = 1200
export function Intro({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false)
  // round 5: 1.2s, "דלג" or a tap anywhere ends it, and it never comes back (seen = remembered)
  const finish = () => { if (out) return; setOut(true); try { localStorage.setItem(INTRO_KEY, 'seen') } catch { /* private mode */ } window.setTimeout(onDone, 300) }
  useEffect(() => { const t = window.setTimeout(finish, INTRO_MS); return () => window.clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`mo-intro${out ? ' out' : ''}`} onClick={finish} role="dialog" aria-label={`${BRAND.name} · ${BRAND.taglineHe}`}>
      <span className="mo-sweep" aria-hidden="true" />
      {' '}<button type="button" className="mo-intro-skip" onClick={e => { e.stopPropagation(); finish() }}>דלג</button>
      {' '}<div className="mo-intro-emblem"><BrandEmblem hero size={260} /></div>
      {' '}<div className="mo-intro-word"><BrandWordmark height={30} /></div>
      {' '}<span className="mo-intro-line" aria-hidden="true" />
      {/* the wordmark above already says PokerBear, so the gold line is the tagline alone (review 2026-12-12) */}
      {/* table phone round: one block, two block lines with a space between (innerText / a reader never glue "חכםלומדים") */}
      {' '}<p className="mo-intro-tags"><span className="mo-intro-tag">{BRAND.taglineHe}<Sep t=". " /></span><span className="mo-intro-tag2">{BRAND.taglineHe2}</span></p>
    </div>
  )
}
