// Practice-table engine (moved out of Table.tsx unchanged, 2026-11-29, so it
// can be unit-tested with a seeded random source). Pure: no React, no DOM.
import { shekel } from './stakes'
import type { CardT, Position } from './poker'
import { describeScore, playedHand, showdownLabels, evaluate7, compareScores, newDeck, shuffle, posOf } from './poker'
import type { BotAction, BotView } from './bots'
import { botDecide as decideBot, hasStyle } from './bots'

export const BOT_NAMES = ['דני', 'אבי', 'יוסי', 'רון']
// Spare names for a bot whose name is the player's own (user test 2026-12-01: never give a bot
// the name the player entered). The spare keeps the replaced bot's playing style (bots.ts).
export const SPARE_NAMES = ['גדי', 'עומר', 'נועם', 'איתי', 'שחר']
export function botNamesAvoiding(userName: string | string[] | null | undefined): string[] {
  const words = new Set((Array.isArray(userName) ? userName : [userName ?? '']).flatMap(x => (x ?? '').split(/[\s,.\-־]+/)).filter(Boolean))
  const spares = SPARE_NAMES.filter(n => !words.has(n))
  return BOT_NAMES.map(n => (words.has(n) ? spares.shift() ?? n : n))
}
export { localNickname, playerNames } from './nick'
// Round 5: "יוסי" (and the others) are common names. The player can switch every bot to a spare
// name; each seat keeps its fixed playing style (bots.ts profiles do not change, only the label).
export const ALT_NAMES_KEY = 'poker-coach-bot-names-v1'
export function botNamesFor(userName: string | string[] | null | undefined, alt: boolean): string[] {
  if (!alt) return botNamesAvoiding(userName)
  // the spare names, also never the player's own
  const words = new Set((Array.isArray(userName) ? userName : [userName ?? '']).flatMap(x => (x ?? '').split(/[\s,.\-־]+/)).filter(Boolean))
  const pool = [...SPARE_NAMES, ...BOT_NAMES].filter(n => !words.has(n))
  return BOT_NAMES.map((_, i) => pool[i])
}
export function altNamesOn(): boolean { try { return localStorage.getItem(ALT_NAMES_KEY) === 'alt' } catch { return false } }
let botNames = BOT_NAMES
export function currentBotNames(): string[] { return botNames }
export function setBotNames(names: string[]): void { botNames = names.length === BOT_NAMES.length ? names : BOT_NAMES }
// the original bot a (possibly renamed) seat stands for — its style stays the same
// A name with its own profile (the four table bots, and the ladder characters in a Friday match)
// is its own base; a spare name stands for the seat's original bot.
export function botBaseName(name: string): string {
  if (hasStyle(name)) return name
  const i = botNames.indexOf(name); return i >= 0 ? BOT_NAMES[i] : name
}
export const OPEN_TO = 30
export const THREEBET_TO = 90

export interface Seat {
  name: string; isHero: boolean; stack: number; hole: [CardT, CardT] | null
  folded: boolean; allin: boolean; cRound: number; acted: boolean; last: string
  out?: boolean // cup only: knocked out in an earlier hand (no cards, folded, 0 chips)
  inv?: number // everything this seat put in during the hand (side pots, round 3)
}
// one move: the seat, what it really was (a raise that only reaches the bet is a call), and the seat's chips in front after it
export type HandAct = [seat: number, kind: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'shove', to: number]
export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'done'
export interface HS {
  bb?: number // the big blind when it is not 10 (a cup's rising blinds)
  finalPot?: number // the whole pot awarded when the hand ended (shown with the winner)
  potsWon?: { amount: number; winners: number[]; odd?: number }[] // round 8: who won each contested pot (main first); round 13: odd = who got the leftover of a split
  seats: Seat[]; button: number; board: CardT[]; deck: CardT[]
  currentBet: number; raises: number; toAct: number | null; street: Street
  log: string[]; coach: string; result: string; handNo: number
  mistake?: string // first coach-flagged mistake this hand, shown at the end as a lesson
  postMistake?: string // first clear POSTFLOP mistake this hand (leak takeaway), shown at the end
  heroFoldedAt?: Street // the street on which the hero folded (review 2026-11-30 #2)
  raisers?: number[] // who raised before the flop, in order (the opponents tell an open, a re-raise and a third raise apart)
  pfr?: number // the seat that made the last raise before the flop (smart rules: CBET-01)
  ruleBubble?: string // the one smart rule the coach showed this hand (coachEngine.ts)
  ruleBubbleAct?: number // round 12: the hero action it came with; shown only while that action's coach line is
  heroActs?: number; sinceHeroAct?: number // hero actions this hand; streets dealt since the hero's last action
  handRules?: string[] // the smart rules this hand touched, at most 2 (the hand summary)
  acts?: HandAct[] // 2026-12-22 (src/pro): every move of the hand in order, enough to replay it
  refunds?: { seat: number; amount: number }[] // table phone round: uncalled chips that went back (who, how many)
}

