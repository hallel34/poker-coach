import { shekel } from './stakes'
// Core poker logic: cards, 7-card evaluator, 50BB ranges.
// Calibrated to the home game: 500-chip stack, blinds 5/10 => 50BB.

export type Suit = 's' | 'h' | 'd' | 'c'
export interface CardT { r: number; s: Suit } // r: 2..14 (11=J 12=Q 13=K 14=A)

export const RANK_CHARS = '23456789TJQKA'
export const SUIT_SYMBOLS: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' }
export const SUIT_RED: Record<Suit, boolean> = { s: false, h: true, d: true, c: false }

export function rankChar(r: number): string { return RANK_CHARS[r - 2] }

// ---------- Display forms: what the user actually sees ----------
// A ten is ALWAYS "10", never the poker-text shorthand "T" — real cards print
// 10, and a beginner reads T as a mystery letter. Internal logic (handClass,
// parseClass, ranges) keeps the T codes; anything printed goes through here.
export function rankDisplay(r: number): string {
  return r === 10 ? '10' : RANK_CHARS[r - 2]
}
// Display form of a hand class for grid cells: "T9s" -> "109s", "TT" -> "1010".
// (Never use this for prose hand mentions — those use classPlain's spelled form.)
export function classDisplay(cls: string): string {
  const { hi, lo, pair } = parseClass(cls)
  const suffix = pair ? '' : (cls.length > 2 ? cls[2] : '')
  return rankDisplay(hi) + rankDisplay(lo) + suffix
}
// One card as printed text: "10♣", "A♠".
export function cardDisplay(c: CardT): string { return rankDisplay(c.r) + SUIT_SYMBOLS[c.s] }
export function cardStr(c: CardT): string { return cardDisplay(c) }

export function newDeck(): CardT[] {
  const suits: Suit[] = ['s', 'h', 'd', 'c']
  const d: CardT[] = []
  for (const s of suits) for (let r = 2; r <= 14; r++) d.push({ r, s })
  return d
}
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ---------- Hand class notation: "AA", "AKs", "AKo" ----------
export function handClass(c1: CardT, c2: CardT): string {
  const hi = Math.max(c1.r, c2.r), lo = Math.min(c1.r, c2.r)
  if (hi === lo) return rankChar(hi) + rankChar(lo)
  return rankChar(hi) + rankChar(lo) + (c1.s === c2.s ? 's' : 'o')
}

interface Parsed { hi: number; lo: number; pair: boolean; suited: boolean }
export function parseClass(cls: string): Parsed {
  const hi = RANK_CHARS.indexOf(cls[0]) + 2
  const lo = RANK_CHARS.indexOf(cls[1]) + 2
  return { hi, lo, pair: hi === lo, suited: cls.length > 2 && cls[2] === 's' }
}

