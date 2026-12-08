// Invariants (unit, no browser): 20,000 simulated hands with 2–6 players — no card twice, chips conserved
// (stacks + pot constant at every step), side pots in call-for-less checked against an independent sum,
// hand names in the log come from the engine ("זוג X על הלוח, קיקר Y", never "עם זוג X" for a board pair),
// and the order-hands / who-wins answers recomputed from the dealt cards (1,000 runs each).
import assert from 'node:assert/strict'
import { suite } from './lib.mjs'
const T = await import('/tmp/pokertest/tableEngine.js')
const P = await import('/tmp/pokertest/poker.mjs')
const G = await import('/tmp/pokertest/exercises/gen.js')

const S = suite('invariants')
const key = c => `${c.r}${c.s}`
const seeded = s => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }

await S.step('20,000 hands, 2–6 players: no card twice (each deal: the cards out + the deck = 52 different cards)', () => {
  const rng = seeded(20000)
  for (let k = 0; k < 20000; k++) {
    const players = 2 + (k % 5)
    const { holes, deck } = T.dealHand(players, rng)
    const board = [...T.drawCards(deck, 3), ...T.drawCards(deck, 1), ...T.drawCards(deck, 1)]
    const all = [...holes.flat(), ...board]
    assert.equal(new Set(all.map(key)).size, players * 2 + 5, `deal ${k}: ${all.map(key).join(' ')}`)
    assert.equal(new Set([...all, ...deck].map(key)).size, 52)
  }
})

await S.step('20,000 table hands (2–5 seats in): no card twice and chips conserved at every step', () => {
  const real = Math.random; Math.random = seeded(777)
  try {
    let h = null, stacks = [500, 500, 500, 500, 500], button = 0, sidePots = 0
    const names = T.currentBotNames()
    for (let hand = 1; hand <= 20000; hand++) {
      T.setSittingOut(names.slice(0, hand % 4))
      stacks = stacks.map(s => (s < 10 ? 500 : s))
      h = T.newHand(h, stacks, button, hand); h.banked = 0
      const total = stacks.reduce((a, b) => a + b, 0)
      const check = () => {
        const cards = T.handCards(h).map(key)
        assert.equal(new Set(cards).size, 52, `hand ${hand}: a card twice`)
        const now = h.seats.reduce((a, s) => a + s.stack, 0) + (h.street === 'showdown' || h.street === 'done' ? 0 : T.totalPot(h))
        assert.equal(now, total, `hand ${hand} ${h.street}: stacks + pot = ${now}, not ${total}`)
      }
      check()
      for (let g = 0; g < 200 && h.toAct !== null && h.street !== 'done' && h.street !== 'showdown'; g++) {
        const i = h.toAct, me = h.seats[i]
        let kind
        if (me.isHero) { const toCall = h.currentBet - me.cRound; const legal = toCall > 0 ? ['fold', 'call', 'call', 'raise', 'shove'] : ['check', h.street === 'preflop' ? 'raise' : 'bet', 'shove']; kind = legal[Math.floor(Math.random() * legal.length)] } else kind = T.botDecide(h, i)
        h = T.applyAction(h, i, kind)
        check()
      }
      if ((h.potsWon?.length ?? 0) > 1) sidePots++
      stacks = h.seats.map(x => x.stack); button = (button + 1) % 5
    }
    assert.equal(T.cardErrors, 0)
    assert.ok(sidePots > 20, `side pots seen: ${sidePots}`)
  } finally { Math.random = real; T.setSittingOut([]) }
})

await S.step('side pots in call-for-less: each layer = Σ min(put in, level) − previous, only the players who reached it can win it', () => {
  const rng = seeded(4242)
  const deck = () => { const d = P.newDeck(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]] } return d }
  for (let k = 0; k < 2000; k++) {
    const d = deck(), n = 2 + (k % 4)
    const seats = Array.from({ length: n }, (_, i) => ({ name: `p${i}`, isHero: i === 0, stack: 0, hole: [d.pop(), d.pop()], folded: rng() < 0.15, allin: true, cRound: 0, acted: true, last: '', inv: 5 * (1 + Math.floor(rng() * 60)) }))
    if (seats.every(s => s.folded)) seats[0].folded = false
    const board = d.splice(0, 5)
    const pots = T.splitPots(seats, board)
    const putIn = seats.reduce((a, s) => a + s.inv, 0)
    assert.equal(pots.reduce((a, p) => a + p.amount, 0), putIn, `deal ${k}: the pots add up to what was put in`)
    // independent: for each layer the best live hand among those who reached it
    const levels = [...new Set(seats.map(s => s.inv))].sort((a, b) => a - b)
    let prev = 0; const want = new Map()
    for (const L of levels) {
      const amount = seats.reduce((a, s) => a + Math.max(0, Math.min(s.inv, L) - prev), 0)
      const live = seats.map((s, i) => ({ s, i })).filter(x => !x.s.folded && x.s.inv >= L)
      const ws = live.length ? (() => { const sc = live.map(x => P.evaluate7([...x.s.hole, ...board])); const best = sc.reduce((a, b) => (P.compareScores(a, b) >= 0 ? a : b)); return live.filter((_, j) => P.compareScores(sc[j], best) === 0).map(x => x.i) })() : seats.map((s, i) => ({ s, i })).filter(x => x.s.inv >= L).map(x => x.i)
      for (const w of ws) want.set(w, (want.get(w) ?? 0) + amount / ws.length)
      prev = L
    }
    const got = new Map()
    for (const p of pots) for (const w of p.winners) got.set(w, (got.get(w) ?? 0) + p.amount / p.winners.length)
    for (const [i, v] of want) assert.ok(Math.abs((got.get(i) ?? 0) - v) < 1e-6, `deal ${k}: seat ${i} should get ${v}, got ${got.get(i)}`)
  }
})

