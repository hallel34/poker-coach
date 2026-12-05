import { useEffect, useMemo, useRef, useState } from 'react'
import type { Demo } from './demo'
import { parseCards, fmtILS } from './scenarios'
import { CardView } from './App'
import { withCards } from './RichText'
import { speak, stopSpeaking, canSpeak } from './speech'
import { IconPlay, IconPause, IconReplay, IconSpeaker, IconCheck } from './Icons'
import { equity } from './equity'
import type { Equity } from './equity'
import { EquityBar } from './Odds'

export const DEMO_STEP_MS = 3400

// An animated replay of one scripted hand, played the right way: cards are
// dealt, the board turns over street by street, the pot grows, and one
// short caption says what happens. Plays by itself; can be paused, stepped
// and read aloud.
export default function HandDemo({ demo, autoSpeak, showOdds = true }: { demo: Demo; autoSpeak: boolean; showOdds?: boolean }) {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [voice, setVoice] = useState(autoSpeak && canSpeak())
  const timer = useRef<number | undefined>(undefined)
  const last = demo.frames.length - 1
  const f = demo.frames[i]

  useEffect(() => {
    window.clearTimeout(timer.current)
    if (!playing) return
    let alive = true
    const next = () => { if (alive) { if (i < last) setI(i + 1); else setPlaying(false) } }
    if (voice) void speak(f.caption + (f.action ? '' : '')).then(() => { if (alive) timer.current = window.setTimeout(next, 500) })
    else timer.current = window.setTimeout(next, DEMO_STEP_MS)
    return () => { alive = false; window.clearTimeout(timer.current) }
  }, [i, playing, voice]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopSpeaking(), [])

  const hero = parseCards(demo.hand.hero)
  // Like a TV broadcast: both hands face up, and each one's chance to win
  // from this point (only when the script reveals the opponent's cards).
  const eqs = useMemo<(Equity | null)[]>(() => {
    if (!demo.villain || !showOdds) return []
    const h = parseCards(demo.hand.hero), v = parseCards(demo.villain.cards)
    return demo.frames.map(fr => { try { return equity(h, v, fr.board ? parseCards(fr.board) : []) } catch { return null } })
  }, [demo, showOdds])
  const board = f.board ? parseCards(f.board) : []
  const go = (k: number) => { stopSpeaking(); setI(Math.max(0, Math.min(last, k))) }

  return (
    <div className="demo" aria-label="הדגמה של יד">
      <div className="demo-felt">
        {demo.villain && showOdds && (
          <div className="demo-villain">
            <span className="demo-vname">{demo.villain.name}</span>
            {' '}<div className="demo-vcards">{parseCards(demo.villain.cards).map((c, k) => <div key={k} className="demo-card small"><CardView c={c} /></div>)}</div>
          </div>
        )}
        {' '}<div className="demo-pot" key={`p${f.pot}`}>בקופה: {fmtILS(f.pot)}</div>
        {' '}<div className="demo-board">
          {board.map((c, k) => <div key={`${k}-${f.board.split(' ')[k]}`} className="demo-card board" style={{ animationDelay: `${k * 90}ms` }}><CardView c={c} /></div>)}
          {' '}{board.length === 0 && <div className="demo-empty">הלוח עוד ריק</div>}
        </div>
        {' '}<div className="demo-hero">
          {hero.map((c, k) => <div key={k} className="demo-card hero" style={{ animationDelay: `${k * 140}ms` }}><CardView c={c} /></div>)}
        </div>
        {' '}{f.action && <div className="demo-action" key={`a${i}`}><span className="mark-ic ok" aria-hidden="true"><IconCheck size={14} /></span>{' '}{withCards(f.action)}</div>}
      </div>
      {' '}{eqs[i] && <EquityBar eq={eqs[i]!} name={demo.villain!.name} />}
      <p className="demo-caption" key={`c${i}`}>{withCards(f.caption)}</p>
      {' '}<div className="demo-controls">
        <button type="button" className="demo-btn" onClick={() => (i === last && !playing ? (go(0), setPlaying(true)) : setPlaying(p => !p))} aria-label={playing ? 'השהה' : 'נגן'}>
          {i === last && !playing ? <IconReplay size={18} /> : playing ? <IconPause size={18} /> : <IconPlay size={16} />}
        </button>
        {' '}<div className="demo-dots" role="tablist">
          {demo.frames.map((_, k) => <button key={k} type="button" className={`demo-dot${k === i ? ' on' : ''}${k < i ? ' past' : ''}`} onClick={() => go(k)} aria-label={`שלב ${k + 1}`} />)}
        </div>
        {' '}{canSpeak() && (
          <button type="button" className={`demo-btn${voice ? ' on' : ''}`} onClick={() => { if (voice) stopSpeaking(); setVoice(v => !v) }} aria-label={voice ? 'בלי הקראה' : 'עם הקראה'} aria-pressed={voice}>
            <IconSpeaker size={18} />
          </button>
        )}
      </div>
    </div>
  )
}
