import type { IdeaId } from './scenarios'
import { loadPrefs } from './prefs'
import { money as moneyBase, shekel as shekelBase, fmtNum, fixed2 } from './stakes'
// round 12 (item 10): every ₪ at the table has two decimals ("₪1.00", "₪0.50")
const money = (t: string): string => fixed2(moneyBase(t))
const shekel = (n: number): string => fixed2(shekelBase(n))
import { Fragment, Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { WithCodes } from './HandCode'
import type { Position } from './poker'
import {
  describeHeroHand, playedHand, showdownLabels, boardWarning, evaluate7, handClass, handPlain,
  inOpenRange, facingRaiseAction,
  POSITION_HE, RANK_HE, cardDisplay,
} from './poker'
import type { DecisionInput, LeakType } from './coach'
import { hitLine, coachAdvice, classifyLeak, LEAK_SUMMARY, LEAK_TAKEAWAY, madeHandInfo, estimateOuts, facingReraise } from './coach'
import type { MatchSpot } from './friday/ladder'
import { tableOdds, winVsRandom, bbDefence, pairToEnd, equityVsRange } from './equity'
import { play } from './sound'
import { S } from './strings'
import { handsEnded, N } from './hebrew'
import { BrandMark } from './Brand'
import { track } from './analytics'
import { ruleHits, addHandRule, limpCallWhy, isStrongCaller } from './coachEngine'
import { whyFacts, whyLines } from './why'
import type { CoachSpot } from './coachEngine'
import { RULE_BY_ID } from './content/smartRules'
import { IconSpeaker, IconMute, IconClose, IconChart, IconChevron, MarkText } from './Icons'
import type { HSB, Street, CupRng, HeroAct } from './tableEngine'
import { COINS } from './coins'
import { entriesLine, botBaseName, newHand, totalPot, applyAction, minRaiseTo, botDecide, namesHe, potLine, madeHandLine, ownPairWithBoard, countsAsFullHand, setBotNames, botNamesFor, altNamesOn, ALT_NAMES_KEY, playerNames, currentBotNames, setSittingOut, foldDespite, setPlainChips, newCupHand, bbOf, seatPos, replayHand, cupBot } from './tableEngine'
import { Sep } from './Stat'
import { CardView } from './PlayCard'
import { Dialog } from './Dialog'
import { RANGE_DEALS, priceAt, raiserHas, raiserSeat, randomDeals } from './numbers'
import './table-wide.css'
import type { HandRec, Mark } from './pro/record'
import { recordHand } from './pro/record'
import { findHand, saveHand } from './pro/store'
import { analysed } from './pro/run'
import { SeatFace, hasFace } from './Faces'
import { recordError, lazyRetry } from './safeLoad'



// A small pile of round poker chips (seen from above, slightly fanned):
// 1–3 chips, coloured by size — red / blue / green / gold.
function chipColor(amount: number): string {
  return amount <= 10 ? 'red' : amount <= 30 ? 'blue' : amount <= 100 ? 'green' : 'gold'
}
// table phone round (item 2): a hand name whose "(9-9, 2-2)" must stay one LTR piece on one line
export const HandLabel = WithCodes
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

// round 4–12: the +5 chips for a hand played to the flop had their own toast here ("פרס תרגול").
// Round 13 (item 8): they are paid in the app's one chips note, together with whatever lands with
// them ("+35 צ׳יפים לחנות · 5 על תרגול · 30 על הישג") — App.tsx, payChips.

const NumbersSheet = lazy(() => lazyRetry(() => import('./Numbers'), 'Numbers'))
const HandReview = lazy(() => lazyRetry(() => import('./pro/HandReview'), 'HandReview'))

setBotNames(botNamesFor(playerNames(), altNamesOn()))
// "חזור לשולחן" only for someone who really sat down before (user test 2026-12-01)
const SAT_KEY = 'poker-coach-table-sat-v1'
const satBefore = () => { try { return !!localStorage.getItem(SAT_KEY) } catch { return false } }

// round 5: the current street, once, in the table's title (no repeated street headings)
const STREET_TITLE: Record<string, string> = { preflop: 'לפני הפלופ', flop: 'פלופ', turn: 'טרן', river: 'ריבר', showdown: 'חשיפת קלפים', done: 'סוף היד' }

// Friday ladder (2026-12-06): a 10-hand match against one character. The other three seats
// watch: they post their blinds and fold. Every hero decision is reported for scoring.
export const MATCH_FILLERS = ['גדי', 'עומר', 'נועם']
export interface TableMatch {
  villain: string // the character's seat name (= his bots.ts profile)
  title: string // "מול רון"
  handNo: number // the hand being played, 1…of
  of: number
  over: boolean // the match is over: no next hand
  strip?: ReactNode // the character's face, the place and a hint, at the top of the game screen
  onDecision: (s: MatchSpot) => void
  onHandEnd: (e: { charWon: boolean; charFolded: boolean; showdown: boolean; heroWon: boolean }) => void
  onExit: () => void
}

// A cup (2026-12-21, src/arena): a knock-out with rising blinds. The owner keeps the score (stacks, blinds,
// who is out); the table plays the hand it is given. The coach is silent until the cup is over.
export interface TableCup {
  title: string
  hand: { handNo: number; button: number; stacks: number[]; bb: number; acts: HeroAct[] } // the hand to deal next (acts: moves already made in it)
  seats: string[]
  rng: CupRng // the cup's own randomness: the same cards for the same cup
  over: boolean // the cup is over for the player
  strip: ReactNode
  isGraded: (street: string, left: number, stack: number, bb: number) => boolean
  onDecision: (ok: boolean) => void // only graded decisions
  onDeal: (handNo: number) => void
  onAct: (a: HeroAct) => void
  onHandEnd: (stacks: number[]) => void
  onExit: () => void
}

export default function Table({ onMyGame, onHandDone, onDecision, sound, returning = false, goal, match, cup }: { onMyGame?: () => void; cup?: TableCup; onHandDone?: (nth: number) => void; onDecision?: (ok: boolean, idea: IdeaId) => void; sound?: { on: boolean; toggle: () => void }; returning?: boolean; goal?: { done: number; of: number }; match?: TableMatch } = {}) {
  // round 13 (item 12): names are fixed again at every sit-down — a name given since (an account, a Friday group) counts
  useState(() => { if (match) { setBotNames([match.villain, ...MATCH_FILLERS]); setSittingOut(MATCH_FILLERS) } else if (cup) { setBotNames(cup.seats); setPlainChips(true) } else setBotNames(botNamesFor(playerNames(), altNamesOn())); return 0 })
  useEffect(() => () => { if (match || cup) { setSittingOut([]); setPlainChips(false); setBotNames(botNamesFor(playerNames(), altNamesOn())) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [h, setH] = useState<HSB | null>(null)
  const handDoneFired = useRef(0)
  const [rebuys, setRebuys] = useState(0)
  // round 13 addendum (item 4): counted hands in this visit — the first one gets the chips note, then a running total in the summary
  const paidHands = useRef(0)
  const [paidShown, setPaidShown] = useState(0)
  const [, setNamesTick] = useState(0) // re-render after the bot names change
  const [leaks, setLeaks] = useState<Partial<Record<LeakType, number>>>({})
  const [handsPlayed, setHandsPlayed] = useState(0)
  // once asked in a hand, the coach line follows every street of that hand (user test 2026-12-01)
  const [hintHand, setHintHand] = useState<number | null>(null)
  const rangeCache = useRef<{ key: string; pct: number | null }>({ key: '', pct: null })
  const [numbersOpen, setNumbersOpen] = useState(false) // "המספרים והחישוב"
  const [whyOpen, setWhyOpen] = useState(false) // Phase 3: the "למה?" drawer at the table
  const [seated, setSeated] = useState(false)
  // display only: each seat's chips before this hand's blinds, to light up the winner(s)
  const handStart = useRef<{ hand: number; stacks: number[] }>({ hand: -1, stacks: [] })
  // display only: cached win-vs-random estimate for the current hand/street
  const winCache = useRef<{ key: string; pct: number | null }>({ key: '', pct: null })
  const [showLog, setShowLog] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [coachOpen, setCoachOpen] = useState(false)
  // 2026-12-22 (src/pro): the coach's mark of each decision in this hand, by the order of the decisions, and the finished hand
  const marks = useRef<{ hand: number; m: Mark[] }>({ hand: -1, m: [] })
  const recorded = useRef(-1)
  const [rec, setRec] = useState<HandRec | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [sizer, setSizer] = useState<{ sig: string; to: number } | null>(null) // round 3: the bet/raise slider after the flop
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firstBot = useRef(true)
  const heroAt = useRef(Date.now())
  const defCache = useRef<{ key: string; ok: boolean }>({ key: '', ok: false })

  const cupHand = () => { const n = cup!.hand; return replayHand(newCupHand(n.stacks, n.button, n.handNo, n.bb, cup!.rng(`deal|${n.handNo}`)), n.acts, cup!.rng) }
  const start = () => {
    if (cup) { setSeated(true); setH(cupHand()); cup.onDeal(cup.hand.handNo); return }
    track('table_sit', { returning })
    try { localStorage.setItem(SAT_KEY, '1') } catch { /* private mode */ }
    setSeated(true)
    if (h) setHandsPlayed(n => n + 1) // the previous hand just ended
    const stacks = h ? h.seats.map(s => s.stack) : [500, 500, 500, 500, 500]
    const button = h ? (h.button + 1) % 5 : 0
    const handNo = h ? h.handNo + 1 : 1
    let base: HSB
    try { base = newHand(h, stacks, button, handNo) as HSB }
    catch (e) {
      // round 7: "יד הבאה" must always deal — log the state and start clean rather than freeze
      console.error('[table] next hand failed', e, h && JSON.stringify({ handNo: h.handNo, street: h.street, toAct: h.toAct, seats: h.seats.map(x => [x.stack, x.folded, x.allin]) }))
      base = newHand(null, stacks.map(x => (x < 10 ? 500 : x)), button, handNo) as HSB
    }
    base.banked = 0
    setH(base)
  }

  // round 7 watchdog: a hand that is not over must always have someone able to act. If nothing moves
  // for 3 s while it is not the player's turn (bots act after ≤ 0.45 s), log the state and deal again.
  useEffect(() => {
    if (!h || !seated) return
    if (h.street === 'done' || h.street === 'showdown') return
    const who = h.toAct === null ? null : h.seats[h.toAct]
    if (who && who.isHero && !who.folded && !who.allin) return // waiting for the player is fine
    const t = window.setTimeout(() => {
      console.error('[table watchdog] no progress for 3s — dealing again', JSON.stringify({ handNo: h.handNo, street: h.street, toAct: h.toAct, currentBet: h.currentBet, seats: h.seats.map(x => ({ n: x.name, st: x.stack, c: x.cRound, f: x.folded, a: x.allin, acted: x.acted })) }))
      if (cup) { setH(cupHand()); return }
      const stacks = h.seats.map(x => x.stack + (x.inv ?? x.cRound)) // everyone gets back what they put in this hand
      const base = newHand(h, stacks.map((x, i) => (i > 0 && x < 10 ? 500 : x)), (h.button + 1) % 5, h.handNo + 1) as HSB
      base.banked = 0
      setH(base)
    }, 3000)
    return () => window.clearTimeout(t)
  }, [h, seated])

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
      if (countsAsFullHand(h as HSB)) { paidHands.current += 1; setPaidShown(paidHands.current); onHandDone(paidHands.current) }
    }
  }, [h, onHandDone])
  // every hand of the practice table is kept on this device and analysed in the background (a cup and a
  // Friday match are another game: they are not mixed into the player's numbers)
  useEffect(() => {
    if (!h || match || cup || !(h.street === 'done' || h.street === 'showdown') || recorded.current === h.handNo) return
    recorded.current = h.handNo
    try {
      const mk = marks.current.hand === h.handNo ? marks.current.m : []
      const r = recordHand(h, handStart.current.stacks, (h.acts ?? []).filter(a => a[0] === 0).map((_, i) => mk[i] ?? 'ok'), Date.now())
      if (!r) return
      saveHand(r); setRec(r)
      analysed(r).catch(e => recordError(e, `hand analysis ${JSON.stringify(r)}`))
    } catch (e) { recordError(e, 'hand record') }
  }, [h, match, cup])
  const matchFired = useRef(0)
  useEffect(() => {
    if (!h || !match || !(h.street === 'done' || h.street === 'showdown') || matchFired.current === h.handNo) return
    matchFired.current = h.handNo
    const vi = h.seats.findIndex(x => x.name === match.villain)
    const st = handStart.current.stacks
    match.onHandEnd({ charWon: vi > 0 && h.seats[vi].stack > (st[vi] ?? Infinity), charFolded: vi > 0 && h.seats[vi].folded, showdown: h.street === 'showdown', heroWon: h.seats[0].stack > (st[0] ?? Infinity) })
  }, [h, match])
  useEffect(() => {
    if (!h || !cup || !(h.street === 'done' || h.street === 'showdown') || matchFired.current === h.handNo) return
    matchFired.current = h.handNo
    cup.onHandEnd(h.seats.map(x => x.stack))
  }, [h, cup])
  // a match (or a cup) starts at the table right away
  useEffect(() => { if ((match || cup) && !h) start() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!h || h.toAct === null) return
    const idx = h.toAct
    if (h.seats[idx].isHero) { firstBot.current = true; return }
    // round 8: the wait after the player's move is capped at 1.2 s for the whole orbit — the first
    // bot "thinks" 450 ms, each next one 250 ms (4 bots = 1.2 s), with "X חושב…" on screen.
    // round 9: each bot "thinks" 0.6–0.9 s (normal) or 0.2–0.3 s (fast, "מהירות בוטים" in הגדרות),
    // and the whole wait from the player's tap until the player can act again stays under 2.5 s
    const fast = loadPrefs().botSpeed === 'fast'
    const want = fast ? (firstBot.current ? 300 : 200) : (firstBot.current ? 900 : 600)
    const left = BOT_BUDGET_MS - (Date.now() - heroAt.current)
    // a street that ends mid-orbit brings more bots before the player: once the budget is spent each
    // one only shows its move (60 ms), so the whole wait stays inside it
    const ms = left <= 0 ? 60 : Math.max(60, Math.min(want, left / Math.max(1, botsBeforeHero(h, idx))))
    firstBot.current = false
    timer.current = setTimeout(() => {
      setH(prev => {
        if (!prev || prev.toAct !== idx) return prev
        try { return applyAction(prev, idx, cup ? cupBot(prev, idx, cup.rng) : botDecide(prev, idx)) } catch (e) {
          // round 13 (item 3): a bot's move that throws folds that bot (logged), never the whole screen
          recordError(e, `table bot ${idx}: ${JSON.stringify({ hand: prev.handNo, street: prev.street, bet: prev.currentBet })}`)
          try { return applyAction(prev, idx, prev.currentBet > prev.seats[idx].cRound ? 'fold' : 'check') } catch { return prev }
        }
      })
    }, ms)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [h])

  const leakPanel = (
    <div className="leak-panel">
      <h3>סיכום ביניים — הטעויות שלך בסשן ({handsEnded(handsPlayed)})</h3>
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
          {/* 2–3 short lines (user test 2026-12-01: the intro was a wall of text) */}
          <p className="q-text table-intro">{/* round 6: the starting stacks are true only before hand 1 */}{h && h.handNo > 1 ? S.table.introLater(namesHe(currentBotNames())) : S.table.intro(namesHe(currentBotNames()), 500, shekel(50))}</p>
          {' '}<button className="big-btn" onClick={h ? () => setSeated(true) : start}>{h || returning || satBefore() ? S.table.sitAgain : S.table.sit}</button>
          {/* round 5: a bot with the player's own name — one tap gives every bot another name (same styles) */}
          {!h && <>{' '}<button type="button" className="link-btn rename-bots" onClick={() => {
            const alt = !altNamesOn()
            try { if (alt) localStorage.setItem(ALT_NAMES_KEY, 'alt'); else localStorage.removeItem(ALT_NAMES_KEY) } catch { /* private mode */ }
            setBotNames(botNamesFor(playerNames(), alt)); setNamesTick(n => n + 1)
          }}>{altNamesOn() ? 'חזרה לשמות הרגילים של השחקנים' : 'קוראים לך כמו אחד השחקנים? החלפת שמות'}</button></>}
        </div>
        {' '}{onMyGame && <button type="button" className="pro-entry" onClick={onMyGame}><span className="pe-ic" aria-hidden="true"><IconChart size={22} /></span>{' '}<span><b>{S.pro.entry}<Sep t=". " /></b>{' '}<small>{S.pro.entrySub}</small></span>{' '}<IconChevron size={18} className="node-chev" /></button>}
        {' '}{h && (handsPlayed > 0 || Object.keys(leaks).length > 0) && leakPanel}
      </div>
    )
  }
  const hero = h.seats[0]
  const bb = bbOf(h), unit = 10 / bb // the coach's rules think in blinds of 5 / 10
  const ils = (chips: number) => (cup ? '' : ` (${shekel(chips / 10)})`) // a cup is played for places, not for money
  const heroTurn = h.toAct === 0 && (h.street === 'preflop' || h.street === 'flop' || h.street === 'turn' || h.street === 'river')
  const toCall = h.currentBet - hero.cRound
  const callIsAllIn = toCall > 0 && toCall >= hero.stack
  const callAmt = Math.min(toCall, hero.stack)
  const pot = totalPot(h)
  const heroPos = seatPos(h, 0)
  const oppsIn = h.seats.filter(x => !x.isHero && !x.folded).length
  const winKey = `${h.handNo}|${h.board.length}|${oppsIn}|${hero.folded}`
  if (winCache.current.key !== winKey) winCache.current = { key: winKey, pct: hero.hole && !hero.folded ? winVsRandom(hero.hole, h.board, oppsIn, randomDeals(h.board.length)) : null }
  const winPct = winCache.current.pct
  // table phone round (item 4): facing a raise before the flop, the chance is against the RAISER'S range
  // (his opening range from his seat; a re-raise is a tight range), not against random hands — "30% מול 3
  // ידיים אקראיות" next to "צריך לנצח 19%" while the coach said fold read as a contradiction
  const raiser = raiserSeat(h as HSB)
  const rangeKey = `${h.handNo}|${raiser}|${h.raises}|${hero.folded}`
  if (rangeCache.current.key !== rangeKey) rangeCache.current = { key: rangeKey, pct: raiser !== null && hero.hole && !hero.folded ? equityVsRange(hero.hole, raiserHas(h as HSB, raiser), RANGE_DEALS) : null }
  const vsRange = rangeCache.current.pct
  // 2026-12-27: all-in for less than the bet, only a part of the pot can be won (it said 16% where 47% is right)
  const priced = priceAt(h as HSB)
  const needPct = toCall > 0 ? Math.round((100 * callAmt) / (priced.pot + callAmt)) : null
  const behind = h.seats.filter((x, i) => i !== 0 && !x.folded && !x.allin && !x.acted).length
  if (handStart.current.hand !== h.handNo) handStart.current = { hand: h.handNo, stacks: h.seats.map(x => x.stack + x.cRound) }

  // round 6: the coach quotes the amount the hero actually chose, not a default 30
  const coachFor = (kind: string, amount?: number): string => {
    if (h.street !== 'preflop') return ''
    const chipsAt = (c: number) => `${c} צ׳יפים (₪${fmtNum(c / 10)})` // base ₪: money() scales it
    const to = chipsAt(amount ?? 30)
    const cls = handClass(hero.hole![0], hero.hole![1])
    const plain = handPlain(hero.hole![0], hero.hole![1])
    // --- Big blind, nobody raised: checking is free and often correct ---
    if (heroPos === 'bb' && h.currentBet <= bb) {
      const strong = inOpenRange(cls, 'bb')
      if (kind === 'check') return strong
        ? `✓ מאמן: צ׳ק בסדר גמור — כבר שמת 10 צ׳יפים (₪1) ואתה רואה פלופ בחינם; עם ${plain} אפשר גם להעלות, אבל לא חייבים.`
        : inOpenRange(cls, 'btn')
          ? `✓ מאמן: צ׳ק נכון — כבר שמת 10 צ׳יפים (₪1), אז עם ${plain} פשוט רואים פלופ בחינם ולא שמים עוד כסף על יד בינונית.`
          : `✓ מאמן: צ׳ק נכון — ${plain} היא יד חלשה, אבל הצ׳ק בחינם: כבר שמת 10 צ׳יפים (₪1) ורואים פלופ בלי לשים עוד.`
      if (kind === 'raise') return strong
        ? `✓ מאמן: העלאה טובה — ${plain} חזקה מספיק כדי לקחת את ההובלה גם ממקום ההימור החובה הגדול.`
        : `✗ מאמן: חבל על הכסף — עם ${plain} ממקום ההימור החובה הגדול לא מעלים; צ׳ק היה נותן לך פלופ בחינם.`
      if (kind === 'fold') return `✗ מאמן: לא מקפלים כאן — כבר שמת 10 צ׳יפים (₪1) ואף אחד לא העלה, אז צ׳ק נותן לך פלופ בחינם.`
      return ''
    }
    if (h.currentBet <= bb) {
      const inR = inOpenRange(cls, heroPos)
      if (kind === 'raise') return inR
        ? `✓ מאמן: העלאה נכונה — ${plain} היא יד שמשחקים מהמקום הזה, והעלאה ל־${to} לוקחת את ההובלה.`
        : `✗ מאמן: זו העלאה רופפת — ${plain} חלשה מדי למקום הזה, וקיפול היה חוסך לך כסף.`
      if (kind === 'call') {
        // rounds 7–8: three levels — ok ("אפשרי, אבל…") costs no heart and is not a session mistake
        const why = limpCallWhy(cls, heroPos, limpers)
        const many = limpers === 1 ? 'שחקן אחד כבר בקופה' : `${limpers} שחקנים כבר בקופה`
        if (why === 'sb') return `• מאמן: אפשרי, אבל… מהסמול זה רק חצי הימור ויש ${limpers} שחקנים בקופה, אז ${plain} שווה את המחיר. רק אל תתאהב ביד אם הפלופ לא עוזר.`
        if (why === 'strong') return `• מאמן: אפשרי, אבל להעלות עדיף. ${plain} היא יד כזאת שרוצה קופה גדולה: העלאה ל־${chipsAt(30 + 10 * limpers)} בונה אותה ומורידה את מספר היריבים.`
        if (why === 'late') return `• מאמן: אפשרי, אבל… ${many} ואתה מדבר מאוחר, אז השלמה עם ${plain} זולה ומחכה לפגיעה גדולה.${inOpenRange(cls, heroPos) ? ` מהמקום הזה אפשר גם להעלות ל־${chipsAt(30 + 10 * limpers)} ולקחת את ההובלה.` : ''}`
        if (why === 'pairs') return `• מאמן: אפשרי, אבל… ${many}, אז זוג קטן נכנס במחיר נמוך ומחכה לשלישייה. אם היא לא מגיעה בפלופ, משחררים.`
        // round 13 addendum (item 6): "עם מלך ו־9, לא באותו צבע או שמעלים…" read as one clause — the hand ends on a colon now
        // final round: one colon only (after "מאמן"), and the hand is said once — "עם מלך ו־9 לא באותו צבע יש שתי אפשרויות טובות"
        return `✗ מאמן: עם ${plain.replace(', ', ' ')} יש שתי אפשרויות טובות. להעלות ל־${chipsAt(30 + 10 * limpers)}, או לקפל. להשלים ל־10 צ׳יפים (₪1) זה לוותר על ההובלה ולהזמין את כולם פנימה.`
      }
      if (kind === 'check') return inR
        ? `✗ מאמן: פספסת הזדמנות — ${plain} שווה העלאה ל־30 צ׳יפים (₪3) מהמקום הזה, וצ׳ק מוותר על ההובלה בחינם.`
        : `✓ מאמן: צ׳ק סביר — ${plain} לא מספיק טובה להעלאה מהמקום הזה.`
      if (kind === 'fold') return inR
        ? `✗ מאמן: חבל — ${plain} היא יד שמעלים איתה ל־30 צ׳יפים (₪3) מהמקום הזה, לא יד שמקפלים.`
        : `✓ מאמן: קיפול נכון — ${plain} חלשה מדי למקום הזה, ושמרת את הצ׳יפים ליד טובה יותר.`
    }
    // --- Facing a re-raise: the same advice the hint gives (coach.ts facingReraise) ---
    if (h.currentBet >= 7 * bb) {
      const go = facingReraise(decisionInput())
      if (kind === 'fold') return go === 'fold'
        ? `✓ מאמן: קיפול נכון — מול העלאה חוזרת ${plain} כבר לא מספיק חזקה, ושמרת את הצ׳יפים ליד טובה יותר.`
        : `✗ מאמן: חבל לקפל — ${plain} היא מהידיים הכי חזקות שיש, גם מול העלאה חוזרת.`
      if (go === 'fold') return `✗ מאמן: המהלך הנכון הוא לקפל — מול העלאה חוזרת נשארים כמעט רק עם זוג גבוה או אס־מלך, ולא עם ${plain}.`
      if (go === 'raise') return kind === 'call'
        ? `• מאמן: אפשרי, אבל להעלות עדיף. ${plain} היא מהידיים הכי חזקות שיש, ואיתה שמים הכול.`
        : `✓ מאמן: העלאה נכונה — ${plain} היא מהידיים הכי חזקות שיש, ואיתה שמים הכול.`
      return kind === 'call'
        ? `✓ מאמן: קריאה נכונה — ${plain} מספיק חזקה להמשיך גם מול העלאה חוזרת.`
        : `• מאמן: אפשרי, אבל לשלם עדיף. ${plain} חזקה, ומי שממשיך מול עוד העלאה לרוב מחזיק זוג גבוה.`
    }
    // --- Facing a raise ---
    const raiserPos: Position = h.raises > 0 && h.currentBet >= 9 * bb ? 'early' : 'co'
    const rec = facingRaiseAction(cls, raiserPos)
    const mine = kind === 'raise' ? '3bet' : kind === 'call' ? 'call' : kind === 'fold' ? 'fold' : ''
    if (!mine) return ''
    if (mine === rec) {
      if (rec === 'fold') return `✓ מאמן: קיפול נכון — ${plain} חלשה מדי מול העלאה, ורוב הפעמים שתפגע במשהו, הוא כבר מחזיק משהו חזק יותר.`
      if (rec === 'call') return `✓ מאמן: קריאה נכונה — ${plain} מספיק טובה כדי לראות פלופ מול ההעלאה שלו, במיוחד אם תפגע חזק.`
      return `✓ מאמן: העלאה נכונה — ${plain} היא מהידיים הכי חזקות שיש, ואיתן לוקחים את ההובלה ולא רק משלמים.`
    }
    // round 7 (b): the big blind closes the action — judged against the OPENER'S range, not random hands
    if (mine === 'call' && rec === 'fold' && heroPos === 'bb' && h.raises === 1) {
      const d = bbDefence(hero.hole!, priced.call, priced.pot, raiserPos)
      if (d.ok) return `✓ מאמן: הגנה נכונה מהביג בליינד — כבר שמת 10 צ׳יפים, וצריך לנצח רק ${d.need}% מהפעמים. ${plain} מנצחת בערך ${d.eq}% מול הידיים שפותחים איתן מהמקום שלו.`
    }
    // round 7 (c): a strong hand that calls where the re-raise was best — playable, not a mistake
    if (mine === 'call' && rec === '3bet' && isStrongCaller(cls)) return `• מאמן: אפשרי, אבל להעלות עדיף. ${plain} חזקה מספיק להעלאה חוזרת, שבונה קופה ליד חזקה. גם לשלם זה לא טעות.`
    if (rec === 'fold') return `✗ מאמן: המהלך הנכון הוא לקפל — ${plain} חלשה מדי מול העלאה, ${hitLine(hero.hole!)}`
    if (rec === 'call') return `✗ מאמן: המהלך הנכון הוא לשלם ולהישאר — ${plain} מספיק טובה לראות פלופ מול ההעלאה שלו, במיוחד אם תפגע חזק.`
    return `✗ מאמן: המהלך הנכון הוא להעלות מעליו — ${plain} היא מהידיים הכי חזקות שיש, ורק לשלם איתה מבזבז את הכוח שלה.`
  }

  // The exact decision the hero is facing right now, in coach.ts terms.
  const decisionInput = (): DecisionInput => ({
    street: h.street as DecisionInput['street'],
    hole: hero.hole!,
    board: h.board,
    potBefore: priced.pot * unit, // short of chips: only what can be won, for what is left (approved by Hallel, 27.12.2026)
    toCall: priced.call * unit,
    currentBet: h.currentBet * unit,
    heroIn: hero.cRound * unit,
    pos: heroPos,
    raiserPos: h.raises > 0 && h.currentBet >= 9 * bb ? 'early' : 'co',
    limpers: h.street === 'preflop' && h.currentBet <= bb ? h.seats.filter(x => !x.isHero && !x.folded && x.acted && x.cRound === bb).length : 0,
    defendOk: defendOk(),
  })
  // round 7: the big blind facing exactly one raise, judged against the opener's range
  const defendOk = () => {
    if (!(h.street === 'preflop' && heroPos === 'bb' && h.raises === 1 && toCall > 0)) return false
    const rp = h.currentBet >= 9 * bb ? 'early' : 'co'
    const k = `${h.handNo}|${toCall}|${pot}|${rp}` // round 8: once per spot, not on every render
    if (defCache.current.key !== k) defCache.current = { key: k, ok: bbDefence(hero.hole!, priced.call, priced.pot, rp).ok }
    return defCache.current.ok
  }

  // the same decision in coachEngine terms (who is still in, who bet, how many limped)
  const ruleSpot = (kind: CoachSpot['kind'], amount?: number): CoachSpot => {
    const inRound = h.seats.reduce((t, x) => t + x.cRound, 0)
    const bettor = h.seats.find(x => !x.isHero && !x.folded && h.currentBet > 0 && x.cRound === h.currentBet)
    const raiseTo = kind === 'shove' ? hero.cRound + hero.stack : kind === 'raise' || kind === 'bet' ? (amount ?? (h.street === 'preflop' ? (h.currentBet <= bb ? 3 * bb : 9 * bb) : undefined)) : undefined
    return {
      street: h.street as CoachSpot['street'], hole: hero.hole!, board: h.board, pos: heroPos, kind, raiseTo: raiseTo === undefined ? undefined : raiseTo * unit,
      toCall: toCall * unit, currentBet: h.currentBet * unit, potStreetStart: (pot - inRound) * unit,
      limpers: h.street === 'preflop' && h.currentBet <= bb ? h.seats.filter(x => !x.isHero && !x.folded && x.acted && x.cRound === bb).length : 0,
      heroWasRaiser: h.pfr === 0,
      opponents: h.seats.filter(x => !x.isHero && !x.folded).map(x => botBaseName(x.name)),
      bettor: bettor ? botBaseName(bettor.name) : undefined,
      allIn: kind === 'shove' || (kind === 'call' && toCall >= hero.stack),
      defendOk: kind === 'call' && defendOk(),
    }
  }

  // round 9: which of the five ideas this table decision trains ("דיוק לפי רעיון" in the profile)
  const decisionIdea = (kind: string): IdeaId => {
    const [a, b] = hero.hole!
    const weakAce = (a.r === 14 || b.r === 14) && Math.min(a.r, b.r) <= 9 && a.r !== b.r
    if (h.street === 'preflop') {
      if (h.raises > 0 && h.currentBet > bb) return weakAce ? 'weakace' : 'reads'
      if (weakAce) return 'weakace'
      return kind === 'raise' ? 'raise' : 'select'
    }
    return estimateOuts([a, b], h.board).outs > 0 && h.board.length < 5 ? 'draws' : weakAce ? 'weakace' : 'reads'
  }
  // Round 11 (item 2): "צ׳ק" did not move the hand on the tester's phone. Whatever the cause, a tap must
  // always play the move: everything around it (the coach line, the leak tally, the profile, the smart
  // rules, a ladder match) runs inside try — if one of them throws on this device's data, the error is
  // kept for "הגדרות" and the move is still applied. Before, one exception there swallowed the tap.
  const act = (kind: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove', amount?: number) => {
    setSizer(null)
    heroAt.current = Date.now() // round 9: the bots' wait is counted from this tap
    const guard = <T,>(what: string, f: () => T, fallback: T): T => { try { return f() } catch (e) { recordError(e, `table ${kind}: ${what}`); console.error('[table]', what, e); return fallback } }
    const line = guard('coach', () => coachFor(kind, kind === 'raise' ? amount : undefined), '')
    // Session leak tally: classify the decision BEFORE it is applied.
    const leak = guard('leak', () => classifyLeak(decisionInput(), kind), null)
    if (leak && !cup) setLeaks(prev => ({ ...prev, [leak]: (prev[leak] ?? 0) + 1 }))
    // round 8: every table decision counts in the profile. Preflop: the coach's mark (✗ = mistake;
    // ✓ and "אפשרי, אבל…" are not). After the flop: the same leak tally the session summary uses.
    const ok = line ? !line.startsWith('✗') : !leak
    if (marks.current.hand !== h.handNo) marks.current = { hand: h.handNo, m: [] }
    marks.current.m[h.heroActs ?? 0] = !ok || leak ? 'mistake' : line.startsWith('•') ? 'fine' : 'ok'
    const graded = !cup || cup.isGraded(h.street, h.seats.filter(x => !x.out).length, hero.stack + hero.cRound, bb)
    if (graded) guard('profile', () => onDecision?.(ok, decisionIdea(kind)), undefined)
    const postLine = leak && h.street !== 'preflop' && !h.postMistake ? LEAK_TAKEAWAY[leak] : undefined
    // the smart rules this decision touches (coachEngine.ts): one bubble a hand, ≤ 2 rules in the summary
    const hits = guard('rules', () => (h.street === 'preflop' || h.street === 'flop' || h.street === 'turn' || h.street === 'river' ? ruleHits(ruleSpot(kind, amount)) : []), [] as ReturnType<typeof ruleHits>)
    if (cup) guard('cup save', () => { if (h.toAct === 0) cup.onAct({ kind, ...(amount !== undefined ? { amount } : {}) }) }, undefined)
    if (cup && graded) guard('cup', () => cup.onDecision(ok && !leak && !hits.some(x => x.kind === 'mistake')), undefined)
    if (match && hero.hole) guard('match', () => {
      const made = h.board.length ? madeHandInfo(hero.hole!, h.board) : { cat: 0, topPair: false }
      const vi = h.seats.findIndex(x => x.name === match.villain)
      const bettor = h.seats.find(x => !x.isHero && !x.folded && h.currentBet > 0 && x.cRound === h.currentBet)
      match.onDecision({
        street: h.street as MatchSpot['street'], kind, cat: made.cat, topPair: !!made.topPair,
        outs: h.board.length >= 3 && h.board.length < 5 ? estimateOuts(hero.hole!, h.board, 'boardOnly' in made && made.boardOnly).outs : 0,
        facing: toCall > 0, vsChar: !!bettor && bettor.name === match.villain, charIn: vi > 0 && !h.seats[vi].folded,
        leak: !!leak, mistake: hits.some(x => x.kind === 'mistake') || line.startsWith('✗'),
      })
    }, undefined)
    setH(prev => {
      // round 13 (item 3): a tap counts only on the player's own turn (a late second tap on "אול־אין"
      // after the hand moved on is ignored), and an action that throws never takes the screen down:
      // it is logged with the hand's state and played as the nearest safe action (call / check).
      if (!prev || prev.toAct !== 0 || prev.street === 'done' || prev.street === 'showdown') return prev
      let next: HSB
      try { next = applyAction(prev, 0, kind, cup ? undefined : line || undefined, cup ? undefined : postLine, amount) } catch (e) {
        recordError(e, `table ${kind}${amount !== undefined ? ` ${amount}` : ''}: ${JSON.stringify({ hand: prev.handNo, street: prev.street, bet: prev.currentBet, me: [prev.seats[0].stack, prev.seats[0].cRound] })}`)
        console.error('[table] action failed', e)
        const safe = prev.currentBet > prev.seats[0].cRound ? 'call' : 'check'
        try { next = applyAction(prev, 0, safe) } catch { return prev }
      }
      // table phone round (item 8): rules come only from THIS decision — the same hand, the same street
      // (a late tap that lands on the next hand / street never brings another spot's rule into the summary)
      if (cup || !hits.length || prev.handNo !== h.handNo || prev.street !== h.street) return next
      let rules = prev.handRules ?? []
      for (const x of hits) rules = addHandRule(rules, x.ruleId)
      return { ...next, handRules: rules, ruleBubble: prev.ruleBubble ?? hits[0].ruleId, ruleBubbleAct: prev.ruleBubble ? prev.ruleBubbleAct : next.heroActs }
    })
  }

  // ----- the bet / raise slider (round 3, item 18–19): after the flop the player picks the amount -----
  // shortcuts: a bet of ½, ⅔ or the whole pot; a raise of 2.5×, 3× or a pot-size raise. In chips,
  // steps of 10 (₪1 at ₪50 stakes). Reaching all the chips is an all-in.
  const sizeSig = `${h.handNo}|${h.street}|${h.currentBet}`
  const allChipsTo = hero.cRound + hero.stack
  // phone screens 2026-12-09: a raise above what anyone left in the hand can pay changes nothing (with 520
  // against Ron's last 135, "העלאה ל־520 · אול־אין" was offered). The top of the slider is the most the
  // biggest live stack can match; past it the extra chips would only come back.
  const coverers = h.seats.filter(x => !x.isHero && !x.folded && !x.allin && x.stack > 0)
  const coverSeat = coverers.length ? coverers.reduce((a, b) => (b.cRound + b.stack > a.cRound + a.stack ? b : a)) : null
  const coverTo = coverSeat ? coverSeat.cRound + coverSeat.stack : 0
  const maxTo = Math.min(allChipsTo, Math.max(Math.min(allChipsTo, minRaiseTo(h)), coverTo))
  const capped = maxTo < allChipsTo
  const minTo = Math.min(maxTo, minRaiseTo(h))
  // round 6: the last step of the slider is always "all your chips" (235 is reachable, not just 230)
  const rangeTop = minTo + Math.ceil((maxTo - minTo) / 10) * 10
  const r10 = (x: number) => Math.min(maxTo, Math.max(minTo, Math.round(x / 10) * 10))
  const facingBet = toCall > 0
  // before the flop (the owner's call, 2026-12-05): the raise is picked too. Nobody raised: 3 big
  // blinds and 1 more per player who only called (PRE-05). Facing a raise: 3 times it and 1–2 big blinds per caller (PRE-06).
  const pre = h.street === 'preflop'
  const preUnraised = pre && h.currentBet <= bb
  const limpers = preUnraised ? h.seats.filter(x => !x.isHero && !x.folded && x.acted && x.cRound === bb).length : 0
  const preCallers = pre && !preUnraised ? Math.max(0, h.seats.filter(x => !x.isHero && !x.folded && x.cRound === h.currentBet).length - 1) : 0
  const preDefault = preUnraised ? r10(3 * bb + bb * limpers) : r10(h.currentBet * 3 + 1.5 * bb * preCallers)
  const rawShortcuts: { label: string; to: number }[] = preUnraised
    ? [{ label: 'פי 3', to: r10(3 * bb) }, { label: 'פי 4', to: r10(4 * bb) }, { label: 'קופה', to: r10(h.currentBet + pot + toCall) }]
    : facingBet
      ? [{ label: 'פי 2.5', to: r10(h.currentBet * 2.5) }, { label: 'פי 3', to: r10(h.currentBet * 3) }, { label: 'קופה', to: r10(h.currentBet + pot + toCall) }]
      : [{ label: '½ קופה', to: r10(pot / 2) }, { label: '⅔ קופה', to: r10((pot * 2) / 3) }, { label: 'קופה', to: r10(pot) }]
  // two chips that land on the same amount (3× and the pot both past the cap) were both lit: the ones that
  // reach the top become ONE chip that says what it does
  const topLabel = capped && coverSeat ? `${coverSeat.name} באול־אין` : 'אול־אין'
  const sizeShortcuts = [
    ...rawShortcuts.filter(c => c.to < maxTo).filter((c, i, a) => a.findIndex(x => x.to === c.to) === i),
    ...(rawShortcuts.some(c => c.to >= maxTo) ? [{ label: topLabel, to: maxTo }] : []),
  ]
  const capTip = capped && coverSeat ? `ל${coverSeat.name} נשארו רק ${N.chip(coverSeat.stack)}. העלאה מעל ${maxTo} לא משנה כלום: הוא לא יכול לשלם יותר.` : ''
  const sizeTip0 = preUnraised && limpers > 0
    ? `${limpers === 1 ? 'שחקן אחד נכנס' : `${limpers} שחקנים נכנסו`} בלי להעלות: מעלים ל־${preDefault}, פי 3 מההימור הגדול ועוד ${N.chip(bb)} על כל אחד.`
    : pre && preCallers > 0 ? `${preCallers === 1 ? 'שחקן אחד שילם' : `${preCallers} שחקנים שילמו`} את ההעלאה: מעלים ל־${preDefault}: פי 3 מ־${h.currentBet}, ועוד בערך ${N.chip(1.5 * bb)} על כל מי ששילם.` : ''
  const sizeTip = capTip || sizeTip0
  const sizing = sizer && sizer.sig === sizeSig ? sizer.to : null
  const canSize = hero.stack > toCall && (maxTo > minTo || capped) && maxTo > h.currentBet && coverTo > h.currentBet && (!pre || h.currentBet <= 3 * bb)
  const openSizer = () => {
    setSizer({ sig: sizeSig, to: pre ? preDefault : facingBet ? r10(h.currentBet * 3) : r10(pot / 2) })
    // a short phone: bring the confirm button into view (the screen scrolls while sizing)
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.sizer-go')?.scrollIntoView?.({ block: 'nearest' })))
  }
  const confirmSize = (to: number) => (to >= allChipsTo ? act('shove') : act(facingBet || pre ? 'raise' : 'bet', to))
  const sizeIsTop = (to: number) => to >= maxTo
  const topWord = capped && coverSeat ? `${coverSeat.name} באול־אין` : 'אול־אין'

  // "מה המאמן אומר?" — a training wheel for THIS exact spot, any street.
  const hintSig = `${h.handNo}|${h.street}|${h.currentBet}|${hero.cRound}|${pot}`
  const showHint = () => setHintHand(h.handNo)
  // table phone round: the advice exists only on your turn — after the hand ends before the flop (no board)
  // the postflop advice crashed the screen ("משהו השתבש") once "מה המאמן אומר?" had been opened
  const hint = hintHand === h.handNo && heroTurn ? { sig: hintSig, ...coachAdvice(decisionInput()) } : null

  const handOver = h.street === 'done' || h.street === 'showdown'

  // ----- plain-language status line: what is happening right now -----
  // round 5: the street's name shows once, in the title; the status line only says what it means
  const streetHe: Record<Street, string> = {
    preflop: 'עוד לא יצאו קלפים ללוח',
    flop: 'שלושת הקלפים הראשונים על הלוח',
    turn: 'הקלף הרביעי על הלוח',
    river: 'הקלף האחרון על הלוח',
    showdown: 'מראים קלפים', done: 'היד נגמרה',
  }
  const statusNodes = (): ReactNode[] => {
    if (handOver || !hero.hole) return []
    const parts: ReactNode[] = []
    // after the player folds: only who is still playing (round 3 — it kept saying "יש לך כרגע…")
    if (hero.folded) {
      const others = h.seats.filter(s => !s.isHero && !s.folded).map(s => s.name)
      parts.push(others.length > 1 ? `קיפלת. היד ממשיכה בין ${namesHe(others)}.` : 'קיפלת. היד נגמרת.')
      return parts
    }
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
      parts.push(`יש לך כרגע: ${describeHeroHand(hero.hole, h.board)}. `)
      // weak-kicker warning: pair of the board's top card, low second card
      const topRank = Math.max(...h.board.map(c => c.r))
      const other = hero.hole.find(c => c.r !== topRank)
      if (!cup && sc[0] === 1 && sc[1] === topRank && hero.hole.some(c => c.r === topRank) && other && other.r <= 9) {
        parts.push(`שים לב: הקלף השני שלך חלש (${RANK_HE[other.r]}) — אם למישהו יש אותו זוג עם קלף שני גבוה יותר, הוא מנצח אותך. `)
      }
    }
    const stillIn = h.seats.filter(s => !s.isHero && !s.folded).map(s => s.name)
    if (stillIn.length > 0) parts.push(`עוד ביד: ${namesHe(stillIn)}. `)
    const raised = h.seats.filter(s => !s.isHero && !s.folded && (s.last.includes('העלה') || s.last.includes('הימר')))
    if (raised.length > 0) parts.push(`${namesHe(raised.map(s => s.name))} ${raised.length > 1 ? 'הימרו או העלו' : raised[0].last.includes('העלה') ? 'העלה' : 'הימר'} בסיבוב הזה. `)
    if (heroTurn) parts.push(toCall > 0 ? `עכשיו תורך: כדי להישאר ביד צריך לשים עוד ${N.chip(toCall)}${ils(toCall)}.` : 'עכשיו תורך: אף אחד לא הימר, אז אפשר לעשות צ׳ק בחינם.')
    else if (h.toAct !== null) parts.push(`עכשיו תורו של ${h.seats[h.toAct].name}.`)
    return parts
  }

  // table phone round: the seats sit in a grid (top: 2 and 3; bottom: 1, you, 4) — no x/y points any more
  const AVATAR = ['#c9a14a', '#b3271d', '#1f4fa8', '#13734f', '#7a3a9a']
  const POS_SHORT: Record<Position, string> = { early: 'עמדה מוקדמת', mp: 'אמצע', co: 'לפני הכפתור', btn: 'הכפתור', sb: 'סמול בליינד', bb: 'ביג בליינד' }
  // round 13 addendum (item 5): when the hand is over, only the dealer and the blinds keep their tag —
  // "ראשון לדבר" / "אמצע" / "לפני הכפתור" are about acting, and there is nothing left to act on
  // round 14 (item 4): a separator is never a flex item of its own (a copy read "דני , 490 צ׳יפים , סמול"):
  // each comma / full stop sits at the end of the text before it
  const posShown = (p: Position) => !(handOver && p !== 'btn' && p !== 'sb' && p !== 'bb')
  const plate = (name: string, stack: number, p: Position, end: string) => (
    <div className="gt-plate">
      <span className="nm">{name}<Sep /></span>
      {' '}<span className="st">{N.chip(stack)}<Sep t={posShown(p) ? ', ' : end} /></span>
      {posShown(p) && <>{' '}<span className="gt-pos">{POS_SHORT[p]}<Sep t={end} /></span></>}
    </div>
  )
  const actKind = (t: string) => t.includes('חובה') ? 'blind' : t.includes('קיפל') ? 'fold' : t.includes('אול־אין') ? 'allin' : (t.includes('העלה') || t.includes('הימר')) ? 'raise' : (t.includes('שילם') || t.includes('השלים')) ? 'call' : 'check'
  // round 8: a winner is someone who won a contested pot — not anyone whose stack grew (an uncalled
  // bet that came back is not a win)
  const isWinner = (i: number) => handOver && (h.potsWon ? h.potsWon.some(p => p.winners.includes(i)) : h.seats[i].stack > (handStart.current.stacks[i] ?? Infinity))
  const waitingFor = !handOver && h.toAct !== null && h.toAct !== 0 ? h.seats[h.toAct].name : null
  // table phone round (items 1, 7): the showdown names, with the kickers when two hands share a name
  const labels = h.street === 'showdown' ? showdownLabels(h.seats.map(x => (x.folded ? null : x.hole)), h.board) : []
  const winnerTags = h.street === 'showdown' ? h.seats.map((x, i) => ({ i, name: x.name, hand: labels[i] })).filter(w => w.hand && isWinner(w.i)) as { i: number; name: string; hand: string }[] : []
  // a bot under a spare name keeps the face of the player it stands for; the watchers of a match keep their letter
  const faceName = (name: string) => (hasFace(name) || match ? name : botBaseName(name))
  const oppSeat = (i: number) => {
    const s = h.seats[i]
    if (!s || s.isHero) return null
    const acting = h.toAct === i && !handOver
    if (s.out) return (
      <div key={i} role="group" className={`gt-seat seat seat-${i} out`}>
        <div className="gt-oppcards" />
        {' '}<div className="gt-hud"><div className="gt-avatar" aria-hidden="true" data-initial=""><SeatFace seat={faceName(s.name)} face="defeated" /></div>{' '}<div className="gt-plate"><span className="nm">{s.name}<Sep /></span>{' '}<span className="st">{S.table.out}</span></div></div>
        {' '}<div className="gt-acts" />
      </div>
    )
    return (
      <div key={i} role="group" className={`gt-seat seat seat-${i}${s.folded ? ' folded' : ''}${acting ? ' acting' : ''}${isWinner(i) ? ' winner' : ''}`}>
        <div className="gt-oppcards" dir="ltr">
          {s.hole && !s.folded && (handOver
            ? s.hole.map((c, k) => <CardView key={k} c={c} small />)
            : <><span className="pcard small back" role="img" aria-label={S.cards.faceDown} /><span className="pcard small back" role="img" aria-label={S.cards.faceDown} /></>)}
        </div>
        {' '}<div className="gt-hud">
          <div className="gt-avatar" aria-hidden="true" data-initial={hasFace(faceName(s.name)) ? '' : s.name.slice(0, 1)} style={{ ['--av' as string]: AVATAR[i % AVATAR.length] }}><SeatFace seat={faceName(s.name)} face={isWinner(i) ? 'smile' : s.folded ? 'sour' : 'calm'} /></div>
          {i === h.button && <span className="gt-dealer" title="הכפתור" role="img" aria-label="הכפתור" />}
          {' '}{plate(`${s.name}${s.allin && !s.folded && !(handOver && s.stack > 0) ? ' · אול־אין' : ''}`, s.stack, seatPos(h, i), '. ')}
        </div>
        {/* round 14 (item 4): each seat is its own unit for a reader; its last move is apart from the plate */}
        {' '}<div className="gt-acts">
          {h.street === 'showdown' && s.hole && !s.folded
            ? (isWinner(i) ? null : <div className="gt-badge k-hand"><HandLabel text={labels[i] ?? playedHand(s.hole, h.board)} /></div>)
            : isWinner(i)
            ? <div className="gt-badge k-win">זוכה</div>
            : acting ? <div className="gt-badge k-think">חושב…</div>
            : s.last ? <div key={s.last} className={`gt-badge k-${actKind(s.last)}`}>{money(s.last)}</div> : null}
          {s.cRound > 0 && <>{' '}<div key={`bet-${h.handNo}-${h.street}-${i}`} className="gt-bet bet-spot" aria-hidden="true"><ChipStack amount={s.cRound} />{' '}<span className="bet-amt">{s.cRound}</span></div></>}
        </div>
      </div>
    )
  }

  return (
    <div className={`game-screen${handOver ? ' over' : ''}${heroTurn && sizing !== null ? ' sizing' : ''}`} role="dialog" aria-label="שולחן אימון">
      <div className="gt-top">
        <button className="x-btn" onClick={() => (match ? match.onExit() : cup ? cup.onExit() : setSeated(false))} aria-label="יציאה מהשולחן"><IconClose size={20} /></button>
        {' '}<div className="gt-title" role="group" aria-label={cup ? `${cup.title}, יד ${h.handNo}, ${STREET_TITLE[h.street]}` : match ? `${match.title}, יד ${Math.min(match.handNo, match.of)} מתוך ${match.of}, ${STREET_TITLE[h.street]}` : goal ? `אתגר היחידה, ${Math.min(goal.done, goal.of)} מתוך ${goal.of} ידיים מלאות` : `שולחן אימון, יד ${h.handNo}, ${STREET_TITLE[h.street]}`}>{cup ? <>{cup.title} <span>יד {h.handNo} · {STREET_TITLE[h.street]}</span></> : match ? <>{match.title} <span>· יד {Math.min(match.handNo, match.of)}/{match.of} · {STREET_TITLE[h.street]}</span></> : goal ? <>אתגר היחידה <span>· {Math.min(goal.done, goal.of)}/{goal.of} ידיים מלאות</span></> : <>שולחן אימון <span>· יד {h.handNo} · {STREET_TITLE[h.street]}</span></>}</div>
        {' '}{sound && <button className="icon-btn gt-sound" onClick={sound.toggle} aria-pressed={sound.on} aria-label={sound.on ? 'השתקת צלילים' : 'הפעלת צלילים'}>{sound.on ? <IconSpeaker size={19} /> : <IconMute size={19} />}</button>}
        <button className="gt-chipbtn" onClick={() => setShowLog(true)}>היסטוריה</button>
      </div>

      {match?.strip ?? cup?.strip}
      <div className="table-wrap gt-table-area">
        <div className="gt-table" aria-hidden="true"><div className="gt-felt"><span className="gt-mark"><BrandMark size={64} /></span></div></div>
        {/* table phone round (item 1): the felt is a grid, not absolute points — top seats, the board with a
            FIXED zone under it (the pot banner, the winners, your odds), then a side seat, you, a side seat.
            Each seat carries its own bet, badge and dealer button, so nothing can sit on anyone's text. */}
        <div className="gt-grid">
          <div className="gt-row gt-row-top">{oppSeat(2)}{oppSeat(3)}</div>
          <div className="gt-center" key={`c-${h.handNo}`}>
            <div className="board" dir="ltr">
              {h.board.map((c, k) => <CardView key={`${h.handNo}-${k}`} c={c} />)}
              {Array.from({ length: 5 - h.board.length }, (_, k) => <span key={`slot-${k}`} className="card-slot" aria-hidden="true" />)}
            </div>
            {' '}<div className="gt-zone">
              {handOver && pot === 0
                ? <div className="pot-line won">{potLine(h.seats, h.potsWon ?? [], c => (cup ? N.chip(c) : `${c} צ׳יפים, ${shekel(c / 10)}`)).split(' · ').map((l, k) => <Fragment key={k}>{k > 0 && <Sep t=" · " />}<span className="pot-part">{l}</span></Fragment>)}</div>
                : <div className="pot-line" key={`pot-${pot}`}><ChipStack amount={pot} />{' '}<span>קופה: {pot} צ׳יפים{ils(pot)}</span></div>}
              {h.street === 'showdown' && winnerTags.length > 0 && <>{' '}<ul className="gt-winners">{winnerTags.map(w => <li key={w.i} className="gt-badge k-win gt-win-tag">{w.name} · זוכה · <HandLabel text={w.hand} /></li>)}</ul></>}
            </div>
          </div>
          <div className="gt-row gt-row-bottom">
            {oppSeat(1)}
            {/* you: your bet, your cards, your plate */}
            <div role="group" className={`gt-hero seat hero${hero.folded ? ' folded' : ''}${heroTurn ? ' acting' : ''}${isWinner(0) ? ' winner' : ''}`}>
              {hero.cRound > 0 && <div key={`bet-${h.handNo}-${h.street}-0`} className="gt-bet bet-spot" aria-hidden="true"><ChipStack amount={hero.cRound} />{' '}<span className="bet-amt">{hero.cRound}</span></div>}
              <div className="gt-hero-cards" dir="ltr">
                {hero.hole && !hero.folded && hero.hole.map((c, k) => <CardView key={k} c={c} />)}
              </div>
              <Sep t=". " />{' '}<div className="gt-hero-row">
                {plate(`אתה${hero.allin && !hero.folded && !(handOver && hero.stack > 0) ? ' · אול־אין' : ''}`, hero.stack, heroPos, '')}
                {' '}<HeroStacks chips={hero.stack} />
                {h.button === 0 && <>{' '}<span className="gt-dealer gt-dealer-hero" title="הכפתור" role="img" aria-label="הכפתור" /></>}
              </div>
              {h.street === 'showdown' && hero.hole && !hero.folded && !isWinner(0) && <>{' '}<div className="gt-badge k-hand"><HandLabel text={labels[0] ?? playedHand(hero.hole, h.board)} /></div></>}
            </div>
            {oppSeat(4)}
          </div>
        </div>
      </div>

      {/* table phone round addendum (P0): under the table, ONE column — a status line and one coach card for
          this decision (your chance and the price inside it). Nothing floats; a card that opens pushes the rest
          down. Rule cards wait for the end of the hand. */}
      {/* in a cup the coach is silent, and the chance to win IS his answer: no coach card at all */}
      <div className="gt-info" tabIndex={0} aria-label={S.table.infoArea}>
        {!handOver && (
          <div className="gt-statusbar">
            <button type="button" className={`status-line${infoOpen ? ' open' : ''}`} onClick={() => setInfoOpen(o => !o)} aria-expanded={infoOpen}><span className="gt-status-text">{heroTurn && <b className="gt-seatpos">המקום שלך: {heroPos === 'early' ? (h.seats.every((x, i) => i === 0 || !x.acted) ? 'ראשון לדבר' : 'עמדה מוקדמת') : cup ? S.table.cupSeat(heroPos, h.seats.filter(x => !x.out).length === 2, Math.min(hero.inv ?? hero.cRound, heroPos === 'sb' ? bb / 2 : bb)) : money(POSITION_HE[heroPos])}. </b>}{statusNodes().map((n, k) => <Fragment key={k}>{typeof n === 'string' ? <WithCodes text={n} /> : n}</Fragment>)}</span>{' '}<Sep t=" " /><span className="gt-more">{infoOpen ? S.table.less : S.table.more}</span></button>
            {heroTurn && !cup && <>{' '}<button className="why-btn" onClick={() => setWhyOpen(true)} aria-haspopup="dialog">למה?</button></>}
          </div>
        )}
        {' '}{!handOver && !cup && (heroTurn || (hero.hole && !hero.folded) || h.coach) && (
          <section className="gt-coachcard" aria-label="המאמן">
            {hero.hole && !hero.folded && (
              <div className="gt-odds-tag">
                <span className="ot-hand"><HandLabel text={h.board.length ? describeHeroHand(hero.hole, h.board) : handPlain(hero.hole[0], hero.hole[1]).split(',')[0]} />{' · '}</span>
                {vsRange !== null && raiser !== null
                  ? <span className="ot-pct" title="מול הידיים שהוא מעלה איתן מהמקום שלו — בלי להציץ בקלפים שלו"><b>{vsRange}%</b> לנצח{heroTurn && needPct !== null && <> · צריך <b>{needPct}%</b></>}{' '}<small className="ot-vs">{`(מול טווח ההעלאה של ${h.seats[raiser].name})`}</small></span>
                  : winPct !== null && <span className="ot-pct" title="מול ידיים מקריות של מי שעוד ביד — בלי להציץ בקלפים שלהם"><b>{winPct}%</b> לנצח{heroTurn && needPct !== null && <> · צריך <b>{needPct}%</b></>}{' '}<small className="ot-vs">{oppsIn === 1 ? '(מול יד אקראית)' : `(מול ${oppsIn} ידיים אקראיות · ממוצע לשחקן ${Math.round(100 / (oppsIn + 1))}%)`}</small></span>}
              </div>
            )}
            {heroTurn && <>{' '}<div className="gt-coachbtns">{!(hint && hint.sig === hintSig) && <><button className="hint-btn" onClick={showHint}>מה המאמן אומר?</button>{' '}</>}<button type="button" className="hint-btn nums-btn" onClick={() => setNumbersOpen(true)} aria-haspopup="dialog">{S.pro.numbers}</button></div></>}
            {heroTurn && hint && hint.sig === hintSig && <>{' '}<div className="hint-panel">המאמן אומר: <b><WithCodes text={money(hint.action)} /></b> — <WithCodes text={money(hint.why)} />{priced.short && <><Sep t=" " />{' '}<span className="hint-short">{S.pro.shortPot}</span></>}{/^קיפול/.test(hint.action) && vsRange !== null && needPct !== null && vsRange >= needPct && <><Sep t=" " />{' '}<span className="hint-why-fold">{foldDespite(vsRange, needPct, behind)}</span></>}</div></>}
            {!heroTurn && h.coach && <>{' '}<button type="button" className={`feedback gt-coach${coachOpen ? ' open' : ''}`} onClick={() => setCoachOpen(o => !o)} aria-expanded={coachOpen}><span className="gt-status-text"><MarkText text={money(h.coach)} /></span>{' '}<Sep t=" " /><span className="gt-more">{coachOpen ? S.table.less : S.table.more}</span></button></>}
          </section>
        )}
        {' '}{handOver && h.coach && <button type="button" className={`feedback gt-coach${coachOpen ? ' open' : ''}`} onClick={() => setCoachOpen(o => !o)} aria-expanded={coachOpen}><span className="gt-status-text"><MarkText text={money(h.coach)} /></span>{' '}<Sep t=" " /><span className="gt-more">{coachOpen ? S.table.less : S.table.more}</span></button>}
        {handOver && h.ruleBubble && RULE_BY_ID[h.ruleBubble] && !(h.handRules ?? []).slice(0, 2).includes(h.ruleBubble) && <RuleBubble key={`${h.handNo}-${h.ruleBubble}`} id={h.ruleBubble} />}
        {handOver && <div className="result-banner"><WithCodes text={money(h.result)} /><Sep t=" " /></div>}
        {handOver && !cup && !countsAsFullHand(h as HSB) && <p className="hand-count-note">{h.heroFoldedAt === 'preflop' ? S.table.notCountedFolded : S.table.notCounted}</p>}
        {handOver && !cup && countsAsFullHand(h as HSB) && paidShown > 1 && <><p className="hand-count-note chips-run">{`+${COINS.perHand} צ׳יפים לחנות על היד · מהשולחן בביקור הזה: ${paidShown * COINS.perHand}.`}</p>{' '}</>}
        {handOver && h.postMistake && <div className="lesson-line"><Sep t=" " />מה למדנו מהיד הזאת: {money(h.postMistake)}</div>}
        {handOver && h.mistake && <div className="lesson-line"><Sep t=" " />מה למדנו מהיד הזאת: {money(h.mistake.replace(/^✗ מאמן: /, ''))}</div>}
        {handOver && (h.handRules?.length ?? 0) > 0 && (
          <div className="lesson-line rule-summary"><b><Sep t=" " />כללים מהיד הזאת<Sep t=": " /></b>{' '}<ul>{h.handRules!.slice(0, 2).map(id => <li key={id}>{RULE_BY_ID[id].title}{' — '}{money(RULE_BY_ID[id].rule)}</li>)}</ul></div>
        )}
      </div>

      <div className="gt-dock">
        {heroTurn && hero.hole && sizing === null && (() => {
          const odds = tableOdds(hero.hole, h.board, toCall > 0 ? callAmt : undefined, priced.pot)
          const made = madeHandLine(hero.hole, h.board) // round 12 (item 3): a made hand is not a draw
          const pair = made ? null : ownPairWithBoard(hero.hole, h.board)
          const toEnd = pair ? pairToEnd(hero.hole, h.board) : null
          return (
            <div className="dock-meta gt-odds">
              {/* round 12 (items 5, 6): the pieces are joined by a real ". " for the reader, and none ends on a dangling comma */}
              {[
                <span key="price">{toCall > 0 ? callIsAllIn ? <>כדי להישאר ביד: <b>כל ה־{callAmt} שלך{ils(callAmt)}</b>{!cup && odds.price != null && <> · צריך לנצח <b>{odds.price}%</b></>}</> : <>כדי להישאר ביד: <b>{toCall}{ils(toCall)}</b>{!cup && odds.price != null && <> · צריך לנצח <b>{odds.price}%</b></>}</> : 'אין הימור מולך'}</span>,
                made ? <span key="made" className="odds-made"><WithCodes text={made} /></span> : null,
                // round 13 (item 5): one pair of your own — the hand you have, then its chance to get better by the end
                !made && pair ? <span key="pair" className="odds-made"><WithCodes text={pair} />{!cup && toEnd !== null && <> · עד הסוף <b>{toEnd}%</b></>}</span> : null,
                !cup && odds.improveNext !== null && !made && !pair ? <span key="imp" className="odds-improve">סיכוי לשפר: <b>{odds.improveNext}%</b>{odds.improveRiver !== null && <> · עד הסוף <b>{odds.improveRiver}%</b></>}</span> : null,
                (() => { const w = cup ? null : boardWarning(hero.hole, h.board, winPct); return w ? <span key="warn" className="odds-warn"><WithCodes text={w} /></span> : null })(),
              ].filter(Boolean).map((el, i) => <Fragment key={i}>{i > 0 && <><Sep t=". " />{' '}</>}{el}</Fragment>)}
            </div>
          )
        })()}
        {heroTurn && sizing !== null && (
          <div className="actions gt-sizer" role="group" aria-label={facingBet || pre ? 'גודל ההעלאה' : 'גודל ההימור'}>
            {sizeTip && <div className="sizer-tip">{sizeTip}</div>}
            <div className="sizer-amount" aria-live="polite">{facingBet || pre ? 'העלאה ל־' : 'הימור של '}<b className="num">{sizing}</b>{ils(sizing)}{sizeIsTop(sizing) ? <> · {topWord}</> : null}</div>
            {' '}<div className="sizer-chips" dir="ltr">
              {sizeShortcuts.map(c => <button key={c.label} type="button" className={`chip-opt${sizing === c.to ? ' on' : ''}`} aria-pressed={sizing === c.to} onClick={() => { setSizer({ sig: sizeSig, to: c.to }); play('chip') }}>{c.label}</button>)}
            </div>
            {' '}<input className="gt-bet-range" type="range" dir="ltr" min={minTo} max={rangeTop} step={10} value={Math.min(sizing, rangeTop)}
              aria-label={facingBet || pre ? 'להעלות ל־' : 'להמר'} aria-valuetext={`${sizing} צ׳יפים`}
              onChange={e => setSizer({ sig: sizeSig, to: Math.min(maxTo, Number(e.target.value)) })} />
            {' '}<div className="sizer-btns">
              <button type="button" className="check" onClick={() => setSizer(null)}>ביטול</button>
              {' '}<button type="button" className="raise sizer-go" onClick={() => confirmSize(sizing)}>{sizing >= allChipsTo ? `אול־אין ${allChipsTo}` : facingBet || pre ? `העלאה ל־${sizing}` : `הימור ${sizing}`}</button>
            </div>
          </div>
        )}
        {' '}{heroTurn && sizing === null && (
          <div className="actions">
            {toCall > 0 && <button className="fold" onClick={() => act('fold')}>קיפול{' '}<Sep t=" " /><small className="btn-cap">לוותר על היד הזאת</small></button>}
            {toCall === 0 && <button className="check" onClick={() => act('check')}>צ׳ק{' '}<Sep t=" " /><small className="btn-cap">לדלג — לא שם כסף</small></button>}
            {/* table-phone verify (2026-12-08): facing a bet bigger than your stack, calling IS the all-in for what you have — say so, and don't show a second all-in button for the same move */}
            {toCall > 0 && !callIsAllIn && <button className="call" onClick={() => act('call')}>קריאה ({toCall}){' '}<Sep t=" " /><small className="btn-cap">להשלים ל־{h.currentBet} ולהישאר ביד</small></button>}
            {toCall > 0 && callIsAllIn && <button className="call allin-call" onClick={() => act('call')}>קריאה באול־אין ({hero.stack}){' '}<Sep t=" " /><small className="btn-cap">כל ה־{hero.stack} שלך נכנסים, ונשארים ביד עד הסוף</small></button>}
            {toCall === 0 && h.street === 'preflop' && hero.cRound < bb && !cup && <button className="call" onClick={() => act('call')}>רק להשלים ל־10 ({shekel(1)}){' '}<Sep t=" " /><small className="btn-cap">רק להשלים, בלי להעלות</small></button>}
            {canSize && pre && <button className="raise" onClick={openSizer}>העלאה…{' '}<Sep t=" " /><small className="btn-cap">{preUnraised ? 'לבחור לכמה להעלות' : 'להעלות מעל ההימור שלו'}</small></button>}
            {canSize && !pre && !facingBet && <button className="raise" onClick={openSizer}>הימור…{' '}<Sep t=" " /><small className="btn-cap">לבחור כמה להמר</small></button>}
            {canSize && !pre && facingBet && <button className="raise" onClick={openSizer}>העלאה…{' '}<Sep t=" " /><small className="btn-cap">פי 2.5 עד 3 מההימור שלו</small></button>}
            {!callIsAllIn && (h.street !== 'preflop' || hero.stack <= 20 * bb) && hero.stack > 0 && <button className="allin" onClick={() => act('shove')}>אול־אין ({hero.stack}){' '}<Sep t=" " /><small className="btn-cap">כל הצ׳יפים שלך נכנסים לקופה</small></button>}
          </div>
        )}
        {' '}{waitingFor && <div className="gt-waiting">{waitingFor} חושב…</div>}
        {handOver && (
          <div className={`actions${cup || hero.stack >= 10 ? '' : ' rebuy-panel'}`}>
            {cup ? <button className="raise" onClick={cup.over ? cup.onExit : start}>{cup.over ? S.table.cupResult : 'יד הבאה'}</button> : hero.stack >= 10
              ? match?.over ? <button className="raise" onClick={match.onExit}>לתוצאה של המשחקון</button> : <>{rec && rec.no === h.handNo && !match && <button className="review-btn" onClick={() => setReviewOpen(true)}>{S.pro.analyse}</button>}{' '}<button className="raise" onClick={start}>יד הבאה</button></>
              : <>
                  {/* round 5: the main button says what happens, and the count of entries tonight sits next to it */}
                  {/* round 13 addendum (items 1, 2): the line above, the button full width under it. Past the
                      budget the practice goes on, but the count never reads "4 מתוך 3" */}
                  <span className="rebuy-count">{entriesLine(1 + rebuys)}</span>
                  {' '}<button className="raise rebuy-btn" onClick={() => { setRebuys(r => r + 1); setH(prev => { if (!prev) return prev; const p = { ...prev, seats: prev.seats.map((s, i) => i === 0 ? { ...s, stack: 500 } : s) }; return p }) }}>חוזרים לשולחן עם 500 צ׳יפים (כסף דמיוני)</button>
                </>}
          </div>
        )}
      </div>

      {reviewOpen && rec && handOver && (
        <Dialog className="pro-sheet" labelledBy="pro-review-h" onClose={() => setReviewOpen(false)}>
          <Suspense fallback={<div className="pro-working" role="status" aria-label={S.pro.analyse}><i aria-hidden="true" /></div>}><HandReview rec={findHand(rec.id) ?? rec} /></Suspense>
        </Dialog>
      )}
      {numbersOpen && heroTurn && !cup && hero.hole && (
        <Dialog className="pro-sheet" labelledBy="nums-h" onClose={() => setNumbersOpen(false)}>
          <Suspense fallback={null}><NumbersSheet h={h as HSB} chance={vsRange !== null && raiser !== null ? { pct: vsRange, deals: RANGE_DEALS, vs: 'raiser', name: h.seats[raiser].name, opps: oppsIn } : winPct !== null ? { pct: winPct, deals: randomDeals(h.board.length), vs: 'random', opps: oppsIn } : undefined} /></Suspense>
        </Dialog>
      )}
      {whyOpen && heroTurn && (() => {
        // the numbers of this decision: the seat, the pot odds (% and ratio) and the SPR, then the coach's reason
        const eff = Math.min(hero.stack, Math.max(0, ...h.seats.filter(x => !x.isHero && !x.folded).map(x => x.stack)))
        const lines = whyLines(whyFacts({ pos: heroPos, pot, call: toCall, stack: eff, price: priced }))
        const adv = coachAdvice(decisionInput())
        const sentences = adv.why.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 3)
        return (
          <div className="term-pop-backdrop" onClick={() => setWhyOpen(false)}>
            <div className="term-pop gt-sheet why-sheet" role="dialog" aria-label="למה?" onClick={e => e.stopPropagation()}>
              <div className="term-pop-title">למה?</div>
              {' '}<ul className="why-facts">{lines.map(l => <li key={l}>{money(l)}</li>)}</ul>
              {' '}<p className="why-text"><b>{money(adv.action)}</b>{' — '}{money(sentences.join(' '))}{priced.short && ` ${S.pro.shortPot}`}</p>
              {' '}<button className="big-btn term-pop-btn" onClick={() => setWhyOpen(false)}>חזרה למשחק</button>
            </div>
          </div>
        )
      })()}
      {showLog && (
        <div className="term-pop-backdrop" onClick={() => setShowLog(false)}>
          <div className="term-pop gt-sheet" onClick={e => e.stopPropagation()}>
            <div className="term-pop-title">היסטוריית היד</div>
            {' '}<div className="log">
              {h.log.map((l, i) => <div key={i}>{money(l)}</div>)}
              {' '}{h.coach && !h.log.includes(h.coach) && <div className="coach"><MarkText text={money(h.coach)} /></div>}
            </div>
            {' '}{(handsPlayed > 0 || Object.keys(leaks).length > 0) && leakPanel}
            <button className="big-btn term-pop-btn" onClick={() => setShowLog(false)}>חזרה למשחק</button>
          </div>
        </div>
      )}
    </div>
  )

}