// ---------- Plain-Hebrew names for ranks, hands, positions ----------
export const RANK_HE: Record<number, string> = {
  14: 'אס', 13: 'מלך', 12: 'מלכה', 11: 'נסיך', 10: '10', 9: '9', 8: '8',
  7: '7', 6: '6', 5: '5', 4: '4', 3: '3', 2: '2',
}
export const PAIR_HE: Record<number, string> = {
  14: 'זוג אסים', 13: 'זוג מלכים', 12: 'זוג מלכות', 11: 'זוג נסיכים', 10: 'זוג עשיריות',
  9: 'זוג תשיעיות', 8: 'זוג שמיניות', 7: 'זוג שביעיות', 6: 'זוג שישיות',
  5: 'זוג חמישיות', 4: 'זוג רביעיות', 3: 'זוג שלישיות', 2: 'זוג שניות',
}
// The plural rank names of the pair table ("שמיניות", "מלכים"): for trips, two pair, full house.
export const PLURAL_HE: Record<number, string> = Object.fromEntries(Object.entries(PAIR_HE).map(([r, v]) => [r, v.replace(/^זוג /, '')]))
// "אס ו־4, לא באותו צבע" / "זוג שמיניות" / "מלך ומלכה, באותו צבע"
export function handPlain(c1: CardT, c2: CardT): string {
  if (c1.r === c2.r) return PAIR_HE[c1.r]
  const hi = Math.max(c1.r, c2.r), lo = Math.min(c1.r, c2.r)
  return `${RANK_HE[hi]} ו־${RANK_HE[lo]}, ${c1.s === c2.s ? 'באותו צבע' : 'לא באותו צבע'}`
}
// Spell out a hand class like "A4o" / "QJs" / "77" in plain Hebrew (code kept by caller if wanted)
export function classPlain(cls: string): string {
  const { hi, lo, pair, suited } = parseClass(cls)
  if (pair) return PAIR_HE[hi]
  const base = `${RANK_HE[hi]} ו־${RANK_HE[lo]}`
  if (cls.length < 3) return base // no suit letter written — don't invent one
  return `${base}, ${suited ? 'באותו צבע' : 'לא באותו צבע'}`
}
const HAND_CODE_RE = /([AKQJT2-9])([AKQJT2-9])([so])?(\+)?/g
// Replace bare hand codes in a sentence with "code (spelled out)": "עם A4o מול" -> "עם A4o (אס ו־4, לא באותו צבע) מול"
// SAFETY: lesson/quiz prose is full of plain numbers (360 chips, ₪75, 25–30),
// and a naive match mangles them into garbage like "36 (3 ו־6)0". So a match
// only counts as a hand code when it really looks like one:
//  - not glued to another digit on either side (360, 250, 120 are numbers),
//  - ranks written high-first (25, 36 are numbers; A4, KQ are hands),
//  - bare digit pairs are amounts, not hands (75, 63) — unless they are a
//    pair (77, 22) or carry a suited/offsuit suffix (76s).
export function plainify(text: string): string {
  return text.replace(HAND_CODE_RE, (m, a: string, b: string, s: string | undefined, plus: string | undefined, offset: number, full: string) => {
    const before = offset > 0 ? full[offset - 1] : ''
    const after = full[offset + m.length] ?? ''
    if (/\d/.test(before) || /\d/.test(after)) return m
    if (RANK_CHARS.indexOf(a) < RANK_CHARS.indexOf(b)) return m
    if (/\d/.test(a) && /\d/.test(b) && !s && a !== b) return m
    const code = m.replace(/\+$/, '')
    // round 10: the Hebrew first, the code after it in brackets ("זוג עשיריות (TT)")
    return `${classPlain(code)} (${code})${plus ? ' ומעלה' : ''}`
  })
}

// ---------- 50BB opening ranges & facing-a-raise guide ----------
// Game: 500 chips, blinds 5/10 => 50BB. Standard open = 25-30 chips (2.5-3BB).
export type Position = 'early' | 'mp' | 'co' | 'btn' | 'sb' | 'bb'
export const POSITION_HE: Record<Position, string> = {
  early: 'הראשון שמדבר',
  mp: 'עמדה אמצעית — באמצע התור לדבר',
  co: 'השני מהסוף (קאט־אוף)',
  btn: 'האחרון שמדבר — העמדה הכי טובה (הכפתור)',
  // round 4: the blinds in chips and shekels together. Round 13 (item 7): through shekel() with the
  // stake's FACTOR, from chips/10 — before, STAKE.sb was passed as already scaled but unmarked, and the
  // table's money() scaled it again ("כבר שמת 10 צ׳יפים (₪4.00)" at the ₪100 buy-in; right: ₪2.00)
  sb: `סמול בליינד — שם 5 צ׳יפים (${shekel(5 / 10)}) לפני שחילקו קלפים`,
  bb: `ביג בליינד — כבר שמת 10 צ׳יפים (${shekel(10 / 10)}), אתה מדבר אחרון לפני הפלופ`,
}
export const POSITION_PCT: Record<Position, string> = {
  early: 'משחק כ־14% מהידיים', mp: 'משחק כ־20% מהידיים', co: 'משחק כ־28% מהידיים',
  btn: 'משחק כ־45% מהידיים', sb: 'משחק כ־35% מהידיים', bb: 'מגן על 10 הצ׳יפים שכבר שמת',
}
// Seat index relative to the button (5 players): 0=button, 1=small blind,
// 2=BIG BLIND, 3=first to talk, 4=middle. (Bug fix: rel 2 is the big blind,
// it used to be mislabeled as first-to-talk/'early'.)
export function posOf(seatIdx: number, button: number): Position {
  const rel = (seatIdx - button + 5) % 5
  return (['btn', 'sb', 'bb', 'early', 'mp'] as Position[])[rel]
}

