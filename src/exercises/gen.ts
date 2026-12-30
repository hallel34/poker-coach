// Exercise generators (stage 1–2, 8). Pure. Every answer is computed by the engines —
// the hand evaluator (poker.ts), the pot math and the approved spot bank (scenarios.ts) —
// never typed by hand. Each generator takes a seeded rng, so a retry is a fresh variant.
import type { CardT } from '../poker'
import { evaluate7, compareScores, newDeck, CATEGORY_HE, describeScore, cardDisplay, RANK_HE, PAIR_HE, PLURAL_HE } from '../poker'
import type { IdeaId, Scenario } from '../scenarios'
import { SCENARIOS, parseCards } from '../scenarios'
import { TERMS } from '../terms'
import { SPOT_RULES } from '../rules'
import { SPOT_LABEL } from '../skills'
import { leadSentence } from '../hebrew'
import { FACTOR } from '../stakes'
import { ALL_HANDS } from '../hands'
import type { Exercise, ExerciseType, Explanation } from './model'
import { pick, shuffled, rngFrom } from './model'

let seq = 0
const nextId = (t: string) => `${t}-${++seq}`

// ---------- shared card helpers ----------
export function deal(n: number, rng: () => number, exclude: CardT[] = []): CardT[] {
  const ex = new Set(exclude.map(c => `${c.r}${c.s}`))
  return shuffled(newDeck().filter(c => !ex.has(`${c.r}${c.s}`)), rng).slice(0, n)
}
export const sameCard = (a: CardT, b: CardT) => a.r === b.r && a.s === b.s
// all ways to choose k of n indices
export function combos(n: number, k: number): number[][] {
  const out: number[][] = []
  const rec = (start: number, acc: number[]) => {
    if (acc.length === k) { out.push(acc); return }
    for (let i = start; i < n; i++) rec(i + 1, [...acc, i])
  }
  rec(0, [])
  return out
}
// the best 5 of 7: its score, and every 5-card choice that reaches it
export function bestFive(cards: CardT[]): { score: number[]; picks: number[][] } {
  let best: number[] | null = null
  let picks: number[][] = []
  for (const c of combos(cards.length, 5)) {
    const s = evaluate7(c.map(i => cards[i]))
    const d = best ? compareScores(s, best) : 1
    if (d > 0) { best = s; picks = [c] } else if (d === 0) picks.push(c)
  }
  return { score: best!, picks }
}

// ---------- 1. build the hand ----------
export interface BuildHandPayload { hole: CardT[]; board: CardT[]; names: number[] } // names = 3 category options
export interface BuildHandAnswer { score: number[]; category: number }
export function genBuildHand(rng: () => number, want: number[] = [1, 2, 3, 4, 5, 6]): Exercise<BuildHandPayload, BuildHandAnswer> {
  for (let tries = 0; tries < 400; tries++) {
    const cards = deal(7, rng)
    const { score } = bestFive(cards)
    if (!want.includes(score[0])) continue
    const cat = score[0]
    const near = [cat - 1, cat + 1, cat - 2, cat + 2].filter(c => c >= 0 && c <= 8)
    const names = shuffled([cat, ...shuffled(near, rng).slice(0, 2)], rng)
    const hole = cards.slice(0, 2), board = cards.slice(2)
    return {
      id: nextId('build-hand'), type: 'build-hand', conceptId: 'hand-rank', difficulty: cat >= 4 ? 2 : 1,
      prompt: 'בחר את 5 הקלפים שיוצרים את היד הכי חזקה, ואז את השם שלה.',
      payload: { hole, board, names }, answer: { score, category: cat },
      explanation: {
        point: `היד הכי חזקה כאן: ${describeScore(score, hole, board)}.`,
        rule: 'בונים יד מ־5 הקלפים הכי טובים מתוך 7: שני הקלפים שלך וחמשת הקלפים שעל הלוח, בכל צירוף.',
        whenDifferent: 'לפעמים חמשת הקלפים שעל הלוח הם היד הכי טובה, ואז כל מי שנשאר מתחלק בקופה.',
      },
    }
  }
  throw new Error('no deal for build-hand')
}

