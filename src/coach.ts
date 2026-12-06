import { money } from './stakes'
// Coach brain for the practice table: the "💡 מה המאמן אומר?" hint and the
// session leak classification. Pure functions over a small input record so
// they can be unit-tested without the table component.
//
// HONEST SCOPE: postflop logic is deliberately simple heuristics — made-hand
// category from the real 7-card evaluator, pair/kicker analysis, and a real
// outs count (every unseen card is tested with the evaluator). It does not
// read opponents, ranges or bet-sizing tells beyond "big price vs small
// price". Where no clear mistake exists, classifyLeak returns null.
import type { CardT, Position } from './poker'
import {
  evaluate7, describeScore, handClass, handPlain, inOpenRange, limpCallVerdict, isStrongCaller,
  facingRaiseAction,
} from './poker'
import { fmtILS } from './scenarios'

export type StreetName = 'preflop' | 'flop' | 'turn' | 'river'
export type ActionKind = 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove'

export interface DecisionInput {
  street: StreetName
  hole: [CardT, CardT]
  board: CardT[]
  potBefore: number // chips in the pot right now, including all bets this street
  toCall: number // chips the hero must add to call
  currentBet: number // the bet level this street (10 = just the big blind)
  heroIn: number // chips the hero already put in this street
  pos: Position
  raiserPos: Position // approximation of the raiser's position (preflop facing logic)
  limpers?: number // preflop: players who only called the big blind before the hero
  defendOk?: boolean // round 7: big blind vs one raise, the hand beats the opener's range by the price + 5%
}

// ---------- outs: test every unseen card with the real evaluator ----------
export interface OutsInfo { outs: number; makesFlush: boolean; makesStraight: boolean; kind: string }
export function estimateOuts(hole: [CardT, CardT], board: CardT[]): OutsInfo {
  const none: OutsInfo = { outs: 0, makesFlush: false, makesStraight: false, kind: '' }
  if (board.length < 3 || board.length > 4) return none // preflop, or river (nothing left to come)
  const known = [...hole, ...board]
  const curCat = evaluate7(known)[0]
  if (curCat >= 4) return none // already a straight or better — not a draw
  const used = new Set(known.map(c => `${c.r}${c.s}`))
  let outs = 0, fl = false, st = false
  const suits: CardT['s'][] = ['s', 'h', 'd', 'c']
  for (const s of suits) for (let r = 2; r <= 14; r++) {
    if (used.has(`${r}${s}`)) continue
    const cat = evaluate7([...known, { r, s }])[0]
    if (cat >= 4 && cat > curCat) {
      outs++
      if (cat === 5 || cat === 8) fl = true
      if (cat === 4 || cat === 8) st = true
    }
  }
  const kind = fl && st ? 'צבע או רצף' : fl ? 'צבע' : st ? 'רצף' : ''
  return { outs, makesFlush: fl, makesStraight: st, kind }
}

// ---------- made-hand analysis ----------
export interface MadeInfo {
  cat: number // evaluator category 0..8
  label: string // plain Hebrew description of the made hand
  pairRank: number | null // when cat==1: the pair's rank
  topPair: boolean // pair of the board's highest card (or an overpair)
  kicker: number | null // hero's other card when the pair uses one hole card
  pocketPair: boolean
}
export function madeHandInfo(hole: [CardT, CardT], board: CardT[]): MadeInfo {
  const score = evaluate7([...hole, ...board])
  const cat = score[0]
  const label = describeScore(score, hole, board)
  if (cat !== 1 || board.length === 0) {
    return { cat, label, pairRank: null, topPair: false, kicker: null, pocketPair: hole[0].r === hole[1].r }
  }
  const pairRank = score[1]
  const topBoard = Math.max(...board.map(c => c.r))
  if (hole[0].r === hole[1].r) {
    // pocket pair: an overpair plays like top pair with itself as "kicker"
    return { cat, label, pairRank, topPair: pairRank > topBoard, kicker: pairRank, pocketPair: true }
  }
  const pairCard = hole.find(c => c.r === pairRank)
  const other = hole.find(c => c.r !== pairRank)
  return {
    cat, label, pairRank,
    topPair: pairCard !== undefined && pairRank === topBoard,
    kicker: other ? other.r : null,
    pocketPair: false,
  }
}

