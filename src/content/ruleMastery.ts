// When is a smart rule "יושב"? (2026-12-05, the owner's rule list): after 2 right answers in a
// row, in 2 DIFFERENT exercise types. A wrong answer breaks the run. Pure + a tiny storage
// helper (one localStorage key, nothing personal, nothing sent anywhere).
import { RULE_LESSONS, BEFORE_ADVANCED, RULE_UNITS } from './smartRules'
export interface RuleRecord { run: { type: string; ok: boolean }[]; attempts: number; correct: number; everSettled: boolean }
export type RuleProgress = Record<string, RuleRecord>
export const RULES_LS_KEY = 'poker-coach-rules-v1'

const empty = (): RuleRecord => ({ run: [], attempts: 0, correct: 0, everSettled: false })

export function isRuleSettled(r: RuleRecord | undefined): boolean {
  if (!r || r.run.length < 2) return false
  const [a, b] = r.run.slice(-2)
  return a.ok && b.ok && a.type !== b.type
}

// one answer → a NEW progress object (the run keeps the current streak of right answers)
export function recordRuleAnswer(p: RuleProgress, ruleId: string, type: string, ok: boolean): RuleProgress {
  const prev = p[ruleId] ?? empty()
  const run = ok ? [...prev.run.filter(x => x.ok), { type, ok }].slice(-6) : [{ type, ok }]
  const next: RuleRecord = { run, attempts: prev.attempts + 1, correct: prev.correct + (ok ? 1 : 0), everSettled: prev.everSettled }
  next.everSettled = prev.everSettled || isRuleSettled(next)
  return { ...p, [ruleId]: next }
}
export const settledCount = (p: RuleProgress, ids: string[]) => ids.filter(id => isRuleSettled(p[id])).length

export function loadRuleProgress(): RuleProgress {
  try { const raw = localStorage.getItem(RULES_LS_KEY); const o = raw ? JSON.parse(raw) : {}; return o && typeof o === 'object' ? o : {} } catch { return {} }
}
export function saveRuleProgress(p: RuleProgress): void {
  try { localStorage.setItem(RULES_LS_KEY, JSON.stringify(p)) } catch { /* private mode */ }
}

// ---------- lessons of "כללי המשחק החכם": in order inside a unit; the advanced unit waits ----------
export const RULE_LESSONS_LS_KEY = 'poker-coach-rule-lessons-v1'
export type LessonState = 'done' | 'open' | 'locked'
export function unitLessonsDone(done: string[], unit: string): boolean {
  return RULE_LESSONS.filter(l => l.unit === unit).every(l => done.includes(l.id))
}
export const advancedOpen = (done: string[]) => BEFORE_ADVANCED.every(u => unitLessonsDone(done, u))
export function ruleLessonState(done: string[], lessonId: string): LessonState {
  if (done.includes(lessonId)) return 'done'
  const l = RULE_LESSONS.find(x => x.id === lessonId)
  if (!l) return 'locked'
  if (RULE_UNITS.find(u => u.id === l.unit)?.advanced && !advancedOpen(done)) return 'locked'
  const prev = RULE_LESSONS.find(x => x.unit === l.unit && x.part === l.part - 1)
  return !prev || done.includes(prev.id) ? 'open' : 'locked'
}
export function loadRuleLessons(): string[] {
  try { const o = JSON.parse(localStorage.getItem(RULE_LESSONS_LS_KEY) ?? '[]'); return Array.isArray(o) ? o.filter(x => typeof x === 'string') : [] } catch { return [] }
}
export function saveRuleLessonDone(id: string): string[] {
  const next = Array.from(new Set([...loadRuleLessons(), id]))
  try { localStorage.setItem(RULE_LESSONS_LS_KEY, JSON.stringify(next)) } catch { /* private mode */ }
  return next
}