// ---------- 2. who wins ----------
export interface WhoWinsPayload { board: CardT[]; a: CardT[]; b: CardT[]; names: [string, string] }
export type WhoWinsAnswer = 'a' | 'b' | 'tie'
// Round 14 (item 7): the same hand type on both sides — say which card decides. "לשניהם זוג עשיריות,
// הקלף הבא של אבי (מלך) גבוה מזה של דני (מלכה)". Null when the hand type or its own rank already decides.
const KICKER_FROM: Record<number, number> = { 0: 2, 1: 2, 2: 3, 3: 2, 5: 1, 7: 2 }
function sameName(s: number[]): string {
  switch (s[0]) {
    case 0: return `קלף גבוה ${RANK_HE[s[1]]}`
    case 1: return PAIR_HE[s[1]]
    case 2: return `שני זוגות, ${PLURAL_HE[s[1]]} ו${PLURAL_HE[s[2]]}`
    case 3: return `שלישיית ${PLURAL_HE[s[1]]}`
    case 7: return `רביעיית ${PLURAL_HE[s[1]]}`
    default: return CATEGORY_HE[s[0]]
  }
}
export function kickerLine(sa: number[], sb: number[], names: [string, string]): string | null {
  if (sa[0] !== sb[0] || !(sa[0] in KICKER_FROM)) return null
  let i = 1
  while (i < Math.max(sa.length, sb.length) && sa[i] === sb[i]) i++
  if (i >= sa.length || i < KICKER_FROM[sa[0]]) return null
  const [w, l, wn, ln] = sa[i] > sb[i] ? [sa, sb, names[0], names[1]] : [sb, sa, names[1], names[0]]
  const which = i === 1 ? 'הקלף הגבוה' : i === KICKER_FROM[sa[0]] ? 'הקלף הבא' : 'גם הקלף הבא זהה, אבל הקלף שאחריו'
  return `לשניהם ${sameName(sa)}, ${which} של ${wn} (${RANK_HE[w[i]]}) גבוה מזה של ${ln} (${RANK_HE[l[i]]})`
}
export function genWhoWins(rng: () => number): Exercise<WhoWinsPayload, WhoWinsAnswer> {
  for (let tries = 0; tries < 400; tries++) {
    const cards = deal(9, rng)
    const board = cards.slice(0, 5), a = cards.slice(5, 7), b = cards.slice(7, 9)
    // round 14: one deck — nine different cards, or this is a bug (it throws; the tests deal 10,000)
    if (new Set(cards.map(c => `${c.r}${c.s}`)).size !== 9) throw new Error(`[cards] who-wins: duplicate in ${cards.map(c => `${c.r}${c.s}`).join(' ')}`)
    const sa = evaluate7([...a, ...board]), sb = evaluate7([...b, ...board])
    const d = compareScores(sa, sb)
    // interesting: both have at least a pair, or a tie
    if (Math.min(sa[0], sb[0]) < 1 && d !== 0) continue
    if (d !== 0 && rng() < 0.15) continue
    const answer: WhoWinsAnswer = d > 0 ? 'a' : d < 0 ? 'b' : 'tie'
    const names: [string, string] = ['דני', 'אבי']
    const kick = d !== 0 ? kickerLine(sa, sb, names) : null
    const desc = `${names[0]}: ${describeScore(sa, a, board)}. ${names[1]}: ${describeScore(sb, b, board)}.${kick ? ` ${kick}.` : ''}`
    return {
      id: nextId('who-wins'), type: 'who-wins', conceptId: 'hand-compare', difficulty: sa[0] === sb[0] ? 2 : 1,
      prompt: 'מי מנצח ביד הזאת? החלק את היד המנצחת למרכז, או הקש "תיקו".',
      payload: { board, a, b, names }, answer,
      explanation: {
        point: answer === 'tie' ? `תיקו: ${desc}` : `${answer === 'a' ? names[0] : names[1]} מנצח. ${desc}`,
        rule: 'משווים את היד הטובה ביותר של כל אחד מ־5 קלפים. כשסוג היד זהה, מנצח הקלף הגבוה יותר — ואחריו הקלף הבא.',
        whenDifferent: 'אם חמשת הקלפים הטובים זהים אצל שניהם, זה תיקו והקופה מתחלקת.',
      },
    }
  }
  throw new Error('no deal for who-wins')
}

