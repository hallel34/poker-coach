// "החבר'ה של ערב שישי" (2026-12-06): the home-game ladder. Six fixed characters, each beaten
// by using the right rule against him (the "reading the players" ideas), not by chips.
// A match = 10 hands at the practice table against the character alone (the other seats
// watch). Every hero decision is judged; the match is won at a decision score ≥ 70%.
// Pure — no DOM; storage goes through a tiny injectable store so the tests run in Node.

export type CharId = 'dani' | 'ron' | 'avi' | 'sagi' | 'dod' | 'champ'

export interface Character {
  id: CharId
  name: string // shown on the path and in texts
  seat: string // the name on the table seat = the bots.ts profile key
  nick: string // the short description
  ruleId: string // the smart rule (content/smartRules.ts) that beats him
  howToWin: string // one sentence, shown before the match
  tell: string // a table hint, in the form of a question
  revenge: string // the revenge line after a loss
}

export const MATCH_HANDS = 10
export const WIN_PCT = 70
export const REVENGE_DAYS = 2

export const LADDER: Character[] = [
  { id: 'dani', name: 'דני', seat: 'דני', nick: 'המארח', ruleId: 'READ-07',
    howToWin: 'משחק סביר ומעורב. משחקים סולידי ובסיסי, בלי טעויות מיותרות.',
    tell: 'שמת לב שדני מהמר רק כשיש לו משהו?',
    revenge: 'דני רוצה נקמה. הפעם הוא מכין גם קפה.' },
  { id: 'ron', name: 'רון', seat: 'רון', nick: 'משלם על הכל', ruleId: 'BLUFF-02',
    howToWin: 'לא מבלפים אותו. עם יד טובה מהמרים בעצמך, והוא ישלם.',
    tell: 'שמת לב שרון אף פעם לא מקפל זוג?',
    revenge: 'רון רוצה נקמה. הוא עדיין משלם על הכל?' },
  { id: 'avi', name: 'אבי', seat: 'אבי', nick: 'סלע', ruleId: 'READ-04',
    howToWin: 'כשאבי מהמר או מעלה, יש לו יד חזקה. עם יד בינונית מקפלים.',
    tell: 'שמת לב שאבי מסתכל על הצ׳יפים כשהוא חזק?',
    revenge: 'אבי רוצה נקמה. הוא עדיין מהמר רק עם יד חזקה?' },
  { id: 'sagi', name: 'שגיא', seat: 'שגיא', nick: 'מטורף', ruleId: 'BLUFF-05',
    howToWin: 'נותנים לו לבלף. לא מבלפים אותו, ועם זוג עליון ומעלה משלמים.',
    tell: 'שמת לב ששגיא מהמר גם כשהלוח לא פגע בו?',
    revenge: 'שגיא רוצה נקמה. הוא עדיין מהמר על כל יד?' },
  { id: 'dod', name: 'הדוד מהמילואים', seat: 'הדוד', nick: 'מבלף בקלף האחרון', ruleId: 'READ-08',
    howToWin: 'בקלף האחרון הוא מבלף הרבה. עם זוג לא מקפלים לבט שלו בריבר.',
    tell: 'שמת לב שהדוד מהמר בריבר אחרי שעשה צ׳ק כל היד?',
    revenge: 'הדוד חזר מהמילואים ורוצה נקמה. הוא עדיין מבלף בריבר?' },
  { id: 'champ', name: 'האלוף של ערב שישי', seat: 'האלוף', nick: 'הבוס האחרון', ruleId: 'READ-09',
    howToWin: 'הכול ביחד: מבלפים רק כשהוא חלש, מקפלים כשהוא שם הרבה, ומהמרים בעצמך עם יד טובה.',
    tell: 'שמת לב שהאלוף מהמר קטן כשהוא רוצה שתשלם?',
    revenge: 'האלוף רוצה נקמה. הכתר עדיין לא שלך.' },
]
export const charById = (id: string): Character | undefined => LADDER.find(c => c.id === id)

