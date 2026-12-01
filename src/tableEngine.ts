// Practice-table engine (moved out of Table.tsx unchanged, 2026-11-29, so it
// can be unit-tested with a seeded random source). Pure: no React, no DOM.
import { shekel } from './stakes'
import type { CardT } from './poker'
import { describeScore, evaluate7, compareScores, newDeck, shuffle } from './poker'
import type { BotAction, BotView } from './bots'
import { botDecide as decideBot } from './bots'

export const BOT_NAMES = ['דני', 'אבי', 'יוסי', 'רון']
// Spare names for a bot whose name is the player's own (user test 2026-12-01: never give a bot
// the name the player entered). The spare keeps the replaced bot's playing style (bots.ts).
export const SPARE_NAMES = ['גדי', 'עומר', 'נועם', 'איתי', 'שחר']
export function botNamesAvoiding(userName: string | null | undefined): string[] {
  const words = new Set((userName ?? '').split(/[\s,.\-־]+/).filter(Boolean))
  const spares = SPARE_NAMES.filter(n => !words.has(n))
  return BOT_NAMES.map(n => (words.has(n) ? spares.shift() ?? n : n))
}
export { localNickname } from './nick'
let botNames = BOT_NAMES
export function currentBotNames(): string[] { return botNames }
export function setBotNames(names: string[]): void { botNames = names.length === BOT_NAMES.length ? names : BOT_NAMES }
// the original bot a (possibly renamed) seat stands for — its style stays the same
export function botBaseName(name: string): string { const i = botNames.indexOf(name); return i >= 0 ? BOT_NAMES[i] : name }
export const OPEN_TO = 30
export const THREEBET_TO = 90

export interface Seat {
  name: string; isHero: boolean; stack: number; hole: [CardT, CardT] | null
  folded: boolean; allin: boolean; cRound: number; acted: boolean; last: string
}
export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'done'
export interface HS {
  seats: Seat[]; button: number; board: CardT[]; deck: CardT[]
  currentBet: number; raises: number; toAct: number | null; street: Street
  log: string[]; coach: string; result: string; handNo: number
  mistake?: string // first coach-flagged mistake this hand, shown at the end as a lesson
  postMistake?: string // first clear POSTFLOP mistake this hand (leak takeaway), shown at the end
  heroFoldedAt?: Street // the street on which the hero folded (review 2026-11-30 #2)
}

export const chipsILS = (c: number) => `${c} (${shekel(c / 10)})`
// "דני" / "דני ואבי" / "דני, אבי ויוסי"
export const namesHe = (ns: string[]) => ns.length <= 1 ? (ns[0] ?? '') : `${ns.slice(0, -1).join(', ')} ו${ns[ns.length - 1]}`
// The result line: right person and number ("זכית" for you, "זכו" for two).
export function resultLine(names: string[], pot: number, how: string): string {
  const amount = `${pot} צ׳יפים (${shekel(pot / 10)})`
  if (names.length === 1) return names[0] === 'אתה' ? `זכית בקופה: ${amount}${how}` : `${names[0]} זכה בקופה: ${amount}${how}`
  const you = names.includes('אתה')
  const others = names.filter(n => n !== 'אתה')
  return you ? `אתה ו${namesHe(others)} מתחלקים בקופה: ${amount}${how}` : `${namesHe(names)} מתחלקים בקופה: ${amount}${how}`
}

export function newHand(prev: HS | null, stacks: number[], button: number, handNo: number): HS {
  const deck = shuffle(newDeck())
  const seats: Seat[] = stacks.map((st, i) => ({
    name: i === 0 ? 'אתה' : botNames[i - 1],
    isHero: i === 0,
    stack: i === 0 ? st : (st < 10 ? 500 : st), // broke bots top up; hero uses the rebuy flow
    hole: [deck[i * 2], deck[i * 2 + 1]],
    folded: false, allin: false, cRound: 0, acted: false, last: '',
  }))
  void prev
  const sb = (button + 1) % 5, bb = (button + 2) % 5
  const post = (idx: number, amt: number) => {
    const s = seats[idx]
    const a = Math.min(amt, s.stack)
    s.stack -= a; s.cRound += a
    if (s.stack === 0) s.allin = true
    s.last = `הימור חובה ${chipsILS(a)}`
  }
  post(sb, 5); post(bb, 10)
  return {
    seats, button, board: [], deck: deck.slice(10),
    currentBet: 10, raises: 0, toAct: (button + 3) % 5, street: 'preflop',
    log: [`יד ${handNo}: הימורי חובה של ${chipsILS(5)} ו־${chipsILS(10)}. הכפתור (האחרון לדבר): ${seats[button].name}.`],
    coach: '', result: '', handNo,
  }
}

// We bank committed chips into `banked` at street changes; keep it on the object.
export type HSB = HS & { banked: number }
export function totalPot(h: HSB): number {
  return h.banked + h.seats.reduce((sum, s) => sum + s.cRound, 0)
}

export function settled(h: HSB): boolean {
  return h.seats.every(s => s.folded || s.allin || (s.acted && s.cRound === h.currentBet))
}
export function nextToAct(h: HSB, from: number): number | null {
  for (let k = 1; k <= 5; k++) {
    const i = (from + k) % 5
    const s = h.seats[i]
    if (!s.folded && !s.allin && (!s.acted || s.cRound < h.currentBet)) return i
  }
  return null
}

