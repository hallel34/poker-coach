// 3. "סדר את הידיים": drag the hands into order, strongest on top. A hand follows the finger
// and the others slide out of its way (snap on release). Tap-only: ▲ / ▼ buttons on each row.
import { useEffect, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { OrderPayload } from '../gen'
import { PCard, CardRow } from './common'
import type { ExProps } from './common'
import { IconArrowUp, IconArrowDown } from '../../Icons'

const ROW = 74
export default function OrderHands({ ex, locked, verdict, onChange }: ExProps<OrderPayload, string[], string[]>) {
  const [order, setOrder] = useState(ex.payload.hands.map(h => h.id))
  const [touched, setTouched] = useState(false)
  const [drag, setDrag] = useState<{ id: string; dy: number } | null>(null)
  const start = useRef(0)
  useEffect(() => { onChange(touched ? order : null) }, [order, touched]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = (id: string, to: number) => {
    setOrder(o => { const a = o.filter(x => x !== id); a.splice(Math.max(0, Math.min(a.length, to)), 0, id); return a })
    setTouched(true); play('card'); haptic('light')
  }
  const byId = (id: string) => ex.payload.hands.find(h => h.id === id)!
  return (
    <div className={`ex-order${verdict ? ` v-${verdict}` : ''}`}>
      <div className="ord-end top">החזקה ביותר</div>
      {' '}<ol className="ord-list" style={{ height: order.length * ROW }}>
        {order.map((id, i) => {
          const isDrag = drag?.id === id
          const y = isDrag ? i * ROW + drag.dy : i * ROW
          const rightPos = locked ? ex.answer.indexOf(id) : -1
          return (
            <li key={id} data-id={id} className={`ord-item${isDrag ? ' dragging' : ''}${locked ? (rightPos === i ? ' ok' : ' bad') : ''}`} style={{ transform: `translateY(${y}px)` }}
              onPointerDown={e => { if (locked || (e.target as HTMLElement).closest('.ord-btns')) return; start.current = e.clientY; setDrag({ id, dy: 0 }); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) }}
              onPointerMove={e => { if (drag?.id !== id) return; setDrag({ id, dy: e.clientY - start.current }) }}
              onPointerUp={() => { if (drag?.id !== id) return; const to = Math.round((i * ROW + drag.dy) / ROW); setDrag(null); if (to !== i) move(id, to) }}>
              <span className="ord-num" aria-hidden="true">{i + 1}</span>
              {' '}<CardRow label={`יד ${i + 1}`}>{byId(id).cards.map((c, k) => <PCard key={k} c={c} size="sm" />)}</CardRow>
              {' '}{locked && rightPos !== i && <span className="ord-fix" aria-hidden="true">{rightPos + 1}</span>}
              <span className="ord-btns">
                <button type="button" aria-label={`להזיז את יד ${i + 1} למעלה`} disabled={locked || i === 0} onClick={() => move(id, i - 1)}><IconArrowUp /></button>
                {' '}<button type="button" aria-label={`להזיז את יד ${i + 1} למטה`} disabled={locked || i === order.length - 1} onClick={() => move(id, i + 1)}><IconArrowDown /></button>
              </span>
            </li>
          )
        })}
      </ol>
      {' '}<div className="ord-end bottom">החלשה ביותר</div>
    </div>
  )
}
