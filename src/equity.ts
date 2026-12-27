// Win percentages "like on TV": the chance each hand wins from this
// moment, given both players' cards and the board so far. Exact on the
// flop and turn (every remaining card is dealt out); preflop uses a fixed
// seeded sample so the number is the same every time it is shown.
import type { CardT, Position } from './poker'
import { evaluate7, compareScores, newDeck, handClass, inOpenRange } from './poker'
import { estimateOuts } from './coach'

export interface Equity { hero: number; villain: number; tie: number } // percents, sum 100

export const PREFLOP_SAMPLES = 8000

// One number for "how often you win": wins plus half the ties (the usual
// definition in odds calculators). The TV bars keep ties separate.
export function winShare(eq: Equity): number { return Math.round(eq.hero + eq.tie / 2) }

const key = (c: CardT) => `${c.r}${c.s}`

function seeded(seed: number) {
  let s = seed >>> 0
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
}

function tally(hero: CardT[], villain: CardT[], boards: Iterable<CardT[]>): Equity {
  let w = 0, l = 0, t = 0
  for (const b of boards) {
    const c = compareScores(evaluate7([...hero, ...b]), evaluate7([...villain, ...b]))
    if (c > 0) w++; else if (c < 0) l++; else t++
  }
  const n = w + l + t
  const hero100 = Math.round((w / n) * 100), tie100 = Math.round((t / n) * 100)
  return { hero: hero100, tie: tie100, villain: 100 - hero100 - tie100 }
}

export function equity(hero: CardT[], villain: CardT[], board: CardT[]): Equity {
  const used = new Set([...hero, ...villain, ...board].map(key))
  if (used.size !== hero.length + villain.length + board.length) throw new Error('duplicate card')
  const rest = newDeck().filter(c => !used.has(key(c)))
  const need = 5 - board.length
  if (need === 0) return tally(hero, villain, [board])
  if (need <= 2) {
    const boards: CardT[][] = []
    if (need === 1) for (const a of rest) boards.push([...board, a])
    else for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) boards.push([...board, rest[i], rest[j]])
    return tally(hero, villain, boards)
  }
  // preflop (or a 1–2 card board, never used): a fixed sample
  const rng = seeded(hero.concat(villain, board).reduce((s, c) => s * 31 + c.r * 4 + 'shdc'.indexOf(c.s), 7))
  function* sample() {
    for (let k = 0; k < PREFLOP_SAMPLES; k++) {
      const d = [...rest]
      for (let i = 0; i < need; i++) { const j = i + Math.floor(rng() * (d.length - i)); [d[i], d[j]] = [d[j], d[i]] }
      yield [...board, ...d.slice(0, need)]
    }
  }
  return tally(hero, villain, sample())
}

// The two numbers a player uses at the table, before knowing anything
// about the opponent's cards:
// - price: the share of the final pot you put in = how often you must win
// - improve: the chance the next card(s) make your straight or flush,
//   counted exactly from the cards still unseen (null when not drawing)
export interface TableOdds { price: number | null; improveNext: number | null; improveRiver: number | null; outs: number }

export function tableOdds(hero: CardT[], board: CardT[], cost: number | undefined, potBefore: number): TableOdds {
  const price = cost ? Math.round((cost / (potBefore + cost)) * 100) : null
  const o = estimateOuts([hero[0], hero[1]], board)
  if (!o.outs || board.length < 3 || board.length >= 5) return { price, improveNext: null, improveRiver: null, outs: o.outs || 0 }
  // The standard odds-chart numbers the lessons quote ("9 cards: 19% on
  // the next card, 35% by the end"): counted from the cards still unseen —
  // 47 on the flop, 46 on the turn (round 5: the turn kept the flop's 47) —
  // rounded the way the chart prints them (31.5% -> 32%).
  const chart = (x: number) => Math.round(Math.round(x * 1000) / 10)
  const unseen = 52 - 2 - board.length
  const next = chart(o.outs / unseen)
  const river = board.length === 3 ? chart(1 - ((unseen - o.outs) / unseen) * ((unseen - 1 - o.outs) / (unseen - 1))) : null
  return { price, improveNext: next, improveRiver: river, outs: o.outs }
}

