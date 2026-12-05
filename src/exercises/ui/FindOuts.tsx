// 6. "מצא את האאוטים": your hand and 4 board cards. Tap every card in the compact 13×4 deck
// that would complete the hand. After the check the right ones light up, with the count and
// the 2-and-4 rule.
import { useEffect, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { OutsPayload } from '../gen'
import { PCard, CardRow, cardName } from './common'
import type { ExProps } from './common'
import type { CardT, Suit } from '../../poker'
import { rankDisplay } from '../../poker'

const SUITS: Suit[] = ['s', 'h', 'd', 'c']
const SYM = { s: '♠', h: '♥', d: '♦', c: '♣' }
export default function FindOuts({ ex, locked, verdict, onChange }: ExProps<OutsPayload, string[], string[]>) {
  const { hole, board } = ex.payload
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => { onChange(picked.length ? picked : null) }, [picked]) // eslint-disable-line react-hooks/exhaustive-deps
  const seen = new Set([...hole, ...board].map(c => `${c.r}${c.s}`))
  const right = new Set(ex.answer)
  const toggle = (k: string) => { if (locked) return; setPicked(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k])); play('card'); haptic('light') }
  return (
    <div className={`ex-outs${verdict ? ` v-${verdict}` : ''}`}>
      <div className="outs-top">
        <CardRow label="הלוח">{board.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>
        {' '}<CardRow label="הקלפים שלך">{hole.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>
      </div>
      {' '}<div className="outs-grid" dir="ltr" role="group" aria-label="החפיסה">
        {SUITS.map(s => (
          <div key={s} className="outs-row">
            {Array.from({ length: 13 }, (_, i) => 14 - i).map(r => {
              const k = `${r}${s}`, c: CardT = { r, s }
              const used = seen.has(k), on = picked.includes(k)
              const mark = locked ? (right.has(k) ? (on ? ' ok' : ' miss') : on ? ' bad' : '') : ''
              return (
                <button key={k} data-k={k} type="button" disabled={locked || used} aria-pressed={on} aria-label={cardName(c)}
                  className={`outs-cell${s === 'h' || s === 'd' ? ' red' : ''}${used ? ' used' : ''}${on ? ' on' : ''}${mark}`} onClick={() => toggle(k)}>
                  <span>{rankDisplay(r)}</span>{' '}<i>{SYM[s]}</i>
                </button>
              )
            })}
          </div>
        ))}
      </div>
      {' '}<p className="outs-count" aria-live="polite">{locked ? `${right.size} קלפים משלימים · בערך ${right.size * 2}% לקלף האחרון` : `בחרת ${picked.length === 1 ? 'קלף אחד' : `${picked.length} קלפים`}`}</p>
    </div>
  )
}
