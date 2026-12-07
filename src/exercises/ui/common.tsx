// Shared pieces for the exercise cards: a playing card (tappable or not), the props every
// exercise component takes, and small helpers. Cards are always LTR inside Hebrew text.
import type { ReactNode } from 'react'
import type { CardT } from '../../poker'
import { rankDisplay } from '../../poker'
import { S } from '../../strings'
import { RANK_HE } from '../../poker'
import type { Exercise, Verdict } from '../model'
import { formatShekel } from '../../stakes'

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' } as const
export function cardName(c: CardT): string { return `${RANK_HE[c.r]} ${S.cards.suit[c.s]}` }

export function PCard({ c, size = 'md', selected, dim, onTap, mark, label, className = '' }: {
  c: CardT; size?: 'sm' | 'md' | 'lg'; selected?: boolean; dim?: boolean; onTap?: () => void
  mark?: 'ok' | 'bad' | null; label?: string; className?: string
}) {
  const red = c.s === 'h' || c.s === 'd'
  const cls = `xcard ${size}${red ? ' red' : ''}${selected ? ' sel' : ''}${dim ? ' dim' : ''}${mark ? ` mark-${mark}` : ''} ${className}`
  const face = <><span className="xr" aria-hidden="true">{rankDisplay(c.r)}</span>{' '}<span className="xs" aria-hidden="true">{SUIT[c.s]}</span></>
  if (!onTap) return <span className={cls} role="img" aria-label={label ?? cardName(c)}>{face}</span>
  return <button type="button" className={cls} onClick={onTap} aria-pressed={!!selected} aria-label={label ?? cardName(c)}>{face}</button>
}
export function CardRow({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="xcard-row" dir="ltr" role="group" aria-label={label}>{children}</div>
}
// "₪3.50" — always an isolated LTR run inside Hebrew
// one formatter (stakes.ts). Round 14 (item 4): no bidi control characters in the text — "₪5" stays
// together by itself (the ₪ sign belongs to the number)
export const ils = (n: number) => formatShekel(n)

// what every exercise component receives
export interface ExProps<P = unknown, A = unknown, V = unknown> {
  ex: Exercise<P, A>
  locked: boolean // checked: no more changes
  verdict: Verdict | null
  onChange: (value: V | null) => void // null = no complete answer yet (the check button stays off)
  tapOnly: boolean // accessible version: no drag, no swipe
  onMistake?: (mistakes: number) => void // round 5: a wrong tap inside a card (matching), told at once
}