// One smart-rule bubble (coachEngine.ts): the rule's title and sentence, and its reason behind "למה?".
// round 9: how many bots act, from this one, before it is the player's turn again (or the street ends)
const BOT_BUDGET_MS = 2000 // + dealing / render: the player waits ≤ 2.5 s from a tap to the next button
function botsBeforeHero(h: { seats: { isHero?: boolean; folded: boolean; allin?: boolean }[] }, from: number): number {
  let n = 0
  for (let k = 0; k < h.seats.length; k++) {
    const s = h.seats[(from + k) % h.seats.length]
    if (s.isHero) break
    if (!s.folded && !s.allin) n++
  }
  return n
}
// No coach name or picture (the owner's notes).
function RuleBubble({ id }: { id: string }) {
  const r = RULE_BY_ID[id]
  const [why, setWhy] = useState(false)
  return (
    <div className="rule-bubble" role="note">
      <div className="rb-title">{r.title}<Sep t=". " /></div>
      {' '}<div className="rb-rule">{money(r.rule)}</div>
      {' '}<button type="button" className="rb-why-btn" aria-expanded={why} onClick={() => setWhy(w => !w)}>למה?</button>
      {' '}{why && <>{' '}<div className="rb-why">{money(r.why)}</div></>}
    </div>
  )
}

