// The hand analysis (2026-12-22). What it is, in plain words, because the screen says the same:
//  - the players of the practice table have FIXED styles (bots.ts), so what a player can hold is not a guess:
//    every two cards are asked "would he have made exactly these moves with them?" and the ones that say
//    no are dropped. That is his range in this hand.
//  - each option of the player is then played to the end many times in the REAL table engine, against cards
//    drawn from those ranges and a fair deck. The average result is what the option brings in the long run.
//  - it is an estimate against THESE players, with a sampling error that is reported and respected. It is
//    not a "solver" and says nothing about perfect play.
// Pure and seeded: the same hand always gets the same analysis.
import type { CardT } from '../poker'
import { compareScores, evaluate7, facingRaiseAction, handClass, inOpenRange, newDeck } from '../poker'
import { estimateOuts, madeHandInfo } from '../coach'
import type { BotAction } from '../bots'
import { botDecide } from '../bots'
import type { HSB, HandAct } from '../tableEngine'
import { BOT_NAMES, applyAction, minRaiseTo, roundChips, seatPos, totalPot } from '../tableEngine'
import type { HandRec } from './record'
import { replay } from './record'

type Hole = [CardT, CardT]
export interface Combo { hole: Hole; w: number }
const id = (c: CardT) => c.r * 4 + 'shdc'.indexOf(c.s)
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ---------- what a player can hold ----------
const JITTER = [0.1, 0.5, 0.9] // the styles have a small random edge before the flop: asked at three points of it
function botMove(h: HSB, i: number, hole: Hole, rnd: () => number): BotAction {
  const s = h.seats[i]
  return botDecide({
    name: BOT_NAMES[i - 1], hole, stack: s.stack, toCall: h.currentBet - s.cRound, currentBet: h.currentBet,
    street: h.street as 'preflop', board: h.board, pot: totalPot(h), isBigBlind: (h.button + 2) % 5 === i,
  }, rnd)
}
const aggressive = (k: string) => k === 'raise' || k === 'bet' || k === 'shove'
function sameMove(h: HSB, i: number, move: BotAction, act: HandAct): boolean {
  const to = act[2] > h.currentBet && aggressive(act[1]) // what he did: he put the bet up
  if (aggressive(move)) {
    // the engine turns a raise that does not pass the bet into a call
    const target = move === 'shove' ? h.seats[i].cRound + h.seats[i].stack : h.street === 'preflop' ? (h.currentBet <= 10 ? 30 : 90) : h.currentBet + 1
    return target > h.currentBet ? to : !to && act[1] !== 'fold' && act[1] !== 'check'
  }
  if (move === 'call') return !to && (act[1] === 'call' || act[1] === 'shove')
  return move === act[1]
}
// states[k] is the hand before move k; `upto` = the moves already made. `dead` = cards the player sees.
export function rangeOf(states: HSB[], acts: HandAct[], upto: number, seat: number, dead: CardT[]): Combo[] {
  const gone = new Set(dead.map(id)), rest = newDeck().filter(c => !gone.has(id(c)))
  let out: Combo[] = []
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) out.push({ hole: [rest[i], rest[j]], w: 1 })
  const all = out
  for (let k = 0; k < upto; k++) {
    if (acts[k][0] !== seat) continue
    const h = states[k], points = h.street === 'preflop' ? JITTER : [0.5]
    const next: Combo[] = []
    for (const c of out) {
      const hit = points.filter(x => sameMove(h, seat, botMove(h, seat, c.hole, () => x), acts[k])).length / points.length
      if (hit) next.push({ hole: c.hole, w: c.w * hit })
    }
    if (next.length) out = next // a move no hand explains (it cannot happen with the fixed styles) teaches nothing
  }
  return out.length ? out : all
}