// ---------- the hint: what the coach says about THIS spot ----------
export interface CoachAdvice { action: string; why: string }
const ils = (chips: number) => fmtILS(chips / 10)

export function coachAdvice(inp: DecisionInput): CoachAdvice {
  const a = coachAdviceRaw(inp)
  return { action: money(a.action), why: money(a.why) }
}
function coachAdviceRaw(inp: DecisionInput): CoachAdvice {
  const cls = handClass(inp.hole[0], inp.hole[1])
  const plain = handPlain(inp.hole[0], inp.hole[1])

  if (inp.street === 'preflop') {
    if (inp.pos === 'bb' && inp.currentBet <= 10) {
      return inOpenRange(cls, 'bb')
        ? { action: 'צ׳ק או העלאה ל־30 (₪3)', why: `כבר שמת 10 צ׳יפים (₪1). עם ${plain} אפשר לדלג ולראות פלופ בחינם — או להעלות, היד חזקה מספיק.` }
        : inOpenRange(cls, 'btn')
          ? { action: 'צ׳ק', why: `כבר שמת 10 צ׳יפים (₪1), ועם ${plain} פשוט מדלגים ורואים את הפלופ בחינם — בלי לשים עוד כסף על יד בינונית.` }
          // round 10: the tip too — 7‑2 is a weak hand, not a medium one
          : { action: 'צ׳ק', why: `${plain} היא יד חלשה, אבל הצ׳ק בחינם: כבר שמת 10 צ׳יפים (₪1) ורואים פלופ בלי לשים עוד.` }
    }
    if (inp.currentBet <= 10) {
      return inOpenRange(cls, inp.pos)
        ? { action: 'העלאה ל־30 (₪3)', why: `${plain} היא יד שמעלים איתה מהמקום שלך — מעלים ולוקחים את ההובלה, לא נכנסים רק ב־10 צ׳יפים (₪1) בלי להעלות.` }
        : { action: 'קיפול', why: `${plain} — חלשה מדי למקום שלך. קיפול עכשיו חוסך את כל ההפסדים הקטנים שמתחילים ב"רק לראות פלופ".` }
    }
    const rec = facingRaiseAction(cls, inp.raiserPos)
    if (rec === '3bet') return { action: 'העלאה חוזרת ל־90 (₪9)', why: `${plain} היא מהידיים החזקות שיש — מול העלאה לא רק משלמים איתה, מעלים וגובים מחיר.` }
    if (rec === 'call') return { action: `קריאה — ${ils(inp.toCall)}`, why: `${plain} מספיק טובה כדי לראות פלופ מול ההעלאה — במיוחד אם תפגע חזק, כמו זוג שפוגע בשלישייה.` }
    return { action: 'קיפול', why: `מול העלאה, ${plain} כמעט תמיד שנייה — רוב הפעמים שתפגע במשהו, יש לו אותו דבר עם קלף שני טוב יותר.` }
  }

  // ----- postflop -----
  const info = madeHandInfo(inp.hole, inp.board)
  const outs = estimateOuts(inp.hole, inp.board)
  const need = inp.toCall > 0 ? inp.toCall / (inp.potBefore + inp.toCall) : 0
  const needPct = Math.round(need * 100)
  const price = `המחיר הוא ${ils(inp.toCall)} על קופה של ${ils(inp.potBefore)} — צריך לנצח כ־${needPct}% מהפעמים`

  if (info.cat >= 2) {
    return inp.toCall === 0
      ? { action: 'הימור — כחצי קופה', why: `יש לך ${info.label} — יד חזקה. מהמרים כדי לקחת כסף מהידיים החלשות שישלמו.` }
      : { action: `קריאה — ${ils(inp.toCall)}`, why: `יש לך ${info.label} — חזק מדי לקיפול. משלמים ורואים מה הלאה.` }
  }

  if (info.cat === 1) {
    const kick = info.pocketPair ? (info.pairRank ?? 0) : (info.kicker ?? 0)
    const tier: 'good' | 'mid' | 'weak' | 'low' =
      !info.topPair ? 'low' : kick >= 11 ? 'good' : kick === 10 ? 'mid' : 'weak'
    if (inp.toCall === 0) {
      if (tier === 'good') return { action: 'הימור קטן — כשליש קופה', why: `יש לך ${info.label} עם קלף שני טוב — מהמרים קטן כדי שידיים חלשות ישלמו ויישארו.` }
      if (tier === 'mid') return { action: 'צ׳ק', why: `יש לך ${info.label}, אבל הקלף השני בינוני — מדלגים ושומרים את הקופה קטנה.` }
      if (tier === 'weak') return { action: 'צ׳ק', why: `יש לך ${info.label} עם קלף שני חלש — לא בונים קופה עם יד שכנראה שנייה לכל מי שיש לו אותו זוג עם קלף שני טוב יותר.` }
      return { action: 'צ׳ק', why: `יש לך רק ${info.label} — מדלגים, ואם ימרו בגדול, מקפלים.` }
    }
    const limit = tier === 'good' ? 0.4 : tier === 'mid' ? 0.3 : tier === 'weak' ? 0.2 : 0.15
    if (need <= limit) {
      return { action: `קריאה — ${ils(inp.toCall)}`, why: `יש לך ${info.label}, ו${price} — במחיר הזה משלמים ורואים.` }
    }
    return {
      action: 'קיפול',
      why: tier === 'weak'
        ? `יש לך ${info.label} עם קלף שני חלש, ו${price} — זו בדיוק מלכודת הזוג העליון: משלמים ביוקר על יד שכנראה שנייה.`
        : `יש לך ${info.label}, אבל ${price} — יקר מדי ליד של זוג אחד. מקפלים ומחכים למצב טוב יותר.`,
    }
  }

  // no made hand: a draw, or nothing
  if (outs.outs >= 4 && inp.board.length < 5) {
    const perCard = outs.outs * 2
    if (inp.toCall === 0) {
      return { action: 'צ׳ק', why: `עוד אין לך כלום, אבל ${outs.outs} קלפים משפרים אותך ל${outs.kind} — קח את הקלף הבא בחינם.` }
    }
    if (needPct <= perCard) {
      return { action: `קריאה — ${ils(inp.toCall)}`, why: `${outs.outs} קלפים משפרים אותך ל${outs.kind} — כ־${perCard}% כבר בקלף הבא, ו${price}. משלמים.` }
    }
    if (inp.street === 'flop' && needPct <= outs.outs * 4) {
      return { action: `קריאה — ${ils(inp.toCall)}`, why: `${outs.outs} קלפים משפרים אותך, ויש לך שני קלפים לבוא — כ־${outs.outs * 4}% עד הסוף, מול מחיר שדורש כ־${needPct}%. משלמים.` }
    }
    return { action: 'קיפול', why: `${outs.outs} קלפים משפרים אותך — כ־${perCard}% בקלף הבא — אבל ${price}. יקר מדי; מקפלים.` }
  }

  return inp.toCall === 0
    ? { action: 'צ׳ק', why: 'אין לך כלום כרגע — מדלגים בחינם, ואם ימרו, מוותרים על היד.' }
    : { action: 'קיפול', why: `אין לך כלום ואין לך השלמה אמיתית, ו${price} — אין סיבה לשלם. מקפלים.` }
}

