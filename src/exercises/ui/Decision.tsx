// 5. "ההחלטה": the hand on a card in the middle. Swipe right = raise, swipe left = fold,
// tap = call / check. The label grows in while dragging; past the threshold the card stays
// tilted with a stamp. The tap-only version (screen reader, reduced motion or the setting)
// shows three large buttons; screen readers always get them.
import { Fragment, useEffect, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { DecisionPayload, ActKind } from '../gen'
import { amountToCall, callWord } from '../gen'
import { PCard, CardRow, ils } from './common'
import type { ExProps } from './common'
import { withCards } from '../../RichText'
import { IconArrowLeft, IconArrowRight } from '../../Icons'
import { kv } from '../../hebrew'

const THRESH = 80
const NAME: Record<ActKind, string> = { fold: 'קיפול', call: 'קריאה', raise: 'העלאה' }

const SWIPE_MIN = 12
export default function Decision(props: ExProps<DecisionPayload, ActKind, ActKind>) {
  if (props.ex.payload.choices) return <Choice {...(props as unknown as ExProps<DecisionPayload, string, string>)} />
  return <SwipeDecision {...props} />
}

// two bets / a bet and an all-in: the same card, one button per option, no swipe
function Choice({ ex, locked, verdict, onChange }: ExProps<DecisionPayload, string, string>) {
  const p = ex.payload
  const [pick, setPick] = useState<string | null>(null)
  useEffect(() => { onChange(pick) }, [pick]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`ex-decision${verdict ? ` v-${verdict}` : ''}`}>
      <div className="dc-stage">
        <div className="dc-card" role="group" aria-label="היד והמצב">
          <div className="dc-situation">{withCards(p.situation)}</div>
          {' '}{p.board.length > 0 && <CardRow label="הלוח">{p.board.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>}
          {' '}{p.hero.length > 0 && <CardRow label="הקלפים שלך">{p.hero.map((c, i) => <PCard key={i} c={c} size="lg" />)}</CardRow>}
          {' '}<div className="dc-money" role="group" aria-label={`בקופה: ${ils(p.pot)}${p.cost ? `, כדי להישאר: ${ils(p.cost)}` : ''}`}><span aria-hidden="true">{`בקופה ${ils(p.pot)}`}{p.cost ? <> · {kv('כדי להישאר', ils(p.cost))}</> : null}</span></div>
        </div>
      </div>
      {' '}<div className="dc-buttons visible choices" role="group" aria-label="ההחלטה שלך">
        {p.choices!.map((c, i) => (
          <Fragment key={c}>{i > 0 && ' '}<button type="button" aria-pressed={pick === c} disabled={locked}
            className={`chip-opt dc-btn${pick === c ? ' on' : ''}${locked && c === ex.answer ? ' right' : ''}`} onClick={() => { if (!locked) { setPick(c); play('chip'); haptic('medium') } }}>{c}</button></Fragment>
        ))}
      </div>
    </div>
  )
}

function SwipeDecision({ ex, locked, verdict, onChange, tapOnly }: ExProps<DecisionPayload, ActKind, ActKind>) {
  const p = ex.payload
  const [pick, setPick] = useState<ActKind | null>(null)
  const [dx, setDx] = useState(0)
  const drag = useRef<{ x: number; id: number; moved: boolean } | null>(null)
  useEffect(() => { onChange(pick) }, [pick]) // eslint-disable-line react-hooks/exhaustive-deps
  const toCall = p.toCall ?? amountToCall(p.labels.call, p.cost)
  const label = (k: ActKind) => p.labels[k] ?? (k === 'call' ? callWord(toCall) : NAME[k])
  const choose = (k: ActKind) => {
    if (locked || !p.labels[k]) return
    // one path for tap and swipe; the card always springs back to rest (round 3: it stayed
    // tilted and ran off the screen); the choice shows on the buttons and the chip above
    setPick(k); setDx(0)
    play(k === 'fold' ? 'fold' : k === 'raise' ? 'chip' : 'check'); haptic('medium')
  }
  // pointer swipe: screen x grows to the right in any direction (right = raise, left = fold)
  const down = (e: React.PointerEvent) => { if (locked || tapOnly) return; drag.current = { x: e.clientX, id: e.pointerId, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) }
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return
    const nx = e.clientX - d.x
    // round 5: a swipe starts only after 12px — a tap with a little finger jitter stays a tap
    if (Math.abs(nx) >= SWIPE_MIN) d.moved = true
    if (d.moved) setDx(Math.max(-160, Math.min(160, nx)))
  }
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null
    if (!d || d.id !== e.pointerId) return
    if (!d.moved) { choose('call'); return }
    const nx = e.clientX - d.x
    if (nx > THRESH && p.labels.raise) choose('raise')
    else if (nx < -THRESH && p.labels.fold) choose('fold')
    else setDx(0)
  }
  const show = Math.min(1, Math.abs(dx) / THRESH)
  const side: ActKind | null = dx > 10 ? 'raise' : dx < -10 ? 'fold' : null
  const rightKind = ex.answer
  return (
    <div className={`ex-decision${verdict ? ` v-${verdict}` : ''}`}>
      {/* review 2026-12-12: the tap hint names the same move as the middle button ("קריאה" sat next to "רק ₪1, בלי להעלות") */}
      <div className="dc-hints" dir="ltr" aria-hidden="true">
        <span className="dc-hint fold" style={{ opacity: p.labels.fold ? 1 : 0.25 }}><IconArrowLeft /> {NAME.fold}</span>
        {' '}<span className="dc-hint call">הקשה: {label('call')}</span>
        {' '}<span className="dc-hint raise" style={{ opacity: p.labels.raise ? 1 : 0.25 }}>{NAME.raise} <IconArrowRight /></span>
      </div>
      {/* while dragging, the label grows ABOVE the card (it used to cover the story) */}
      <div className="dc-stamp-row" aria-hidden="true">
        {side ? <span className={`dc-stamp ${side}`} style={{ opacity: show }}>{label(side)}</span> : pick ? <span className={`dc-stamp ${pick} set`}>{label(pick)}</span> : null}
      </div>
      {' '}<div className="dc-stage">
        <div className={`dc-card${pick ? ` picked-${pick}` : ''}${drag.current ? ' dragging' : ''}`}
          style={{ transform: `translateX(${dx}px) rotate(${dx / 14}deg)` }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDx(0) }}
          role="group" aria-label="היד והמצב">
          <div className="dc-situation">{withCards(p.situation)}</div>
          {' '}{p.board.length > 0 && <CardRow label="הלוח">{p.board.map((c, i) => <PCard key={i} c={c} size="sm" />)}</CardRow>}
          {p.hero.length > 0 && <CardRow label="הקלפים שלך">{p.hero.map((c, i) => <PCard key={i} c={c} size="lg" />)}</CardRow>}
          {' '}<div className="dc-money" role="group" aria-label={`בקופה: ${ils(p.pot)}${p.cost ? `, כדי להישאר: ${ils(p.cost)}` : ''}`}><span aria-hidden="true">{`בקופה ${ils(p.pot)}`}{p.cost ? <> · {kv('כדי להישאר', ils(p.cost))}</> : null}</span></div>
        </div>
      </div>
      {/* always visible, real buttons (round 3): tap or swipe — both select the same way */}
      {' '}<div className="dc-buttons visible" dir="ltr" role="group" aria-label="ההחלטה שלך">
        {(['fold', 'call', 'raise'] as ActKind[]).filter(k => p.labels[k]).map(k => (
          <button key={k} type="button" aria-pressed={pick === k} disabled={locked}
            className={`chip-opt dc-btn ${k}${pick === k ? ' on' : ''}${locked && k === rightKind ? ' right' : ''}`} onClick={() => choose(k)}>{label(k)}{' '}</button>
        ))}
      </div>
    </div>
  )
}
