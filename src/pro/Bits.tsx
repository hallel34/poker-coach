// Small pieces shared by the analysis, the numbers and the training room.
import type { ReactNode } from 'react'
import { useState } from 'react'
import { CardView } from '../PlayCard'
import { Sep } from '../Stat'
import { IconCheck, IconStar, IconX, IconEye } from '../Icons'
import { SeatFace } from '../Faces'
import { botBaseName } from '../tableEngine'
import type { HSB } from '../tableEngine'
import { totalPot } from '../tableEngine'
import type { CardT } from '../poker'
import { S } from '../strings'
import type { Grade } from './grade'
import { P, gradeClass } from './strings'

export const signed = (n: number) => <bdi dir="ltr" className="num">{n > 0 ? `+${n}` : String(n)}</bdi>
const G_ICON = [IconX, IconEye, IconCheck, IconStar]
export function GradePill({ g }: { g: Grade }) {
  const I = G_ICON[g]
  return <span className={`pro-pill ${gradeClass(g)}`}><I size={14} /><Sep t=" " /><span>{P.grade[g]}</span></span>
}
export const Cards = ({ cs, small = true }: { cs: CardT[]; small?: boolean }) => <span className="pro-cards" dir="ltr">{cs.map((c, i) => <CardView key={i} c={c} small={small} />)}</span>
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className="pro-fold"><button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>{title}</button>{open && <div className="pro-fold-in">{children}</div>}</div>
}
// The table at one moment, small: who is in, what each one did, the board, the pot and the player's cards.
// `says`: what each seat did last on this street. Cards of the others only when the hand really showed them.
export function MiniTable({ h, shown, says, focus }: { h: HSB; shown?: (CardT[] | null)[]; says: string[]; focus?: number }) {
  const pot = totalPot(h) || h.finalPot || 0
  return (
    <div className="pro-table">
      <ul className="pro-seats">
        {[1, 2, 3, 4].map(i => {
          const s = h.seats[i]
          return (
            <li key={i} className={`pro-seat${s.folded ? ' folded' : ''}${focus === i ? ' focus' : ''}`}>
              <span className="pro-face" aria-hidden="true"><SeatFace seat={botBaseName(s.name)} face="calm" /></span>
              {' '}<b>{s.name}<Sep /></b>
              {' '}<span className="pro-stack">{s.stack}<Sep /></span>
              {' '}{shown?.[i] ? <Cards cs={shown[i]!} /> : <span className={`pro-says${says[i] ? '' : ' none'}`}>{says[i] || '—'}</span>}
            </li>
          )
        })}
      </ul>
      {' '}<div className="pro-board" role="group" aria-label={P.street[h.street]}>
        <span className="pro-cards" dir="ltr">
          {h.board.map((c, i) => <CardView key={`${c.r}${c.s}${i}`} c={c} />)}
          {Array.from({ length: 5 - h.board.length }, (_, i) => <span key={`x${i}`} className="card-slot" aria-hidden="true" />)}
        </span>
        {' '}<span className="pro-pot">{`קופה: ${pot}`}</span>
      </div>
      {' '}<div className={`pro-me${h.seats[0].folded ? ' folded' : ''}`}>
        <span className="pro-cards" dir="ltr">{h.seats[0].hole!.map((c, i) => <CardView key={i} c={c} />)}</span>
        {' '}<span className="pro-me-t"><b>{S.pro.you}<Sep /></b>{' '}<span className="pro-stack">{h.seats[0].stack}<Sep /></span>{' '}<span className="pro-says">{says[0]}</span></span>
      </div>
    </div>
  )
}
