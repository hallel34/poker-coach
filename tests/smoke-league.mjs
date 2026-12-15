// The weekly table, joined without an email (15.12.2026), against a FAKE Supabase (every request
// to the fake host is intercepted; nothing reaches the network). Builds the app with a fake
// URL/key into a temp folder. Checks:
//  - a guest who opens a friend's link sees "<name> הזמין אותך לטבלה השבועית"
//  - like Duolingo, the player is signed in in the background without an email (anonymous): the table
//    shows with the friend from the link and "<name> נוסף לטבלה שלך." — no tap, no login email
//  - a player who came without a link is in the table too (alone, with the invite button)
//  - in settings that player sees "add an email" (same account), no sign-out; adding one asks
//    Supabase to attach the email to this account
//  - on a new week, last week's first place gives 100 chips, a trophy and a celebration — once
//  - when anonymous sign-in is switched off in Supabase: one try, then the invite card;
//    its "להיכנס לטבלה" opens the email sign-in instead
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? ''
const { chromium } = await import(PW_CORE)
const HOST = 'https://fake-project.supabase.invalid'
const OUT = mkdtempSync(join(tmpdir(), 'pb-league-'))
execFileSync('npx', ['vite', 'build', '--outDir', OUT, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: HOST, VITE_SUPABASE_ANON_KEY: 'fake-anon-key' } })
const PORT = 8961, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', OUT], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const ME = { id: '22222222-3333-4444-8555-666666666666', aud: 'authenticated', role: 'authenticated', is_anonymous: true, email: '' }
const FRIEND = '33333333-4444-4555-8666-777777777777'

