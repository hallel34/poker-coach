// Anonymous product analytics (Phase 1, T1). A tiny wrapper: track(event, props).
// - OFF by default. On only when the build sets VITE_ANALYTICS=debug (dev /
//   staging) or a sink is attached later (e.g. Firebase), and never in tests.
// - Collects NO personal data: no names, no emails, no ad IDs, no device IDs,
//   no free text. Props are whitelisted primitives (see ALLOWED_PROPS).
// - Events are kept in a short in-memory ring buffer that the internal debug
//   panel (#debug) shows. Nothing leaves the device until a sink is attached.
// What is collected is documented in docs/analytics.md.

export type EventName =
  | 'app_open' | 'onboarding_level' | 'lesson_start' | 'lesson_complete'
  | 'decision_answered' | 'heart_lost' | 'hearts_empty'
  | 'table_sit' | 'table_hand_end' | 'tool_open'
export type Props = Record<string, string | number | boolean>
export interface TrackedEvent { name: EventName; props: Props; t: number }
export type Sink = (e: TrackedEvent) => void

// Only these keys may be sent; anything else is dropped (defence against leaking text).
export const ALLOWED_PROPS: Record<EventName, string[]> = {
  app_open: ['returning'],
  onboarding_level: ['level'],
  lesson_start: ['node', 'idea'],
  lesson_complete: ['node', 'idea', 'correct', 'decisions'],
  decision_answered: ['correct', 'idea', 'spot_type', 'source'],
  heart_lost: ['hearts_left'],
  hearts_empty: ['node'],
  table_sit: ['returning'],
  table_hand_end: ['hero_won', 'showdown'],
  tool_open: ['tool'],
}

const BUFFER_MAX = 200
let enabled = false
let sinks: Sink[] = []
const buffer: TrackedEvent[] = []

export function configureAnalytics(opts: { enabled: boolean; sinks?: Sink[] }): void {
  enabled = opts.enabled
  sinks = opts.sinks ?? []
  buffer.length = 0
}
export function analyticsEnabled(): boolean { return enabled }

export function sanitize(name: EventName, props: Record<string, unknown> = {}): Props {
  const out: Props = {}
  for (const k of ALLOWED_PROPS[name] ?? []) {
    const v = props[k]
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
    else if (typeof v === 'boolean') out[k] = v
    else if (typeof v === 'string' && /^[a-z0-9_-]{1,40}$/i.test(v)) out[k] = v // ids only, never prose
  }
  return out
}

export function track(name: EventName, props: Record<string, unknown> = {}): void {
  if (!enabled) return
  const e: TrackedEvent = { name, props: sanitize(name, props), t: Date.now() }
  buffer.push(e)
  if (buffer.length > BUFFER_MAX) buffer.shift()
  for (const s of sinks) { try { s(e) } catch { /* a sink must never break the app */ } }
}

export function recentEvents(): TrackedEvent[] { return [...buffer] }

// Build-time switch: Vite replaces import.meta.env at build. Tests compile
// this file with tsc (no Vite), where import.meta.env is undefined → off.
export function initAnalyticsFromEnv(): void {
  let mode: string | undefined
  try { mode = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_ANALYTICS } catch { mode = undefined }
  configureAnalytics({ enabled: mode === 'debug' })
}
