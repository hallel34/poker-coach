// 2. "מי מנצח?": two hands against the same board. Swipe the winning hand to the middle (or tap
// it), or tap "תיקו".
import { useEffect, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { WhoWinsPayload, WhoWinsAnswer } from '../gen'
import { PCard, CardRow } from './common'
import type { ExProps } from './common'

export default function WhoWins({ ex, locked, verdict, onChange, tapOnly }: ExProps<WhoWinsPayload, WhoWinsAnswer, WhoWinsAnswer>) {
  const { board, a, b, names } = ex.payload
  const [pick, setPick] = useState<WhoWinsAnswer | null>(null)
  const [dy, setDy] = useState<{ a: number; b: number }>({ a: 0, b: 0 })
  const drag = useRef<{ who: 'a' | 'b'; y: number; moved: boolean } | null>(null)
  useEffect(() => { onChange(pick) }, [pick]) // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (w: WhoWinsAnswer) => { if (locked) return; setPick(w); setDy({ a: 0, b: 0 }); play('card'); haptic('light') }
  const hand = (who: 'a' | 'b', cards = who === 'a' ? a : b) => (
    <div className={`ww-hand ${who}${pick === who ? ' picked' : ''}${locked && ex.answer === who ? ' right' : ''}`}
      style={{ transform: `translateY(${dy[who]}px)` }}
      onPointerDown={e => { if (locked || tapOnly) return; drag.current = { who, y: e.clientY, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) }}
      onPointerMove={e => { const d = drag.current; if (!d || d.who !== who) return; const m = e.clientY - d.y; if (Math.abs(m) > 6) d.moved = true; setDy(v => ({ ...v, [who]: Math.max(-90, Math.min(90, m)) })) }}
      onPointerUp={e => { const d = drag.current; drag.current = null; if (!d) return; const m = e.clientY - d.y; if (!d.moved || (who === 'a' ? m > 50 : m < -50)) choose(who); else setDy({ a: 0, b: 0 }) }}>
      <button type="button" className="ww-name" onClick={() => choose(who)} disabled={locked} aria-pressed={pick === who}>{names[who === 'a' ? 0 : 1]}</button>
      {' '}<CardRow label={`הקלפים של ${names[who === 'a' ? 0 : 1]}`}>{cards.map((c, i) => <PCard key={i} c={c} />)}</CardRow>
    </div>
  )
  return (
    <div className={`ex-whowins${verdict ? ` v-${verdict}` : ''}`}>
      {hand('a')}
      <div className={`ww-board${pick && pick !== 'tie' ? ' got' : ''}`}>
        <CardRow label="הלוח">{board.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>
        {' '}<button type="button" className={`chip-opt ww-tie${pick === 'tie' ? ' on' : ''}${locked && ex.answer === 'tie' ? ' right' : ''}`} disabled={locked} onClick={() => choose('tie')}>תיקו</button>
      </div>
      {hand('b')}
    </div>
  )
}
