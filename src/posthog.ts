// PostHog sink for the analytics wrapper (prepared, NOT enabled).
// It runs only when ALL of these hold:
//   1. the build has a project key: VITE_POSTHOG_KEY (and VITE_POSTHOG_HOST)
//   2. the user said yes on the consent card (stored as 'yes' in CONSENT_KEY)
// Otherwise nothing is loaded and nothing is sent. The library is loaded
// lazily (a separate chunk), only after consent.
// Settings, per the owner's brief: no autocapture of clicks, no session
// recording, no automatic pageviews, no surveys/heatmaps; only the events in
// SENT_EVENTS. A random id identifies the browser — that is pseudonymous, not
// anonymous; the privacy text says so. IP handling is a project setting in
// PostHog ("discard client IP data") that the owner must turn on.
import type { Sink, TrackedEvent, EventName } from './analytics'
import { configureAnalytics } from './analytics'

export const CONSENT_KEY = 'poker-coach-consent-v1'
export type Consent = 'yes' | 'no' | null

// Only what the experiment needs: start, finish, right/wrong, coming back.
export const SENT_EVENTS: EventName[] = ['app_open', 'lesson_start', 'lesson_complete', 'decision_answered']

function env(name: string): string | undefined {
  try { return (import.meta as unknown as { env?: Record<string, string> }).env?.[name] || undefined } catch { return undefined }
}
export function posthogConfigured(): boolean { return !!env('VITE_POSTHOG_KEY') }

export function getConsent(): Consent {
  try { const v = localStorage.getItem(CONSENT_KEY); return v === 'yes' || v === 'no' ? v : null } catch { return null }
}
export function setConsent(c: 'yes' | 'no'): void {
  try { localStorage.setItem(CONSENT_KEY, c) } catch { /* private mode */ }
}

// Default PostHog properties we do not want (screen, language, timezone, URL, full UA…).
export const DENIED_PROPS = [
  '$raw_user_agent', '$browser_version', '$device', '$device_type', '$screen_height', '$screen_width',
  '$viewport_height', '$viewport_width', '$timezone', '$timezone_offset', '$browser_language',
  '$browser_language_prefix', '$current_url', '$host', '$pathname', '$referrer', '$referring_domain',
  '$session_entry_referrer', '$session_entry_referring_domain', '$session_entry_url', '$session_entry_host',
  '$session_entry_pathname', '$initial_referrer', '$initial_referring_domain', '$initial_current_url',
]

// Pure: what is sent for one tracked event (null = not sent). Unit-tested.
export function toPosthog(e: TrackedEvent): { event: string; properties: Record<string, string | number | boolean> } | null {
  if (!SENT_EVENTS.includes(e.name)) return null
  return { event: e.name, properties: { ...e.props } }
}

// The id every event is sent under. It is ours (random, made on first consent),
// shown in "המשחק שלי" so a tester can copy it into a deletion request. It
// survives withdrawing consent, so a past tester can still ask for deletion.
export const ANON_ID_KEY = 'poker-coach-anon-id-v1'
export function getAnonId(): string | null {
  try { const v = localStorage.getItem(ANON_ID_KEY); return v && /^[0-9a-f-]{20,40}$/.test(v) ? v : null } catch { return null }
}
export function ensureAnonId(): string {
  const have = getAnonId()
  if (have) return have
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16))
  try { localStorage.setItem(ANON_ID_KEY, id) } catch { /* private mode: id lives for this session only */ }
  return id
}

let started = false
let paused = false
export async function startPosthogIfAllowed(): Promise<boolean> {
  const key = env('VITE_POSTHOG_KEY')
  if (!key || getConsent() !== 'yes') return false
  // events that happen while the library loads are queued, then sent in order
  const queue: TrackedEvent[] = []
  configureAnalytics({ enabled: true, sinks: [e => { queue.push(e) }] })
  const { default: posthog } = await import('posthog-js')
  if (getConsent() !== 'yes') { configureAnalytics({ enabled: false }); return false } // withdrawn meanwhile
  const sink: Sink = e => { const m = toPosthog(e); if (m) posthog.capture(m.event, m.properties) }
  const flush = () => { for (const e of queue.splice(0)) sink(e) }
  if (started) {
    // consent given again after a withdrawal in the same session
    if (paused) { posthog.opt_in_capturing(); paused = false }
    configureAnalytics({ enabled: true, sinks: [sink] })
    flush()
    return true
  }
  started = true
  const id = ensureAnonId()
  posthog.init(key, {
    api_host: env('VITE_POSTHOG_HOST') ?? 'https://eu.i.posthog.com',
    bootstrap: { distinctID: id, isIdentifiedID: false },
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    enable_heatmaps: false,
    capture_performance: false,
    persistence: 'localStorage',
    ip: false,
    person_profiles: 'never',
    // nothing beyond the four events: no flags, no extra scripts, no referrer/campaign/device extras
    advanced_disable_flags: true,
    advanced_disable_feature_flags: true,
    advanced_disable_toolbar_metrics: true,
    disable_external_dependency_loading: true,
    disable_web_experiments: true,
    disable_conversations: true,
    disable_product_tours: true,
    disableDeviceModel: true,
    save_referrer: false,
    save_campaign_params: false,
    mask_personal_data_properties: true,
    // PostHog adds many device/browser fields by default; keep only OS + browser family
    property_denylist: DENIED_PROPS,
  } as Parameters<typeof posthog.init>[1])
  // ask PostHog not to add a location from the IP (the project's GeoIP
  // transformation must ALSO be off — owner checks this on a real event)
  posthog.register({ $geoip_disable: true })
  configureAnalytics({ enabled: true, sinks: [sink] })
  flush()
  return true
}

// Withdrawing consent stops sending at once (and opts out in PostHog). The id
// is kept so the tester can still ask for deletion of what was already sent.
export async function stopPosthog(): Promise<void> {
  configureAnalytics({ enabled: false })
  if (!started) return
  const { default: posthog } = await import('posthog-js')
  posthog.opt_out_capturing()
  paused = true
}
