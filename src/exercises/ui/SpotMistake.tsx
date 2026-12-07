// 11. "תפוס את הטעות": the hand is replayed line by line (one every ~1.6 s). Tap "עצור!" while
// the wrong choice is on screen; then pick what was right. Missing the moment = the replay ends
// and the card is marked wrong (it comes back). Reduced motion / tap-only: "הבא" steps by hand.
import { useEffect, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { MistakePayload } from '../gen'
import type { ExProps } from './common'
import { withCards } from '../../RichText'

export interface MistakeAnswer { stoppedRight: boolean; pick: string | null }
const STEP_MS = 1600

export default function SpotMistake({ ex, locked, verdict, onChange, tapOnly }: ExProps<MistakePayload, string, MistakeAnswer>) {
  const { lines, options } = ex.payload
  const [shown, setShown] = useState(1)
  const [stoppedAt, setStoppedAt] = useState<number | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const ended = shown >= lines.length && stoppedAt === null
  useEffect(() => {
    if (locked || stoppedAt !== null || tapOnly || shown >= lines.length) return
    const t = window.setTimeout(() => { setShown(n => n + 1); play('card') }, STEP_MS)
    return () => window.clearTimeout(t)
  }, [shown, stoppedAt, locked, tapOnly, lines.length])
  const mistakeIdx = lines.findIndex(l => l.mistake)
  const stoppedRight = stoppedAt !== null && stoppedAt === mistakeIdx
  useEffect(() => {
    if (stoppedAt !== null && (!stoppedRight || pick)) onChange({ stoppedRight, pick })
    else if (ended) onChange({ stoppedRight: false, pick: null })
    else onChange(null)
  }, [stoppedAt, pick, ended]) // eslint-disable-line react-hooks/exhaustive-deps
  // round 13 addendum (item 7): "עצור!" before the wrong move is on screen is not an answer — it says
  // "עוד לא", costs nothing, gives nothing away, and the replay goes on
  const [notYet, setNotYet] = useState(0)
  const stop = () => {
    if (locked || stoppedAt !== null) return
    if (shown - 1 < mistakeIdx) { setNotYet(shown); play('tap'); haptic('light'); return }
    setStoppedAt(shown - 1); play('fold'); haptic('medium')
  }
  return (
    <div className={`ex-mistake${verdict ? ` v-${verdict}` : ''}`}>
      <div className="mk-title">{ex.payload.title}</div>
      {' '}{/* round 8: the button sits ABOVE the growing list, so a new line never moves it under the
          finger, and it fires on pointerdown — the story freezes the moment you touch it. Stable key. */}
      {stoppedAt === null && !ended && (
        <div className="mk-controls" key="mk-controls">
          <button type="button" className="big-btn mk-stop" onPointerDown={e => { if (e.button === 0) stop() }} onClick={stop} disabled={locked}>עצור!</button>
          {' '}{tapOnly && <button type="button" className="big-btn secondary" onClick={() => setShown(n => Math.min(lines.length, n + 1))}>השורה הבאה</button>}
        </div>
      )}
      {' '}<ol className="mk-lines" aria-live="polite">
        {lines.slice(0, shown).map((l, i) => (
          <li key={i} className={`${stoppedAt === i ? 'stopped' : ''}${locked && l.mistake ? ' mistake' : ''}`}>{withCards(l.text)}</li>
        ))}
      </ol>
      {' '}{notYet === shown && stoppedAt === null && !ended && <p key={notYet} className="mk-note mk-notyet" role="status">עוד לא. זה היה מהלך סביר. תמשיך לצפות.</p>}
      {' '}{ended && <p className="mk-note">היד נגמרה בלי שעצרת.</p>}
      {stoppedAt !== null && !stoppedRight && <p className="mk-note">עצרת בשורה הזאת. בוא נבדוק.</p>}
      {stoppedRight && (
        <div className="mk-options" role="radiogroup" aria-label="מה היה נכון?">
          <p className="mk-q">מה היה נכון כאן?</p>
          {' '}{options.map(o => (
            <button key={o} type="button" role="radio" aria-checked={pick === o} disabled={locked}
              className={`chip-opt${pick === o ? ' on' : ''}${locked && o === ex.answer ? ' right' : ''}`} onClick={() => { setPick(o); play('tap') }}>{o}</button>
          ))}
        </div>
      )}
    </div>
  )
}
