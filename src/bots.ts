// Practice-table opponents. One decision function per FIXED player profile (HANDOFF rule 5: a character never
// changes into another and profiles are never mixed):
//   דני  = השקט: מעט ידיים, לרוב רק משלם; כשהוא מעלה או מהמר — חזק.
//   יוסי = נכנס בשקל, נשאר עם כל אס, כמעט לא מעלה.
//   רון  = משלם על הכול, לא מקפל.
//   אבי  = מהמר/מעלה בגדול רק כשהוא חזק.
// Friday ladder (2026-12-06, owner's decision), only in the ladder and the cups:
//   שגיא  = "המטורף": מעלה ומהמר הרבה, גם בלי כלום.
//   הדוד = "הדוד מהמילואים": משחק רגיל, אבל מבלף יותר מדי בריבר.
//   האלוף = "האלוף של ערב שישי": סולידי ומעלה בזמן הנכון, משלם רק עם ידיים טובות.
// 2026-12-22 (owner's decision): before the flop they now play ranges — by seat, by what happened before them (limp,
// raise, re-raise), by the price, and with a mix near the edge of the range so nobody is a fixed threshold.
// HONEST SCOPE: these are home-game players built from simple ranges and rules. They do not learn, do not read
// the player's history and are not professionals; no text in the app may say they are.
// Pure (randomness injected), unit-tested. They decide from their OWN cards and the public table only.
import type { CardT, Position } from './poker'
import { ownHand } from './ownHand'

export type BotAction = 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove'
export interface BotView {
  name: string
  hole: [CardT, CardT]
  stack: number
  toCall: number // chips needed to stay in
  currentBet: number // the round's bet to match
  street: 'preflop' | 'flop' | 'turn' | 'river'
  board: CardT[]
  pot: number // everything in the middle, this round's bets included
  isBigBlind: boolean
  // the story before the flop (absent = the middle seat of a full table)
  pos?: Position
  players?: number // players in the game this hand, folded or not
  raises?: number // raises so far
  raiserPos?: Position // where the last raise came from
  iRaised?: boolean // he raised earlier in this hand
  limpers?: number // others who only paid the blind
}

// Before the flop. Every number is a share of all starting hands, in %, best hands first.
interface Preflop {
  level: 1 | 2 | 3 // 1 = plays his cards, does not look at the seat; 2 = a regular; 3 = also adjusts to who raised and attacks limpers
  open: [early: number, mp: number, co: number, btn: number, sb: number] // raises when nobody raised yet
  limp: number // on top of that: enters for one blind
  threeBet: number // raises over a raise with his best hands
  light: number // chance to do that with a hand just under his calling range
  call: number // pays a normal raise (3 blinds)
  fourBet: number // his raise was raised: all his best hands go in
  call3: number // his raise was raised: pays
  anyAce: boolean // stays with any ace
}
interface Style {
  pre: Preflop
  payPair: 'any' | 'top' | 'none' // which pairs pay a bet after the flop
  payHighCard: number // pays a bet with no pair when the bet is at most this share of the pot
  betWith: number // made-hand category (1 pair, 2 two pair, 3 trips…) needed to bet first
  betTopPair: boolean // bets top pair too
  shoveWith: number // category that goes all-in when the pot is big
  // ladder profiles only (0 / absent for the four fixed ones):
  bluffBet?: number // chance to bet with nothing when checked to (flop/turn)
  riverBluff?: number // chance to bet the river with nothing when checked to
  raiseLight?: number // chance to raise a bet with any pair or a draw-less high card
}
const STYLE: Record<string, Style> = {
  'דני': { pre: { level: 2, open: [7, 9, 11, 14, 11], limp: 23, threeBet: 3.5, light: 0, call: 14, fourBet: 1.5, call3: 4, anyAce: false }, payPair: 'top', payHighCard: 0, betWith: 3, betTopPair: false, shoveWith: 5 },
  'יוסי': { pre: { level: 1, open: [4, 4, 4, 4, 4], limp: 42, threeBet: 1.5, light: 0, call: 24, fourBet: 1, call3: 7, anyAce: true }, payPair: 'any', payHighCard: 0, betWith: 2, betTopPair: true, shoveWith: 6 },
  'רון': { pre: { level: 1, open: [8, 8, 8, 8, 8], limp: 80, threeBet: 3, light: 0, call: 48, fourBet: 1.2, call3: 14, anyAce: true }, payPair: 'any', payHighCard: 0.6, betWith: 2, betTopPair: false, shoveWith: 6 },
  'אבי': { pre: { level: 2, open: [14, 18, 22, 27, 22], limp: 15, threeBet: 8, light: 0, call: 13, fourBet: 2.4, call3: 5, anyAce: false }, payPair: 'top', payHighCard: 0, betWith: 2, betTopPair: true, shoveWith: 4 },
  'שגיא': { pre: { level: 2, open: [32, 40, 48, 58, 48], limp: 20, threeBet: 14, light: 0.3, call: 28, fourBet: 6, call3: 14, anyAce: true }, payPair: 'any', payHighCard: 0.5, betWith: 1, betTopPair: true, shoveWith: 3, bluffBet: 0.6, riverBluff: 0.5, raiseLight: 0.35 },
  'הדוד': { pre: { level: 2, open: [9, 12, 16, 21, 16], limp: 16, threeBet: 4, light: 0.05, call: 15, fourBet: 2, call3: 5, anyAce: false }, payPair: 'top', payHighCard: 0, betWith: 2, betTopPair: true, shoveWith: 5, riverBluff: 0.75 },
  'האלוף': { pre: { level: 3, open: [15, 20, 27, 42, 34], limp: 0, threeBet: 6.5, light: 0.2, call: 9, fourBet: 3, call3: 6, anyAce: false }, payPair: 'top', payHighCard: 0, betWith: 1, betTopPair: true, shoveWith: 4, bluffBet: 0.25, riverBluff: 0.2 },
}
export const hasStyle = (name: string): boolean => name in STYLE
export const LADDER_ONLY = ['שגיא', 'הדוד', 'האלוף'] as const
const DEFAULT_STYLE = STYLE['יוסי']