// ---------- 3. order the hands ----------
// the starting order is never already the answer (there must be something to do)
function startOrder<T extends { id: string }>(items: T[], answer: string[], rng: () => number): T[] {
  for (let k = 0; k < 20; k++) { const s = shuffled(items, rng); if (s.map(x => x.id).join() !== answer.join()) return s }
  return [...items].sort((a, b) => answer.indexOf(b.id) - answer.indexOf(a.id))
}
export interface OrderPayload { hands: { id: string; cards: CardT[] }[] } // 5-card hands
export function genOrderHands(rng: () => number, n = 4): Exercise<OrderPayload, string[]> {
  for (let tries = 0; tries < 400; tries++) {
    const hands: { id: string; cards: CardT[]; score: number[] }[] = []
    const cats = new Set<number>()
    for (let i = 0; i < 40 && hands.length < n; i++) {
      // final round (P0): the hands on screen come from ONE deck — no card shows in two hands
      const cards = deal(5, rng, hands.flatMap(h => h.cards))
      const score = evaluate7(cards)
      if (cats.has(score[0])) continue
      if (score[0] === 0 && rng() < 0.5) continue
      cats.add(score[0]); hands.push({ id: `h${i}`, cards, score })
    }
    if (hands.length < n) continue
    const order = [...hands].sort((x, y) => compareScores(y.score, x.score)).map(h => h.id)
    return {
      id: nextId('order-hands'), type: 'order-hands', conceptId: 'hand-rank', difficulty: 2,
      prompt: 'סדר את הידיים מהחזקה (למעלה) לחלשה (למטה).',
      payload: { hands: startOrder(hands.map(h => ({ id: h.id, cards: h.cards })), order, rng) }, answer: order,
      explanation: {
        point: `הסדר: ${order.map(id => CATEGORY_HE[hands.find(h => h.id === id)!.score[0]]).join(', ')}.`,
        rule: 'מהחזק לחלש: רצף בצבע, רביעייה, פול האוס, צבע, רצף, שלישייה, שני זוגות, זוג, קלף גבוה.',
        whenDifferent: 'צבע מנצח רצף: קשה יותר לקבל חמישה קלפים מאותו סמל מאשר חמישה מספרים ברצף.',
      },
    }
  }
  throw new Error('no deal for order-hands')
}

// ---------- spot bank helpers (approved content) ----------
export type ActKind = 'fold' | 'call' | 'raise'
export function actKind(label: string): ActKind | null {
  if (label.startsWith('קיפול')) return 'fold'
  if (/^(צ׳ק|קריאה|רק |לשלם|משלמ)/.test(label)) return 'call'
  if (/העלאה|הימור|אול/.test(label)) return 'raise'
  return null
}
// a spot that maps one-to-one onto fold / call-check / raise
export function swipeable(s: Scenario): boolean {
  const ks = s.actions.map(actKind)
  return !ks.includes(null) && new Set(ks).size === ks.length
}
export function amountOf(label: string): number | null {
  const m = label.match(/₪⁠?(\d+(?:\.\d+)?)/)
  return m ? Number(m[1]) : null
}
export function sizedSpot(s: Scenario): boolean {
  const c = s.actions[s.correct]
  return actKind(c) === 'raise' && amountOf(c) !== null && !/אול/.test(c)
}
function spotExplanation(s: Scenario): Explanation {
  const r = SPOT_RULES[s.type]
  return { point: leadSentence(s.why), rule: r?.rule ?? SPOT_LABEL[s.type] ?? '', whenDifferent: r?.unless }
}
function spotsFor(idea: IdeaId | undefined, types: string[] | undefined, ok: (s: Scenario) => boolean): Scenario[] {
  return SCENARIOS.filter(s => (!idea || s.idea === idea) && (!types || types.includes(s.type)) && ok(s))
}

