// 4. "גודל ההימור": drag the chip stack toward the pot. The amount updates live in ₪ and as a
// share of the pot. The right answer is a range: green inside it, yellow close, red far.
// The slider is a real <input type="range"> (keyboard and screen readers work), styled as a
// track of chips that runs right-to-left.
import { useEffect, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { BetSizePayload, BetSizeAnswer } from '../gen'
import { PCard, CardRow, ils } from './common'
import type { ExProps } from './common'
import { withCards } from '../../RichText'

export default function BetSize({ ex, locked, verdict, onChange }: ExProps<BetSizePayload, BetSizeAnswer, number>) {
  const p = ex.payload
  // round 5: the slider starts at its lowest amount and that value counts, so "בדיקה" works right
  // away (at 0 hearts the retry card showed a slider with "בדיקה" still disabled). Not the middle:
  // that would often already be the right answer.
  // round 8: the starting amount does NOT count until you touch the slider — a stray second tap on
  // "המשך" used to land on "בדיקה" and grade ₪0.50 before you saw the card. Touching the slider
  // (pointer or keyboard) makes its current amount count, so the lowest amount is still choosable.
  const [amt, setAmt] = useState<number | null>(null)
  useEffect(() => { onChange(amt) }, [amt]) // eslint-disable-line react-hooks/exhaustive-deps
  const touch = () => { if (!locked && amt === null) setAmt(p.min) }
  const v = amt ?? p.min
  const pctOfPot = p.pot ? Math.round((100 * v) / p.pot) : 0
  const frac = (x: number) => (x - p.min) / (p.max - p.min)
  const chips = Math.max(1, Math.min(12, Math.round(1 + frac(v) * 11)))
  const set = (x: number) => {
    if (locked) return
    const step = Math.round(x / p.step) * p.step
    if (step !== amt) { play('chip'); haptic('light') }
    setAmt(Math.min(p.max, Math.max(p.min, step)))
  }
  return (
    <div className={`ex-bet${verdict ? ` v-${verdict}` : ''}`}>
      <div className="ex-situation">{withCards(p.situation)}</div>
      {' '}<div className="bet-felt">
        <div className="bet-pot" role="group" aria-label={`בקופה: ${ils(p.pot)}`}><span className="bet-pot-chips" aria-hidden="true" /><span aria-hidden="true">{`בקופה ${ils(p.pot)}`}</span></div>
        {' '}<div className="bet-cards">
          {p.board.length > 0 && <CardRow label="הלוח">{p.board.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>}
          <CardRow label="הקלפים שלך">{p.hero.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>
        </div>
        {' '}<div className="bet-stack" style={{ ['--n' as string]: chips, insetInlineStart: `${8 + frac(v) * 60}%` }} aria-hidden="true">
          {Array.from({ length: chips }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}
        </div>
      </div>
      {' '}<div className="bet-readout" aria-live="polite" role="group" aria-label={amt === null ? 'גרור את הצ׳יפים' : `${ils(v)}, ${pctOfPot}% מהקופה`}>
        <b aria-hidden="true">{amt === null ? 'גרור את הצ׳יפים' : ils(v)}</b>
        {' '}{amt !== null && <>{' '}<span aria-hidden="true">{pctOfPot}% מהקופה</span></>}
      </div>
      {' '}<div className="bet-track-wrap">
        {locked && (
          <span className="bet-band" style={{ insetInlineStart: `${frac(ex.answer.lo) * 100}%`, width: `${(frac(ex.answer.hi) - frac(ex.answer.lo)) * 100}%` }} aria-hidden="true" />
        )}
        {' '}<input className="bet-track" type="range" dir="rtl" min={p.min} max={p.max} step={p.step} value={v}
          disabled={locked} aria-label="סכום ההימור בשקלים" aria-valuetext={`${v} שקלים, ${pctOfPot} אחוז מהקופה`}
          onPointerDown={touch} onKeyDown={touch} onChange={e => set(Number(e.target.value))} />
      </div>
      {' '}{p.board.length > 0 && <div className="bet-quick" role="group" aria-label="סכומים מהירים">
        {[1 / 3, 1 / 2, 2 / 3, 1].map(f => (
          <button key={f} type="button" className="chip-opt sm" disabled={locked} onClick={() => set(p.pot * f)}>{f === 1 ? 'קופה' : f === 0.5 ? 'חצי' : f < 0.5 ? 'שליש' : 'שני שליש'}</button>
        ))}
      </div>}
    </div>
  )
}