await S.step('log hand names come from the engine: a board pair is "זוג X על הלוח, קיקר Y", never "עם זוג X"', () => {
  const c = (r, s) => ({ r, s })
  // the reported hand: board K♠ K♦ 7♣ 4♥ 2♠, the loser holds Q♣ 9♦ — the kings are everyone's
  const board = [c(13, 's'), c(13, 'd'), c(7, 'c'), c(4, 'h'), c(2, 's')]
  const seats = [
    { name: 'אתה', hole: [c(14, 'h'), c(7, 'h')], allin: true, folded: false },
    { name: 'רון', hole: [c(12, 'c'), c(9, 'd')], allin: true, folded: false },
  ]
  const line = T.winLine(seats, [{ amount: 200, winners: [0] }], board)
  assert.match(line, /זוג מלכים על הלוח, קיקר מלכה/, line)
  assert.doesNotMatch(line, /עם זוג מלכים[.,]/, line)
  assert.equal(P.playedHand(seats[1].hole, board), 'זוג מלכים על הלוח, קיקר מלכה')
  assert.equal(P.playedHand([c(13, 'h'), c(3, 'c')], board), P.describeScore(P.evaluate7([c(13, 'h'), c(3, 'c'), ...board]), [], []), 'trips with your own king is your hand')
  // over 3,000 random showdowns: every hand named in the line is the engine's name for that seat's cards
  const rng = seeded(99)
  for (let k = 0; k < 3000; k++) {
    const d = P.newDeck(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]] }
    const bd = d.splice(0, 5), st = [0, 1, 2].map(i => ({ name: ['אתה', 'דני', 'רון'][i], hole: d.splice(0, 2), allin: true, folded: false }))
    const sc = st.map(s => P.evaluate7([...s.hole, ...bd])), best = sc.reduce((a, b) => (P.compareScores(a, b) >= 0 ? a : b))
    const winners = st.map((_, i) => i).filter(i => P.compareScores(sc[i], best) === 0)
    const ln = T.winLine(st, [{ amount: 300, winners }], bd)
    // table phone round (item 7): equal names with different hands carry the deciding kicker — the engine's showdown names
    const names = P.showdownLabels(st.map(s => s.hole), bd)
    for (let i = 0; i < 3; i++) assert.ok(ln.includes(names[i]), `deal ${k}: "${names[i]}" missing in ${ln}`)
    const boardPair = P.evaluate7(bd)[0] === 1 ? P.evaluate7(bd)[1] : null
    if (boardPair) for (let i = 0; i < 3; i++) if (sc[i][0] === 1 && sc[i][1] === boardPair) assert.ok(!ln.includes(`עם ${P.PAIR_HE[boardPair]}.`) && !ln.includes(`עם ${P.PAIR_HE[boardPair]} (`), `deal ${k}: board pair credited as own: ${ln}`)
  }
})

await S.step('order-hands: the answer is the dealt cards sorted by the engine — 1,000 runs', () => {
  const rng = seeded(31337)
  for (let k = 0; k < 1000; k++) {
    const ex = G.genOrderHands(rng)
    const want = [...ex.payload.hands].sort((a, b) => P.compareScores(P.evaluate7(b.cards), P.evaluate7(a.cards))).map(h => h.id)
    assert.deepEqual(ex.answer, want, `run ${k}`)
    assert.notDeepEqual(ex.payload.hands.map(h => h.id), ex.answer, `run ${k}: the start order is already the answer`)
    const cats = want.map(id => P.CATEGORY_HE[P.evaluate7(ex.payload.hands.find(h => h.id === id).cards)[0]])
    assert.equal(ex.explanation.point, `הסדר: ${cats.join(', ')}.`, `run ${k}`)
    assert.equal(new Set(ex.payload.hands.flatMap(h => h.cards).map(key)).size, ex.payload.hands.length * 5, `run ${k}: a card twice`)
    // a variant (retry / heart-back) brings new cards AND its own answer
    const v = G.variantOf(ex, k + 1)
    const vw = [...v.payload.hands].sort((a, b) => P.compareScores(P.evaluate7(b.cards), P.evaluate7(a.cards))).map(h => h.id)
    assert.deepEqual(v.answer, vw, `variant ${k}`)
  }
})

await S.step('who-wins: the answer is computed from the dealt cards — 1,000 runs; a pair tie-break names the kicker', () => {
  const rng = seeded(2718)
  let pairKick = 0
  for (let k = 0; k < 1000; k++) {
    const ex = G.genWhoWins(rng)
    const { board, a, b, names } = ex.payload
    const d = P.compareScores(P.evaluate7([...a, ...board]), P.evaluate7([...b, ...board]))
    assert.equal(ex.answer, d > 0 ? 'a' : d < 0 ? 'b' : 'tie', `run ${k}`)
    assert.equal(new Set([...board, ...a, ...b].map(key)).size, 9, `run ${k}: a card twice`)
    const sa = P.evaluate7([...a, ...board]), sb = P.evaluate7([...b, ...board])
    if (d !== 0 && sa[0] === 1 && sb[0] === 1 && sa[1] === sb[1]) {
      pairKick++
      assert.match(ex.explanation.point, /הקלף הבא|הקלף הגבוה|הקלף שאחריו/, `run ${k}: same pair, no kicker: ${ex.explanation.point}`)
      assert.ok(ex.explanation.point.includes(names[0]) && ex.explanation.point.includes(names[1]))
    }
  }
  assert.ok(pairKick > 5, `pair-vs-same-pair deals seen: ${pairKick}`)
})

process.exit(S.done())