// Round 4: "צ׳ק" only when there is nothing to pay; facing a blind or a bet the tap is a call
// ("רק ₪2, בלי להעלות" was hinted as a check). The cost, else the amount on the call label.
export function amountToCall(callLabel: string | undefined, cost: number): number {
  if (!callLabel || callLabel.startsWith('צ׳ק')) return 0
  return cost > 0 ? cost : amountOf(callLabel) ?? 0
}
export const callWord = (toCall: number): string => (toCall > 0 ? 'קריאה' : 'צ׳ק')

// ---------- 5. the decision (swipe) ----------
export interface DecisionPayload { situation: string; hero: CardT[]; board: CardT[]; pot: number; cost: number; labels: Partial<Record<ActKind, string>>; spotId: string; choices?: string[]; toCall?: number } // toCall: what the tap-to-call costs (0 = a check); choices: spots with two bets/raises — tap only
// Every amount on a card comes from ONE source: the spot's numbers in the reference game
// (₪0.50/₪1), times the player's stake factor (round 3, 2026-12-02: a ₪1/₪2 player saw ₪0.50/₪1
// pots next to ₪2 bets). The labels are already scaled when the content loads (applyStakes).
export function decisionFromSpot(s: Scenario, factor: number = FACTOR): Exercise<DecisionPayload, ActKind> {
  const labels: Partial<Record<ActKind, string>> = {}
  // a spot with two bet sizes (or a bet and an all-in) cannot map to one swipe each: a choice card
  if (!swipeable(s)) {
    return {
      id: nextId('decision'), type: 'decision', conceptId: s.type, idea: s.idea, decision: true, difficulty: 2,
      prompt: 'מה עושים? בחר את ההחלטה.',
      payload: { situation: s.situation, hero: parseCards(s.hero), board: s.board ? parseCards(s.board) : [], pot: s.pot * factor, cost: (s.cost ?? 0) * factor, labels, spotId: s.id, choices: [...s.actions] },
      answer: s.actions[s.correct] as unknown as ActKind, explanation: spotExplanation(s),
    }
  }
  s.actions.forEach(a => { labels[actKind(a)!] = a })
  const toCall = amountToCall(labels.call, (s.cost ?? 0) * factor)
  return {
    id: nextId('decision'), type: 'decision', conceptId: s.type, idea: s.idea, decision: true, difficulty: 2,
    // review 2026-12-12: a limp spot's middle button says "רק ₪1, בלי להעלות", so the prompt names that button, not "קריאה"
    prompt: `מה עושים? החלק ימינה להעלאה, שמאלה לקיפול, או הקש ל${labels.call?.startsWith('רק ') ? `"${labels.call}"` : toCall > 0 ? 'קריאה' : 'צ׳ק'}.`,
    payload: { situation: s.situation, hero: parseCards(s.hero), board: s.board ? parseCards(s.board) : [], pot: s.pot * factor, cost: (s.cost ?? 0) * factor, labels, spotId: s.id, toCall },
    answer: actKind(s.actions[s.correct])!, explanation: spotExplanation(s),
  }
}
export function genDecision(rng: () => number, idea?: IdeaId, types?: string[], avoid: string[] = []): Exercise<DecisionPayload, ActKind> {
  const pool = spotsFor(idea, types, swipeable)
  const fresh = pool.filter(s => !avoid.includes(s.id))
  return decisionFromSpot(pick(fresh.length ? fresh : pool.length ? pool : SCENARIOS.filter(swipeable), rng))
}