// round 13 addendum (item 1): the evening's budget is 3 entries. Practice may go on after it, but the
// count never says more than the limit: "כניסה 4 · מעבר לתקציב הערב (3)"
export const REBUY_BUDGET = 3
export function entriesLine(n: number): string {
  if (n > REBUY_BUDGET) return `כניסה ${n} · מעבר לתקציב הערב (${REBUY_BUDGET})`
  return `כמה כניסות קנית הערב: ${n} מתוך ${REBUY_BUDGET}${n === REBUY_BUDGET ? ' · בערב אמיתי זה סוף התקציב' : ''}`
}
// A cup is played for places, not for money: while it is on, amounts are said in chips only.
let plainChips = false
export function setPlainChips(on: boolean): void { plainChips = on }
const ils = (c: number) => (plainChips ? '' : ` (${shekel(c / 10)})`)
export const chipsILS = (c: number) => `${c}${ils(c)}`
// "דני" / "דני ואבי" / "דני, אבי ויוסי"
// round 8: "לך ולרון", "לדני ולרון", "לדני, לרון ולך" — ל־ before every name ("אתה" → "לך")
export const namesLe = (ns: string[]): string => {
  const le = ns.map(n => (n === 'אתה' ? 'לך' : `ל${n}`))
  return le.length <= 1 ? (le[0] ?? '') : `${le.slice(0, -1).join(', ')} ו${le[le.length - 1]}`
}
// the pot line under the table, built from who actually won each pot (main first, then side pots)
export function potLine(seats: { name: string }[], pots: { amount: number; winners: number[] }[], money: (chips: number) => string): string {
  if (!pots.length) return 'היד נגמרה'
  const one = (p: { amount: number; winners: number[] }, label: string) => {
    const names = p.winners.map(i => seats[i].name)
    if (names.length === 1 && names[0] === 'אתה') return `${label} (${money(p.amount)}) שלך`
    return `${label} (${money(p.amount)}) ${names.length > 1 ? 'התחלקה' : 'עברה'} ${namesLe(names)}`
  }
  if (pots.length === 1) return one(pots[0], 'הקופה')
  return pots.map((p, k) => one(p, potLabel(k, pots.length))).join(' · ')
}
export const potLabel = (k: number, n: number) => (k === 0 ? 'הקופה הראשית' : n > 2 ? `קופת צד ${k}` : 'קופת הצד')
// Round 12 (P0 item 1): the result line is built from the SAME pots as the pot line (h.potsWon:
// contested pots only — a layer nobody called goes back to its owner and is not "won"). Before, an
// all-in with an uncalled layer said "זכה בקופה: 1175" while the table said "הקופה (860) עברה ליוסי".
export function winLine(seats: { name: string; hole?: CardT[] | null; allin?: boolean; folded?: boolean }[], pots: { amount: number; winners: number[]; odd?: number }[], board: CardT[]): string {
  if (!pots.length) return 'היד נגמרה'
  const names = (p: { winners: number[] }) => p.winners.map(i => seats[i].name)
  // table phone round (item 7): two winners / losers with the same hand name get the kickers that decided it
  const labels = showdownLabels(seats.map(st => (st.folded ? null : st.hole)), board)
  const handOf = (i: number) => labels[i] ?? playedHand(seats[i].hole!, board)
  // round 13 (item 2): each pot names the hand of each of its winners
  const handsOf = (p: { winners: number[] }) => [...new Set(p.winners.map(handOf))].join(' / ')
  // round 13 (item 13): a split that does not divide evenly says who got the leftover
  const oddLine = (p: { amount: number; winners: number[]; odd?: number }) => {
    if (p.odd === undefined || p.winners.length < 2) return ''
    const rem = p.amount - Math.floor(p.amount / p.winners.length / CHIP_UNIT) * CHIP_UNIT * p.winners.length
    if (!rem) return ''
    const who = seats[p.odd].name
    // round 13 (item 13): "צ׳יפ עודף לאבי (משמאל לדילר)" — the smallest chip (5) that cannot be split
    const what = rem === CHIP_UNIT ? 'צ׳יפ עודף' : `צ׳יפים עודפים (${rem})`
    return ` ${what} ${who === 'אתה' ? 'לך' : `ל${who}`} (משמאל לדילר).`
  }
  let line: string
  if (pots.length === 1) line = resultLine(names(pots[0]), pots[0].amount, `, עם ${handsOf(pots[0])}.`) + oddLine(pots[0])
  else {
    const parts = pots.map((p, k) => `${k === 0 ? 'קופה ראשית' : pots.length > 2 ? `קופת צד ${k}` : 'קופת צד'}: ${p.amount} צ׳יפים${ils(p.amount)} ${namesLe(names(p))} (${handsOf(p)})`)
    line = `${parts.join(' · ')}.${pots.map(oddLine).join('')}`
  }
  // round 13 (item 2): a player who went all-in and won nothing gets a line too
  const won = new Set(pots.flatMap(p => p.winners))
  const lost = seats.map((st, i) => ({ st, i })).filter(x => x.st.allin && !x.st.folded && x.st.hole && !won.has(x.i))
  for (const { st, i } of lost) line += st.name === 'אתה' ? ` הפסדת אול־אין עם ${handOf(i)}.` : ` ${st.name} הפסיד אול־אין עם ${handOf(i)}.`
  return line
}
// table phone round (item 4): the coach says fold although the chance beats the price — one line on why
export function foldDespite(eq: number, need: number, behind: number): string {
  return `${eq}% מול טווח ההעלאה נראה מעל ה־${need}% שצריך, אבל ${behind > 0 ? 'אחריך עוד שחקנים שיכולים להעלות ולהוציא אותך מהיד, ו' : ''}כשתפגע בזוג, ברוב הפעמים תפסיד לקלף צד גבוה יותר של מי שהעלה.`
}
export const refundLine = (name: string, chips: number) => `${chips} צ׳יפים חזרו ${name === 'אתה' ? 'אליך' : `ל${name}`} (אף אחד לא השווה).`
export const namesHe = (ns: string[]) => ns.length <= 1 ? (ns[0] ?? '') : `${ns.slice(0, -1).join(', ')} ו${ns[ns.length - 1]}`
// The result line: right person and number ("זכית" for you, "זכו" for two).
export function resultLine(names: string[], pot: number, how: string): string {
  const amount = `${pot} צ׳יפים${ils(pot)}`
  if (names.length === 1) return names[0] === 'אתה' ? `זכית בקופה: ${amount}${how}` : `${names[0]} זכה בקופה: ${amount}${how}`
  const you = names.includes('אתה')
  const others = names.filter(n => n !== 'אתה')
  return you ? `אתה ו${namesHe(others)} מתחלקים בקופה: ${amount}${how}` : `${namesHe(names)} מתחלקים בקופה: ${amount}${how}`
}

