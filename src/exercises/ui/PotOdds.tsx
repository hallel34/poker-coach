// 10. "קופה וסיכויים": the pot and the price to call. Drag the needle on the percent dial to
// the share of the time you must win. Close counts (±3%). The dial runs right-to-left
// (0% on the right, 100% on the left); a real range input under it serves keyboards and
// screen readers.
import { useEffect, useRef, useState } from 'react'
import { play } from '../../sound'
import { haptic } from '../../haptics'
import type { PotOddsPayload } from '../gen'
import { ils } from './common'
import type { ExProps } from './common'

const R = 120, CX = 150, CY = 140
const pt = (pct: number, r = R) => { const a = Math.PI * (pct / 100); return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) } }

export default function PotOdds({ ex, locked, verdict, onChange }: ExProps<PotOddsPayload, number, number>) {
  const { pot, call } = ex.payload
  const [pct, setPct] = useState<number | null>(50) // round 5: starts at 50% and counts, "בדיקה" works at once
  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)
  const last = useRef(-1)
  useEffect(() => { onChange(pct) }, [pct]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: number) => {
    if (locked) return
    const c = Math.max(0, Math.min(100, Math.round(v)))
    if (Math.abs(c - last.current) >= 5) { play('tap'); haptic('light'); last.current = c }
    setPct(c)
  }
  const fromPointer = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 300 - CX, y = CY - ((e.clientY - r.top) / r.height) * 170
    let a = Math.atan2(Math.max(0, y), x) // 0 (right) … π (left)
    if (a < 0) a = 0
    set((a / Math.PI) * 100)
  }
  const v = pct ?? 0
  const n = pt(v, R - 8)
  const ok = locked ? pt(ex.answer, R + 12) : null
  return (
    <div className={`ex-odds${verdict ? ` v-${verdict}` : ''}`}>
      <div className="odds-facts">
        <div role="group" aria-label={`בקופה: ${ils(pot)}`}><span aria-hidden="true">בקופה</span>{' '}<b aria-hidden="true">{ils(pot)}</b></div>
        {' '}<div role="group" aria-label={`כדי להישאר: ${ils(call)}`}><span aria-hidden="true">כדי להישאר</span>{' '}<b aria-hidden="true">{ils(call)}</b></div>
      </div>
      {' '}<svg ref={svg} className="odds-dial" viewBox="0 0 300 170" role="img" aria-label={`המחוג על ${v} אחוז`}
        onPointerDown={e => { if (locked) return; dragging.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); fromPointer(e) }}
        onPointerMove={e => { if (dragging.current) fromPointer(e) }} onPointerUp={() => { dragging.current = false }}>
        <path d={`M ${CX + R} ${CY} A ${R} ${R} 0 0 0 ${CX - R} ${CY}`} className="od-track" />
        {' '}<path d={`M ${CX + R} ${CY} A ${R} ${R} 0 0 0 ${pt(v).x} ${pt(v).y}`} className="od-fill" />
        {' '}{[0, 25, 50, 75, 100].map(t => { const a = pt(t, R + 16); return <text key={t} x={a.x} y={a.y + 4} className="od-tick">{t}%</text> })}
        {' '}{ok && <circle cx={ok.x} cy={ok.y} r="7" className="od-answer" />}
        <line x1={CX} y1={CY} x2={n.x} y2={n.y} className="od-needle" />
        {' '}<circle cx={CX} cy={CY} r="9" className="od-hub" />
      </svg>
      {' '}<div className="odds-readout" aria-live="polite" role="group" aria-label={pct === null ? 'גרור את המחוג' : `צריך לנצח לפחות ${v}% מהפעמים`}><b dir="ltr" aria-hidden="true">{pct === null ? '?' : `${v}%`}</b>{' '}<span aria-hidden="true">{pct === null ? 'גרור את המחוג' : 'צריך לנצח לפחות'}</span></div>
      {' '}<input className="odds-range" type="range" dir="rtl" min={0} max={100} step={1} value={v} disabled={locked}
        aria-label="האחוז שצריך לנצח" aria-valuetext={`${v} אחוז`} onChange={e => set(Number(e.target.value))} />
    </div>
  )
}