// ---------- 4. bet size ----------
// The right size is the approved one in the spot bank; the card accepts a band around it
// (−15% … +20%), "close" up to a further 15% of the pot.
export interface BetSizePayload { situation: string; hero: CardT[]; board: CardT[]; pot: number; cost: number; min: number; max: number; step: number; spotId: string }
export interface BetSizeAnswer { lo: number; hi: number; target: number }
export function betBand(target: number, step: number): { lo: number; hi: number } {
  const r = (x: number) => Math.round(x / step) * step
  return { lo: r(target * 0.85), hi: Math.max(r(target * 1.2), r(target * 0.85) + step) }
}
// the reference amount of the right bet: raiseTo when the spot has it, else read from the
// (already scaled) label and brought back to the reference game
export function betTargetRef(s: Scenario, factor: number = FACTOR): number {
  return s.raiseTo ?? amountOf(s.actions[s.correct])! / factor
}
export function betSizeFromSpot(s: Scenario, factor: number = FACTOR): Exercise<BetSizePayload, BetSizeAnswer> {
  const target = betTargetRef(s, factor) * factor
  const step = (target >= 10 * factor ? 1 : 0.5) * factor
  const { lo, hi } = betBand(target, step)
  const pot = s.pot * factor
  const max = Math.max(Math.ceil((pot * 1.5) / step) * step, hi * 2)
  return {
    id: nextId('bet-size'), type: 'bet-size', conceptId: s.type, idea: s.idea, decision: true, difficulty: 2,
    prompt: 'גרור את הצ׳יפים לקופה: כמה להמר כאן?',
    payload: { situation: s.situation, hero: parseCards(s.hero), board: s.board ? parseCards(s.board) : [], pot, cost: (s.cost ?? 0) * factor, min: step, max, step, spotId: s.id },
    answer: { lo, hi, target }, explanation: spotExplanation(s),
  }
}
export function genBetSize(rng: () => number, idea?: IdeaId, types?: string[], avoid: string[] = []): Exercise<BetSizePayload, BetSizeAnswer> {
  const pool = spotsFor(idea, types, sizedSpot)
  const all = pool.length ? pool : SCENARIOS.filter(sizedSpot)
  const fresh = all.filter(s => !avoid.includes(s.id))
  return betSizeFromSpot(pick(fresh.length ? fresh : all, rng))
}

// ---------- 7. match the terms ----------
export interface MatchPayload { pairs: { id: string; term: string; def: string }[]; seconds: number }
export function genMatch(rng: () => number): Exercise<MatchPayload, string[]> {
  const terms = shuffled(TERMS, rng).slice(0, 5)
  return {
    id: nextId('match-terms'), type: 'match-terms', conceptId: 'vocab', difficulty: 1,
    prompt: 'התאם כל מילה להסבר שלה.',
    payload: { pairs: terms.map(t => ({ id: t.key, term: t.label, def: t.short })), seconds: 30 }, answer: terms.map(t => t.key),
    explanation: { point: terms.map(t => `${t.label}: ${t.short}`).join('. ') + '.', rule: 'כל המילים האלה נמצאות במילון, בכלים.' },
  }
}

// ---------- 10. pot odds ----------
export interface PotOddsPayload { pot: number; call: number } // pot already includes the bet you face
export function potOddsNeed(pot: number, call: number): number { return Math.round((100 * call) / (pot + call)) }
export function genPotOdds(rng: () => number, factor: number = FACTOR): Exercise<PotOddsPayload, number> {
  const before = pick([6, 8, 10, 12, 15, 20, 24, 30, 40], rng) * factor
  const frac = pick([1 / 3, 1 / 2, 2 / 3, 3 / 4, 1], rng)
  const bet = Math.max(factor, Math.round((before * frac) / factor) * factor)
  const pot = before + bet, call = bet
  const need = potOddsNeed(pot, call)
  return {
    id: nextId('pot-odds'), type: 'pot-odds', conceptId: 'pot-odds', difficulty: 2,
    prompt: `בקופה ₪${pot}, כולל ההימור של היריב. כדי להישאר צריך לשים ₪${call}. גרור את המחוג: כמה אחוז מהפעמים צריך לנצח כדי שזה ישתלם?`,
    payload: { pot, call }, answer: need,
    explanation: {
      point: `צריך לנצח לפחות ${need}% מהפעמים: ₪${call} מתוך קופה של ₪${pot + call} אחרי שתשלם.`,
      rule: 'האחוז שצריך = מה שאתה שם, חלקי כל הקופה אחרי שתשלם.',
      whenDifferent: 'אם צפויים עוד הימורים בהמשך היד, המחיר האמיתי גבוה יותר וצריך יותר.',
    },
  }
}

