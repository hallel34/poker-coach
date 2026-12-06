// 1. "בנה את היד": 7 cards (2 yours + 5 on the board). Tap the 5 that make the best hand —
// each one pops up and lands in the row above — then pick the hand's name from 3 chips.
import { useEffect, useState } from 'react'
import { CATEGORY_HE } from '../../poker'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { BuildHandPayload, BuildHandAnswer } from '../gen'
import type { BuildHandPick } from '../grade'
import { PCard, CardRow } from './common'
import type { ExProps } from './common'

export default function BuildHand({ ex, locked, verdict, onChange }: ExProps<BuildHandPayload, BuildHandAnswer, BuildHandPick>) {
  const { hole, board, names } = ex.payload
  const all = [...hole, ...board]
  const [picked, setPicked] = useState<number[]>([])
  const [cat, setCat] = useState<number | null>(null)
  useEffect(() => { onChange(picked.length === 5 && cat !== null ? { picked, category: cat } : null) }, [picked, cat]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (i: number) => {
    if (locked) return
    setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : p.length < 5 ? [...p, i] : p))
    play('card'); haptic('light')
  }
  const slotCards = [...picked].sort((a, b) => a - b)
  return (
    <div className="ex-build">
      <div className={`bh-tray${verdict === 'correct' ? ' ok' : verdict === 'incorrect' ? ' bad' : ''}`} aria-live="polite">
        <span className="bh-tray-label">היד שלך ({picked.length}/5)</span>
        {' '}<CardRow label="חמשת הקלפים שבחרת">
          {Array.from({ length: 5 }, (_, k) => {
            const i = slotCards[k]
            return i === undefined
              ? <span key={`e${k}`} className="xcard md slot" aria-hidden="true" />
              : <PCard key={`c${i}`} c={all[i]} className="landed" onTap={locked ? undefined : () => toggle(i)} />
          })}
        </CardRow>
      </div>
      {' '}<div className="bh-group">
        <span className="bh-label">על הלוח</span>
        {' '}<CardRow label="חמשת הקלפים שעל הלוח">
          {board.map((c, k) => { const i = k + 2; return <PCard key={i} c={c} selected={picked.includes(i)} onTap={locked ? undefined : () => toggle(i)} /> })}
        </CardRow>
      </div>
      {' '}<div className="bh-group">
        <span className="bh-label">הקלפים שלך</span>
        {' '}<CardRow label="שני הקלפים שלך">
          {hole.map((c, i) => <PCard key={i} c={c} selected={picked.includes(i)} onTap={locked ? undefined : () => toggle(i)} />)}
        </CardRow>
      </div>
      {' '}<div className={`bh-names${picked.length === 5 ? ' on' : ''}`} role="radiogroup" aria-label="איך קוראים ליד הזאת?">
        {names.map(n => (
          <button key={n} type="button" role="radio" aria-checked={cat === n} disabled={locked || picked.length < 5}
            className={`chip-opt${cat === n ? ' on' : ''}${locked && n === ex.answer.category ? ' right' : ''}`}
            onClick={() => { setCat(n); play('chip'); haptic('light') }}>{CATEGORY_HE[n]}</button>
        ))}
      </div>
    </div>
  )
}