// ---------- the order of the starting hands: Bill Chen's points, equal points split by card strength ----------
function chen(hi: number, lo: number, suited: boolean): number {
  const base = hi === 14 ? 10 : hi === 13 ? 8 : hi === 12 ? 7 : hi === 11 ? 6 : hi / 2
  if (hi === lo) return Math.max(5, base * 2)
  const gap = hi - lo - 1
  return base + (suited ? 2 : 0) - (gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5) + (gap <= 1 && hi < 12 ? 1 : 0)
}
// place[key] = where the middle of this hand stands among the 1,326 two-card hands: 0 the best, 100 the worst
const key = (hi: number, lo: number, suited: boolean) => hi * 32 + lo * 2 + (suited ? 1 : 0)
const place = new Map<number, number>()
{
  const all: { k: number; n: number; v: number }[] = []
  for (let hi = 2; hi <= 14; hi++) for (let lo = 2; lo <= hi; lo++) for (const su of hi === lo ? [false] : [true, false])
    all.push({ k: key(hi, lo, su), n: hi === lo ? 6 : su ? 4 : 12, v: chen(hi, lo, su) + (hi * 15 + lo) / 1000 })
  all.sort((a, b) => b.v - a.v)
  let seen = 0
  for (const x of all) { place.set(x.k, (100 * (seen + x.n / 2)) / 1326); seen += x.n }
}
export function handPlace(hole: readonly CardT[]): number {
  const hi = Math.max(hole[0].r, hole[1].r), lo = Math.min(hole[0].r, hole[1].r)
  return place.get(key(hi, lo, hole[0].s === hole[1].s && hi !== lo))!
}
// in the range for sure when well inside it, never well outside, a mix around the edge
const within = (p: number, limit: number): number => {
  if (limit <= 0) return 0
  const w = Math.min(4, 0.6 + limit * 0.12)
  return Math.max(0, Math.min(1, (limit + w - p) / (2 * w)))
}

