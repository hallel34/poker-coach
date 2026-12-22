// The hand recorder (2026-12-22): one finished hand of the practice table, small enough to keep many on
// this device and complete enough to replay it move by move in the real engine. Pure: no React, no DOM.
// Fair by construction: a bot that folded is stored without his cards — nobody ever sees them.
import type { CardT } from '../poker'
import type { HSB, HandAct } from '../tableEngine'
import type { Judged } from './grade'
import { BOT_NAMES, applyAction, dealHand, newHand, setCards } from '../tableEngine'

export type Mark = 'ok' | 'fine' | 'mistake' // the coach's own mark at the table: right / possible / mistake
export interface HandRec {
  id: number // when it ended (ms) — also its key
  no: number // the hand's number at that sitting
  btn: number
  names: string[] // the four bots, as they were called at the table
  st: number[] // everybody's chips before the blinds
  me: string // the player's two cards, "14s7s"
  bd: string // the board
  sh: (string | null)[] // cards that were shown at the end, by seat
  a: HandAct[]
  mk: Mark[] // one per decision of the player
  net: number // chips won or lost in the hand
  end: 'showdown' | 'done'
  out?: string // the street the player folded on
  won?: boolean // at a showdown: he took a pot (or a part of it)
  j?: Judged[] // the analysis, one per decision (added a moment after the hand)
}
export const packCards = (cs: CardT[]): string => cs.map(c => `${c.r}${c.s}`).join('')
export const unpackCards = (t: string): CardT[] => (t.match(/\d+[shdc]/g) ?? []).map(x => ({ r: Number(x.slice(0, -1)), s: x.slice(-1) as CardT['s'] }))

export function recordHand(h: HSB, start: number[], marks: Mark[], now: number): HandRec | null {
  if ((h.street !== 'done' && h.street !== 'showdown') || !h.acts?.length || !h.seats[0].hole) return null
  return {
    id: now, no: h.handNo, btn: h.button, names: h.seats.slice(1).map(s => s.name), st: [...start],
    me: packCards(h.seats[0].hole), bd: packCards(h.board),
    sh: h.seats.map((s, i) => (i > 0 && h.street === 'showdown' && !s.folded && s.hole ? packCards(s.hole) : null)),
    a: h.acts, mk: marks, net: h.seats[0].stack - start[0], end: h.street,
    ...(h.heroFoldedAt ? { out: h.heroFoldedAt } : {}), ...(h.street === 'showdown' && !h.seats[0].folded ? { won: !!h.potsWon?.some(p => p.winners.includes(0)) } : {}),
  }
}

// The hand from its first card, in the real engine. The seats whose cards were never shown get cards that
// are free in this deck: they folded, so their cards change nothing (and the screen never shows them).
export function openHand(r: HandRec): HSB {
  const h = newHand(null, r.st, r.btn, r.no, dealHand(r.st.length, () => 0)) as HSB // the saved cards replace these: nothing random is used up
  h.banked = 0
  h.seats.forEach((s, i) => { if (i) s.name = r.names[i - 1] ?? BOT_NAMES[i - 1] })
  return setCards(h, r.sh.map((c, i) => (i === 0 ? unpackCards(r.me) : c ? unpackCards(c) : null)), unpackCards(r.bd)) as HSB
}
export const step = (h: HSB, [i, k, to]: HandAct): HSB => applyAction(h, i, k, undefined, undefined, k === 'bet' || k === 'raise' ? to : undefined)
// every state of the hand: [before the first move, after move 1, after move 2 …]
export function replay(r: HandRec): HSB[] {
  const out = [openHand(r)]
  for (const a of r.a) {
    const h = out[out.length - 1]
    if (h.toAct !== a[0]) throw new Error(`replay: seat ${a[0]} moved out of turn`)
    out.push(step(h, a))
  }
  return out
}