// ---------- judging one decision ----------
export type Kind = 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove'
export interface MatchSpot {
  street: 'preflop' | 'flop' | 'turn' | 'river'
  kind: Kind
  cat: number // made hand category (coach.ts madeHandInfo): 0 high card, 1 pair, 2 two pair, 3+ trips and up
  topPair: boolean
  outs: number // cards that improve a draw
  facing: boolean // the hero faces a bet
  vsChar: boolean // the bet the hero faces was made by the character
  charIn: boolean // the character is still in the hand
  leak: boolean // coach.ts classifyLeak found a leak
  mistake: boolean // a coachEngine rule hit of kind 'mistake', or a ✗ coach line
}
export interface Verdict { good: boolean; ruleUsed: boolean; note?: string }

const aggressive = (k: Kind) => k === 'bet' || k === 'raise' || k === 'shove'
const strong = (s: MatchSpot) => s.cat >= 2 || (s.cat === 1 && s.topPair)

// null = the character's rule says nothing about this decision
function charRule(id: CharId, s: MatchSpot): { ok: boolean; note: string } | null {
  if (s.street === 'preflop' || !s.charIn) return null
  switch (id) {
    case 'ron':
      if (aggressive(s.kind) && s.cat === 0 && s.outs < 8) return { ok: false, note: 'רון משלם על הכל, אז בלאף מולו רק נותן לו כסף.' }
      if (!s.facing && strong(s)) return aggressive(s.kind) ? { ok: true, note: '' } : { ok: false, note: 'עם יד טובה מול רון מהמרים בעצמך: הוא ישלם.' }
      return null
    case 'avi':
      if (!s.facing || !s.vsChar) return null
      if (s.cat >= 3) return { ok: s.kind !== 'fold', note: 'יד חזקה מאוד: גם מול אבי ממשיכים.' }
      if (s.cat === 1 || s.cat === 0) return s.kind === 'fold' ? { ok: true, note: '' } : { ok: false, note: 'כשאבי מהמר יש לו יד חזקה. עם יד בינונית מקפלים.' }
      return null
    case 'sagi':
      if (aggressive(s.kind) && s.cat === 0 && !s.facing) return { ok: false, note: 'שגיא לא מתקפל, אז לא מבלפים אותו. נותנים לו לבלף.' }
      if (s.facing && s.vsChar && strong(s)) return s.kind === 'fold' ? { ok: false, note: 'שגיא מהמר על הכל. עם זוג עליון ומעלה משלמים.' } : { ok: true, note: '' }
      return null
    case 'dod':
      if (s.street !== 'river' || !s.facing || !s.vsChar || s.cat < 1) return null
      return s.kind === 'fold' ? { ok: false, note: 'הדוד מבלף הרבה בריבר. עם זוג לא מקפלים לבט שלו.' } : { ok: true, note: '' }
    case 'champ':
      if (!s.facing && s.cat >= 2) return aggressive(s.kind) ? { ok: true, note: '' } : { ok: false, note: 'יד טובה: מהמרים בעצמך, גם מול האלוף.' }
      if (s.facing && s.vsChar && s.cat === 0 && s.outs < 8) return s.kind === 'fold' ? { ok: true, note: '' } : { ok: false, note: 'הוא שם הרבה ואין לך כלום: מקפלים.' }
      return null
    default:
      return null
  }
}

export function judge(id: CharId, s: MatchSpot): Verdict {
  const r = charRule(id, s)
  if (r) return { good: r.ok && !s.leak && !s.mistake, ruleUsed: true, note: r.ok ? undefined : r.note }
  return { good: !s.leak && !s.mistake, ruleUsed: false }
}