// Should you open-raise this hand from this position (nobody raised yet)?
export function inOpenRange(cls: string, pos: Position): boolean {
  const { hi, lo, pair, suited } = parseClass(cls)
  if (pair) return true // open any pair from any position at 50BB
  switch (pos) {
    case 'early':
      if (hi === 14) return suited ? lo >= 8 : lo >= 12 // A8s+, AQo+
      if (hi === 13) return suited ? lo >= 10 : false // KTs+
      if (hi === 12) return suited && lo >= 11 // QJs
      if (hi === 11) return suited && lo >= 10 // JTs
      if (hi === 10) return suited && lo >= 9 // T9s
      return false
    case 'mp':
      if (hi === 14) return suited ? lo >= 7 : lo >= 10 // A7s+, ATo+
      if (hi === 13) return suited ? lo >= 9 : lo >= 12 // K9s+, KQo
      if (hi === 12) return suited ? lo >= 9 : false // Q9s+
      if (hi === 11) return suited ? lo >= 9 : false // J9s+
      if (hi === 10) return suited && lo >= 9
      if (hi === 9) return suited && lo >= 8 // 98s
      return false
    case 'co':
      if (hi === 14) return suited ? lo >= 2 : lo >= 9 // A2s+, A9o+
      if (hi === 13) return suited ? lo >= 8 : lo >= 10 // K8s+, KTo+
      if (hi === 12) return suited ? lo >= 9 : lo >= 10 // Q9s+, QTo+
      if (hi === 11) return suited ? lo >= 8 : lo >= 10 // J8s+, JTo
      if (hi === 10) return suited ? lo >= 8 : false // T8s+
      if (hi === 9) return suited && lo >= 7 // 97s+
      if (hi === 8) return suited && lo >= 7 // 87s
      if (hi === 7) return suited && lo >= 6 // 76s
      return false
    case 'btn':
      if (hi === 14) return suited ? lo >= 2 : lo >= 3 // A2s+, A3o+
      if (hi === 13) return suited ? lo >= 7 : lo >= 9 // K7s+, K9o+
      if (hi === 12) return suited ? lo >= 8 : lo >= 9 // Q8s+, Q9o+
      if (hi === 11) return suited ? lo >= 7 : lo >= 9 // J7s+, J9o+
      if (hi === 10) return suited ? lo >= 7 : lo >= 9 // T7s+, T9o+
      if (hi === 9) return suited ? lo >= 6 : false // 96s+
      if (hi === 8) return suited ? lo >= 6 : false // 86s+
      if (hi === 7) return suited ? lo >= 5 : false // 75s+
      if (hi === 6) return suited && lo >= 5 // 65s
      if (hi === 5) return suited && lo >= 4 // 54s
      return false
    case 'sb':
      if (hi === 14) return suited ? lo >= 2 : lo >= 8 // A2s+, A8o+
      if (hi === 13) return suited ? lo >= 9 : lo >= 10 // K9s+, KTo+
      if (hi === 12) return suited ? lo >= 9 : lo >= 12 // Q9s+, QJo
      if (hi === 11) return suited ? lo >= 9 : false // J9s+
      if (hi === 10) return suited && lo >= 9
      if (hi === 9) return suited && lo >= 8
      if (hi === 8) return suited && lo >= 7
      return false
    case 'bb':
      // Not an opening position: the big blind already posted 10. This range
      // answers "is this hand strong enough to RAISE with when nobody raised
      // yet" (everyone just called the 10). Checking is always allowed.
      if (hi === 14) return suited ? lo >= 9 : lo >= 10 // A9s+, ATo+
      if (hi === 13) return suited ? lo >= 10 : lo >= 12 // KTs+, KQo
      if (hi === 12) return suited && lo >= 11 // QJs
      if (hi === 11) return suited && lo >= 10 // JTs
      return false
  }
}

