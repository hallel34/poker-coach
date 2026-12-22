// Training questions made from real hands (2026-12-22): a hand is played in the table engine until a spot
// worth asking about comes up, and the answer is CALCULATED (analyse.ts), never written by hand.
//  price: pay or fold? · read: what does he hold? · mine: the player's own mistakes, asked again.
// A spot whose answer is not clear is thrown away: nobody is marked wrong on a coin flip.
import type { HSB, HandAct } from '../tableEngine'
import { BOT_NAMES, applyAction, botDecide, newHand } from '../tableEngine'
import { preflopStrength } from '../poker'
import { coachAdvice } from '../coach'
import type { HandRec } from './record'
import { recordHand, replay } from './record'
import type { Option, RangeView } from './analyse'
import { rangeOf, rangesAt, seeded, startStudy, viewRange } from './analyse'
import { adviceFamily, familyOf, inputOf } from './grade'

export type DrillKind = 'price' | 'read' | 'mine'
export type ReadKey = 'strong' | 'pair' | 'none'
export interface Answer { key: string; opt?: Option; ev?: number }
export interface Question {
  kind: DrillKind; h: HSB; rec: HandRec; at: number // the hand and the move it stops before
  who: number // the seat the question is about (0: nobody)
  answers: Answer[]; right: number
  eq: number; need: number // price: chance to win and the price, in %
  view: RangeView | null
  preflop: boolean // judged by the hand tables
}

// a hand played by somebody who sees flops, so there is something to ask about
export function sampleHand(seed: number): HandRec | null {
  const rnd = seeded(seed), real = Math.random
  try {
    Math.random = rnd // the deal and the styles take their randomness from here: the same seed, the same hand
    let h = newHand(null, [500, 500, 500, 500, 500], seed % 5, 1 + (seed % 40)) as HSB
    h.banked = 0
    h.seats.forEach((s, i) => { if (i) s.name = BOT_NAMES[i - 1] })
    const start = h.seats.map(s => s.stack + s.cRound)
    for (let k = 0; k < 120 && h.toAct !== null; k++) {
      if (h.toAct !== 0) { h = applyAction(h, h.toAct, botDecide(h, h.toAct, rnd)); continue }
      const inp = inputOf(h), free = inp.toCall <= 0
      if (h.street === 'preflop') {
        const str = preflopStrength(inp.hole[0], inp.hole[1])
        h = applyAction(h, 0, free ? 'check' : str > 0.3 && inp.toCall <= 30 ? 'call' : 'fold')
      } else h = applyAction(h, 0, free ? 'check' : rnd() < 0.65 ? 'call' : 'fold')
    }
    return recordHand(h, start, [], seed)
  } finally { Math.random = real }
}

