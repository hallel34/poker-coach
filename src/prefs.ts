// Learner preferences: experience level, narration and which terms were
// already explained inline. Separate from stakes.ts settings on purpose —
// changing these never reloads the page. Pure helpers are unit-tested.
export type Level = 'new' | 'some' | 'regular'
export interface Prefs {
  level: Level | null // null = not asked yet
  autoSpeak: boolean // read each situation aloud automatically
  termsSeen: Record<string, number> // term key -> times shown as an inline hint
  showOdds: boolean // percentages on the table and in the review
  dailyGoal: DailyGoal | null // "היעד שלי להיום" (added 2026-11-29; older saves: null)
  reminder?: string | null // daily reminder time 'hh:mm' (2026-12-02); null/absent = off
  tapOnly?: boolean // exercises by tap only: no drag or swipe (accessibility setting, 2026-12-02)
  botSpeed?: 'normal' | 'fast' // round 9: how long the bots "think" at the training table
}
// 2026-12-02: the goal is chosen in onboarding by time — easy 5 min / regular 10 / serious 20
// (a lesson is about 5 minutes). The older goals stay valid for existing saves.
export type DailyGoal = 'easy' | 'regular' | 'serious' | 'lesson' | 'xp30' | 'answers10'
export const TIME_GOALS: DailyGoal[] = ['easy', 'regular', 'serious'] // offered in onboarding
export const DAILY_GOALS: DailyGoal[] = ['easy', 'regular', 'serious', 'xp30', 'answers10'] // the goal card on "today"
export const ALL_GOALS: DailyGoal[] = ['easy', 'regular', 'serious', 'lesson', 'xp30', 'answers10']
export const DEFAULT_GOAL: DailyGoal = 'regular'
export const PREFS_KEY = 'poker-coach-prefs-v1'
export const DEFAULT_PREFS: Prefs = { level: null, autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: null }

// How many times a term gets its inline one-line explanation, by level.
// After that it stays tappable (the popup) but is no longer spelled out.
export const TERM_HINT_TIMES: Record<Level, number> = { new: 3, some: 1, regular: 0 }

export const LEVEL_HE: Record<Level, { title: string; sub: string }> = {
  new: { title: 'אף פעם לא שיחקתי', sub: 'מתחילים מהבסיס, עם הסבר לכל מילה' },
  some: { title: 'שיחקתי כמה פעמים', sub: 'מכיר את החוקים, רוצה לשחק נכון' },
  regular: { title: 'משחק באופן קבוע', sub: 'אפשר לדלג על מה שכבר יושב בראש' },
}

export function loadPrefs(): Prefs {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PREFS_KEY) : null
    if (!raw) return { ...DEFAULT_PREFS, termsSeen: {} }
    const p = { ...DEFAULT_PREFS, ...JSON.parse(raw) } as Prefs
    if (p.level !== null && !(p.level in TERM_HINT_TIMES)) p.level = null
    if (p.dailyGoal !== null && !ALL_GOALS.includes(p.dailyGoal)) p.dailyGoal = null
    return p
  } catch { return { ...DEFAULT_PREFS, termsSeen: {} } }
}

export function savePrefs(p: Prefs): void {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)) } catch { /* private mode */ }
}

// Terms (by key, in order) that should get an inline hint now.
export function termsToHint(p: Prefs, keys: string[], max = 3): string[] {
  const limit = TERM_HINT_TIMES[p.level ?? 'new']
  return [...new Set(keys)].filter(k => (p.termsSeen[k] ?? 0) < limit).slice(0, max)
}

export function markTermsSeen(p: Prefs, keys: string[]): Prefs {
  if (!keys.length) return p
  const termsSeen = { ...p.termsSeen }
  for (const k of keys) termsSeen[k] = (termsSeen[k] ?? 0) + 1
  return { ...p, termsSeen }
}
