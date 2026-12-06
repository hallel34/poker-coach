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
  // round 5: the sentence is [before, word, after] joined by single spaces (no glue, no double space)
  const pre = before.trim(), post = after.trim()
  const sentence = (slot: string) => [pre, slot].filter(Boolean).join(' ') + (post ? (/^[.,;:!?)]/.test(post) ? post : ` ${post}`) : '')
  // round 5: the choice is the chip's id (its place in the list), never matched back by text;
  // the answer handed to the grader is that chip's own word
  const [pickId, setPickId] = useState<number | null>(null)
  const word = pickId === null ? null : chips[pickId]
  const [drag, setDrag] = useState<{ id: number; x: number; y: number } | null>(null)
  const [hint, setHint] = useState(false)
  const gap = useRef<HTMLSpanElement>(null)
  const start = useRef({ x: 0, y: 0, moved: false })
  useEffect(() => { onChange(word) }, [pickId]) // eslint-disable-line react-hooks/exhaustive-deps
  const put = (id: number) => { if (locked) return; setPickId(id); setHint(false); play('card'); haptic('light') }
  const overGap = (x: number, y: number) => { const r = gap.current?.getBoundingClientRect(); return !!r && x > r.left - 36 && x < r.right + 36 && y > r.top - 36 && y < r.bottom + 36 }

  const begin = (id: number, e: React.PointerEvent) => {
    if (locked) return
    start.current = { x: e.clientX, y: e.clientY, moved: false }
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - start.current.x, ev.clientY - start.current.y) > 8) start.current.moved = true
      if (start.current.moved) { ev.preventDefault(); setDrag({ id, x: ev.clientX, y: ev.clientY }) }
    }
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end)
      setDrag(null)
      // round 5: a cancelled touch (the page scrolled) chooses nothing — it used to count as a tap
      // on whatever chip the finger started on
      if (ev.type === 'pointercancel') return
      if (!start.current.moved) { put(id); return } // a tap
      if (overGap(ev.clientX, ev.clientY)) put(id)
      else { setHint(true); play('tap'); haptic('light') } // back to its place
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  return (
    <div className={`ex-fill${verdict ? ` v-${verdict}` : ''}`}>
      {/* round 6: the sentence as [prefix, " ", slot, " ", suffix]; the slot carries the whole sentence for a screen reader */}
      <p className="fill-sentence">
        {pre}{pre && ' '}<span ref={gap} role="img" aria-label={sentence(word ?? 'מילה חסרה')} className={`fill-gap${word ? ' full' : ''}${drag && overGap(drag.x, drag.y) ? ' hot' : ''}`} aria-live="polite">{word ?? '_____'}</span>{post && !/^[.,;:!?)]/.test(post) ? ' ' : ''}{post}
      </p>
      {' '}<div className="fill-chips" role="group" aria-label="מילים להשלמה">
        {chips.map((w, id) => (
          <button key={id} type="button" data-chip={id} disabled={locked} aria-pressed={pickId === id}
            className={`chip-opt fill-chip${pickId === id ? ' used' : ''}${drag?.id === id ? ' lifting' : ''}${locked && w === ex.answer ? ' right' : ''}`}
            onPointerDown={e => begin(id, e)} onClick={e => { if (e.detail === 0) put(id) /* keyboard */ }}>{w}</button>
        ))}
      </div>
      {' '}{hint && !word && <p className="fill-hint" role="status">אפשר גם להקיש על המילה</p>}
      {drag && <span className="chip-opt fill-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">{chips[drag.id]}</span>}
    </div>
  )
}