// ---------- leak classification (session tally + end-of-hand takeaway) ----------
export type LeakType = 'junk' | 'limp' | 'weak-call-raise' | 'weak-top-pair' | 'folded-draw'

export const LEAK_SUMMARY: Record<LeakType, string> = {
  'junk': 'פתחת עם ידיים חלשות מדי למקום שלך בשולחן',
  'limp': 'נכנסת רק ב־10 צ׳יפים (₪1) בלי להעלות במקום לפתוח או לקפל',
  'weak-call-raise': 'שילמת מול העלאות עם ידיים חלשות',
  'weak-top-pair': 'שילמת ביוקר עם זוג גבוה וקלף שני חלש',
  'folded-draw': 'קיפלת סיכויים טובים במחיר נמוך',
}
export const LEAK_TAKEAWAY: Record<LeakType, string> = {
  'junk': 'פתחת עם יד חלשה מדי למקום שלך בשולחן — ברעיון א׳: מהמקום הזה משחקים רק ידיים חזקות.',
  'limp': 'נכנסת רק ב־10 צ׳יפים (₪1) בלי להעלות במקום לפתוח או לקפל — יד ששווה כניסה שווה העלאה, ויד שלא, מקפלים.',
  'weak-call-raise': 'שילמת מול העלאה עם יד חלשה — מול העלאה, ידיים בינוניות הן כמעט תמיד שנייה.',
  'weak-top-pair': 'שילמת ביוקר עם זוג גבוה וקלף שני חלש — בדיוק המלכודת מרעיון ג׳: מול הימור גדול, הזוג הזה הוא קיפול.',
  'folded-draw': 'קיפלת סיכוי טוב כשהמחיר היה נמוך — ברעיון ה׳: סופרים את הקלפים המשפרים ובודקים את המחיר לפני שמקפלים.',
}