// Round 14 (P0 item 1): ONE deck per hand. It is shuffled once (52 cards) and every card — the
// players' two cards, the flop, turn, river and any run-out — is popped from it; nothing is made
// separately for the bots or the board. checkCards() runs after every deal and at the showdown:
// a card seen twice throws in development and in the tests; in the shipped app it is logged and the
// second copy is swapped for an unused card, so an impossible hand ("רביעיית תשיעיות" with a
// 9♣ on the board AND in a hand) can never be shown or paid.
const cardKey = (c: CardT) => `${c.r}${c.s}`
export function dealHand(players: number, rng?: () => number): { holes: [CardT, CardT][]; deck: CardT[] } {
  const deck = rng ? shuffleWith(newDeck(), rng) : shuffle(newDeck())
  const holes: [CardT, CardT][] = []
  for (let i = 0; i < players; i++) holes.push([deck.pop()!, deck.pop()!])
  checkCards([...holes.flat(), ...deck], 'dealHand', 52)
  return { holes, deck }
}
function shuffleWith<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
export function drawCards(deck: CardT[], n: number): CardT[] {
  const out: CardT[] = []
  for (let k = 0; k < n; k++) { const c = deck.pop(); if (!c) throw new Error('deck is empty'); out.push(c) }
  return out
}
// strict: throw (development, tests). Vite sets import.meta.env.DEV; the tests compile without Vite → strict.
const STRICT: boolean = (() => { try { const env = (import.meta as unknown as { env?: { DEV?: boolean } }).env; return env ? !!env.DEV : true } catch { return true } })()
export let cardErrors = 0
export function checkCards(cards: CardT[], where: string, expect?: number): void {
  const seen = new Set<string>()
  const dup = cards.filter(c => { const k = cardKey(c); if (seen.has(k)) return true; seen.add(k); return false })
  const bad = dup.length > 0 || (expect !== undefined && cards.length !== expect) || cards.some(c => !c || !(c.r >= 2 && c.r <= 14) || !'shdc'.includes(c.s))
  if (!bad) return
  cardErrors++
  const msg = `[cards] ${where}: ${dup.length ? `duplicate ${dup.map(cardKey).join(' ')}` : `bad deck (${cards.length} cards)`}`
  if (STRICT) throw new Error(msg)
  console.error(msg)
}
// every card of the hand: the players', the board and what is left in the deck — all different (52 in a dealt hand)
export function handCards(h: HS): CardT[] { return [...h.seats.flatMap(s => s.hole ?? []), ...h.board, ...h.deck] }
// the shipped app: a duplicate found in a hand is replaced by an unused card (board first, then hands)
function repairCards(h: HS): void {
  const used = new Set<string>()
  const fresh = () => newDeck().find(c => !used.has(cardKey(c)) && !h.deck.some(d => cardKey(d) === cardKey(c)))!
  const fix = (c: CardT): CardT => { if (!used.has(cardKey(c))) { used.add(cardKey(c)); return c } const n = fresh(); used.add(cardKey(n)); return n }
  for (const s of h.seats) if (s.hole) s.hole = [fix(s.hole[0]), fix(s.hole[1])]
  h.board = h.board.map(fix)
  h.deck = h.deck.filter(c => !used.has(cardKey(c)))
}
// Tests and scripted hands: fix some players' cards and the board (in dealing order). The other seats
// get fresh cards from the same deck, and the board goes on top of the deck — still one deck of 52.
export function setCards(h: HS, holes: (CardT[] | null | undefined)[], board: CardT[]): HS {
  const fixed = new Set([...holes.flatMap(c => c ?? []), ...board].map(cardKey))
  const rest = h.deck.concat(h.seats.flatMap(s => s.hole ?? []), h.board).filter(c => !fixed.has(cardKey(c)))
  h.seats.forEach((s, i) => { const c = holes[i]; s.hole = c ? [c[0], c[1]] : [rest.pop()!, rest.pop()!] })
  h.board = []
  h.deck = [...rest, ...[...board].reverse()]
  checkCards(handCards(h), 'setCards', 52)
  return h
}
function verifyHand(h: HS, where: string): void {
  const all = handCards(h)
  const n = new Set(all.map(cardKey)).size
  if (n === all.length) return
  checkCards(all, `${where} (hand ${h.handNo})`) // throws in development / tests
  repairCards(h)
}

