// "המספרים והחישוב" on screen (2026-12-27): at the table, inside the hand review and under the table of ranges.
import { useMemo, useState } from 'react'
import './numbers.css'
import type { CardT } from './poker'
import { classDisplay, classPlain, parseClass } from './poker'
import type { HSB } from './tableEngine'
import type { Chance, NumItem } from './numbers'
import { handNumbers, startingNumbers } from './numbers'
import { Sep } from './Stat'
import { S } from './strings'

function Row({ it, first }: { it: NumItem; first?: boolean }) {
  const [open, setOpen] = useState(!!first)
  return (
    <li className="nm-row" data-id={it.id}>
      <button type="button" className="nm-head" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="nm-label">{it.label}<Sep t=": " /></span>{' '}<b className="nm-value">{it.value}<Sep t=" " /></b>{' '}<span className="nm-how">{S.pro.howCount}</span>
      </button>
      {open && <div className="nm-steps">{it.how.map((x, i) => (x.m ? <p key={i} className="nm-math"><bdi dir="ltr">{x.m}</bdi></p> : <p key={i}>{x.t}</p>))}</div>}
    </li>
  )
}
export const Items = ({ items, open }: { items: NumItem[]; open?: boolean }) => <ul className="nm-list">{items.map((it, i) => <Row key={it.id} it={it} first={open && i === 0} />)}</ul>

export function NumbersList({ h, chance, bet, open }: { h: HSB; chance?: Chance; bet?: number; open?: boolean }) {
  const items = useMemo(() => handNumbers(h, { chance, bet }), [h, bet, chance?.pct, chance?.vs]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Items items={items} open={open} />
}
export default function NumbersSheet({ h, chance }: { h: HSB; chance?: Chance }) {
  return <div className="nm-sheet"><h2 id="nums-h" className="nm-h">{S.pro.numbers}</h2>{' '}<p className="nm-sub">{S.pro.numbersSub}</p>{' '}<NumbersList h={h} chance={chance} open /></div>
}
// one hand of the table of ranges ("AKs")
export function StartingHand({ cls }: { cls: string }) {
  const x = useMemo(() => {
    const { hi, lo, suited } = parseClass(cls)
    return startingNumbers([{ r: hi, s: 's' }, { r: lo, s: suited ? 's' : 'h' }] as [CardT, CardT])
  }, [cls])
  return (
    <section className="nm-start" aria-live="polite" aria-label={classPlain(cls)}>
      <h3>{`${classDisplay(cls)} · ${classPlain(cls)}`}</h3>
      {' '}<p className="nm-sub">{S.pro.pickHand}</p>
      {' '}<Items items={x.items} />
    </section>
  )
}