function fakeBackend({ anonOn = true } = {}) {
  const db = { profiles: [], calls: [], bodies: {} }
  const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  return {
    db,
    async route(r) {
      const req = r.request(), url = new URL(req.url()), m = req.method()
      if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: hdr, body: '' })
      const body = req.postData() ? JSON.parse(req.postData()) : null
      const path = url.pathname
      db.calls.push(`${m} ${path}`); db.bodies[path] = body
      const json = (status, data) => r.fulfill({ status, contentType: 'application/json', headers: hdr, body: JSON.stringify(data) })
      const none = () => r.fulfill({ status: 204, headers: hdr, body: '' })
      if (path === '/auth/v1/signup') {
        if (!anonOn) return json(422, { code: 'anonymous_provider_disabled', msg: 'Anonymous sign-ins are disabled' })
        return json(200, { access_token: 'fake.jwt.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: ME })
      }
      if (path === '/auth/v1/user') return json(200, m === 'PUT' ? { ...ME, new_email: body?.email } : ME)
      if (path === '/auth/v1/otp') return json(200, {})
      if (path === '/rest/v1/rpc/invite_name') return json(200, 'דני')
      if (path === '/rest/v1/rpc/set_week') return none()
      if (path === '/rest/v1/rpc/add_friend') return json(200, 'דני')
      if (path === '/rest/v1/rpc/my_invite_code') return json(200, 'ABCDEFG')
      if (path === '/rest/v1/rpc/claim_week_prize') {
        if (!this.prize) return json(404, { code: 'PGRST202', message: 'Could not find the function public.claim_week_prize' })
        return json(200, [this.prize])
      }
      if (path === '/rest/v1/rpc/league') {
        const nick = db.profiles.find(x => x.id === ME.id)?.nickname ?? 'דוב זהוב 123'
        if (this.league === 'alone') return json(200, [{ id: ME.id, nickname: nick, xp: 0, streak: 0, me: true }])
        return json(200, [{ id: FRIEND, nickname: 'דני', xp: 60, streak: 2, me: false }, { id: ME.id, nickname: nick, xp: 0, streak: 0, me: true }])
      }
      const table = path.replace('/rest/v1/', '')
      if (table === 'profiles' || table === 'progress') {
        if (m === 'GET') {
          const rows = table === 'profiles' ? db.profiles : []
          const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
          return single ? (rows[0] ? json(200, rows[0]) : json(406, { code: 'PGRST116' })) : json(200, rows)
        }
        if (m === 'POST' && table === 'profiles') for (const row of [].concat(body)) if (!db.profiles.some(x => x.id === row.id)) db.profiles.push(row)
        return json(201, [])
      }
      return json(404, {})
    },
  }
}
const others = []
async function page(fake, { invite = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await ctx.route(`${HOST}/**`, r => fake.route(r))
  await ctx.route(/^https?:\/\/(?!localhost|fake-project)/, r => { others.push(r.request().url()); r.abort() })
  await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen') })
  // the app skips the background join in automated browsers; this test plays a real person's phone
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
  const p = await ctx.newPage()
  await p.goto(invite ? `${BASE}/?friend=k7m2p9q` : `${BASE}/`, { waitUntil: 'networkidle' })
  assert.ok(!p.url().includes('friend='), 'the invite code leaves the address bar')
  // the two setup questions
  await p.getByRole('button', { name: /שיחקתי כמה פעמים/ }).click()
  await p.getByRole('button', { name: 'אחר כך' }).click()
  return { p, ctx }
}
const failed = []
async function section(name, fn) {
  try { await fn(); console.log(`✓ ${name}`) } catch (e) { failed.push(name); console.log(`✗ ${name}: ${e.message.split('\n').slice(0, 8).join('\n  ')}`) }
}
const openSettings = async p => { await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.locator('button.tool-btn', { hasText: 'הגדרות' }).click() }

await section('invite link → in the table without a tap or an email', async () => {
  const fake = fakeBackend()
  const { p, ctx } = await page(fake)
  const card = p.locator('.league-card')
  await card.getByText('הטבלה של השבוע').waitFor({ timeout: 8000 })
  await card.getByText('דני נוסף לטבלה שלך.').waitFor()
  assert.equal(await card.locator('.league-list li').count(), 2)
  assert.ok(fake.db.calls.includes('POST /auth/v1/signup'), 'anonymous sign-in')
  assert.equal(fake.db.bodies['/rest/v1/rpc/add_friend']?.code, 'K7M2P9Q', 'the friend from the link is added')
  assert.ok(!fake.db.calls.some(c => c.includes('/auth/v1/otp')), 'no login email')
  assert.ok(fake.db.profiles.some(x => x.id === ME.id && /^דוב \S+ \d{3}$/.test(x.nickname)), 'a default nickname for the table')

  await openSettings(p)
  const acc = p.locator('.account-card')
  await acc.getByText('נכנסת לטבלה בלי מייל', { exact: false }).waitFor({ timeout: 8000 })
  assert.equal(await acc.getByRole('button', { name: 'יציאה מהחשבון' }).count(), 0, 'no sign-out for a no-email player')
  await acc.locator('#acc-mail').fill('friend@example.com')
  await acc.getByRole('button', { name: 'להוסיף מייל' }).click()
  await acc.getByText('שלחנו קישור אישור', { exact: false }).waitFor({ timeout: 8000 })
  assert.ok(fake.db.calls.includes('PUT /auth/v1/user'), 'the email is attached to the same account')
  assert.equal(fake.db.bodies['/auth/v1/user']?.email, 'friend@example.com')
  await ctx.close()
})

await section('no link → in the table too, alone, with the invite button', async () => {
  const fake = fakeBackend()
  fake.league = 'alone'
  const { p, ctx } = await page(fake, { invite: false })
  const card = p.locator('.league-card')
  await card.getByText('הטבלה של השבוע').waitFor({ timeout: 8000 })
  await card.getByText('עוד אין חברים בטבלה', { exact: false }).waitFor()
  assert.ok(await card.getByRole('button', { name: 'הזמנת חבר' }).isVisible())
  assert.ok(!fake.db.calls.some(c => c.includes('/rest/v1/rpc/add_friend')), 'no friend to add')
  await ctx.close()
})

await section('a new week → last week\'s first place: 100 chips, a trophy, once', async () => {
  const fake = fakeBackend()
  fake.prize = { place: 1, players: 3, fresh: true }
  const { p, ctx } = await page(fake)
  const wallet = () => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-journey-v1') ?? '{}'))
  const card = p.locator('.league-card')
  await card.getByText('בשבוע שעבר סיימת במקום 1 מתוך 3', { exact: false }).waitFor({ timeout: 8000 })
  await p.locator('.celebrate').getByText('זכית במקום הראשון בטבלה!', { exact: true }).waitFor({ timeout: 8000 })
  await card.getByText('הגביעים שלך: 1 זהב').waitFor()
  const wk = fake.db.bodies['/rest/v1/rpc/claim_week_prize']?.wk
  const d = new Date(); const sun = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay() - 7)
  const want = `${sun.getFullYear()}-${String(sun.getMonth() + 1).padStart(2, '0')}-${String(sun.getDate()).padStart(2, '0')}`
  assert.equal(wk, want, 'last week\'s Sunday')
  const j = await wallet()
  assert.ok(j.wallet.coins >= 100, `100 chips in the wallet (${j.wallet.coins})`)
  assert.deepEqual(j.trophies, [1, 0, 0]); assert.equal(j.prizeWeek, want)
  // back to the app: the place is not asked for again, no second prize
  const before = fake.db.calls.filter(c => c.endsWith('/claim_week_prize')).length
  await p.reload({ waitUntil: 'networkidle' })
  await p.locator('.league-card').getByText('הטבלה של השבוע').waitFor({ timeout: 8000 })
  await p.waitForTimeout(800)
  assert.equal(fake.db.calls.filter(c => c.endsWith('/claim_week_prize')).length, before, 'asked once a week')
  assert.deepEqual((await wallet()).trophies, [1, 0, 0])
  await ctx.close()
})

await section('anonymous sign-in off in Supabase → one try, the invite card, then the email sign-in', async () => {
  const fake = fakeBackend({ anonOn: false })
  const { p, ctx } = await page(fake)
  const card = p.locator('.league-card')
  await card.getByText('דני הזמין אותך לטבלה השבועית').waitFor({ timeout: 8000 })
  assert.equal(fake.db.calls.filter(c => c === 'POST /auth/v1/signup').length, 1, 'one background try')
  await card.getByRole('button', { name: 'להיכנס לטבלה' }).click()
  await p.locator('.account-card #acc-mail').waitFor({ timeout: 8000 })
  assert.ok(!fake.db.calls.some(c => c.includes('/rest/v1/rpc/add_friend')))
  await ctx.close()
})

await browser.close(); server.kill()
if (failed.length) { console.log(`\n${failed.length} failed: ${failed.join(', ')}`); process.exit(1) }
console.log('\nleague without email: all passed')