// ---------- 6. find the outs ----------
export interface OutsPayload { hole: CardT[]; board: CardT[]; target: number } // target category (4 straight, 5 flush)
export function outsOf(hole: CardT[], board: CardT[], target: number): CardT[] {
  const seen = [...hole, ...board]
  const now = evaluate7(seen)
  return newDeck().filter(c => !seen.some(s => sameCard(s, c))).filter(c => {
    const s = evaluate7([...seen, c])
    if (s[0] < target || compareScores(s, now) <= 0) return false
    // the hand must use your own cards: the five shared cards alone do not make it
    return evaluate7([...board, c])[0] < target
  })
}
export function genFindOuts(rng: () => number): Exercise<OutsPayload, string[]> {
  for (let tries = 0; tries < 2000; tries++) {
    const cards = deal(6, rng)
    const hole = cards.slice(0, 2), board = cards.slice(2)
    const now = evaluate7([...hole, ...board])
    if (now[0] >= 3) continue
    for (const target of [5, 4]) {
      const outs = outsOf(hole, board, target)
      if (outs.length < 4 || outs.length > 15) continue
      const name = target === 5 ? 'צבע' : 'רצף'
      return {
        id: nextId('find-outs'), type: 'find-outs', conceptId: 'outs', difficulty: 3,
        prompt: `הקש על כל הקלפים שישלימו לך ${name} בקלף האחרון.`,
        payload: { hole, board, target }, answer: outs.map(c => `${c.r}${c.s}`),
        explanation: {
          point: `${outs.length} קלפים משלימים לך ${name}. קלף אחד לבוא: בערך ${outs.length * 2}% (כפול 2).`,
          rule: 'כלל ה־2 וה־4: מספר הקלפים שעוזרים כפול 2 = הסיכוי לקלף הבא. מהפלופ עד הסוף — כפול 4.',
          whenDifferent: 'קלף שמשלים לך יד אבל נותן ליריב יד טובה יותר לא באמת עוזר.',
        },
      }
    }
  }
  throw new Error('no deal for find-outs')
}

// ---------- 8. fill the blank ----------
export interface FillPayload { before: string; after: string; chips: string[] }
const VERBS = ['מקפלים', 'מעלים', 'משלמים', 'מהמרים']
export function genFill(rng: () => number, types?: string[]): Exercise<FillPayload, string> {
  const keys = Object.keys(SPOT_LABEL).filter(k => (!types || types.includes(k)) && VERBS.some(v => SPOT_LABEL[k].endsWith(`— ${v}`)))
  const k = pick(keys.length ? keys : Object.keys(SPOT_LABEL).filter(x => VERBS.some(v => SPOT_LABEL[x].endsWith(`— ${v}`))), rng)
  const text = SPOT_LABEL[k]
  const verb = VERBS.find(v => text.endsWith(`— ${v}`))!
  return {
    id: nextId('fill-blank'), type: 'fill-blank', conceptId: k, difficulty: 1,
    prompt: 'השלם את הכלל: גרור את המילה החסרה.',
    payload: { before: text.slice(0, text.length - verb.length), after: '', chips: shuffled(VERBS, rng) }, answer: verb,
    explanation: { point: text, rule: SPOT_RULES[k]?.rule ?? text, whenDifferent: SPOT_RULES[k]?.unless },
  }
}

