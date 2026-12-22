// One playing card, as the table draws it (2026-12-22: moved out of Table.tsx unchanged, shared with src/pro).
import type { CardT } from './poker'
import { RANK_HE, rankDisplay } from './poker'
import { S } from './strings'

export function CardView({ c, small }: { c: CardT; small?: boolean }) {
  const red = c.s === 'h' || c.s === 'd'
  const sym = { s: '♠', h: '♥', d: '♦', c: '♣' }[c.s]
  const rk = rankDisplay(c.r) // a ten shows as "10", never "T"
  return <span className={`pcard${small ? ' small' : ''}${red ? ' red' : ''}`} dir="ltr" role="img" aria-label={`${RANK_HE[c.r]} ${S.cards.suit[c.s]}`}><span aria-hidden="true">{rk}</span>{' '}<span className="pc-suit" aria-hidden="true">{sym}</span>{' '}<span aria-hidden="true">{sym}</span></span>
}