export const bbOf = (h: HS): number => h.bb ?? 10
// the next seat still in the game (a knocked-out seat is skipped); without knock-outs: the next chair
export function nextLive(stacks: number[], from: number): number {
  for (let k = 1; k <= 5; k++) { const i = (from + k) % 5; if (stacks[i] > 0) return i }
  return from
}
// A seat's position among the players still in the cup. Five players: the regular positions.
export function seatPos(h: HS, i: number): Position {
  const live: number[] = []
  for (let k = 0; k < 5; k++) { const j = (h.button + k) % 5; if (!h.seats[j].out) live.push(j) }
  const at = live.indexOf(i)
  if (live.length === 5 || at < 0) return posOf(i, h.button)
  if (live.length === 2) return at === 0 ? 'btn' : 'bb' // two left: the dealer posts the small blind
  return (['btn', 'sb', 'bb', 'co'] as Position[])[at]
}
// A cup hand: rising blinds, nobody buys back in, and a seat with no chips is out. Five hands are always
// dealt from the (seeded) deck and a knocked-out seat's cards go under it, so everybody who plays the same
// cup gets the same cards in the same hand, whoever is still in.
export function newCupHand(stacks: number[], button: number, handNo: number, bb: number, rng?: () => number): HSB {
  const { holes, deck } = dealHand(5, rng)
  const seats: Seat[] = stacks.map((st, i) => ({
    name: i === 0 ? 'אתה' : botNames[i - 1], isHero: i === 0, stack: st, hole: st > 0 ? holes[i] : null,
    folded: st <= 0, allin: false, cRound: 0, acted: false, last: '', ...(st <= 0 ? { out: true } : {}),
  }))
  holes.forEach((c, i) => { if (stacks[i] <= 0) deck.unshift(...c) })
  const two = stacks.filter(x => x > 0).length === 2
  const sbSeat = two ? button : nextLive(stacks, button), bbSeat = nextLive(stacks, sbSeat)
  const post = (i: number, amt: number) => {
    const s = seats[i], a = Math.min(amt, s.stack)
    s.stack -= a; s.cRound = a; s.inv = a; if (!s.stack) s.allin = true
    s.last = `הימור חובה ${chipsILS(a)}`
  }
  post(sbSeat, bb / 2); post(bbSeat, bb)
  const h: HSB = {
    seats, button, board: [], deck, bb, banked: 0,
    currentBet: two ? Math.max(seats[sbSeat].cRound, seats[bbSeat].cRound) : bb, raises: 0, toAct: null, street: 'preflop',
    log: [`יד ${handNo}: הימורי חובה של ${chipsILS(bb / 2)} ו־${chipsILS(bb)}. הכפתור (האחרון לדבר): ${seats[button].name}.`],
    coach: '', result: '', handNo,
  }
  // the blinds already put someone all-in and nobody has anything to answer: the board runs out
  const can = seats.filter(s => !s.folded && !s.allin)
  if (!can.length || (can.length === 1 && can[0].cRound >= h.currentBet)) { can.forEach(s => { s.acted = true }); return progress(h, bbSeat) }
  h.toAct = nextToAct(h, bbSeat)
  return h
}