// ---------- 9. seat at the table ----------
export interface SeatPayload { seats: number; button: number; ask: 'best-medium' | 'last-after-flop' | 'first-before-flop' | 'big-blind' }
const SEAT_Q: Record<SeatPayload['ask'], string> = {
  'best-medium': 'איפה הכי טוב לשבת עם יד בינונית? הקש על הכיסא.',
  'last-after-flop': 'מי מדבר אחרון אחרי הפלופ? הקש על הכיסא.',
  'first-before-flop': 'מי מדבר ראשון לפני הפלופ? הקש על הכיסא.',
  'big-blind': 'מי שם את הימור החובה הגדול? הקש על הכיסא.',
}
export function seatAnswer(p: SeatPayload): number {
  const n = p.seats
  if (p.ask === 'big-blind') return (p.button + 2) % n
  if (p.ask === 'first-before-flop') return (p.button + 3) % n
  return p.button // best seat / last to act after the flop = the button
}
export function genSeat(rng: () => number): Exercise<SeatPayload, number> {
  const payload: SeatPayload = { seats: 6, button: Math.floor(rng() * 6), ask: pick(['best-medium', 'last-after-flop', 'first-before-flop', 'big-blind'] as const, rng) }
  return {
    id: nextId('seat-pick'), type: 'seat-pick', conceptId: 'position', difficulty: 1,
    prompt: SEAT_Q[payload.ask], payload, answer: seatAnswer(payload),
    explanation: {
      point: payload.ask === 'big-blind' ? 'הימור החובה הגדול הוא שני כיסאות אחרי הכפתור.' : payload.ask === 'first-before-flop' ? 'לפני הפלופ, הראשון לדבר יושב מיד אחרי הימור החובה הגדול.' : 'הכפתור מדבר אחרון אחרי הפלופ — רואה מה כולם עשו.',
      rule: 'התור זז עם כיוון השעון. הכפתור עובר כיסא אחד בכל יד.',
      whenDifferent: 'לפני הפלופ, שני הימורי החובה מדברים אחרונים.',
    },
  }
}

// ---------- the retry: same type and concept, other cards / numbers ----------
export function variantOf(ex: Exercise, seed: number): Exercise {
  const rng = rngFrom(seed)
  const base = (e: Exercise): Exercise => ({ ...e, variantOf: ex.variantOf ?? ex.id })
  const avoid = [((ex.payload as { spotId?: string }).spotId ?? '')]
  switch (ex.type as ExerciseType) {
    case 'build-hand': return base(genBuildHand(rng))
    case 'who-wins': return base(genWhoWins(rng))
    case 'order-hands': return base(genOrderHands(rng))
    case 'decision': return base(genDecision(rng, ex.idea as IdeaId | undefined, [ex.conceptId], avoid))
    case 'bet-size': return base(genBetSize(rng, ex.idea as IdeaId | undefined, [ex.conceptId], avoid))
    case 'match-terms': return base(genMatch(rng))
    case 'pot-odds': return base(genPotOdds(rng))
    case 'find-outs': return base(genFindOuts(rng))
    case 'fill-blank': return base(genFill(rng, [ex.conceptId]))
    case 'seat-pick': return base(genSeat(rng))
    case 'spot-mistake': return base(genSpotMistake(rng, ex.idea))
    default: return base({ ...ex, id: nextId(ex.type) })
  }
}
export const cardKey = (c: CardT) => `${c.r}${c.s}`
export const cardText = (c: CardT) => cardDisplay(c)

