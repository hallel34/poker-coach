// Game settings: the stake level of the user's own home game and the date
// of the next game night. Read ONCE at module load — changing settings
// reloads the page, so every module sees one consistent factor.
//
// All content is written for the reference game: ₪50 buy-in = 500 chips,
// blinds ₪0.50/₪1 (50 big blinds). The other levels keep the same 500-chip
// / 50BB structure, so every decision and every percentage stays correct;
// only the shekel value of a chip changes. Money text is scaled by
// `money()`; numbers are scaled by `fmtILS` (scenarios.ts).

export type StakeId = 's50' | 's100' | 's200'
export interface Stake { id: StakeId; factor: number; buyIn: number; sb: number; bb: number }
export const STAKES: Stake[] = [
  { id: 's50', factor: 1, buyIn: 50, sb: 0.5, bb: 1 },
  { id: 's100', factor: 2, buyIn: 100, sb: 1, bb: 2 },
  { id: 's200', factor: 4, buyIn: 200, sb: 2, bb: 4 },
]

export interface Settings { stakes: StakeId; gameDate: string | null; firstVisit: string; dismissedSetup: boolean }
export const SETTINGS_KEY = 'poker-coach-settings-v1'

export function todayISO(d: Date = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function readSettings(): Settings {
  const fallback: Settings = { stakes: 's50', gameDate: null, firstVisit: todayISO(), dismissedSetup: false }
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(fallback))
      return fallback
    }
    const s = { ...fallback, ...JSON.parse(raw) } as Settings
    if (!STAKES.some(x => x.id === s.stakes)) s.stakes = 's50'
    return s
  } catch { return fallback }
}

export const SETTINGS: Settings = readSettings()
export const STAKE: Stake = STAKES.find(s => s.id === SETTINGS.stakes)!
export const FACTOR = STAKE.factor

export function saveSettings(patch: Partial<Settings>, reload = true): void {
  // Keep the in-memory copy in step: SETTINGS is read once at load, so a
  // save without a reload (e.g. "אחר כך" on the setup card) must update it
  // too, or a remounted screen — and the next save — would use stale values.
  // A stake change always reloads (amounts are scaled once, at load).
  Object.assign(SETTINGS, patch)
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SETTINGS)) } catch { /* private mode */ }
  if (reload && typeof location !== 'undefined') location.reload()
}

// ---------- money formatting ----------
// A scaled amount carries an invisible WORD JOINER after the ₪ sign. The
// transform below only touches "₪" + digit, so already-scaled text is never
// scaled twice: money() is idempotent and safe to call on any string.
// At factor 1 nothing is marked or changed — output is byte-identical.
const MARK = '⁠'

export function fmtNum(n: number): string {
  if (Number.isInteger(n)) return `${n}`
  return n.toFixed(2) // one format for money: "₪1.50", never "₪1.5" (round 3)
}
// Round 6: ONE formatter for a final shekel amount. Every "₪" the code builds goes through it,
// so the same amount is always the same string: "₪2" at ₪0.50/₪1, "₪⁠4" (with the marker) when
// money() would otherwise scale it again. Never write `₪${n}` by hand.
export function formatShekel(n: number, factor: number = FACTOR): string {
  return factor === 1 ? `₪${fmtNum(n)}` : `₪${MARK}${fmtNum(n)}`
}
// chips/10 in the base game (₪0.50/₪1) → the user's stake level
export function shekel(n: number, factor: number = FACTOR): string {
  return formatShekel(n * factor, factor)
}
// for share text, clipboard and speech: the marker is invisible but would travel with the text
// Round 12 (item 10): one ₪ format per screen. The table shows agorot almost everywhere ("₪0.50",
// "₪2.50"), so there every amount carries two decimals ("₪1.00", not "₪1" next to "₪1.50").
export const fixed2 = (t: string): string => t.replace(/₪(⁠?)(\d+)(?![\d.])/g, '₪$1$2.00')
export const plainMoney = (t: string): string => t.split(MARK).join('')

// One format for money (round 3): whole shekels, or two decimals ("₪7.50").
function scaleLiteral(lit: string, factor: number): string {
  const v = Number(lit) * factor
  return Number.isInteger(v) ? `${v}` : v.toFixed(2)
}

// "שקל" in the content always means one big blind ("נכנס ליד בשקל אחד").
// Plural "שקלים" is generic ("כמה שקלים") and is left alone.
const SHEKEL_WORD = /(^|[^א-ת])(וב|וה|ו|ה|ב)?שקל(?![א-ת])( אחד)?/g

export function makeMoney(factor: number): (text: string) => string {
  if (factor === 1) return (t: string) => t
  return (text: string) => text
    .replace(/₪(\d+(?:\.\d+)?)(–(\d+(?:\.\d+)?))?/g, (_m, a: string, range: string | undefined, b: string | undefined) =>
      `₪${MARK}${scaleLiteral(a, factor)}${range ? `–${scaleLiteral(b!, factor)}` : ''}`)
    .replace(SHEKEL_WORD, (_m, pre: string, prefix: string | undefined) =>
      `${pre}${prefix ? `${prefix}־` : ''}₪${MARK}${fmtNum(factor)}`)
    .replace(/(\d+) אגורות/g, (_m, n: string) => `${Number(n) * factor}${MARK} אגורות`)
}
export const money = makeMoney(FACTOR)

// Rewrite every string inside the content objects, in place.
export function applyMoneyDeep(obj: unknown, fn: (s: string) => string = money): void {
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => { if (typeof v === 'string') obj[i] = fn(v); else applyMoneyDeep(v, fn) })
  } else if (obj && typeof obj === 'object') {
    const rec = obj as Record<string, unknown>
    for (const k of Object.keys(rec)) {
      const v = rec[k]
      if (typeof v === 'string') rec[k] = fn(v)
      else applyMoneyDeep(v, fn)
    }
  }
}

// ---------- game date ----------
const DAY_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
function parseISO(s: string): Date { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export function daysUntilGame(now: Date = new Date()): number | null {
  if (!SETTINGS.gameDate) return null
  const t = parseISO(todayISO(now)).getTime()
  return Math.round((parseISO(SETTINGS.gameDate).getTime() - t) / 86400000)
}
// "יום חמישי 27/11" — or null when no (future) date is set
export function gameDateLabel(now: Date = new Date()): string | null {
  const left = daysUntilGame(now)
  if (left === null || left < 0) return null
  if (left === 0) return 'הערב'
  const d = parseISO(SETTINGS.gameDate!)
  return `יום ${DAY_HE[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`
}
// Which of the 6 study days fits today: counts back from the game date
// (day 6 = game day), or forward from the first visit when no date is set.
export function recommendedStudyDay(now: Date = new Date()): number {
  const left = daysUntilGame(now)
  if (left !== null && left >= 0) return Math.min(6, Math.max(1, 6 - left))
  const since = Math.round((parseISO(todayISO(now)).getTime() - parseISO(SETTINGS.firstVisit).getTime()) / 86400000)
  return Math.min(6, Math.max(1, since + 1))
}

// Labels for the stake level itself: "₪0.50" with two decimals, and the
// blind pair joined with ו־ (a slash between two ₪ amounts flips in RTL).
export const label = (n: number) => `₪${Number.isInteger(n) ? n : n.toFixed(2)}`
export const blindsLabel = (s: Stake = STAKE) => `${label(s.sb)} ו־${label(s.bb)}`
export const STAKE_LINE = (s: Stake = STAKE) =>
  `כניסה ${label(s.buyIn)} · הימורי חובה ${blindsLabel(s)}`