// ---------- how the player goes on after the decision: the coach's own rules, nothing clever ----------
const outsMemo = new Map<string, number>()
function outsOf(hole: Hole, board: CardT[]): number {
  const k = [...hole, ...board].map(id).join()
  let v = outsMemo.get(k)
  if (v === undefined) { if (outsMemo.size > 4000) outsMemo.clear(); v = estimateOuts(hole, board).outs; outsMemo.set(k, v) }
  return v
}
// what the board alone gives everybody: 0 nothing, 1 a pair, 2 two pairs, 3 three of a kind
function boardCat(board: CardT[]): number {
  const n = new Map<number, number>()
  for (const c of board) n.set(c.r, (n.get(c.r) ?? 0) + 1)
  const v = [...n.values()]
  return board.length === 5 ? evaluate7(board)[0] : v.includes(3) ? 3 : v.filter(x => x === 2).length
}
function goOn(h: HSB): { kind: 'fold' | 'check' | 'call' | 'bet' | 'raise'; to?: number } {
  const s = h.seats[0], hole = s.hole!, toCall = Math.min(h.currentBet - s.cRound, s.stack), pot = totalPot(h), free = toCall <= 0
  if (h.street === 'preflop') {
    if (free) return { kind: 'check' }
    const cls = handClass(hole[0], hole[1])
    if (h.currentBet <= 10) return inOpenRange(cls, seatPos(h, 0)) ? { kind: 'raise', to: 30 } : { kind: 'fold' }
    if (toCall <= pot / 4) return { kind: 'call' }
    return facingRaiseAction(cls, 'early') === 'fold' ? { kind: 'fold' } : { kind: 'call' }
  }
  const m = madeHandInfo(hole, h.board), need = free ? 0 : toCall / (pot + toCall)
  const own = m.cat > boardCat(h.board) // the hand is the player's, not the board's
  if (m.cat >= 2 && own) return free ? { kind: 'bet', to: roundChips(pot / 2) } : { kind: 'call' }
  if (m.cat >= 1) {
    const kick = m.pocketPair ? m.pairRank ?? 0 : m.kicker ?? 0
    const good = m.topPair && kick >= 11
    if (free) return good ? { kind: 'bet', to: roundChips(pot / 3) } : { kind: 'check' }
    return need <= (good ? 0.4 : m.topPair ? (kick === 10 ? 0.3 : 0.2) : 0.15) ? { kind: 'call' } : { kind: 'fold' }
  }
  if (free) return { kind: 'check' }
  const outs = h.board.length < 5 ? outsOf(hole, h.board) : 0
  return outs >= 4 && need * 100 <= outs * (h.street === 'flop' ? 4 : 2) ? { kind: 'call' } : { kind: 'fold' }
}

// ---------- the options and what each one brings ----------
export interface Option { kind: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'shove'; to: number }
export interface Valued extends Option { ev: number; se: number } // chips against folding now; se = sampling error of the gap to the best
export const optKey = (o: Option) => `${o.kind}${o.kind === 'bet' || o.kind === 'raise' ? o.to : ''}`
export function optionsFor(h: HSB, chosen: HandAct): Option[] {
  const s = h.seats[0], toCall = h.currentBet - s.cRound, pot = totalPot(h), all = s.cRound + s.stack, out: Option[] = []
  const put = (o: Option) => { if (!out.some(x => optKey(x) === optKey(o))) out.push(o) }
  if (toCall > 0) put({ kind: 'fold', to: s.cRound })
  else put({ kind: 'check', to: s.cRound })
  if (toCall > 0) put({ kind: 'call', to: Math.min(all, h.currentBet) })
  const others = h.seats.some((x, i) => i > 0 && !x.folded && !x.allin && x.stack > 0)
  if (others && s.stack > toCall) {
    const limpers = h.seats.filter((x, i) => i > 0 && !x.folded && x.acted && x.cRound === 10).length
    const to = h.street === 'preflop' ? (h.currentBet <= 10 ? 30 + 10 * limpers : h.currentBet * 3) : toCall > 0 ? h.currentBet * 3 : roundChips((pot * 2) / 3)
    const t = Math.max(minRaiseTo(h), to)
    put(t >= all ? { kind: 'shove', to: all } : { kind: h.currentBet > 0 ? 'raise' : 'bet', to: t })
  }
  const mine: Option = { kind: chosen[1], to: chosen[2] }
  // a chosen size close to the standard one replaces it: two lines that say the same teach nothing
  if (mine.kind === 'bet' || mine.kind === 'raise') { const i = out.findIndex(o => o.kind === mine.kind); if (i >= 0 && Math.abs(out[i].to - mine.to) <= 0.25 * out[i].to) out.splice(i, 1) }
  put(mine)
  return out
}
// a light copy of the hand: the deal is replaced, the log is not needed
function deal(h: HSB, ranges: (Combo[] | null)[], rnd: () => number): HSB | null {
  const used = new Set([...h.seats[0].hole!, ...h.board].map(id)), holes: (Hole | null)[] = [h.seats[0].hole]
  for (let i = 1; i < 5; i++) {
    const r = ranges[i]
    if (!r) { holes.push(null); continue }
    let got: Hole | null = null
    for (let k = 0; k < 40 && !got; k++) {
      const c = r[Math.floor(rnd() * r.length)]
      if (rnd() <= c.w && !used.has(id(c.hole[0])) && !used.has(id(c.hole[1]))) got = c.hole
    }
    if (!got) return null
    used.add(id(got[0])); used.add(id(got[1])); holes.push(got)
  }
  const deck = newDeck().filter(c => !used.has(id(c)))
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  return { ...h, log: [], coach: '', acts: [], deck: deck.slice(0, 5 - h.board.length + 1), seats: h.seats.map((s, i) => ({ ...s, hole: i === 0 ? s.hole : holes[i] })) }
}
function playOut(h0: HSB, o: Option, rnd: () => number): number {
  const before = h0.seats[0].stack
  let h = applyAction(h0, 0, o.kind, undefined, undefined, o.kind === 'bet' || o.kind === 'raise' ? o.to : undefined)
  for (let k = 0; k < 80 && h.toAct !== null; k++) {
    if (h.seats[0].folded) break
    if (h.toAct === 0) { const g = goOn(h); h = applyAction(h, 0, g.kind, undefined, undefined, g.to) }
    else h = applyAction(h, h.toAct, botMove(h, h.toAct, h.seats[h.toAct].hole!, rnd))
  }
  return h.seats[0].stack - before
}

