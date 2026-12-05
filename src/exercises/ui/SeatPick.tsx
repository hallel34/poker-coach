// 9. "עמדה בשולחן": a table from above with 6 seats, the button (D) and both blinds marked, and
// the turn direction. Tap a seat. After the check the right seat lights up.
import { useEffect, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { SeatPayload } from '../gen'
import type { ExProps } from './common'
import { IconRotate } from '../../Icons'

const POS = [{ x: 50, y: 88 }, { x: 12, y: 66 }, { x: 12, y: 30 }, { x: 50, y: 10 }, { x: 88, y: 30 }, { x: 88, y: 66 }]
// round 5: the seat markers in Hebrew, the same words as everywhere else in the app
const ROLE_HE: Record<string, string> = { D: 'כפתור', SB: 'חובה קטן', BB: 'חובה גדול' }
export default function SeatPick({ ex, locked, verdict, onChange }: ExProps<SeatPayload, number, number>) {
  const { seats, button } = ex.payload
  const [seat, setSeat] = useState<number | null>(null)
  useEffect(() => { onChange(seat) }, [seat]) // eslint-disable-line react-hooks/exhaustive-deps
  const role = (i: number) => (i === button ? 'D' : i === (button + 1) % seats ? 'SB' : i === (button + 2) % seats ? 'BB' : '')
  const roleHe = (i: number) => (i === button ? 'הכפתור' : i === (button + 1) % seats ? 'הימור חובה קטן' : i === (button + 2) % seats ? 'הימור חובה גדול' : '')
  return (
    <div className={`ex-seats${verdict ? ` v-${verdict}` : ''}`}>
      <div className="seat-table" dir="ltr">
        <div className="seat-felt"><span className="seat-turn" aria-hidden="true"><IconRotate /> התור זז עם כיוון השעון</span></div>
        {' '}{POS.slice(0, seats).map((p, i) => (
          <button key={i} type="button" disabled={locked} aria-pressed={seat === i} aria-label={`כיסא ${i + 1}${roleHe(i) ? `, ${roleHe(i)}` : ''}`}
            className={`seat-btn${seat === i ? ' on' : ''}${locked && i === ex.answer ? ' right' : ''}${locked && seat === i && i !== ex.answer ? ' wrong' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }} onClick={() => { if (locked) return; setSeat(i); play('tap'); haptic('light') }}>
            <span className="seat-chair" aria-hidden="true" />
            {' '}{role(i) && <span className={`seat-role r-${role(i)}`} aria-hidden="true">{ROLE_HE[role(i)]}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