export type FacingAction = '3bet' | 'call' | 'fold'
export const FACING_HE: Record<FacingAction, string> = {
  '3bet': '3־בט (העלאה חוזרת)', call: 'קריאה', fold: 'קיפול',
}

// Facing a standard open-raise. Raiser position matters: an early raiser is
// much stronger than a button raiser.
export function facingRaiseAction(cls: string, raiserPos: Position): FacingAction {
  const { hi, lo, pair, suited } = parseClass(cls)
  const late = raiserPos === 'co' || raiserPos === 'btn'
  if (pair) {
    if (hi >= 12) return '3bet' // QQ+
    if (hi === 11) return late ? '3bet' : 'call' // JJ
    return 'call' // 22-TT: call to play postflop / set-mine
  }
  if (hi === 14) {
    if (lo === 13) return '3bet' // AK
    if (lo === 12) return late ? '3bet' : 'call' // AQ
    if (suited && lo === 11) return 'call' // AJs
    if (suited && lo === 10) return late ? 'call' : 'fold' // ATs
    return 'fold'
  }
  if (hi === 13 && suited && lo === 12) return 'call' // KQs
  if (hi === 13 && suited && lo === 11) return late ? 'call' : 'fold' // KJs
  if (hi === 12 && suited && lo === 11) return late ? 'call' : 'fold' // QJs
  if (hi === 11 && suited && lo === 10) return late ? 'call' : 'fold' // JTs
  return 'fold'
}

export function openAdvice(cls: string, pos: Position): string {
  const plain = `${cls} (${classPlain(cls)})`
  if (pos === 'bb') {
    return inOpenRange(cls, 'bb')
      ? `${plain} מהביג בליינד — יד חזקה מספיק כדי להעלות ל־30, למרות שכבר שמת 10.`
      : `${plain} מהביג בליינד — לא מעלים. עושים צ׳ק (דילוג) ורואים את הפלופ בחינם, כי כבר שמת 10.`
  }
  return inOpenRange(cls, pos)
    ? `${plain} — יד שפותחים איתה מהעמדה הזאת: מעלים ל־30.`
    : `${plain} — יד חלשה מדי לעמדה הזאת: מקפלים. להיכנס רק ב־10 בלי להעלות הוא כמעט תמיד הפסד איטי.`
}

// ---------- 7-card hand evaluator ----------
// Returns a comparable score array: [category, ...tiebreakers]
// categories: 8 straight flush, 7 quads, 6 full house, 5 flush, 4 straight,
// 3 trips, 2 two pair, 1 pair, 0 high card
export function evaluate7(cards: CardT[]): number[] {
  if (cards.length < 5) throw new Error('need at least 5 cards')
  // flush?
  const bySuit = new Map<Suit, number[]>()
  for (const c of cards) {
    const a = bySuit.get(c.s) ?? []
    a.push(c.r); bySuit.set(c.s, a)
  }
  let flushRanks: number[] | null = null
  for (const [, rs] of bySuit) if (rs.length >= 5) flushRanks = rs.sort((a, b) => b - a)

  const straightHigh = (ranks: number[]): number | null => {
    const set = new Set(ranks)
    if (set.has(14)) set.add(1) // wheel
    for (let hi = 14; hi >= 5; hi--) {
      let ok = true
      for (let k = 0; k < 5; k++) if (!set.has(hi - k)) { ok = false; break }
      if (ok) return hi
    }
    return null
  }

  if (flushRanks) {
    const sh = straightHigh(flushRanks)
    if (sh !== null) return [8, sh]
  }

  const counts = new Map<number, number>()
  for (const c of cards) counts.set(c.r, (counts.get(c.r) ?? 0) + 1)
  const groups = [...counts.entries()]
    .map(([r, n]) => ({ r, n }))
    .sort((a, b) => b.n - a.n || b.r - a.r)
  const desc = [...counts.keys()].sort((a, b) => b - a)

  if (groups[0].n === 4) {
    const kicker = desc.find(r => r !== groups[0].r)!
    return [7, groups[0].r, kicker]
  }
  if (groups[0].n === 3 && groups.length > 1 && groups[1].n >= 2) {
    return [6, groups[0].r, groups[1].r]
  }
  if (flushRanks) return [5, ...flushRanks.slice(0, 5)]
  const sh = straightHigh(desc)
  if (sh !== null) return [4, sh]
  if (groups[0].n === 3) {
    const ks = desc.filter(r => r !== groups[0].r).slice(0, 2)
    return [3, groups[0].r, ...ks]
  }
  if (groups[0].n === 2 && groups.length > 1 && groups[1].n === 2) {
    const pairs = groups.filter(g => g.n === 2).map(g => g.r).sort((a, b) => b - a)
    const kicker = desc.find(r => r !== pairs[0] && r !== pairs[1])!
    return [2, pairs[0], pairs[1], kicker]
  }
  if (groups[0].n === 2) {
    const ks = desc.filter(r => r !== groups[0].r).slice(0, 3)
    return [1, groups[0].r, ...ks]
  }
  return [0, ...desc.slice(0, 5)]
}

