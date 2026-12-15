// Accounts + cloud save (stage ב), via Supabase. Prepared and inactive until the build
// has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (the public anon key — never the
// service_role key). Guest play never needs an account. The Supabase library loads only
// when the account screen or a signed-in session needs it.
//
// What is stored in the cloud: one JSON snapshot of the app's own saves (the keys in
// SYNC_KEYS) and a nickname. Not stored: the analytics id, consent, the intro flag.
// Tables + security rules: supabase/schema.sql.

export const SYNC_KEYS = [
  'poker-coach-game-v1', 'poker-coach-trainer-v1', 'poker-coach-journey-v1',
  'poker-coach-prefs-v1', 'poker-coach-settings-v1', 'poker-coach-progress-v1',
] as const
export type Snapshot = Partial<Record<(typeof SYNC_KEYS)[number], string>>

function env(name: string): string | undefined {
  try { return (import.meta as unknown as { env?: Record<string, string> }).env?.[name] || undefined } catch { return undefined }
}
export const cloudConfigured = (): boolean => !!(env('VITE_SUPABASE_URL') && env('VITE_SUPABASE_ANON_KEY'))
export const googleEnabled = (): boolean => env('VITE_SUPABASE_GOOGLE') === '1'

// ---------- pure helpers (unit-tested) ----------
export function takeSnapshot(get: (k: string) => string | null): Snapshot {
  const s: Snapshot = {}
  for (const k of SYNC_KEYS) { const v = get(k); if (v != null) s[k] = v }
  return s
}
export function snapshotXp(s: Snapshot | null | undefined): number {
  try { const g = JSON.parse(s?.['poker-coach-game-v1'] ?? 'null'); return typeof g?.xp === 'number' ? g.xp : 0 } catch { return 0 }
}
function hasProgress(s: Snapshot | null | undefined): boolean {
  try { const g = JSON.parse(s?.['poker-coach-game-v1'] ?? 'null'); return !!g && (g.xp > 0 || (g.doneNodes?.length ?? 0) > 0) } catch { return false }
}
// On sign-in: which copy wins. The one with more progress (XP); an empty side never wins.
export type MergeChoice = 'upload' | 'download' | 'same'
export function chooseMerge(local: Snapshot, cloud: Snapshot | null): MergeChoice {
  if (!cloud || !hasProgress(cloud)) return 'upload'
  if (!hasProgress(local)) return 'download'
  if (JSON.stringify(local) === JSON.stringify(cloud)) return 'same'
  return snapshotXp(cloud) > snapshotXp(local) ? 'download' : 'upload'
}
// A default league nickname until the player picks one: "דוב <colour> <number>"
const COLOURS = ['זהוב', 'ירוק', 'שחור', 'אמרלד', 'כסוף', 'חום']
export function defaultNickname(rng: () => number = Math.random): string {
  return `דוב ${COLOURS[Math.floor(rng() * COLOURS.length)]} ${100 + Math.floor(rng() * 900)}`
}
export function validNickname(n: string): boolean {
  const t = n.trim()
  return t.length >= 2 && t.length <= 24 && !/[<>{}\\]|https?:|www\./i.test(t)
}

