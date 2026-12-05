// 8. "השלם את המשפט": a rule with a gap; word chips under it. Drag a chip into the gap — or tap it.
// Round 3: real drag on touch too. The pointer is followed with window listeners (not pointer
// capture on the chip, which the scrolling lesson body cancelled on phones), a floating copy of
// the chip moves with the finger, and a drop outside the gap sends it back with the hint
// "אפשר גם להקיש".
import { useEffect, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { FillPayload } from '../gen'
import type { ExProps } from './common'

export default function FillBlank({ ex, locked, verdict, onChange }: ExProps<FillPayload, string, string>) {
  const { before, after, chips } = ex.payload
  const [word, setWord] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ w: string; x: number; y: number } | null>(null)
  const [hint, setHint] = useState(false)
  const gap = useRef<HTMLSpanElement>(null)
  const start = useRef({ x: 0, y: 0, moved: false })
  useEffect(() => { onChange(word) }, [word]) // eslint-disable-line react-hooks/exhaustive-deps
  const put = (w: string) => { if (locked) return; setWord(w); setHint(false); play('card'); haptic('light') }
  const overGap = (x: number, y: number) => { const r = gap.current?.getBoundingClientRect(); return !!r && x > r.left - 36 && x < r.right + 36 && y > r.top - 36 && y < r.bottom + 36 }

  const begin = (w: string, e: React.PointerEvent) => {
    if (locked) return
    start.current = { x: e.clientX, y: e.clientY, moved: false }
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - start.current.x, ev.clientY - start.current.y) > 8) start.current.moved = true
      if (start.current.moved) { ev.preventDefault(); setDrag({ w, x: ev.clientX, y: ev.clientY }) }
    }
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end)
      setDrag(null)
      if (!start.current.moved) { put(w); return } // a tap
      if (ev.type !== 'pointercancel' && overGap(ev.clientX, ev.clientY)) put(w)
      else { setHint(true); play('tap'); haptic('light') } // back to its place
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  return (
    <div className={`ex-fill${verdict ? ` v-${verdict}` : ''}`}>
      <p className="fill-sentence">
        {before}{' '}<span ref={gap} className={`fill-gap${word ? ' full' : ''}${drag && overGap(drag.x, drag.y) ? ' hot' : ''}`} aria-live="polite">{word ?? '_____'}</span>{' '}{after}
      </p>
      {' '}<div className="fill-chips" role="group" aria-label="מילים להשלמה">
        {chips.map(w => (
          <button key={w} type="button" disabled={locked} aria-pressed={word === w}
            className={`chip-opt fill-chip${word === w ? ' used' : ''}${drag?.w === w ? ' lifting' : ''}${locked && w === ex.answer ? ' right' : ''}`}
            onPointerDown={e => begin(w, e)} onClick={e => { if (e.detail === 0) put(w) /* keyboard */ }}>{w}</button>
        ))}
      </div>
      {' '}{hint && !word && <p className="fill-hint" role="status">אפשר גם להקיש על המילה</p>}
      {drag && <span className="chip-opt fill-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.w}</span>}
    </div>
  )
}
