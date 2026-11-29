import { money, shekel } from './stakes'
import { Fragment, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CardT, Position } from './poker'
import {
  describeScore, evaluate7, compareScores, handClass, handPlain,
  inOpenRange, facingRaiseAction, newDeck, shuffle,
  POSITION_HE, RANK_HE, rankDisplay, cardDisplay, posOf,
} from './poker'
import type { DecisionInput, LeakType } from './coach'
import { coachAdvice, classifyLeak, LEAK_SUMMARY, LEAK_TAKEAWAY } from './coach'
import { tableOdds } from './equity'
import { play } from './sound'
import { S } from './strings'
import { track } from './analytics'
import type { BotAction, BotView } from './bots'
import { botDecide as decideBot } from './bots'
import { IconSpeaker, IconMute } from './Icons'

const BOT_NAMES = ['דני', 'אבי', 'יוסי', 'רון']
const OPEN_TO = 30
const THREEBET_TO = 90

interface Seat {
  name: string; isHero: boolean; stack: number; hole: [CardT, CardT] | null
  folded: boolean; allin: boolean; cRound: number; acted: boolean; last: string
}
type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'done'
interface HS {
  seats: Seat[]; button: number; board: CardT[]; deck: CardT[]
  currentBet: number; raises: number; toAct: number | null; street: Street
  log: string[]; coach: string; result: string; handNo: number
  mistake?: string // first coach-flagged mistake this hand, shown at the end as a lesson
  postMistake?: string // first clear POSTFLOP mistake this hand (leak takeaway), shown at the end
}

function CardView({ c, small }: { c: CardT; small?: boolean }) {
  const red = c.s === 'h' || c.s === 'd'
  const sym = { s: '♠', h: '♥', d: '♦', c: '♣' }[c.s]
  const rk = rankDisplay(c.r) // a ten shows as "10", never "T"
  return <span className={`pcard${small ? ' small' : ''}${red ? ' red' : ''}`} dir="ltr" role="img" aria-label={`${RANK_HE[c.r]} ${S.cards.suit[c.s]}`}><span aria-hidden="true">{rk}</span><span className="pc-suit" aria-hidden="true">{sym}</span><span aria-hidden="true">{sym}</span></span>
}

// A small pile of round poker chips (seen from above, slightly fanned):
// 1–3 chips, coloured by size — red / blue / green / gold.
function chipColor(amount: number): string {
  return amount <= 10 ? 'red' : amount <= 30 ? 'blue' : amount <= 100 ? 'green' : 'gold'
}
function ChipStack({ amount, color }: { amount: number; color?: string }) {
  const n = amount <= 0 ? 0 : amount <= 10 ? 1 : amount <= 60 ? 2 : 3
  if (n === 0) return null
  const c = color ?? chipColor(amount)
  return (
    <span className="chip-pile" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => <span key={k} className={`chip-token chip-${c}`} />)}
    </span>
  )
}

// Your chips in front of you, split by colour like a real rack:
// black 100, green 25, blue 10, red 5 (heights capped for the picture).
const DENOMS: { v: number; c: string }[] = [{ v: 100, c: 'gold' }, { v: 25, c: 'green' }, { v: 10, c: 'blue' }, { v: 5, c: 'red' }]
function HeroStacks({ chips }: { chips: number }) {
  let left = chips
  const stacks = DENOMS.map(d => { const k = Math.floor(left / d.v); left -= k * d.v; return { ...d, k } }).filter(d => d.k > 0)
  return (
    <span className="hero-stacks" aria-hidden="true">
      {stacks.map(d => (
        <span key={d.v} className="chip-pile">
          {Array.from({ length: Math.min(4, d.k) }, (_, k) => <span key={k} className={`chip-token chip-${d.c}`} />)}
        </span>
      ))}
    </span>
  )
}