// Returns the leak this decision represents, or null when the decision is
// fine (or not clearly wrong — we never fabricate a mistake).
export function classifyLeak(inp: DecisionInput, action: ActionKind): LeakType | null {
  const cls = handClass(inp.hole[0], inp.hole[1])

  if (inp.street === 'preflop') {
    const facingRaise = inp.currentBet >= 30
    if (!facingRaise) {
      if (inp.pos === 'bb') {
        if (action === 'raise' && !inOpenRange(cls, 'bb')) return 'junk'
        return null
      }
      if (action === 'call') return limpCallVerdict(cls, inp.pos, inp.limpers ?? 0) === 'mistake' ? 'limp' : null
      if (action === 'raise' && !inOpenRange(cls, inp.pos)) return 'junk'
      return null
    }
    const rec = facingRaiseAction(cls, inp.raiserPos)
    if (action === 'call' && inp.defendOk) return null
    if (action === 'call' && isStrongCaller(cls)) return null // round 7 (c): playable, not a leak
    if ((action === 'call' || action === 'raise' || action === 'shove') && rec === 'fold') {
      return 'weak-call-raise'
    }
    return null
  }

  // postflop
  if (action === 'call') {
    const info = madeHandInfo(inp.hole, inp.board)
    const weakTopPair =
      info.cat === 1 && info.topPair && !info.pocketPair &&
      info.kicker !== null && info.kicker <= 9
    // a "big price": the call costs at least a third of the pot as it stands
    if (weakTopPair && inp.toCall * 3 >= inp.potBefore) return 'weak-top-pair'
    return null
  }
  if (action === 'fold') {
    const outs = estimateOuts(inp.hole, inp.board)
    if (outs.outs >= 8 && inp.toCall > 0) {
      const need = inp.toCall / (inp.potBefore + inp.toCall)
      if (need <= (outs.outs * 2) / 100 + 0.02) return 'folded-draw'
    }
    return null
  }
  return null
}

// round 9: "when you hit, you are still behind" — built from the hand itself (the ace/king version
// was said about 9-2 and 8-7 too)
export function hitLine(hole: { r: number }[]): string {
  const hi = Math.max(hole[0].r, hole[1].r), lo = Math.min(hole[0].r, hole[1].r)
  if (hole[0].r === hole[1].r) return 'וזוג קטן מול העלאה צריך לפגוע בשלישייה כדי לנצח, וזה קורה בערך פעם אחת מכל שמונה.'
  if (hi >= 13) return `ורוב הפעמים שתפגע ב${hi === 14 ? 'אס' : 'מלך'}, למי שהעלה יהיה אותו זוג עם קלף שני חזק משלך.`
  return lo <= 6 ? 'וכשתפגע בזוג, הקלף השני שלך חלש, ולמי שהעלה יש בדרך כלל קלפים גבוהים יותר.' : 'וגם כשתפגע בזוג, למי שהעלה יש בדרך כלל קלף גבוה יותר או זוג גדול יותר.'
}