// eq: how often the player's hand is best if everybody still in just sees all five cards (a split counts by share)
export interface SpotStudy { options: Valued[]; best: Valued; chosen: Valued; loss: number; se: number; eq: number; n: number }
function showdownShare(d: HSB): number {
  const board = [...d.board, ...d.deck.slice(-(5 - d.board.length) || d.deck.length)].slice(0, 5)
  const mine = evaluate7([...d.seats[0].hole!, ...board])
  let ties = 1
  for (let i = 1; i < 5; i++) {
    const s = d.seats[i]
    if (s.folded || !s.hole) continue
    const c = compareScores(mine, evaluate7([...s.hole, ...board]))
    if (c < 0) return 0
    if (c === 0) ties++
  }
  return 1 / ties
}
// In steps, so the screen can keep moving while it runs: run(20) deals 20 more hands; result() is ready any time.
export function startStudy(h: HSB, ranges: (Combo[] | null)[], chosen: HandAct, seed: number): { run: (n: number) => void; result: () => SpotStudy } {
  const opts = optionsFor(h, chosen), rnd = seeded(seed), rows: number[][] = opts.map(() => [])
  let share = 0
  const run = (n: number) => {
    for (let it = 0; it < n; it++) {
      const d = deal(h, ranges, rnd)
      if (!d) continue
      share += showdownShare(d)
      const s2 = Math.floor(rnd() * 4294967296)
      opts.forEach((o, k) => rows[k].push(o.kind === 'fold' ? 0 : playOut(d, o, seeded(s2)))) // the same cards for every option: the gap is what counts
    }
  }
  const result = (): SpotStudy => {
    const m = Math.max(1, rows[0].length), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / m
    const ev = rows.map(mean), top = ev.indexOf(Math.max(...ev))
    const seGap = (k: number) => { const g = rows[k].map((x, i) => rows[top][i] - x), mu = mean(g); return Math.sqrt(g.reduce((a, x) => a + (x - mu) ** 2, 0) / Math.max(1, m - 1) / m) }
    const options = opts.map((o, k) => ({ ...o, ev: ev[k], se: seGap(k) }))
    const c = Math.max(0, opts.findIndex(o => optKey(o) === optKey({ kind: chosen[1], to: chosen[2] })))
    return { options, best: options[top], chosen: options[c], loss: ev[top] - ev[c], se: options[c].se, eq: share / m, n: m }
  }
  return { run, result }
}
export function study(h: HSB, ranges: (Combo[] | null)[], chosen: HandAct, n: number, seed: number): SpotStudy {
  const s = startStudy(h, ranges, chosen, seed); s.run(n); return s.result()
}

// the player's decisions of a hand: the state each one was made in, and what the others could hold
export interface Spot { at: number; h: HSB; act: HandAct; ranges: (Combo[] | null)[] }
export const rangesAt = (r: HandRec, st: HSB[], k: number): (Combo[] | null)[] =>
  st[k].seats.map((s, i) => (i === 0 || s.folded ? null : rangeOf(st, r.a, k, i, [...st[k].seats[0].hole!, ...st[k].board])))
export function spots(r: HandRec): Spot[] {
  const st = replay(r)
  return r.a.flatMap((a, k) => (a[0] !== 0 ? [] : [{ at: k, h: st[k], act: a, ranges: rangesAt(r, st, k) }]))
}

// What a range looks like next to the player's hand, right now, in plain groups (shares add up to 1).
export interface RangeView { ahead: number; tie: number; behind: number; strong: number; pair: number; none: number; combos: number }
export function viewRange(range: Combo[], hole: CardT[], board: CardT[]): RangeView | null {
  if (board.length < 3) return null
  const mine = evaluate7([...hole, ...board]), base = boardCat(board)
  const v = { ahead: 0, tie: 0, behind: 0, strong: 0, pair: 0, none: 0, combos: range.length }
  let all = 0
  for (const c of range) {
    const sc = evaluate7([...c.hole, ...board]), d = compareScores(sc, mine)
    all += c.w
    if (d > 0) v.ahead += c.w; else if (d === 0) v.tie += c.w; else v.behind += c.w
    if (sc[0] >= 2 && sc[0] > base) v.strong += c.w; else if (sc[0] >= 1 && sc[0] > base) v.pair += c.w; else v.none += c.w
  }
  if (!all) return null
  for (const k of ['ahead', 'tie', 'behind', 'strong', 'pair', 'none'] as const) v[k] /= all
  return v
}