// Display only: how often your hand wins against RANDOM hands of everyone
// still in (ties count half, like the lessons' win bars). Never looks at the
// bots' real cards. A seeded sampler keeps the number steady between renders.
function winVsRandom(hole: CardT[], board: CardT[], opponents: number, iters = 700): number {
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

const chipsILS = (c: number) => `${c} (${shekel(c / 10)})`
// "דני" / "דני ואבי" / "דני, אבי ויוסי"
const namesHe = (ns: string[]) => ns.length <= 1 ? (ns[0] ?? '') : `${ns.slice(0, -1).join(', ')} ו${ns[ns.length - 1]}`
// The result line: right person and number ("זכית" for you, "זכו" for two).
function resultLine(names: string[], pot: number, how: string): string {
  const amount = `${pot} צ׳יפים (${shekel(pot / 10)})`
  if (names.length === 1) return names[0] === 'אתה' ? `זכית בקופה: ${amount}${how}` : `${names[0]} זכה בקופה: ${amount}${how}`
  const you = names.includes('אתה')
  const others = names.filter(n => n !== 'אתה')
  return you ? `אתה ו${namesHe(others)} מתחלקים בקופה: ${amount}${how}` : `${namesHe(names)} מתחלקים בקופה: ${amount}${how}`
}

function newHand(prev: HS | null, stacks: number[], button: number, handNo: number): HS {
  const deck = shuffle(newDeck())
  const seats: Seat[] = stacks.map((st, i) => ({
    name: i === 0 ? 'אתה' : BOT_NAMES[i - 1],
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
type HSB = HS & { banked: number }
function totalPot(h: HSB): number {
  return h.banked + h.seats.reduce((sum, s) => sum + s.cRound, 0)
}

function settled(h: HSB): boolean {
  return h.seats.every(s => s.folded || s.allin || (s.acted && s.cRound === h.currentBet))
}
function nextToAct(h: HSB, from: number): number | null {
  for (let k = 1; k <= 5; k++) {
    const i = (from + k) % 5
    const s = h.seats[i]
    if (!s.folded && !s.allin && (!s.acted || s.cRound < h.currentBet)) return i
  }
  return null
}

function applyAction(h0: HSB, idx: number, kind: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove', coachLine?: string, postLine?: string): HSB {
  const h: HSB = JSON.parse(JSON.stringify(h0)) as HSB
  const s = h.seats[idx]
  const pot = totalPot(h)
  if (kind === 'fold') { s.folded = true; s.last = 'קיפל' }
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

function progress(h: HSB, lastIdx: number): HSB {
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

function showdown(h: HSB): HSB {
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
function botDecide(h: HSB, idx: number): BotAction {
  const s = h.seats[idx]
  return decideBot({
    name: s.name, hole: s.hole!, stack: s.stack,
    toCall: h.currentBet - s.cRound, currentBet: h.currentBet,
    street: h.street as BotView['street'], board: h.board, pot: totalPot(h),
    isBigBlind: idx === (h.button + 2) % 5,
  })
}

export default function Table({ onHandDone, sound, returning = false }: { onHandDone?: () => void; sound?: { on: boolean; toggle: () => void }; returning?: boolean } = {}) {
  const [h, setH] = useState<HSB | null>(null)
  const handDoneFired = useRef(0)
  const [rebuys, setRebuys] = useState(0)
  const [leaks, setLeaks] = useState<Partial<Record<LeakType, number>>>({})
  const [handsPlayed, setHandsPlayed] = useState(0)
  const [hint, setHint] = useState<{ sig: string; action: string; why: string } | null>(null)
  const [seated, setSeated] = useState(false)
  // display only: each seat's chips before this hand's blinds, to light up the winner(s)
  const handStart = useRef<{ hand: number; stacks: number[] }>({ hand: -1, stacks: [] })
  // display only: cached win-vs-random estimate for the current hand/street
  const winCache = useRef<{ key: string; pct: number | null }>({ key: '', pct: null })
  const [showLog, setShowLog] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [coachOpen, setCoachOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const start = () => {
    track('table_sit', { returning })
    setSeated(true)
    if (h) setHandsPlayed(n => n + 1) // the previous hand just ended
    setHint(null)
    const stacks = h ? h.seats.map(s => s.stack) : [500, 500, 500, 500, 500]
    const button = h ? (h.button + 1) % 5 : 0
    const handNo = h ? h.handNo + 1 : 1
    const base = newHand(h, stacks, button, handNo) as HSB
    base.banked = 0
    // if action settles immediately (rare), progress
    setH(base)
  }

  // the game screen covers the page: lock the page behind it
  useEffect(() => {
    if (!seated || !h) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [seated, h])

  // Sounds follow what changed on the table (presentation only).
  const sndRef = useRef<{ hand: number; board: number; pot: number; acts: string; over: boolean }>({ hand: -1, board: 0, pot: 0, acts: '', over: false })
  useEffect(() => {
    if (!h || !seated) return
    const r = sndRef.current
    const pot = totalPot(h)
    const acts = h.seats.map(x => x.last).join('|')
    const over = h.street === 'done' || h.street === 'showdown'
    if (r.hand !== h.handNo) play('deal')
    else if (h.board.length > r.board) play('deal')
    else if (over && !r.over) { if (h.seats[0].stack > (handStart.current.stacks[0] ?? Infinity)) play('win') }
    else if (acts !== r.acts) {
      const changed = h.seats.find((x, i) => x.last && x.last !== r.acts.split('|')[i])
      const t = changed?.last ?? ''
      play(t.includes('קיפל') ? 'fold' : t.includes('צ׳ק') ? 'check' : pot > r.pot ? 'chip' : 'tap')
    }
    sndRef.current = { hand: h.handNo, board: h.board.length, pot, acts, over }
  }, [h, seated])

  // Notify the parent once per finished hand (the map's table node).
  useEffect(() => {
    if (!h || !onHandDone) return
    const over = h.street === 'done' || h.street === 'showdown'
    if (over && handDoneFired.current !== h.handNo) {
      handDoneFired.current = h.handNo
      track('table_hand_end', { hero_won: h.seats[0].stack > (handStart.current.stacks[0] ?? Infinity), showdown: h.street === 'showdown' })
      onHandDone()
    }
  }, [h, onHandDone])

  useEffect(() => {
    if (!h || h.toAct === null) return
    const idx = h.toAct
    if (h.seats[idx].isHero) return
    timer.current = setTimeout(() => {
      setH(prev => {
        if (!prev || prev.toAct !== idx) return prev
        return applyAction(prev, idx, botDecide(prev, idx))
      })
    }, 620)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [h])

  const leakPanel = (
    <div className="leak-panel">
      <h3>סיכום ביניים — הטעויות שלך בסשן ({handsPlayed} ידיים הסתיימו)</h3>
      {Object.keys(leaks).length === 0
        ? <p>עדיין אין טעויות חוזרות — יפה. המשך בדיוק ככה.</p>
        : (Object.entries(leaks) as [LeakType, number][])
          .sort((a, b) => b[1] - a[1])
          .map(([t, count], i) => (
            <p key={t}><b>{count} {count === 1 ? 'פעם' : 'פעמים'}</b> — {LEAK_SUMMARY[t]}{i === 0 && count >= 2 ? ' — זו הטעות הכי יקרה שלך היום' : ''}</p>
          ))}
    </div>
  )
  if (!h || !seated) {
    return (
      <div>
        <div className="drill">
          <h3>שולחן אימון — 5 שחקנים</h3>
          <p className="q-text">הימורי חובה של 5 ו־10 צ׳יפים ({shekel(0.5)} ו־{shekel(1)}), ולכל אחד 500 צ׳יפים ({shekel(50)}). מולך דני, אבי, יוסי ורון, וכל אחד משחק לפי הסגנון שלו מהשיעורים: רון משלם על הכול, יוסי נכנס עם כל אס, דני שקט, ואבי מהמר בגדול רק כשהוא חזק. מעל כפתורי הפעולה תמיד יש שורת הסבר פשוטה: מה קרה, מה יש לך, ומה כל כפתור עושה עכשיו. נתקעת בהחלטה? הכפתור "מה המאמן אומר?" נותן המלצה למצב המדויק — בכל רחוב, גם אחרי הפלופ. ובסוף הסשן תראה אילו טעויות חזרו אצלך שוב ושוב.</p>
          <button className="big-btn" onClick={h ? () => setSeated(true) : start}>{h || returning ? S.table.sitAgain : S.table.sit}</button>
        </div>
        {h && (handsPlayed > 0 || Object.keys(leaks).length > 0) && leakPanel}
      </div>
    )
  }
  const hero = h.seats[0]
  const heroTurn = h.toAct === 0 && (h.street === 'preflop' || h.street === 'flop' || h.street === 'turn' || h.street === 'river')
  const toCall = h.currentBet - hero.cRound
  const pot = totalPot(h)
  const heroPos = posOf(0, h.button)
  const oppsIn = h.seats.filter(x => !x.isHero && !x.folded).length
  const winKey = `${h.handNo}|${h.board.length}|${oppsIn}|${hero.folded}`
  if (winCache.current.key !== winKey) winCache.current = { key: winKey, pct: hero.hole && !hero.folded ? winVsRandom(hero.hole, h.board, oppsIn) : null }
  const winPct = winCache.current.pct
  if (handStart.current.hand !== h.handNo) handStart.current = { hand: h.handNo, stacks: h.seats.map(x => x.stack + x.cRound) }

  const coachFor = (kind: string): string => {
    if (h.street !== 'preflop') return ''
    const cls = handClass(hero.hole![0], hero.hole![1])
    const plain = handPlain(hero.hole![0], hero.hole![1])
    // --- Big blind, nobody raised: checking is free and often correct ---
    if (heroPos === 'bb' && h.currentBet <= 10) {
      const strong = inOpenRange(cls, 'bb')
      if (kind === 'check') return strong
        ? `✓ מאמן: צ׳ק בסדר גמור — כבר שמת 10 צ׳יפים (₪1) ואתה רואה פלופ בחינם; עם ${plain} אפשר גם להעלות, אבל לא חייבים.`
        : `✓ מאמן: צ׳ק נכון — כבר שמת 10 צ׳יפים (₪1), אז עם ${plain} פשוט רואים פלופ בחינם ולא שמים עוד כסף על יד בינונית.`
      if (kind === 'raise') return strong
        ? `✓ מאמן: העלאה טובה — ${plain} חזקה מספיק כדי לקחת את ההובלה גם ממקום ההימור החובה הגדול.`
        : `✗ מאמן: חבל על הכסף — עם ${plain} ממקום ההימור החובה הגדול לא מעלים; צ׳ק היה נותן לך פלופ בחינם.`
      if (kind === 'fold') return `✗ מאמן: לא מקפלים כאן — כבר שמת 10 צ׳יפים (₪1) ואף אחד לא העלה, אז צ׳ק נותן לך פלופ בחינם.`
      return ''
    }
    if (h.currentBet <= 10) {
      const inR = inOpenRange(cls, heroPos)
      if (kind === 'raise') return inR
        ? `✓ מאמן: פתיחה נכונה — ${plain} היא יד שמשחקים מהמקום הזה, ופתיחה ל־30 צ׳יפים (₪3) לוקחת את ההובלה.`
        : `✗ מאמן: זו פתיחה רופפת — ${plain} חלשה מדי למקום הזה, וקיפול היה חוסך לך כסף.`
      if (kind === 'call') return `✗ מאמן: לא נכנסים ככה — עם ${plain} או שפותחים ל־30 צ׳יפים (₪3) או שמקפלים; רק להשלים ל־10 צ׳יפים (₪1) מוותר על ההובלה ומזמין את כולם פנימה.`
      if (kind === 'check') return inR
        ? `✗ מאמן: פספסת הזדמנות — ${plain} שווה פתיחה ל־30 צ׳יפים (₪3) מהמקום הזה, וצ׳ק מוותר על ההובלה בחינם.`
        : `✓ מאמן: צ׳ק סביר — ${plain} לא מספיק טובה לפתיחה מהמקום הזה.`
      if (kind === 'fold') return inR
        ? `✗ מאמן: חבל — ${plain} היא יד שפותחים איתה ל־30 צ׳יפים (₪3) מהמקום הזה, לא יד שמקפלים.`
        : `✓ מאמן: קיפול נכון — ${plain} חלשה מדי למקום הזה, ושמרת את הצ׳יפים ליד טובה יותר.`
    }
    // --- Facing a raise ---
    const raiserPos: Position = h.raises > 0 && h.currentBet >= 90 ? 'early' : 'co'
    const rec = facingRaiseAction(cls, raiserPos)
    const mine = kind === 'raise' ? '3bet' : kind === 'call' ? 'call' : kind === 'fold' ? 'fold' : ''
    if (!mine) return ''
    if (mine === rec) {
      if (rec === 'fold') return `✓ מאמן: קיפול נכון — ${plain} חלשה מדי מול העלאה, ורוב הפעמים שתפגע במשהו, הוא כבר מחזיק משהו חזק יותר.`
      if (rec === 'call') return `✓ מאמן: קריאה נכונה — ${plain} מספיק טובה כדי לראות פלופ מול ההעלאה שלו, במיוחד אם תפגע חזק.`
      return `✓ מאמן: העלאה נכונה — ${plain} היא מהידיים הכי חזקות שיש, ואיתן לוקחים את ההובלה ולא רק משלמים.`
    }
    if (rec === 'fold') return `✗ מאמן: המהלך הנכון הוא לקפל — ${plain} חלשה מדי מול העלאה, ורוב הפעמים שתפגע באס או במלך, למישהו יהיה אותו זוג עם קלף שני חזק משלך.`
    if (rec === 'call') return `✗ מאמן: המהלך הנכון הוא לשלם ולהישאר — ${plain} מספיק טובה לראות פלופ מול ההעלאה שלו, במיוחד אם תפגע חזק.`
    return `✗ מאמן: המהלך הנכון הוא להעלות מעליו — ${plain} היא מהידיים הכי חזקות שיש, ורק לשלם איתה מבזבז את הכוח שלה.`
  }

  // The exact decision the hero is facing right now, in coach.ts terms.
  const decisionInput = (): DecisionInput => ({
    street: h.street as DecisionInput['street'],
    hole: hero.hole!,
    board: h.board,
    potBefore: pot,
    toCall,
    currentBet: h.currentBet,
    heroIn: hero.cRound,
    pos: heroPos,
    raiserPos: h.raises > 0 && h.currentBet >= 90 ? 'early' : 'co',
  })

  const act = (kind: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove') => {
    const line = coachFor(kind)
    // Session leak tally: classify the decision BEFORE it is applied.
    const leak = classifyLeak(decisionInput(), kind)
    if (leak) setLeaks(prev => ({ ...prev, [leak]: (prev[leak] ?? 0) + 1 }))
    const postLine = leak && h.street !== 'preflop' && !h.postMistake ? LEAK_TAKEAWAY[leak] : undefined
    setHint(null)
    setH(prev => prev ? applyAction(prev, 0, kind, line || undefined, postLine) : prev)
  }

  // "מה המאמן אומר?" — a training wheel for THIS exact spot, any street.
  const hintSig = `${h.handNo}|${h.street}|${h.currentBet}|${hero.cRound}|${pot}`
  const showHint = () => {
    const a = coachAdvice(decisionInput())
    setHint({ sig: hintSig, action: a.action, why: a.why })
  }

  const handOver = h.street === 'done' || h.street === 'showdown'

  // ----- plain-language status line: what is happening right now -----
  const streetHe: Record<Street, string> = {
    preflop: 'לפני הפלופ — עוד לא יצאו קלפים ללוח',
    flop: 'הפלופ — שלושת הקלפים הראשונים על הלוח',
    turn: 'הקלף הרביעי על הלוח',
    river: 'הקלף האחרון על הלוח',
    showdown: 'מראים קלפים', done: 'היד נגמרה',
  }
  const statusNodes = (): ReactNode[] => {
    if (handOver || !hero.hole) return []
    const parts: ReactNode[] = []
    parts.push(streetHe[h.street] + '. ')
    if (h.board.length > 0) {
      // The board list is one bidi-isolated LTR run: each "10♣" reads
      // rank-then-suit and the cards stay in flop-left-to-right order.
      parts.push(<Fragment key="board">על הלוח: <span className="ltr-iso">{h.board.map(c => cardDisplay(c)).join(', ')}</span>. </Fragment>)
    }
    if (h.street === 'preflop') {
      parts.push(`היד שלך: ${handPlain(hero.hole[0], hero.hole[1])}. `)
    } else {
      const sc = evaluate7([...hero.hole, ...h.board])
      parts.push(`יש לך כרגע: ${describeScore(sc, hero.hole, h.board)}. `)
      // weak-kicker warning: pair of the board's top card, low second card
      const topRank = Math.max(...h.board.map(c => c.r))
      const other = hero.hole.find(c => c.r !== topRank)
      if (sc[0] === 1 && sc[1] === topRank && hero.hole.some(c => c.r === topRank) && other && other.r <= 9) {
        parts.push(`שים לב: הקלף השני שלך חלש (${RANK_HE[other.r]}) — אם למישהו יש אותו זוג עם קלף שני גבוה יותר, הוא מנצח אותך. `)
      }
    }
    const stillIn = h.seats.filter(s => !s.isHero && !s.folded).map(s => s.name)
    if (stillIn.length > 0) parts.push(`עוד ביד: ${namesHe(stillIn)}. `)
    const raised = h.seats.filter(s => !s.isHero && !s.folded && (s.last.includes('העלה') || s.last.includes('הימר')))
    if (raised.length > 0) parts.push(`${namesHe(raised.map(s => s.name))} ${raised.length > 1 ? 'הימרו או העלו' : raised[0].last.includes('העלה') ? 'העלה' : 'הימר'} בסיבוב הזה. `)
    if (heroTurn) parts.push(toCall > 0 ? `עכשיו תורך: כדי להישאר ביד צריך לשים עוד ${toCall} צ׳יפים (${shekel(toCall / 10)}).` : 'עכשיו תורך: אף אחד לא הימר, אז אפשר לעשות צ׳ק בחינם.')
    else if (h.toAct !== null) parts.push(`עכשיו תורו של ${h.seats[h.toAct].name}.`)
    return parts
  }

  // fixed seat geometry for a 5-handed table seen in portrait: you at the
  // bottom, then clockwise (deal order) left, top-left, top-right, right.
  const SEAT = [{ x: 50, y: 93 }, { x: 16, y: 66 }, { x: 28, y: 11 }, { x: 72, y: 11 }, { x: 84, y: 66 }]
  const BET = [{ x: 50, y: 66 }, { x: 34, y: 73 }, { x: 33, y: 30 }, { x: 67, y: 30 }, { x: 66, y: 73 }]
  const DEALER = [{ x: 66, y: 68 }, { x: 30, y: 82 }, { x: 42, y: 25 }, { x: 58, y: 25 }, { x: 70, y: 82 }]
  const AVATAR = ['#c9a14a', '#b3271d', '#1f4fa8', '#13734f', '#7a3a9a']
  const pos = (p: { x: number; y: number }) => ({ left: `${p.x}%`, top: `${p.y}%` })
  const POS_SHORT: Record<Position, string> = { early: 'ראשון לדבר', mp: 'אמצע', co: 'לפני הכפתור', btn: 'הכפתור', sb: 'סמול בליינד', bb: 'ביג בליינד' }
  const actKind = (t: string) => t.includes('חובה') ? 'blind' : t.includes('קיפל') ? 'fold' : t.includes('אול־אין') ? 'allin' : (t.includes('העלה') || t.includes('הימר')) ? 'raise' : t.includes('שילם') ? 'call' : 'check'
  const isWinner = (i: number) => handOver && h.seats[i].stack > (handStart.current.stacks[i] ?? Infinity)
  const waitingFor = !handOver && h.toAct !== null && h.toAct !== 0 ? h.seats[h.toAct].name : null

  return (
    <div className={`game-screen${handOver ? ' over' : ''}`} role="dialog" aria-label="שולחן אימון">
      <div className="gt-top">
        <button className="x-btn" onClick={() => setSeated(false)} aria-label="יציאה מהשולחן">✕</button>
        <div className="gt-title">שולחן אימון <span>· יד {h.handNo}</span></div>
        {sound && <button className="icon-btn gt-sound" onClick={sound.toggle} aria-pressed={sound.on} aria-label={sound.on ? 'השתקת צלילים' : 'הפעלת צלילים'}>{sound.on ? <IconSpeaker size={19} /> : <IconMute size={19} />}</button>}
        <button className="gt-chipbtn" onClick={() => setShowLog(true)}>היסטוריה</button>
      </div>

      <div className="table-wrap gt-table-area">
        <div className="gt-table" aria-hidden="true"><div className="gt-felt"><span className="gt-mark">♠</span></div></div>

        <div className="gt-center" key={`c-${h.handNo}`}>
          {handOver && pot === 0
            ? <div className="pot-line won">{(() => { const w = h.seats.map((x, i) => (isWinner(i) ? x.name : '')).filter(Boolean); return w.length === 1 && w[0] === 'אתה' ? 'הקופה שלך' : w.length ? `הקופה עברה ל${namesHe(w.map(n => (n === 'אתה' ? 'ך' : n)))}` : 'היד נגמרה' })()}</div>
            : <div className="pot-line" key={`pot-${pot}`}><ChipStack amount={pot} />קופה: {pot} צ׳יפים ({shekel(pot / 10)})</div>}
          <div className="board" dir="ltr">
            {h.board.map((c, k) => <CardView key={`${h.handNo}-${k}`} c={c} />)}
            {Array.from({ length: 5 - h.board.length }, (_, k) => <span key={`slot-${k}`} className="card-slot" aria-hidden="true" />)}
          </div>
        </div>

        {h.seats.map((s, i) => {
          const acting = h.toAct === i && !handOver
          return (
            <Fragment key={i}>
              {s.cRound > 0 && (
                <div key={`bet-${h.handNo}-${h.street}-${i}`} className="gt-bet bet-spot" style={pos(BET[i])}>
                  <ChipStack amount={s.cRound} />
                  <span className="bet-amt">{s.cRound}</span>
                </div>
              )}
              {i === h.button && <span className="gt-dealer" style={pos(DEALER[i])} title="הכפתור">D</span>}
              {!s.isHero && (
                <div className={`gt-seat seat${s.folded ? ' folded' : ''}${acting ? ' acting' : ''}${isWinner(i) ? ' winner' : ''}${SEAT[i].x < 20 ? ' edge-l' : SEAT[i].x > 80 ? ' edge-r' : ''}`} style={pos(SEAT[i])}>
                  <div className="gt-oppcards" dir="ltr">
                    {s.hole && !s.folded && (handOver
                      ? s.hole.map((c, k) => <CardView key={k} c={c} small />)
                      : <><span className="pcard small back" role="img" aria-label={S.cards.faceDown} /><span className="pcard small back" role="img" aria-label={S.cards.faceDown} /></>)}
                  </div>
                  <div className="gt-hud">
                    <div className="gt-avatar" style={{ ['--av' as string]: AVATAR[i % AVATAR.length] }}>{s.name.slice(0, 1)}</div>
                    <div className="gt-plate">
                      <span className="nm">{s.name}{s.allin && !s.folded ? ' · אול־אין' : ''}</span>
                      <span className="st">{s.stack} צ׳יפים</span>
                      <span className="gt-pos">{POS_SHORT[posOf(i, h.button)]}</span>
                    </div>
                  </div>
                  {h.street === 'showdown' && s.hole && !s.folded
                    ? <div className={`gt-badge ${isWinner(i) ? 'k-win' : 'k-hand'}`}>{isWinner(i) ? 'זוכה · ' : ''}{describeScore(evaluate7([...s.hole, ...h.board]), s.hole, h.board)}</div>
                    : isWinner(i)
                    ? <div className="gt-badge k-win">זוכה</div>
                    : acting ? <div className="gt-badge k-think">חושב…</div>
                    : s.last ? <div key={s.last} className={`gt-badge k-${actKind(s.last)}`}>{s.last}</div> : null}
                </div>
              )}
            </Fragment>
          )
        })}

        {/* you: cards above, your plate below (never overlapping), chips beside it */}
        <div className={`gt-hero seat hero${hero.folded ? ' folded' : ''}${heroTurn ? ' acting' : ''}${isWinner(0) ? ' winner' : ''}`}>
          {isWinner(0) && <div className="gt-badge k-win">זוכה</div>}
          <div className="gt-hero-cards" dir="ltr">
            {hero.hole && !hero.folded && hero.hole.map((c, k) => <CardView key={k} c={c} />)}
            {hero.hole && !hero.folded && (
              <span className="gt-odds-tag" dir="rtl">
                <span className="ot-hand">{h.board.length ? describeScore(evaluate7([...hero.hole, ...h.board]), hero.hole, h.board) : handPlain(hero.hole[0], hero.hole[1]).split(',')[0]}</span>
                {!handOver && winPct !== null && <span className="ot-pct" title="מול ידיים מקריות של מי שעוד ביד — בלי להציץ בקלפים שלהם"><b>{winPct}%</b> לנצח</span>}
              </span>
            )}
          </div>
          <div className="gt-hero-row">
            <div className="gt-plate">
              <span className="nm">אתה{hero.allin && !hero.folded ? ' · אול־אין' : ''}</span>
              <span className="st">{hero.stack} צ׳יפים</span>
              <span className="gt-pos">{POS_SHORT[heroPos]}</span>
            </div>
            <HeroStacks chips={hero.stack} />
          </div>
        </div>
      </div>

      <div className="gt-info" tabIndex={0} aria-label={S.table.infoArea}>
        {!handOver && (
          <div className="gt-statusbar">
            <button type="button" className={`status-line${infoOpen ? ' open' : ''}`} onClick={() => setInfoOpen(o => !o)} aria-expanded={infoOpen}><span className="gt-status-text">{heroTurn && <b className="gt-seatpos">אתה יושב ב: {POSITION_HE[heroPos]}. </b>}{statusNodes()}</span><span className="gt-more">{infoOpen ? S.table.less : S.table.more}</span></button>
            {heroTurn && <button className="hint-btn" onClick={showHint}>מה המאמן אומר?</button>}
          </div>
        )}
        {heroTurn && hint && hint.sig === hintSig && (
          <div className="hint-panel">המאמן אומר: <b>{money(hint.action)}</b> — {money(hint.why)}</div>
        )}
        {h.coach && <button type="button" className={`feedback gt-coach${coachOpen ? ' open' : ''}`} onClick={() => setCoachOpen(o => !o)} aria-expanded={coachOpen}><span className="gt-status-text">{money(h.coach)}</span><span className="gt-more">{coachOpen ? S.table.less : S.table.more}</span></button>}
        {handOver && <div className="result-banner">{money(h.result)}</div>}
        {handOver && h.postMistake && <div className="lesson-line">מה למדנו מהיד הזאת: {money(h.postMistake)}</div>}
        {handOver && h.mistake && <div className="lesson-line">מה למדנו מהיד הזאת: {money(h.mistake.replace(/^✗ מאמן: /, ''))}</div>}
        {rebuys > 0 && <div className="gt-note">קניות חוזרות באימון: {rebuys} ({shekel(rebuys * 50)} דמיוניים — בשולחן האמיתי התקציב הוא 3 כניסות מקסימום)</div>}
      </div>

      <div className="gt-dock">
        {heroTurn && hero.hole && (() => {
          const odds = tableOdds(hero.hole, h.board, toCall > 0 ? toCall : undefined, pot)
          return (
            <div className="dock-meta gt-odds">
              <span>{toCall > 0 ? <>כדי להישאר ביד: <b>{toCall} ({shekel(toCall / 10)})</b>{odds.price != null && <> · צריך לנצח <b>{odds.price}%</b></>}</> : 'אין הימור מולך'}</span>
              {odds.improveNext !== null && <span className="odds-improve">סיכוי לשפר: <b>{odds.improveNext}%</b>{odds.improveRiver !== null && <> · עד הסוף <b>{odds.improveRiver}%</b></>}</span>}
            </div>
          )
        })()}
        {heroTurn && (
          <div className="actions">
            {toCall > 0 && <button className="fold" onClick={() => act('fold')}>קיפול<small className="btn-cap">לוותר על היד הזאת</small></button>}
            {toCall === 0 && <button className="check" onClick={() => act('check')}>צ׳ק<small className="btn-cap">לדלג — לא שם כסף</small></button>}
            {toCall > 0 && <button className="call" onClick={() => act('call')}>קריאה ({toCall})<small className="btn-cap">להשלים ל־{h.currentBet} ולהישאר ביד</small></button>}
            {toCall === 0 && h.street === 'preflop' && hero.cRound < 10 && <button className="call" onClick={() => act('call')}>רק להשלים ל־10 ({shekel(1)})<small className="btn-cap">רק להשלים, בלי להעלות</small></button>}
            {h.street === 'preflop' && h.currentBet <= 10 && <button className="raise" onClick={() => act('raise')}>פתיחה ל־30 ({shekel(3)})<small className="btn-cap">להמר ראשון ולקחת את ההובלה</small></button>}
            {h.street === 'preflop' && h.currentBet === 30 && <button className="raise" onClick={() => act('raise')}>העלאה חוזרת ל־90 ({shekel(9)})<small className="btn-cap">להעלות מעל ההימור שלו</small></button>}
            {h.street !== 'preflop' && toCall === 0 && <button className="raise" onClick={() => act('bet')}>הימור חצי קופה ({Math.max(10, Math.floor(pot / 2))})<small className="btn-cap">להמר כדי לקחת כסף מידיים חלשות ממך</small></button>}
            {(h.street !== 'preflop' || hero.stack <= 200) && hero.stack > 0 && <button className="allin" onClick={() => act('shove')}>אול־אין ({hero.stack})<small className="btn-cap">כל הצ׳יפים שלך נכנסים לקופה</small></button>}
          </div>
        )}
        {waitingFor && <div className="gt-waiting">{waitingFor} חושב…</div>}
        {handOver && (
          <div className="actions">
            {hero.stack >= 10
              ? <button className="raise" onClick={start}>יד הבאה</button>
              : <button className="raise" onClick={() => { setRebuys(r => r + 1); setH(prev => { if (!prev) return prev; const p = { ...prev, seats: prev.seats.map((s, i) => i === 0 ? { ...s, stack: 500 } : s) }; return p }) }}>קנייה חוזרת — 500 צ׳יפים ({shekel(50)})</button>}
          </div>
        )}
      </div>

      {showLog && (
        <div className="term-pop-backdrop" onClick={() => setShowLog(false)}>
          <div className="term-pop gt-sheet" onClick={e => e.stopPropagation()}>
            <div className="term-pop-title">היסטוריית היד</div>
            <div className="log">
              {h.log.map((l, i) => <div key={i}>{money(l)}</div>)}
              {h.coach && <div className="coach">{h.coach}</div>}
            </div>
            {(handsPlayed > 0 || Object.keys(leaks).length > 0) && leakPanel}
            <button className="big-btn term-pop-btn" onClick={() => setShowLog(false)}>חזרה למשחק</button>
          </div>
        </div>
      )}
    </div>
  )

}