export function compareScores(a: number[], b: number[]): number {
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

export const CATEGORY_HE = [
  'קלף גבוה', 'זוג', 'שני זוגות', 'שלישייה', 'רצף (סטרייט)', 'צבע (פלאש)',
  'פול האוס', 'רביעייה', 'סטרייט פלאש',
]
export function describeScore(score: number[], hole: CardT[], board: CardT[]): string {
  const cat = CATEGORY_HE[score[0]]
  if (score[0] === 4 || score[0] === 8) {
    return score[1] === 5 ? `${cat} — הנמוך ביותר: אס, 2, 3, 4, 5` : `${cat} עד ${RANK_HE[score[1]]}`
  }
  // round 12 (item 9): a number rank also shows its cards — "זוג רביעיות (4-4)", "שלישיית שביעיות (7-7-7)".
  // Pictures and aces are clear by name ("זוג מלכים").
  const rep = (r: number, n: number) => Array(n).fill(rankDisplay(r)).join('-')
  if (score[0] === 1) return `${PAIR_HE[score[1]]}${score[1] <= 10 ? ` (${rep(score[1], 2)})` : ''}`
  if (score[0] === 3) return `שלישיית ${PLURAL_HE[score[1]]}${score[1] <= 10 ? ` (${rep(score[1], 3)})` : ''}`
  if (score[0] === 7) return `רביעיית ${PLURAL_HE[score[1]]}${score[1] <= 10 ? ` (${rep(score[1], 4)})` : ''}`
  if (score[0] === 6) return `פול האוס — שלישיית ${PLURAL_HE[score[1]]} וזוג ${PLURAL_HE[score[2]]}${score[1] <= 10 || score[2] <= 10 ? ` (${rep(score[1], 3)}, ${rep(score[2], 2)})` : ''}`
  if (score[0] === 2) return `שני זוגות — ${PLURAL_HE[score[1]]} ו${PLURAL_HE[score[2]]}${score[1] <= 10 || score[2] <= 10 ? ` (${rep(score[1], 2)}, ${rep(score[2], 2)})` : ''}`
  void hole; void board
  return cat
}

// Round 5: the hand line at the table. A pair (or two pair) that sits entirely on the board is
// everyone's — "הזוג על הלוח, היד שלך: קלף גבוה 4" — instead of "זוג מלכים" as if it were yours.
export function describeHeroHand(hole: CardT[], board: CardT[]): string {
  const sc = evaluate7([...hole, ...board])
  const mine = (r: number) => hole.some(c => c.r === r)
  const high = `קלף גבוה ${RANK_HE[Math.max(...hole.map(c => c.r))]}`
  if (sc[0] === 1 && !mine(sc[1])) return `הזוג על הלוח, היד שלך: ${high}`
  if (sc[0] === 2 && !mine(sc[1]) && !mine(sc[2])) return `שני הזוגות על הלוח, היד שלך: ${high}`
  return describeScore(sc, hole, board)
}
// Final round (P0): the hand name in the showdown log / badges for ANY player. A pair that sits on the board
// belongs to everyone, so it is named "on the board" plus the player's own high card, never "עם זוג X".
export function playedHand(hole: CardT[], board: CardT[]): string {
  const sc = evaluate7([...hole, ...board])
  const mine = (r: number) => hole.some(c => c.r === r)
  const kick = RANK_HE[Math.max(...hole.map(c => c.r))]
  if (sc[0] === 1 && !mine(sc[1])) return `${PAIR_HE[sc[1]]} על הלוח, קיקר ${kick}`
  if (sc[0] === 2 && !mine(sc[1]) && !mine(sc[2])) return `שני זוגות על הלוח (${PLURAL_HE[sc[1]]} ו${PLURAL_HE[sc[2]]}), קיקר ${kick}`
  return describeScore(sc, hole, board)
}
const SUIT_PLURAL_HE: Record<string, string> = { s: 'עלים', h: 'לבבות', d: 'יהלומים', c: 'תלתנים' }
// Round 5: why a strong-looking hand has a low win %, from the board alone (or null).
export function boardWarning(hole: CardT[], board: CardT[], winPct: number | null): string | null {
  if (winPct === null || winPct >= 50 || board.length < 3) return null
  const sc = evaluate7([...hole, ...board])
  const bySuit = new Map<string, number>()
  for (const c of board) bySuit.set(c.s, (bySuit.get(c.s) ?? 0) + 1)
  const [suit, n] = [...bySuit.entries()].sort((a, b) => b[1] - a[1])[0]
  if (n >= 4 && sc[0] === 5) return `על הלוח ${n} ${SUIT_PLURAL_HE[suit]}: יריב עם קלף אחד גבוה יותר בצורה הזאת עושה צבע גבוה משלך.`
  if (n >= 4 && sc[0] < 5) return `על הלוח ${n} ${SUIT_PLURAL_HE[suit]}: מי שמחזיק קלף אחד בצורה הזאת עושה צבע, ולכן הסיכוי שלך נמוך.`
  if (n === 3 && sc[0] < 5 && !hole.some(c => c.s === suit) && board.length < 5) return `על הלוח 3 ${SUIT_PLURAL_HE[suit]}: מי שמחזיק שני קלפים בצורה הזאת כבר עשה צבע, ומי שמחזיק אחד מחכה לעוד קלף.`
  if (n === 3 && sc[0] < 5 && !hole.some(c => c.s === suit)) return `על הלוח 3 ${SUIT_PLURAL_HE[suit]}: מי שמחזיק שני קלפים בצורה הזאת כבר עשה צבע.`
  if (sc[0] >= 2 && sc[0] < 5) return 'היד שלך נראית חזקה, אבל הלוח עוזר גם ליריבים: חלק גדול מהיד נמצא על הלוח, אצל כולם.'
  return null
}

// Rough made-hand strength 0..1 for bot decisions (category + tiebreakers)
export function strength01(score: number[]): number {
  const cat = score[0] / 8
  const tb = (score[1] ?? 0) / 14
  return Math.min(1, cat * 0.85 + tb * 0.15)
}

// Preflop hand strength 0..1 (Chen-like heuristic) for bots & drill generation
export function preflopStrength(c1: CardT, c2: CardT): number {
  const cls = handClass(c1, c2)
  const { hi, lo, pair, suited } = parseClass(cls)
  if (pair) return 0.55 + (hi - 2) * (0.45 / 12) + (hi >= 13 ? 0.05 : 0)
  let s = (hi - 2) / 12 * 0.55 + (lo - 2) / 12 * 0.2
  if (suited) s += 0.06
  const gap = hi - lo - 1
  if (gap === 0) s += 0.05
  if (gap === 1) s += 0.02
  if (gap >= 3) s -= 0.06
  if (hi === 14) s += 0.08
  return Math.max(0.02, Math.min(0.97, s))
}

export function randomHand(rng: () => number = Math.random): [CardT, CardT] {
  const d = shuffle(newDeck())
  void rng
  return [d[0], d[1]]
}

export function potOddsPct(call: number, potBefore: number): number {
  // potBefore = pot including opponent's bet, before your call
  return Math.round((call / (potBefore + call)) * 100)
}

// Rounds 6–8: only calling the big blind after others limped ("להשלים"). Three levels, like
// every coach grade: 'best' / 'ok' / 'mistake'. 'ok' = "אפשרי, אבל…": no heart, not a session
// mistake. A call after limpers is ok when
//   (a) you are the small blind and 2+ limped — it is half a bet into a multi-way pot
//   (c) the hand is strong (AQ+, TT+) — raising is best, calling is not a mistake
//   (d) a late seat (cutoff / button) limps behind with a small pair, a suited connector or a
//       suited ace — or any hand the chart would open from there
//   and a small pair behind 3+ limpers from any seat but the first (cheap set-mining)
// Everything else (junk, early seats, nobody limped yet) stays a mistake.
export type LimpCallVerdict = 'ok' | 'mistake'
export type LimpCallWhy = 'sb' | 'strong' | 'late' | 'pairs' | 'none'
const LATE_SEATS: Position[] = ['co', 'btn']
export function isSpeculative(cls: string): boolean {
  const p = parseClass(cls)
  if (p.pair) return p.hi <= 9
  if (!p.suited) return false
  if (p.hi === 14) return p.lo <= 9 // suited ace (A2s–A9s)
  return p.hi - p.lo <= 2 && p.lo >= 4 // suited connector / one-gapper, 64s and up
}
export const isStrongCaller = (cls: string): boolean => { const p = parseClass(cls); return (p.pair && p.hi >= 10) || (p.hi === 14 && p.lo >= 12) }
export function limpCallWhy(cls: string, pos: Position, limpers: number): LimpCallWhy {
  if (limpers < 1) return 'none'
  if (pos === 'sb' && limpers >= 2) return 'sb'
  if (isStrongCaller(cls)) return 'strong'
  if (LATE_SEATS.includes(pos) && (isSpeculative(cls) || inOpenRange(cls, pos))) return 'late'
  if (parseClass(cls).pair && limpers >= 2) return 'pairs' // round 9: set mining with 2+ limpers is playable from any seat
  return 'none'
}
export const limpCallVerdict = (cls: string, pos: Position, limpers: number): LimpCallVerdict => (limpCallWhy(cls, pos, limpers) === 'none' ? 'mistake' : 'ok')
// Table phone round (item 7): two showdown hands with the SAME name ("זוג אסים" and "זוג אסים") — the
// kickers that decided it are named, up to the first one that differs (the user's example: a pair of aces,
// kickers queen and king vs queen and 9). A real split (same five cards' ranks) keeps the plain name.
const NAMED: Record<number, number> = { 0: 0, 1: 1, 2: 2, 3: 1, 4: 1, 5: 0, 6: 2, 7: 1, 8: 1 }
export const andHe = (w: string) => (/^[0-9A-Za-z]/.test(w) ? `ו־${w}` : `ו${w}`)
export function listHe(ws: string[]): string { return ws.length <= 1 ? (ws[0] ?? '') : `${ws.slice(0, -1).join(', ')} ${andHe(ws[ws.length - 1])}` }
// the user's own wording for a deciding kicker (table phone round): ", קיקר מלכה ונסיך"
const KICK_WORD = ', קיקר '
const KICK_TAIL = new RegExp(`${KICK_WORD}.*$`)
export function showdownLabels(holes: (CardT[] | null | undefined)[], board: CardT[]): (string | null)[] {
  const sc = holes.map(h => (h && h.length === 2 ? evaluate7([...h, ...board]) : null))
  const base = holes.map((h, i) => (h && sc[i] ? playedHand(h, board) : null))
  return base.map((label, i) => {
    if (!label || !sc[i]) return label
    const me = sc[i]!
    const same = base.map((l, j) => ({ l, j })).filter(x => x.j !== i && x.l === label && sc[x.j] && compareScores(sc[x.j]!, me) !== 0)
    if (!same.length) return label
    const from = 1 + NAMED[me[0]]
    let upTo = from
    for (const { j } of same) { const o = sc[j]!; let k = from; while (k < me.length && o[k] === me[k]) k++; upTo = Math.max(upTo, k + 1) }
    const kick = me.slice(from, Math.min(upTo, me.length)).map(r => RANK_HE[r])
    if (!kick.length) return label
    return `${label.replace(KICK_TAIL, '')}${KICK_WORD}${listHe(kick)}`
  })
}