// ---------- 12. speed round (bonus, after a lesson) ----------
// 60 seconds of preflop decisions by swipe; each right answer in a row grows the multiplier.
export const SPEED_SECONDS = 60
export function speedDeck(rng: () => number): Exercise<DecisionPayload, ActKind>[] {
  const pre = SCENARIOS.filter(s => !s.board && swipeable(s))
  // round 10: a long run never shows the same spot twice in a row (a repeat looked like a lost tap)
  const out: typeof pre = []
  while (out.length < 60) {
    const next = shuffled(pre, rng)
    if (out.length && next.length > 1 && next[0] === out[out.length - 1]) next.push(next.shift()!)
    out.push(...next)
  }
  return out.map(decisionFromSpot)
}
// round 4: ×2 after 3 in a row, ×3 after 6, ×4 after 10 (a wrong answer resets it, with a visible "המכפיל אופס")
// ×2 after 3 right in a row, ×3 after 6 (round 5: the top is ×3). Round 10: `streak` is the run
// BEFORE the answer — the 4th right answer in a row is the first one paid ×2, the 7th the first ×3,
// as the label says ("3 נכונות ברצף נותנות ×2, ו־6 נותנות ×3").
export function speedMultiplier(streak: number): number { return streak >= 6 ? 3 : streak >= 3 ? 2 : 1 }
export const SPEED_XP = 2 // per right answer, times the multiplier

// ---------- 11. spot the mistake ----------
// A bot's hand is replayed line by line from the scripted hands; at one decision the bot
// takes a wrong action. Tap "עצור!" while that line is on screen, then pick what was right.
export interface MistakePayload { title: string; lines: { text: string; mistake: boolean }[]; options: string[] }
export function genSpotMistake(rng: () => number, idea?: string): Exercise<MistakePayload, string> {
  const pool = ALL_HANDS.filter(h => (!idea || h.idea === idea) && h.decisions.some(d => d.actions.some(a => !a.correct)))
  const h = pick(pool.length ? pool : ALL_HANDS, rng)
  const k = Math.floor(rng() * h.decisions.length)
  const lines: { text: string; mistake: boolean }[] = []
  // round 13 addendum (item 7): the replay starts at the first decision's own situation. The last two
  // intro lines came first before: "עכשיו הוא העלה שוב, ל־₪3." with no "he" before it, and "יש לך אס
  // ומלכה." said twice (the situation says it again).
  const seen = new Set<string>()
  const push = (text: string, mistake: boolean) => {
    // a sentence already said is not said again
    const t = text.split(/(?<=[.!?])\s+/).filter(x => !seen.has(x.trim())).join(' ').trim()
    text.split(/(?<=[.!?])\s+/).forEach(x => seen.add(x.trim()))
    if (t || mistake) lines.push({ text: t || text, mistake })
  }
  for (let i = 0; i < k; i++) {
    const d = h.decisions[i], a = d.actions.find(x => x.correct && !x.end) ?? d.actions.find(x => !x.end)
    if (!a) break
    push(d.situation.split('\n').slice(-2).join(' '), false)
    lines.push({ text: `הבחירה: ${a.label}.`, mistake: false })
  }
  const d = h.decisions[Math.min(k, h.decisions.length - 1)]
  const wrong = pick(d.actions.filter(a => !a.correct), rng)
  const right = d.actions.find(a => a.correct)!
  push(d.situation.split('\n').slice(-2).join(' '), false)
  lines.push({ text: `הבחירה: ${wrong.label}.`, mistake: true })
  lines.push({ text: wrong.end ? 'היד נגמרת כאן.' : 'היד ממשיכה…', mistake: false })
  const r = d.type ? SPOT_RULES[d.type] : undefined
  // the move just caught as the mistake is not offered again as "what was right" (unless only one would be left)
  const left = d.actions.filter(a => a !== wrong), offered = left.length > 1 ? left : d.actions
  return {
    id: nextId('spot-mistake'), type: 'spot-mistake', conceptId: d.type ?? 'hand-play', idea: h.idea, decision: false, difficulty: 3,
    prompt: 'שחזור יד: כך שוחקה היד הזאת. לחץ "עצור!" ברגע של הטעות, ואז בחר מה היה נכון.',
    payload: { title: h.title, lines, options: shuffled(offered.map(a => a.label), rng) }, answer: right.label,
    explanation: { point: `הטעות הייתה ${wrong.label}. המהלך הנכון היה ${right.label}. ${leadSentence(right.why)}`, rule: r?.rule ?? leadSentence(wrong.why), whenDifferent: r?.unless },
  }
}
