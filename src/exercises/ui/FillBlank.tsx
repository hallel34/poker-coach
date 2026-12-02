// 8. "השלם את המשפט": a rule with a gap; word chips under it. Drag a chip into the gap — or tap
// it, which works the same (and is the accessible way).
import { useEffect, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { FillPayload } from '../gen'
import type { ExProps } from './common'

export default function FillBlank({ ex, locked, verdict, onChange }: ExProps<FillPayload, string, string>) {
  const { before, after, chips } = ex.payload
  const [word, setWord] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ w: string; x: number; y: number } | null>(null)
  const gap = useRef<HTMLSpanElement>(null)
  const origin = useRef({ x: 0, y: 0, moved: false })
  useEffect(() => { onChange(word) }, [word]) // eslint-disable-line react-hooks/exhaustive-deps
  const put = (w: string) => { if (locked) return; setWord(w); play('card'); haptic('light') }
  const overGap = (x: number, y: number) => { const r = gap.current?.getBoundingClientRect(); return !!r && x > r.left - 30 && x < r.right + 30 && y > r.top - 30 && y < r.bottom + 30 }
  return (
    <div className={`ex-fill${verdict ? ` v-${verdict}` : ''}`}>
      <p className="fill-sentence">
        {before}<span ref={gap} className={`fill-gap${word ? ' full' : ''}${drag && overGap(drag.x, drag.y) ? ' hot' : ''}`} aria-live="polite">{word ?? '_____'}</span>{after}
      </p>
      <div className="fill-chips" role="group" aria-label="מילים להשלמה">
        {chips.map(w => (
          <button key={w} type="button" disabled={locked} className={`chip-opt fill-chip${word === w ? ' used' : ''}${locked && w === ex.answer ? ' right' : ''}`}
            style={drag?.w === w ? { transform: `translate(${drag.x - origin.current.x}px, ${drag.y - origin.current.y}px)`, zIndex: 5 } : undefined}
            onPointerDown={e => { if (locked) return; origin.current = { x: e.clientX, y: e.clientY, moved: false }; setDrag({ w, x: e.clientX, y: e.clientY }); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) }}
            onPointerMove={e => { if (drag?.w !== w) return; if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 6) origin.current.moved = true; setDrag({ w, x: e.clientX, y: e.clientY }) }}
            onPointerUp={e => { if (drag?.w !== w) return; const moved = origin.current.moved; setDrag(null); if (!moved || overGap(e.clientX, e.clientY)) put(w) }}
          >{w}</button>
        ))}
      </div>
    </div>
  )
}