export function applyAction(h0: HSB, idx: number, kind: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove', coachLine?: string, postLine?: string): HSB {
  const h: HSB = JSON.parse(JSON.stringify(h0)) as HSB
  const s = h.seats[idx]
  const pot = totalPot(h)
  if (kind === 'fold') { s.folded = true; s.last = 'קיפל'; if (s.isHero) h.heroFoldedAt = h.street }
  if (kind === 'check') { s.last = 'צ׳ק' }
  if (kind === 'call') {
    const a = Math.min(h.currentBet - s.cRound, s.stack)
    s.stack -= a; s.cRound += a; s.last = `שילם ${chipsILS(a)}`
    if (s.stack === 0) s.allin = true
  }
  if (kind === 'raise' || kind === 'bet') {
    const target = h.street === 'preflop'
      ? (h.currentBet <= 10 ? OPEN_TO : THREEBET_TO)
      : s.cRound + Math.max(10, Math.floor(pot / 2))
    const a = Math.min(target - s.cRound, s.stack)
    s.stack -= a; s.cRound += a
    h.currentBet = s.cRound; h.raises++
    h.seats.forEach(x => { if (!x.folded && !x.allin) x.acted = false })
    s.last = h.street === 'preflop' ? `העלה ל־${chipsILS(s.cRound)}` : `הימר ${chipsILS(a)}`
    if (s.stack === 0) s.allin = true
  }
  if (kind === 'shove') {
    const a = s.stack
    s.cRound += a; s.stack = 0; s.allin = true
    if (s.cRound > h.currentBet) {
      h.currentBet = s.cRound; h.raises++
      h.seats.forEach(x => { if (!x.folded && !x.allin && x !== s) x.acted = false })
    }
    s.last = `אול־אין — ${chipsILS(s.cRound)}`
  }
  s.acted = true
  if (coachLine) {
    h.coach = coachLine
    if (coachLine.startsWith('✗') && !h.mistake) h.mistake = coachLine
  }
  if (postLine && !h.postMistake) h.postMistake = postLine
  h.log = [...h.log.slice(-13), `${s.name}: ${s.last}`]
  return progress(h, idx)
}

export function progress(h: HSB, lastIdx: number): HSB {
  const alive = h.seats.filter(s => !s.folded)
  if (alive.length === 1) {
    const w = alive[0]
    const pot = totalPot(h)
    w.stack += pot
    h.banked = 0; h.seats.forEach(s => { s.cRound = 0 })
    h.street = 'done'; h.toAct = null
    h.result = resultLine([w.name], pot, ', כי כל השאר קיפלו.')
    h.log = [...h.log, h.result]
    return h
  }
  if (!settled(h)) {
    h.toAct = nextToAct(h, lastIdx)
    return h
  }
  // street over
  h.banked = totalPot(h)
  h.seats.forEach(s => { s.cRound = 0; s.acted = false; s.last = '' })
  h.currentBet = 0; h.raises = 0
  const canAct = h.seats.filter(s => !s.folded && !s.allin)
  if (h.street === 'river' || canAct.length === 0) {
    // run out remaining board then showdown
    const need = 5 - h.board.length
    h.board = [...h.board, ...h.deck.slice(0, need)]
    return showdown(h)
  }
  if (h.street === 'preflop') { h.board = h.deck.slice(0, 3); h.deck = h.deck.slice(3); h.street = 'flop' }
  else if (h.street === 'flop') { h.board = [...h.board, h.deck[0]]; h.deck = h.deck.slice(1); h.street = 'turn' }
  else if (h.street === 'turn') { h.board = [...h.board, h.deck[0]]; h.deck = h.deck.slice(1); h.street = 'river' }
  if (canAct.length === 1 && h.seats.filter(s => !s.folded).length > 1) {
    // one player can still act but nobody can respond: check through automatically
    return progress(h, h.button)
  }
  h.toAct = nextToAct(h, h.button)
  if (h.toAct === null) return progress(h, h.button)
  return h
}

export function showdown(h: HSB): HSB {
  const pot = h.banked
  const contenders = h.seats.map((s, i) => ({ s, i })).filter(x => !x.s.folded)
  let best: number[] | null = null
  const scored = contenders.map(x => {
    const sc = evaluate7([...x.s.hole!, ...h.board])
    if (!best || compareScores(sc, best) > 0) best = sc
    return { ...x, sc }
  })
  const winners = scored.filter(x => compareScores(x.sc, best!) === 0)
  const share = Math.floor(pot / winners.length)
  let rem = pot - share * winners.length
  winners.forEach(w => { w.s.stack += share + (rem > 0 ? 1 : 0); if (rem > 0) rem-- })
  h.banked = 0
  h.street = 'showdown'; h.toAct = null
  const desc = describeScore(best!, winners[0].s.hole!, h.board)
  h.result = resultLine(winners.map(w => w.s.name), pot, `, עם ${desc}.`)
  h.log = [...h.log, `חושפים קלפים. ${h.result}`]
  return h
}

// Bots play their fixed profiles (bots.ts); they see only their own cards.
export function botDecide(h: HSB, idx: number): BotAction {
  const s = h.seats[idx]
  return decideBot({
    name: botBaseName(s.name), hole: s.hole!, stack: s.stack,
    toCall: h.currentBet - s.cRound, currentBet: h.currentBet,
    street: h.street as BotView['street'], board: h.board, pot: totalPot(h),
    isBigBlind: idx === (h.button + 2) % 5,
  })
}


// A hand counts as a "full hand" (daily quest, the first-hand achievement, the map's
// table node) only if the hero was still in it when the flop was dealt. A preflop fold
// ends the hand normally but does not count (review 2026-11-30 #2).
export function countsAsFullHand(h: HS): boolean {
  const over = h.street === 'done' || h.street === 'showdown'
  return over && h.board.length >= 3 && h.heroFoldedAt !== 'preflop'
}