// The chance of each move before the flop with these cards (what is left is a fold, or a check when it is free).
// botDecide draws from it, and the hand analysis reads a player's range from it.
export interface PreflopMix { up: number; stay: number; allIn: boolean }
export function preflopMix(v: BotView): PreflopMix {
  const st = (STYLE[v.name] ?? DEFAULT_STYLE).pre, p = handPlace(v.hole), pos = v.pos ?? 'mp', n = v.players ?? 5
  const ace = st.anyAce && v.hole.some(c => c.r === 14), had = v.currentBet - v.toCall
  const seat = st.level === 1 ? 1 : pos === 'early' ? 0 : pos === 'mp' ? 1 : pos === 'co' ? 2 : pos === 'btn' ? 3 : 4
  const few = n <= 2 ? 2 : n === 3 ? 1.4 : n === 4 ? 1.1 : 1 // fewer players: more hands are worth playing
  const cap = (x: number) => Math.min(97, x)
  const raises = v.raises ?? (v.currentBet <= 10 ? 0 : v.currentBet <= 40 ? 1 : 2)
  const mix = (up: number, stay: number): PreflopMix => {
    const to = raises === 0 ? 30 + 10 * (v.limpers ?? 0) : v.currentBet * 3, all = had + v.stack
    return { up, stay: Math.min(1 - up, Math.max(0, stay)), allIn: to >= all * 0.45 } // a raise that commits half the chips is all of them
  }
  if (raises === 0 && v.currentBet <= 10) {
    const limpers = v.limpers ?? 0
    // over players who only paid the blind: a careful player needs a little more, the strongest one attacks them
    const open = st.open[seat] * few * (limpers === 0 || st.level === 1 ? 1 : st.level === 3 ? 1.05 : 0.85)
    if (v.toCall === 0) return mix(within(p, cap(open * 0.8)), 1)
    const short = st.level >= 2 && had + v.stack <= 120 // 12 blinds or less: a regular raises or folds
    const cheap = v.isBigBlind || pos === 'sb' ? 1.35 : 1 // half the price is already in
    const limp = (short ? 0 : st.limp + (st.level === 3 && limpers ? 8 : 0)) * few * cheap
    const up = within(p, cap(open * (short ? 1.3 : 1))) * (st.level === 1 ? 0.85 : 1) // a home player sometimes just pays with a big hand
    return mix(up, Math.max(within(p, cap(open + limp)), ace ? 0.95 : 0) - up)
  }
  // a raise is in front: the price, the size and (for a player who looks) where it came from
  const need = v.toCall / (v.pot + v.toCall), blinds = v.currentBet / 10
  const price = Math.max(0.3, Math.min(1.8, 0.4 / Math.max(need, 0.01))), size = blinds <= 4.5 ? 1 : (4.5 / blinds) ** 0.6
  const who = st.level === 1 || !v.raiserPos ? 1 : { early: 0.75, mp: 0.9, co: 1.05, btn: 1.25, sb: 1.25, bb: 0.9 }[v.raiserPos]
  const wide = n <= 2 ? 1.6 : n === 3 ? 1.2 : 1
  if (raises <= 1) {
    const top = st.threeBet * who * wide, call = cap((top + st.call * who * price * size) * wide)
    const strong = within(p, top), pays = within(p, call)
    const light = p > call && p <= call + 14 && blinds <= 4.5 ? st.light : 0
    return mix(Math.min(1, strong * (st.level === 1 ? 0.8 : 0.92) + light), Math.max(pays, ace && blinds <= 4.5 ? 0.9 : 0) - strong * (st.level === 1 ? 0.8 : 0.92) - light)
  }
  const k = v.iRaised ? 1 : 0.5 // he raised first and was raised, or he walks into two raises
  const top = st.fourBet * wide * (v.iRaised ? 1 : 0.8), call = top + st.call3 * k * wide * price * Math.min(1, (12 / blinds) ** 0.6)
  const up = within(p, top)
  return mix(up, within(p, cap(call)) - up)
}

export function botDecide(v: BotView, rnd: () => number = Math.random): BotAction {
  const st = STYLE[v.name] ?? DEFAULT_STYLE
  const u = rnd()
  if (v.street === 'preflop') {
    const m = preflopMix(v)
    if (u < m.up) return m.allIn ? 'shove' : 'raise'
    if (v.toCall <= 0) return 'check'
    return u < m.up + m.stay ? 'call' : 'fold'
  }
  // after the flop: think in made-hand categories (0 high card, 1 pair, 2 two pair, 3 trips …)
  // his own hand: a pair or two pairs that lie on the board are not his (ownHand, the same reading the coach uses)
  const o = ownHand(v.hole, v.board), cat = o.own
  const realPair = cat === 1, topPair = o.topPair
  if (v.toCall === 0) {
    if (cat >= st.shoveWith && v.pot > 150) return 'shove'
    if (cat >= st.betWith || (st.betTopPair && topPair)) return 'bet'
    // ladder profiles only: bluffs (the fixed four have no bluff fields, so no extra dice roll)
    if (cat === 0 && v.street === 'river' && st.riverBluff && rnd() < st.riverBluff) return 'bet'
    if (cat === 0 && v.street !== 'river' && st.bluffBet && rnd() < st.bluffBet) return 'bet'
    return 'check'
  }
  if (cat >= st.shoveWith && v.stack <= v.toCall * 3) return 'shove'
  if (st.raiseLight && cat <= 1 && v.toCall <= v.pot / 2 && v.stack > v.toCall * 3 && rnd() < st.raiseLight) return 'raise'
  if (cat >= 2) return 'call'
  if (realPair && (st.payPair === 'any' || (st.payPair === 'top' && topPair))) return 'call'
  if (st.payHighCard > 0 && v.toCall <= v.pot * st.payHighCard) return 'call'
  return 'fold'
}