// ---------- a match ----------
export interface MatchState { charId: CharId; hands: number; good: number; total: number; ruleGood: number; ruleTotal: number; notes: string[] }
export const newMatch = (charId: CharId): MatchState => ({ charId, hands: 0, good: 0, total: 0, ruleGood: 0, ruleTotal: 0, notes: [] })
export function addDecision(m: MatchState, v: Verdict): MatchState {
  return {
    ...m, good: m.good + (v.good ? 1 : 0), total: m.total + 1,
    ruleGood: m.ruleGood + (v.ruleUsed && v.good ? 1 : 0), ruleTotal: m.ruleTotal + (v.ruleUsed ? 1 : 0),
    notes: v.note && !m.notes.includes(v.note) ? [...m.notes, v.note] : m.notes,
  }
}
export const addHand = (m: MatchState): MatchState => ({ ...m, hands: m.hands + 1 })
export const matchOver = (m: MatchState): boolean => m.hands >= MATCH_HANDS
export const matchPct = (m: MatchState): number => (m.total ? Math.round((100 * m.good) / m.total) : 0)
export const matchWon = (m: MatchState): boolean => m.total > 0 && matchPct(m) >= WIN_PCT
export function shareLine(m: MatchState): string {
  const c = charById(m.charId)!
  return matchWon(m) ? `ניצחתי את ${c.name} ${m.good} מתוך ${m.total} החלטות` : `שיחקתי מול ${c.name}: ${m.good} מתוך ${m.total} החלטות טובות`
}

// ---------- progress on the path ----------
export interface CharRecord { beatAt?: string; lostAt?: string; best: number; tries: number }
export type LadderProgress = Partial<Record<CharId, CharRecord>>
export const LADDER_KEY = 'pokerbear-friday-ladder-v1'

export interface KV { get(k: string): string | null; set(k: string, v: string): void }
export const localKV: KV = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
}
export function loadLadder(kv: KV = localKV): LadderProgress {
  try { return JSON.parse(kv.get(LADDER_KEY) ?? '{}') as LadderProgress } catch { return {} }
}
export function saveLadder(p: LadderProgress, kv: KV = localKV): void { kv.set(LADDER_KEY, JSON.stringify(p)) }

export function recordMatch(p: LadderProgress, m: MatchState, now: Date = new Date()): LadderProgress {
  const old = p[m.charId] ?? { best: 0, tries: 0 }
  const won = matchWon(m)
  const rec: CharRecord = { ...old, best: Math.max(old.best, matchPct(m)), tries: old.tries + 1 }
  if (won) { rec.beatAt = rec.beatAt ?? now.toISOString(); delete rec.lostAt } else if (!rec.beatAt) rec.lostAt = now.toISOString()
  return { ...p, [m.charId]: rec }
}

export type CharState = 'beaten' | 'open' | 'revenge' | 'waiting' | 'locked'
// beaten: stays on the path with a defeated face. open: the next one to play. revenge: lost to
// him REVENGE_DAYS ago or more, he is back. waiting: lost recently (he comes back later). locked.
export function charState(p: LadderProgress, id: CharId, now: Date = new Date()): CharState {
  const i = LADDER.findIndex(c => c.id === id)
  const rec = p[id]
  if (rec?.beatAt) return 'beaten'
  if (i > 0 && !p[LADDER[i - 1].id]?.beatAt) return 'locked'
  if (rec?.lostAt) return now.getTime() - Date.parse(rec.lostAt) >= REVENGE_DAYS * 864e5 ? 'revenge' : 'waiting'
  return 'open'
}
// the characters back for revenge right now (the banner and the local notification)
export const revengeDue = (p: LadderProgress, now: Date = new Date()): Character[] => LADDER.filter(c => charState(p, c.id, now) === 'revenge')
// when a lost-to character comes back (for scheduling the notification)
export function revengeAt(p: LadderProgress, id: CharId): Date | null {
  const rec = p[id]
  return rec?.lostAt && !rec.beatAt ? new Date(Date.parse(rec.lostAt) + REVENGE_DAYS * 864e5) : null
}
export const ladderDone = (p: LadderProgress): boolean => LADDER.every(c => !!p[c.id]?.beatAt)