// ---------- runtime (Supabase, loaded lazily) ----------
type Client = import('@supabase/supabase-js').SupabaseClient
let client: Promise<Client> | null = null
async function sb(): Promise<Client> {
  client ??= import('@supabase/supabase-js').then(m => m.createClient(env('VITE_SUPABASE_URL')!, env('VITE_SUPABASE_ANON_KEY')!, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'pokerbear-auth' },
  }))
  return client
}
// anon: joined the weekly table with one tap, without an email (Supabase anonymous sign-in).
// Progress and the table work the same; only another device can't reach it until an email is added.
export interface Account { id: string; email: string | null; nickname: string | null; anon: boolean }
// A database function (supabase/league.sql). Throws the function's error message.
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const c = await sb()
  const { data, error } = await c.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export async function currentAccount(): Promise<Account | null> {
  if (!cloudConfigured()) return null
  const c = await sb()
  const { data } = await c.auth.getSession()
  const u = data.session?.user
  if (!u) return null
  const { data: p } = await c.from('profiles').select('nickname').eq('id', u.id).maybeSingle()
  return { id: u.id, email: u.email ?? null, nickname: p?.nickname ?? null, anon: !!(u as { is_anonymous?: boolean }).is_anonymous }
}
// One tap into the weekly table, no email (needs "Allow anonymous sign-ins" on in Supabase).
// False when it is off or offline: the caller falls back to the email sign-in.
export async function joinWithoutEmail(): Promise<boolean> {
  const c = await sb()
  const { error } = await c.auth.signInAnonymously()
  return !error
}
// A player without an email adds one: same account (friends, table, progress), now reachable
// from another device. Supabase mails a confirmation link. taken: the email already has an account.
export async function addEmail(email: string): Promise<{ ok: boolean; taken?: boolean }> {
  const c = await sb()
  const { error } = await c.auth.updateUser({ email: email.trim() }, { emailRedirectTo: location.origin + location.pathname })
  return error ? { ok: false, taken: /already|registered|exists/i.test(error.message) } : { ok: true }
}
// The table shows players by their profile row, so a new player gets a default nickname first.
export async function ensureProfile(acc: Account): Promise<void> {
  if (acc.nickname) return
  const c = await sb()
  await c.from('profiles').upsert({ id: acc.id, nickname: defaultNickname() }, { onConflict: 'id', ignoreDuplicates: true })
}
export async function signInWithEmail(email: string): Promise<{ ok: boolean; error?: string }> {
  const c = await sb()
  const { error } = await c.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: location.origin + location.pathname } })
  return error ? { ok: false, error: error.message } : { ok: true }
}
export async function signInWithGoogle(): Promise<void> {
  const c = await sb()
  await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } })
}
export async function signOut(): Promise<void> {
  const c = await sb()
  await c.auth.signOut()
}
export async function deleteAccount(): Promise<{ ok: boolean; error?: string }> {
  const c = await sb()
  const { error } = await c.rpc('delete_my_account')
  if (error) return { ok: false, error: error.message }
  await c.auth.signOut()
  return { ok: true }
}
export async function setNickname(id: string, nickname: string): Promise<boolean> {
  if (!validNickname(nickname)) return false
  const c = await sb()
  const { error } = await c.from('profiles').upsert({ id, nickname: nickname.trim() })
  return !error
}

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
}
let lastPushed = ''
export async function pushProgress(userId: string): Promise<boolean> {
  const snap = takeSnapshot(ls.get)
  const body = JSON.stringify(snap)
  if (body === lastPushed) return true
  const c = await sb()
  const { error } = await c.from('progress').upsert({ user_id: userId, data: snap, xp: snapshotXp(snap), updated_at: new Date().toISOString() })
  if (!error) lastPushed = body
  return !error
}
// After sign-in: merge local and cloud. Returns 'download' when the page must reload
// to show the cloud progress.
export async function syncOnSignIn(acc: Account): Promise<MergeChoice> {
  const c = await sb()
  if (!acc.nickname) { await c.from('profiles').upsert({ id: acc.id, nickname: defaultNickname() }); }
  const { data } = await c.from('progress').select('data').eq('user_id', acc.id).maybeSingle()
  const local = takeSnapshot(ls.get)
  const choice = chooseMerge(local, (data?.data as Snapshot | undefined) ?? null)
  if (choice === 'download') {
    for (const [k, v] of Object.entries(data!.data as Snapshot)) if (typeof v === 'string') ls.set(k, v)
    lastPushed = JSON.stringify(data!.data)
  } else if (choice === 'upload') await pushProgress(acc.id)
  return choice
}
// While signed in: save every 20 s if something changed, and when the app is hidden.
export function startAutoSync(userId: string): () => void {
  const tick = () => { void pushProgress(userId) }
  const id = window.setInterval(tick, 20_000)
  const onHide = () => { if (document.visibilityState === 'hidden') tick() }
  document.addEventListener('visibilitychange', onHide)
  return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onHide) }
}
export async function onAuthChange(cb: (signedIn: boolean) => void): Promise<() => void> {
  const c = await sb()
  const { data } = c.auth.onAuthStateChange((_e, s) => cb(!!s))
  return () => data.subscription.unsubscribe()
}
