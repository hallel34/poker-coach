// 12. "סבב מהיר" (bonus after a lesson): 60 seconds of preflop decisions. Swipe right = raise,
// left = fold, tap = call. Right answers in a row grow the multiplier (×2 at 3, ×3 at 6 — the top;
// round 5); a wrong answer resets it and says so. No hearts here — it is a bonus. Tap-only: three buttons.
import { useEffect, useMemo, useRef, useState } from 'react'
import { play } from '../sound'
import { haptic } from '../haptics'
import { reducedMotion } from '../motion'
import { speedDeck, speedMultiplier, SPEED_SECONDS, SPEED_XP, callWord } from './gen'
import type { ActKind } from './gen'
import { rngFrom } from './model'
import { PCard, CardRow } from './ui/common'
import { withCards } from '../RichText'
import { Bear } from '../Brand'
import { IconArrowLeft, IconArrowRight } from '../Icons'
import { kv } from '../hebrew'
import { Dialog } from '../Dialog'

export default function SpeedRound({ onDone, onOver, tapOnly = false }: { onDone: (xp: number, right: number, total: number) => void; onOver?: () => void; tapOnly?: boolean }) {
  const deck = useMemo(() => speedDeck(rngFrom(Date.now() % 1e9)), [])
  const [i, setI] = useState(0)
  // automated test runs may shorten the round (window.__pbSpeedSeconds); players always get 60 s
  const total = typeof navigator !== 'undefined' && navigator.webdriver ? ((window as unknown as { __pbSpeedSeconds?: number }).__pbSpeedSeconds ?? SPEED_SECONDS) : SPEED_SECONDS
  const [left, setLeft] = useState(total)
  const [streak, setStreak] = useState(0)
  const [xp, setXp] = useState(0)
  const [right, setRight] = useState(0)
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null)
  const [dx, setDx] = useState(0)
  const [reset, setReset] = useState(false) // "המכפיל אופס" shows for a moment
  const drag = useRef<{ x: number; moved: boolean } | null>(null)
  const over = left <= 0
  const [bonus, setBonus] = useState(0) // the XP the multiplier added on top of the base
  useEffect(() => { if (over) onOver?.() }, [over]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (over) return
    const t = window.setInterval(() => setLeft(s => s - 1), 1000)
    return () => window.clearInterval(t)
  }, [over])
  const ex = deck[i % deck.length]
  if (typeof navigator !== 'undefined' && navigator.webdriver) (window as unknown as { __pbSpeedEx?: unknown }).__pbSpeedEx = ex // browser tests only
  const answer = (k: ActKind) => {
    if (over || !ex.payload.labels[k]) return
    const ok = k === ex.answer
    if (ok) { const m = speedMultiplier(streak + 1); setXp(x => x + SPEED_XP * m); setBonus(b => b + SPEED_XP * (m - 1)); setRight(r => r + 1); setStreak(s => s + 1); play('ding'); haptic('light') }
    else { if (speedMultiplier(streak) > 1) { setReset(true); window.setTimeout(() => setReset(false), 1100) } setStreak(0); play('low'); haptic('error') }
    setFlash(ok ? 'ok' : 'bad'); setDx(0)
    window.setTimeout(() => { setFlash(null); setI(n => n + 1) }, reducedMotion() ? 100 : 260)
  }
  const mult = speedMultiplier(streak)
  if (over) {
    return (
      <Dialog className="ex-screen end speed-end" labelledBy="speed-end-h" onClose={() => onDone(xp, right, i)}>
        <Bear pose="crown" size={130} eager className="end-bear" />
        {' '}<h1 className="end-title" id="speed-end-h">הסבב נגמר!</h1>
        {' '}<div className="end-cards three">
          <div className="end-card xp" style={{ ['--d' as string]: 0 }}><span>XP בונוס</span>{' '}<b dir="ltr">+{xp}</b></div>
          {' '}<div className="end-card" style={{ ['--d' as string]: 1 }}><span>נכונות</span>{' '}<b>{right} מתוך {i}</b></div>
          {' '}<div className="end-card speed-bonus" style={{ ['--d' as string]: 2 }}><span>מתוכם מהמכפיל</span>{' '}<b dir="ltr">+{bonus}</b></div>
        </div>
        {' '}<div className="end-actions"><button className="big-btn" onClick={() => onDone(xp, right, i)}>המשך</button></div>
      </Dialog>
    )
  }
  return (
    <Dialog className="ex-screen speed" label="סבב מהיר" closeLabel="סיום הסבב" onClose={() => setLeft(0)}>
      <header className="ex-top speed-top">
        <span className="speed-time" aria-label={`נשארו ${left} שניות`}><b dir="ltr">{left}</b> שניות</span>
        {' '}<span className={`speed-mult m${mult}${reset ? ' reset' : ''}`} aria-live="polite">×{mult}</span>
        {' '}{reset && <span className="speed-reset" role="status">המכפיל אופס</span>}
        {' '}<span className="speed-xp" dir="ltr">+{xp} XP</span>
      </header>
      {' '}<div className="speed-bar" aria-hidden="true"><span style={{ transform: `scaleX(${left / total})` }} /></div>
      {' '}<main className="ex-body speed-body">
        <div className="dc-hints" dir="ltr" aria-hidden="true"><span className="dc-hint fold"><IconArrowLeft /> קיפול</span>{' '}<span className="dc-hint call">{kv('הקשה', callWord(ex.payload.toCall ?? 0))}</span>{' '}<span className="dc-hint raise">העלאה <IconArrowRight /></span></div>
        {' '}<div className="dc-stage">
          <div key={i} className={`dc-card speed-card${flash ? ` f-${flash}` : ''}`} style={{ transform: `translateX(${dx}px) rotate(${dx / 14}deg)` }}
            onPointerDown={e => { if (tapOnly) return; drag.current = { x: e.clientX, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) }}
            onPointerMove={e => { const d = drag.current; if (!d) return; const m = e.clientX - d.x; if (Math.abs(m) >= 12) d.moved = true; if (d.moved) setDx(Math.max(-160, Math.min(160, m))) }}
            onPointerUp={e => { const d = drag.current; drag.current = null; if (!d) return; const m = e.clientX - d.x; if (!d.moved) answer('call'); else if (m > 80) answer('raise'); else if (m < -80) answer('fold'); else setDx(0) }}>
            <div className="dc-situation">{withCards(ex.payload.situation)}</div>
            {' '}<CardRow label="הקלפים שלך">{ex.payload.hero.map((c, k) => <PCard key={k} c={c} size="lg" />)}</CardRow>
          </div>
        </div>
        {' '}<div className="dc-buttons visible" dir="ltr" role="group" aria-label="ההחלטה">
          {(['fold', 'call', 'raise'] as ActKind[]).filter(k => ex.payload.labels[k]).map(k => (
            <button key={k} type="button" className={`chip-opt dc-btn ${k}`} onClick={() => answer(k)}>{ex.payload.labels[k]}</button>
          ))}
        </div>
      </main>
    </Dialog>
  )
}
