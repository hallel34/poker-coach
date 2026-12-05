// 7. "התאם מושגים": 5 words and 5 short definitions. Tap a word, then its definition: the
// pair flashes and stays green (round 5: the screen no longer empties); a wrong pair turns red
// for 400ms, shakes and buzzes, and the second wrong pair costs a heart right away. A calm 30-second bar, no countdown
// numbers; when time runs out the card is simply marked to come back.
import { useEffect, useMemo, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import { shuffled } from '../model'
import type { MatchPayload } from '../gen'
import type { ExProps } from './common'

export interface MatchResult { allFound: boolean; mistakes: number; timedOut: boolean }

export default function Match({ ex, locked, onChange, onMistake }: ExProps<MatchPayload, string[], MatchResult>) {
  const { pairs, seconds } = ex.payload
  const defs = useMemo(() => shuffled(pairs, Math.random), [pairs])
  const [term, setTerm] = useState<string | null>(null)
  const [def, setDef] = useState<string | null>(null)
  const [found, setFound] = useState<string[]>([])
  const [flash, setFlash] = useState<string | null>(null)
  const [bad, setBad] = useState<{ term: string | null; def: string | null; n: number }>({ term: null, def: null, n: 0 })
  const [mistakes, setMistakes] = useState(0)
  const [timedOut, setTimedOut] = useState(false)
  const t0 = useRef(Date.now())
  useEffect(() => {
    if (locked) return
    const id = window.setInterval(() => { if (Date.now() - t0.current > seconds * 1000) { setTimedOut(true); window.clearInterval(id) } }, 500)
    return () => window.clearInterval(id)
  }, [locked, seconds])
  const done = found.length === pairs.length
  useEffect(() => { onChange(done || timedOut ? { allFound: done, mistakes, timedOut: timedOut && !done } : null) }, [done, timedOut, mistakes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!term || !def) return
    if (term === def) {
      setFlash(term); play('ding'); haptic('light')
      window.setTimeout(() => { setFound(f => [...f, term]); setFlash(null) }, 260)
    } else {
      // round 4: a wrong pair always shows — both tiles shake and turn red for 400ms, with a buzz
      const n = mistakes + 1
      setBad({ term, def, n }); setMistakes(n); play('low'); haptic('wrongPair'); onMistake?.(n)
      window.setTimeout(() => setBad(b => (b.n === n ? { term: null, def: null, n } : b)), 400)
    }
    setTerm(null); setDef(null)
  }, [term, def]) // eslint-disable-line react-hooks/exhaustive-deps
  const cls = (id: string, side: 'term' | 'def', sel: boolean) =>
    `match-tile ${side}${sel ? ' sel' : ''}${flash === id ? ' flash' : ''}${found.includes(id) ? ' found' : ''}${bad[side] === id ? ' shake wrong' : ''}`
  return (
    <div className="ex-match">
      <div className="match-time" aria-hidden="true"><span style={{ animationDuration: `${seconds}s`, animationPlayState: locked || done ? 'paused' : 'running' }} /></div>
      {' '}<div className="match-cols">
        <div className="match-col" role="group" aria-label="המילים">
          {pairs.map(p => (
            <button key={p.id} data-pair={p.id} type="button" disabled={locked || found.includes(p.id)} aria-pressed={term === p.id}
              className={cls(p.id, 'term', term === p.id)} onClick={() => { setTerm(p.id); play('tap') }}>{p.term}</button>
          ))}
        </div>
        {' '}<div className="match-col" role="group" aria-label="ההסברים">
          {defs.map(p => (
            <button key={p.id} data-pair={p.id} type="button" disabled={locked || found.includes(p.id)} aria-pressed={def === p.id}
              className={cls(p.id, 'def', def === p.id)} onClick={() => { setDef(p.id); play('tap') }}>{p.def}</button>
          ))}
        </div>
      </div>
      {' '}<p className="match-note" aria-live="polite">{done ? 'כל הזוגות נמצאו!' : timedOut ? 'הזמן עבר. נחזור לזה בסוף השיעור.' : `${found.length} מתוך ${pairs.length} זוגות`}{!done && mistakes === 1 ? ' · טעות אחת. הטעות הבאה עולה לב.' : !done && mistakes >= 2 ? ' · זה כבר עלה לב.' : ''}</p>
    </div>
  )
}