const pause = () => new Promise<void>(r => setTimeout(r, 0))
async function priceAt(rec: HandRec, st: HSB[], k: number, want: 'call' | 'fold'): Promise<Question | null> {
  const h = st[k], inp = inputOf(h)
  if (inp.toCall <= 0 || inp.toCall < 0.15 * inp.potBefore) return null
  const act: HandAct = [0, 'call', h.seats[0].cRound + inp.toCall]
  const s = startStudy({ ...h }, rangesAt(rec, st, k), act, rec.id + k)
  s.run(60)
  const early = s.result().options.find(o => o.kind === 'call')!
  if ((early.ev > 0) !== (want === 'call')) return null // not the answer this round needs: no point in counting on
  for (let i = 0; i < 12; i++) { s.run(20); await pause() }
  const r = s.result(), call = r.options.find(o => o.kind === 'call')!, fold = r.options.find(o => o.kind === 'fold')!
  const gap = Math.abs(call.ev), se = Math.max(call.se, fold.se)
  if ((call.ev > 0) !== (want === 'call') || gap < 3 * se || gap < 0.12 * inp.potBefore) return null
  const need = Math.round((100 * inp.toCall) / (inp.potBefore + inp.toCall)), eq = Math.round(r.eq * 100)
  if ((eq > need) !== (want === 'call')) return null // the rule taught here (chance against price) has to give the same answer
  if (adviceFamily(coachAdvice(inp))[0] !== want) return null // and so does the coach
  const bettor = h.seats.findIndex((x, i) => i > 0 && !x.folded && x.cRound === h.currentBet)
  return { kind: 'price', h, rec, at: k, who: Math.max(0, bettor), answers: [{ key: 'fold', ev: 0 }, { key: 'call', ev: Math.round(call.ev) }], right: want === 'call' ? 1 : 0, eq, need, view: null, preflop: false }
}
const READS: ReadKey[] = ['strong', 'pair', 'none']
function readAt(rec: HandRec, st: HSB[], k: number, want: ReadKey): Question | null {
  const h = st[k], who = h.seats.findIndex((x, i) => i > 0 && !x.folded && h.currentBet > 0 && x.cRound === h.currentBet)
  if (who < 1) return null
  const view = viewRange(rangeOf(st, rec.a, k, who, [...h.seats[0].hole!, ...h.board]), h.seats[0].hole!, h.board)
  if (!view) return null
  const shares = READS.map(x => view[x]), top = shares.indexOf(Math.max(...shares)), second = [...shares].sort((a, b) => b - a)[1]
  if (READS[top] !== want || shares[top] < 0.55 || shares[top] - second < 0.2) return null
  return { kind: 'read', h, rec, at: k, who, answers: READS.map(key => ({ key })), right: top, eq: 0, need: 0, view, preflop: false }
}
export async function makeQuestion(kind: 'price' | 'read', seed: number): Promise<Question | null> {
  const pick = seeded(seed)
  const want = kind === 'price' ? (pick() < 0.5 ? 'call' : 'fold') : pick() < 0.5 ? 'strong' : 'pair'
  for (let n = 0; n < 400; n++) {
    if (n % 4 === 3) await pause()
    const rec = sampleHand((seed * 1009 + n * 7919) % 2147483647)
    if (!rec || rec.bd === '') continue
    const st = replay(rec)
    const at = rec.a.flatMap((a, k) => (a[0] === 0 && st[k].street !== 'preflop' && st[k].currentBet > 0 ? [k] : []))
    for (const k of at) {
      const q = kind === 'price' ? await priceAt(rec, st, k, want as 'call' | 'fold') : readAt(rec, st, k, want as ReadKey)
      if (q) return q
    }
  }
  return null
}

// ---------- the player's own mistakes ----------
export interface OwnSpot { rec: HandRec; n: number; at: number } // the n-th decision of the hand
export function ownMistakes(hands: HandRec[]): OwnSpot[] {
  return hands.flatMap(rec => {
    const mine = rec.a.flatMap((a, k) => (a[0] === 0 ? [k] : []))
    return (rec.j ?? []).flatMap((j, n) => (j.g <= 1 && mine[n] !== undefined ? [{ rec, n, at: mine[n] }] : []))
  })
}
export function ownQuestion(o: OwnSpot): Question | null {
  const st = replay(o.rec), h = st[o.at], j = o.rec.j?.[o.n]
  if (!j || !h) return null
  const inp = inputOf(h), base = { kind: 'mine' as const, h, rec: o.rec, at: o.at, who: 0, view: null, eq: j.eq, need: inp.toCall > 0 ? Math.round((100 * inp.toCall) / (inp.potBefore + inp.toCall)) : 0 }
  if (j.pre) {
    const right = adviceFamily(coachAdvice(inp))
    const keys = inp.toCall > 0 ? ['fold', 'call', 'up'] : ['check', 'up']
    const at = keys.indexOf(right[0])
    return at < 0 ? null : { ...base, answers: keys.map(key => ({ key })), right: at, preflop: true }
  }
  // one line per family: the best size speaks for it
  const by = new Map<string, Answer>()
  j.o.forEach(([kind, to, ev]) => { const key = familyOf(kind), had = by.get(key); if (!had || (had.ev ?? 0) < ev) by.set(key, { key, opt: { kind, to }, ev }) })
  const answers = [...by.values()].sort((a, b) => ['fold', 'check', 'call', 'up'].indexOf(a.key) - ['fold', 'check', 'call', 'up'].indexOf(b.key))
  const best = familyOf(j.o[j.best][0])
  return answers.length < 2 || !answers.some(a => a.key === best) ? null : { ...base, answers, right: answers.findIndex(a => a.key === best), preflop: false }
}