// Round 13 (item 5): one pair of your own — the chance it gets better by the end (the odds chart, as
// in tableOdds). Outs: a card of one of your ranks (trips / two pair of yours), or one that makes a
// straight or better. A board card that only pairs the board is not counted.
export function pairOuts(hole: CardT[], board: CardT[]): number {
  const known = [...hole, ...board]
  const used = new Set(known.map(c => `${c.r}${c.s}`))
  let outs = 0
  for (const s of ['s', 'h', 'd', 'c'] as CardT['s'][]) for (let r = 2; r <= 14; r++) {
    if (used.has(`${r}${s}`)) continue
    const cat = evaluate7([...known, { r, s }])[0]
    if ((hole.some(c => c.r === r) && cat >= 2) || cat >= 4) outs++
  }
  return outs
}
export function pairToEnd(hole: CardT[], board: CardT[]): number | null {
  if (board.length < 3 || board.length >= 5) return null
  const outs = pairOuts(hole, board)
  if (!outs) return null
  const chart = (x: number) => Math.round(Math.round(x * 1000) / 10)
  const unseen = 52 - 2 - board.length
  return board.length === 3 ? chart(1 - ((unseen - outs) / unseen) * ((unseen - 1 - outs) / (unseen - 1))) : chart(outs / unseen)
}

// Display only: how often your hand wins against RANDOM hands of everyone
// still in (ties count half, like the lessons' win bars). Never looks at the
// bots' real cards. A seeded sampler keeps the number steady between renders.
// Round 4: 2,000 deals (±1–2 points); the label says it is against random hands, and how many.
export function winVsRandom(hole: CardT[], board: CardT[], opponents: number, iters = 2000): number {
  if (opponents < 1) return 100
  const key = (c: CardT) => c.r * 4 + 'shdc'.indexOf(c.s)
  const used = new Set([...hole, ...board].map(key))
  const rest = newDeck().filter(c => !used.has(key(c)))
  let seed = [...hole, ...board].reduce((a, c) => (a * 31 + key(c) + 7) >>> 0, 2166136261)
  const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917) >>> 0; return seed / 4294967296 }
  let score = 0
  const need = 5 - board.length
  for (let it = 0; it < iters; it++) {
    const d = rest.slice()
    const take = () => d.splice(Math.floor(rnd() * d.length), 1)[0]
    const full = [...board]
    for (let k = 0; k < need; k++) full.push(take())
    const mine = evaluate7([...hole, ...full])
    let lose = false, ties = 0
    for (let o = 0; o < opponents && !lose; o++) {
      const c = compareScores(mine, evaluate7([take(), take(), ...full]))
      if (c < 0) lose = true; else if (c === 0) ties++
    }
    if (!lose) score += ties > 0 ? 1 / (ties + 1) : 1
  }
  return Math.round((score / iters) * 100)
}


// Round 7/8: equity against the OPENER'S RANGE (not random hands). Every two-card combo outside
// the hero's cards that the raiser would open from his seat is equally likely; a seeded sampler
// keeps the number steady. Used to judge a big-blind defence: the call is fine when the hand wins
// more often against that range than the price asks, with a 5-point margin.
export function equityVsRange(hole: CardT[], inRange: (cls: string) => boolean, iters = 1500): number {
  const key = (c: CardT) => c.r * 4 + 'shdc'.indexOf(c.s)
  const used = new Set(hole.map(key))
  const rest = newDeck().filter(c => !used.has(key(c)))
  const combos: [CardT, CardT][] = []
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) if (inRange(handClass(rest[i], rest[j]))) combos.push([rest[i], rest[j]])
  if (!combos.length) return 100
  let seed = hole.reduce((a, c) => (a * 31 + key(c) + 7) >>> 0, 2166136261)
  const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917) >>> 0; return seed / 4294967296 }
  let score = 0
  for (let it = 0; it < iters; it++) {
    const v = combos[Math.floor(rnd() * combos.length)]
    const vk = new Set(v.map(key))
    const d = rest.filter(c => !vk.has(key(c)))
    const board: CardT[] = []
    for (let k = 0; k < 5; k++) board.push(d.splice(Math.floor(rnd() * d.length), 1)[0])
    const c = compareScores(evaluate7([...hole, ...board]), evaluate7([...v, ...board]))
    score += c > 0 ? 1 : c === 0 ? 0.5 : 0
  }
  return Math.round((score / iters) * 100)
}
// the big blind facing one raise: { need, eq, ok } — need = the share of the final pot the call is
export function bbDefence(hole: CardT[], toCall: number, potBefore: number, raiserPos: Position): { need: number; eq: number; ok: boolean } {
  const need = Math.round((100 * toCall) / (potBefore + toCall))
  const eq = equityVsRange(hole, cls => inOpenRange(cls, raiserPos))
  return { need, eq, ok: eq >= need + 5 }
}
