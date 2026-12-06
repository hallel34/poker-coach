// Practice-table bots (2026-11-29). One decision function per the FIXED
// player profiles (HANDOFF rule 5 — never change, never mix):
//   דני  = השקט: רק משלם; כשהוא מעלה או מהמר — חזק.
//   יוסי = נכנס בשקל, נשאר עם כל אס, כמעט לא מעלה.
//   רון  = משלם על הכול, לא מקפל.
//   אבי  = מהמר/מעלה בגדול רק כשהוא חזק.
// Friday ladder (2026-12-06, owner's decision): three more profiles, used ONLY in the ladder
// matches — the four above are untouched and the practice table still seats only them:
//   שגיא  = "המטורף": מעלה ומהמר הרבה, גם בלי כלום.
//   הדוד = "הדוד מהמילואים": משחק רגיל, אבל מבלף יותר מדי בריבר.
//   האלוף = "האלוף של ערב שישי": סולידי ומעלה בזמן הנכון, משלם רק עם ידיים טובות.
// Pure (randomness injected), unit-tested. Bots decide from their OWN cards
// and the public table only.
import type { CardT } from './poker'
import { preflopStrength, evaluate7 } from './poker'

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
}

interface Style {
  limpCall: number // preflop strength needed to call one big blind
  openRaise: number // ... to raise when nobody raised yet
  callRaise: number // ... to call a raise to 30
  reraise: number // ... to raise over a raise
  callBig: number // ... to call 90+
  anyAce: boolean // stays with any ace before the flop
  payPair: 'any' | 'top' | 'none' // which pairs pay a bet after the flop
  payHighCard: number // pays a bet with no pair when the bet is at most this share of the pot
  betWith: number // made-hand category (1 pair, 2 two pair, 3 trips…) needed to bet first
  betTopPair: boolean // bets top pair too
  shoveWith: number // category that goes all-in when the pot is big
  // ladder profiles only (0 / absent for the four fixed ones, so their play is unchanged):
  bluffBet?: number // chance to bet with nothing when checked to (flop/turn)
  riverBluff?: number // chance to bet the river with nothing when checked to
  raiseLight?: number // chance to raise a bet with any pair or a draw-less high card
}
const STYLE: Record<string, Style> = {
  'דני': { limpCall: 0.33, openRaise: 0.78, callRaise: 0.5, reraise: 0.9, callBig: 0.72, anyAce: false, payPair: 'top', payHighCard: 0, betWith: 3, betTopPair: false, shoveWith: 5 },
  'יוסי': { limpCall: 0.3, openRaise: 0.88, callRaise: 0.45, reraise: 0.95, callBig: 0.75, anyAce: true, payPair: 'any', payHighCard: 0, betWith: 2, betTopPair: true, shoveWith: 6 },
  'רון': { limpCall: 0.12, openRaise: 0.84, callRaise: 0.28, reraise: 0.93, callBig: 0.6, anyAce: true, payPair: 'any', payHighCard: 0.6, betWith: 2, betTopPair: false, shoveWith: 6 },
  'אבי': { limpCall: 0.36, openRaise: 0.66, callRaise: 0.52, reraise: 0.84, callBig: 0.7, anyAce: false, payPair: 'top', payHighCard: 0, betWith: 2, betTopPair: true, shoveWith: 4 },
  'שגיא': { limpCall: 0.1, openRaise: 0.35, callRaise: 0.2, reraise: 0.55, callBig: 0.45, anyAce: true, payPair: 'any', payHighCard: 0.5, betWith: 1, betTopPair: true, shoveWith: 3, bluffBet: 0.6, riverBluff: 0.5, raiseLight: 0.35 },
  'הדוד': { limpCall: 0.3, openRaise: 0.75, callRaise: 0.45, reraise: 0.9, callBig: 0.7, anyAce: false, payPair: 'top', payHighCard: 0, betWith: 2, betTopPair: true, shoveWith: 5, riverBluff: 0.75 },
  'האלוף': { limpCall: 0.4, openRaise: 0.6, callRaise: 0.55, reraise: 0.82, callBig: 0.74, anyAce: false, payPair: 'top', payHighCard: 0, betWith: 1, betTopPair: true, shoveWith: 4, bluffBet: 0.25, riverBluff: 0.2 },
}
export const hasStyle = (name: string): boolean => name in STYLE
export const LADDER_ONLY = ['שגיא', 'הדוד', 'האלוף'] as const
const DEFAULT_STYLE = STYLE['יוסי']

export function botDecide(v: BotView, rnd: () => number = Math.random): BotAction {
  const st = STYLE[v.name] ?? DEFAULT_STYLE
  const jitter = 0.95 + rnd() * 0.1
  if (v.street === 'preflop') {
    const str = preflopStrength(v.hole[0], v.hole[1]) * jitter
    const hasAce = v.hole.some(c => c.r === 14)
    if (v.toCall === 0) return str > st.openRaise ? 'raise' : 'check' // big blind, nobody raised
    if (v.currentBet <= 10) {
      if (str > st.openRaise) return 'raise'
      if (str > st.limpCall || (st.anyAce && hasAce) || (v.isBigBlind && v.toCall <= 5)) return 'call'
      return 'fold'
    }
    if (v.currentBet <= 30) {
      if (str > st.reraise) return 'raise'
      if (str > st.callRaise || (st.anyAce && hasAce && v.toCall <= 25)) return 'call'
      return 'fold'
    }
    return str > st.callBig ? 'call' : 'fold'
  }
  // after the flop: think in made-hand categories (0 high card, 1 pair, 2 two pair, 3 trips …)
  const sc = evaluate7([...v.hole, ...v.board])
  const cat = sc[0]
  const topBoard = Math.max(...v.board.map(c => c.r))
  const pairRank = cat === 1 ? sc[1] : 0
  const usesHole = v.hole.some(c => c.r === pairRank)
  const topPair = cat === 1 && usesHole && pairRank >= topBoard
  const realPair = cat === 1 && usesHole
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