// The bots of a cup think with the cup's own randomness: the same spot always gets the same answer. So a hand
// that was left in the middle is dealt again and the player's saved moves are played back: it goes on from the
// same place, and leaving never gives a second look at a hand.
export type CupRng = (key: string) => () => number
export const cupBot = (h: HSB, idx: number, rng: CupRng): BotAction => botDecide(h, idx, rng(`bot|${h.handNo}|${idx}|${h.street}|${h.seats[idx].cRound}|${h.currentBet}`))
export interface HeroAct { kind: Parameters<typeof applyAction>[2]; amount?: number }
export function replayHand(h0: HSB, acts: HeroAct[], rng: CupRng): HSB {
  let h = h0
  for (const a of acts) {
    for (let k = 0; k < 60 && h.toAct !== null && h.toAct !== 0; k++) h = applyAction(h, h.toAct, cupBot(h, h.toAct, rng))
    if (h.toAct !== 0) break
    h = applyAction(h, 0, a.kind, undefined, undefined, a.amount)
  }
  return h
}

export function newHand(prev: HS | null, stacks: number[], button: number, handNo: number, dealt?: ReturnType<typeof dealHand>): HS {
  const { holes, deck } = dealt ?? dealHand(stacks.length) // `dealt`: a saved hand brings its own cards (src/pro)
  const seats: Seat[] = stacks.map((st, i) => ({
    name: i === 0 ? 'אתה' : botNames[i - 1],
    isHero: i === 0,
    stack: i === 0 ? st : (st < 10 ? 500 : st), // broke bots top up; hero uses the rebuy flow
    hole: holes[i],
    folded: false, allin: false, cRound: 0, acted: false, last: '',
  }))
  void prev
  const sb = (button + 1) % 5, bb = (button + 2) % 5
  const post = (idx: number, amt: number) => {
    const s = seats[idx]
    const a = Math.min(amt, s.stack)
    s.stack -= a; s.cRound += a; s.inv = (s.inv ?? 0) + a
    if (s.stack === 0) s.allin = true
    s.last = `הימור חובה ${chipsILS(a)}`
  }
  post(sb, 5); post(bb, 10)
  return {
    seats, button, board: [], deck,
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

// amount (round 3): the total the player bets/raises TO this street (the slider at the table);
// clamped to the legal range: at least the minimum bet/raise, at most all the chips.
export const CHIP_UNIT = 5 // the small blind: every bet is a multiple of it, so no amount shows agorot (round 4)
export const roundChips = (x: number): number => Math.round(x / CHIP_UNIT) * CHIP_UNIT
// players who only paid the big blind before the flop, not counting seat `me` and the big blind itself
export const limpersOf = (h: HS, me: number): number => (h.currentBet > bbOf(h) ? 0 : h.seats.filter((x, i) => i !== me && !x.folded && x.acted && x.cRound >= bbOf(h) && seatPos(h, i) !== 'bb').length)
export function minRaiseTo(h: HSB): number { return h.currentBet === 0 ? bbOf(h) : h.currentBet * 2 }
export function applyAction(h0: HSB, idx: number, kind: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove', coachLine?: string, postLine?: string, amount?: number): HSB {
  const h: HSB = JSON.parse(JSON.stringify(h0)) as HSB
  const s = h.seats[idx]
  const pot = totalPot(h)
  if (kind === 'fold') { s.folded = true; s.last = 'קיפל'; if (s.isHero) h.heroFoldedAt = h.street }
  if (kind === 'check') { s.last = 'צ׳ק' }
  if (kind === 'call') {
    const a = Math.min(h.currentBet - s.cRound, s.stack)
    const had = s.cRound
    s.stack -= a; s.cRound += a; s.inv = (s.inv ?? 0) + a
    // round 13 (item 2): "שילם 395" after an earlier 75 read like a short call; say the total
    s.last = s.stack === 0 && s.cRound < h.currentBet ? `אול־אין ${chipsILS(s.cRound)}` : had > 0 ? `השלים ל־${chipsILS(s.cRound)}` : `שילם ${chipsILS(a)}`
    if (s.stack === 0) s.allin = true
  }
  if (kind === 'raise' || kind === 'bet') {
    const target = amount !== undefined
      ? Math.max(minRaiseTo(h), roundChips(amount))
      : h.street === 'preflop'
        // an open is 3 blinds and one more for every player who only paid the blind; a re-raise is 3 times the raise
        ? (h.currentBet <= bbOf(h) ? OPEN_TO * bbOf(h) / 10 + (s.isHero ? 0 : limpersOf(h, idx) * bbOf(h)) : Math.max(THREEBET_TO * bbOf(h) / 10, h.currentBet * 3))
        // 2026-12-22 (found by the replay check): half the pot could be LESS than the smallest legal raise
        : Math.max(minRaiseTo(h), roundChips(s.cRound + Math.max(bbOf(h), pot / 2)))
    // facing a bet already bigger than our raise size (a big all-in): it is a call
    if (target <= h.currentBet) return applyAction(h0, idx, 'call', coachLine, postLine)
    const facing = h.currentBet > 0
    const a = Math.min(target - s.cRound, s.stack)
    s.stack -= a; s.cRound += a; s.inv = (s.inv ?? 0) + a
    // a short stack that cannot reach the bet is all-in for less: the bet stays as it is
    // (round 3: it lowered the bet, and the next "call" took chips back out of the pot)
    if (s.cRound > h.currentBet) {
      h.currentBet = s.cRound; h.raises++
      h.seats.forEach(x => { if (!x.folded && !x.allin) x.acted = false })
    }
    s.last = h.street === 'preflop' || facing ? `העלה ל־${chipsILS(s.cRound)}` : `הימר ${chipsILS(a)}`
    if (s.stack === 0) s.allin = true
  }
  if (kind === 'shove') {
    const a = s.stack
    s.cRound += a; s.stack = 0; s.allin = true; s.inv = (s.inv ?? 0) + a
    if (s.cRound > h.currentBet) {
      h.currentBet = s.cRound; h.raises++
      h.seats.forEach(x => { if (!x.folded && !x.allin && x !== s) x.acted = false })
    }
    s.last = `אול־אין — ${chipsILS(s.cRound)}`
  }
  if (h.street === 'preflop' && (kind === 'raise' || kind === 'shove') && s.cRound === h.currentBet && h.currentBet > h0.currentBet) { h.pfr = idx; h.raisers = [...(h.raisers ?? []), idx] }
  h.acts = [...(h.acts ?? []), [idx, kind === 'shove' || ((kind === 'raise' || kind === 'bet') && s.allin) ? 'shove' : kind === 'raise' && h0.currentBet === 0 ? 'bet' : kind, s.cRound]]
  s.acted = true
  if (s.isHero) { h.coach = coachLine ?? ''; h.heroActs = (h.heroActs ?? 0) + 1; h.sinceHeroAct = 0 } // a new decision replaces the old line
  if (coachLine) {
    h.coach = coachLine
    // table phone round (item 3): the line goes into the hand's history; the screen shows it only until the next decision
    h.log = [...h.log, coachLine]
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
    w.stack += pot; h.finalPot = pot; h.potsWon = [{ amount: pot, winners: [h.seats.indexOf(w)] }]
    h.banked = 0; h.seats.forEach(s => { s.cRound = 0; s.inv = 0 })
    h.street = 'done'; h.toAct = null
    h.result = resultLine([w.name], pot, ', כי כל השאר קיפלו.')
    h.log = [...h.log, h.result]
    return h
  }
  // round 14 (found when the deal changed to one deck): the last player with chips folds on the flop and
  // the one player left with chips — all the others are all-in — was still asked to act, with nobody to
  // answer. If nothing is owed (no bet above what he put in), his street is over: the board runs out.
  const withChips = h.seats.filter(s => !s.folded && !s.allin)
  if (withChips.length === 1 && withChips[0].cRound >= h.currentBet && h.seats.some(s => !s.folded && s.allin)) withChips[0].acted = true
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
    h.deck = [...h.deck]
    h.board = [...h.board, ...drawCards(h.deck, need)]
    verifyHand(h, 'run-out')
    return showdown(h)
  }
  // round 12 (item 3): the coach's line belongs to the decision it is about. It stays while the next
  // street is dealt (the action that closed a street is commented on after the cards come), and is
  // gone once one more street is dealt — before, a preflop line stayed on the flop, turn and river.
  // Round 13 (item 6): …and now it is gone as soon as the next street is dealt — a preflop line
  // ("אפשרי, אבל… מהסמול זה רק חצי הימור") read as advice about the flop. The rule bubble goes with it.
  h.sinceHeroAct = (h.sinceHeroAct ?? 0) + 1
  h.coach = ''
  h.deck = [...h.deck]
  if (h.street === 'preflop') { h.board = drawCards(h.deck, 3); h.street = 'flop' }
  else if (h.street === 'flop') { h.board = [...h.board, ...drawCards(h.deck, 1)]; h.street = 'turn' }
  else if (h.street === 'turn') { h.board = [...h.board, ...drawCards(h.deck, 1)]; h.street = 'river' }
  verifyHand(h, h.street)
  if (canAct.length === 1 && h.seats.filter(s => !s.folded).length > 1) {
    // one player can still act but nobody can respond: check through automatically.
    // round 12: mark the check — before, the street never settled, so that player was asked to act
    // against all-in players (a bet there, then a fold, lost the chips: found by the 2,000-hand test)
    canAct[0].acted = true
    return progress(h, h.button)
  }
  h.toAct = nextToAct(h, h.button)
  if (h.toAct === null) return progress(h, h.button)
  return h
}

// Pots by contribution level (round 3: a short all-in won chips it never covered, and a
// winner could be paid more than the pot). Each layer goes to the best hand among the players
// still in who put in at least that much; a layer nobody else matched goes back to its owner.
export interface PotShare { amount: number; winners: number[]; returned?: boolean; odd?: number } // returned: only its owner put chips in this layer
export function splitPots(seats: Seat[], board: CardT[]): PotShare[] {
  const levels = [...new Set(seats.map(s => s.inv ?? 0).filter(v => v > 0))].sort((a, b) => a - b)
  const out: PotShare[] = []
  let prev = 0
  for (const L of levels) {
    const amount = seats.reduce((sum, s) => sum + Math.max(0, Math.min(s.inv ?? 0, L) - prev), 0)
    const contributors = seats.filter(s => (s.inv ?? 0) > prev).length
    const eligible = seats.map((s, i) => ({ s, i })).filter(x => !x.s.folded && (x.s.inv ?? 0) >= L)
    prev = L
    if (!amount) continue
    if (!eligible.length) {
      // round 12: nobody still in put chips in this layer — it goes back to whoever did, never lost
      const owners = seats.map((s, i) => ({ s, i })).filter(x => (x.s.inv ?? 0) >= L).map(x => x.i)
      out.push({ amount, winners: owners, returned: true })
      continue
    }
    let best: number[] | null = null
    const scored = eligible.map(x => { const sc = evaluate7([...x.s.hole!, ...board]); if (!best || compareScores(sc, best) > 0) best = sc; return { ...x, sc } })
    const winners = scored.filter(x => compareScores(x.sc, best!) === 0).map(x => x.i)
    const returned = contributors === 1
    const last = out[out.length - 1]
    if (last && last.winners.join() === winners.join() && !!last.returned === returned) last.amount += amount
    else out.push({ amount, winners, ...(returned ? { returned } : {}) })
  }
  return out
}
export function showdown(h: HSB): HSB {
  verifyHand(h, 'showdown')
  const pots = splitPots(h.seats, h.board)
  h.finalPot = pots.reduce((a, p) => a + p.amount, 0)
  for (const p of pots) {
    // a split pot is shared in small-blind units; the leftover goes to the winners in seat order from
    // the dealer's left (round 13, item 13: the house rule, and the line says who got it)
    const fromButton = (i: number) => (i - h.button + 5) % 5
    p.winners.sort((a, b) => fromButton(a) - fromButton(b))
    const share = Math.floor(p.amount / p.winners.length / CHIP_UNIT) * CHIP_UNIT
    let rem = p.amount - share * p.winners.length
    if (rem > 0 && p.winners.length > 1) p.odd = p.winners[0]
    p.winners.forEach(i => { const extra = Math.min(rem, CHIP_UNIT); h.seats[i].stack += share + extra; rem -= extra })
  }
  h.banked = 0
  h.street = 'showdown'; h.toAct = null
  // contested pots only in the line (a returned uncalled bet is not "won")
  const contested = pots.filter(p => !p.returned)
  h.potsWon = (contested.length ? contested : pots).map(p => ({ amount: p.amount, winners: [...p.winners], ...(p.odd !== undefined ? { odd: p.odd } : {}) }))
  h.result = winLine(h.seats, h.potsWon, h.board)
  // table phone round (item 6): a layer nobody called goes back to its owner — said in words, and the
  // seat is no longer "all-in" once chips came back to it
  h.refunds = pots.filter(p => p.returned).map(p => ({ seat: p.winners[0], amount: p.amount }))
  for (const r of h.refunds) h.result += ` ${refundLine(h.seats[r.seat].name, r.amount)}`
  h.seats.forEach(s => { if (s.allin && s.stack > 0) s.allin = false })
  h.log = [...h.log, `חושפים קלפים. ${h.result}`]
  h.seats.forEach(s => { s.inv = 0 })
  return h
}

// Friday ladder matches: the other seats "watch" — they post their blinds and fold, so the
// match is the player against one character. Empty outside a match.
let sittingOut = new Set<string>()
export function setSittingOut(names: string[]): void { sittingOut = new Set(names) }
export function isSittingOut(name: string): boolean { return sittingOut.has(name) }

// Bots play their fixed profiles (bots.ts); they see only their own cards. A seat named after a
// ladder character plays that character's own profile.
// The profiles think in blinds of 5 / 10: in a cup every amount is scaled back to that before they decide.
export function botDecide(h: HSB, idx: number, rnd?: () => number): BotAction {
  if (sittingOut.has(h.seats[idx].name)) return 'fold' // even when a check is free: a watcher never sees a flop
  return decideBot(botView(h, idx), rnd)
}
// what this player sees: the public table and his own two cards. Nobody else's cards are in here.
export function botView(h: HSB, idx: number): BotView {
  const s = h.seats[idx], k = 10 / bbOf(h), raisers = h.raisers ?? [], last = raisers[raisers.length - 1]
  const inPlay = h.seats.filter(x => !x.out && !sittingOut.has(x.name)).length
  return {
    name: botBaseName(s.name), hole: s.hole!, stack: s.stack * k,
    toCall: (h.currentBet - s.cRound) * k, currentBet: h.currentBet * k,
    street: h.street as BotView['street'], board: h.board, pot: totalPot(h) * k,
    isBigBlind: seatPos(h, idx) === 'bb',
    pos: inPlay === 2 && seatPos(h, idx) !== 'bb' ? 'btn' : seatPos(h, idx), players: inPlay,
    raises: raisers.length, raiserPos: last === undefined ? undefined : seatPos(h, last), iRaised: raisers.includes(idx), limpers: limpersOf(h, idx),
  }
}


// A hand counts as a "full hand" (daily quest, the first-hand achievement, the map's
// table node) only if the hero was still in it when the flop was dealt. A preflop fold
// ends the hand normally but does not count (review 2026-11-30 #2).
export function countsAsFullHand(h: HS): boolean {
  const over = h.street === 'done' || h.street === 'showdown'
  return over && h.board.length >= 3 && h.heroFoldedAt !== 'preflop'
}

// Round 12 (item 3): with two pair or better (made with the player's own cards) the dock says what the
// hand is and why to bet, instead of "סיכוי לשפר" — that framing is for draws.
// Round 13 (item 5): from one pair of your own up, the dock names the hand you HAVE instead of
// "סיכוי לשפר" (a draw's line): "יש לך זוג עשיריות (10-10) · עד הסוף 17%". A pair that sits on the
// board only is everyone's — then this is null and a draw's line may show.
export function ownPairLine(hole: CardT[], board: CardT[]): string | null {
  if (board.length < 3) return null
  const sc = evaluate7([...hole, ...board])
  const mine = (r: number) => hole.some(c => c.r === r)
  if (sc[0] === 1 && mine(sc[1])) return `יש לך ${describeScore(sc, hole, board)}`
  if (sc[0] === 2) {
    const own = [sc[1], sc[2]].filter(r => mine(r) && (hole[0].r === hole[1].r || board.some(c => c.r === r)))
    if (own.length === 1 && new Set(board.map(c => c.r)).size < board.length) return `יש לך ${describeScore([1, own[0]], hole, board)}`
  }
  return null
}
// table-phone verify (2026-12-08): at the table the seat badge says "שני זוגות" when your own pair is joined by a board pair,
// so the status strip names the board pair too (the lessons keep ownPairLine's short form)
export function ownPairWithBoard(hole: CardT[], board: CardT[]): string | null {
  const line = ownPairLine(hole, board)
  if (!line || board.length < 3) return line
  const sc = evaluate7([...hole, ...board])
  if (sc[0] !== 2) return line
  const mine = (r: number) => hole.some(c => c.r === r)
  const own = [sc[1], sc[2]].filter(r => mine(r) && (hole[0].r === hole[1].r || board.some(c => c.r === r)))
  const other = [sc[1], sc[2]].find(r => r !== own[0])
  return other === undefined ? line : `${line} ועוד ${describeScore([1, other], hole, board)} על הלוח`
}
export function madeHandLine(hole: CardT[], board: CardT[]): string | null {
  if (board.length < 3) return null
  const sc = evaluate7([...hole, ...board])
  if (sc[0] < 2) return null
  const boardPairs = new Set(board.map(c => c.r)).size < board.length
  if (sc[0] === 2 && boardPairs) return null // a pair on the board + one pair of your own: not strong
  if (board.length === 5 && evaluate7(board)[0] >= sc[0]) return null // the board plays
  const desc = describeScore(sc, hole, board)
  return sc[0] >= 3 ? `יש לך ${desc}, יד חזקה מאוד. כאן מהמרים בשביל ערך.` : `יש לך ${desc}, יד חזקה. כאן מהמרים בשביל ערך.`
}
// the lessons: only the name of the hand you have (no advice — the decision is the exercise)
export function madeHandName(hole: CardT[], board: CardT[]): string | null {
  const strong = madeHandLine(hole, board)
  return strong ? strong.replace(/, יד חזקה.*$/, '') : ownPairLine(hole, board)
}
