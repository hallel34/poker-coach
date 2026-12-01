// Stage ב — accounts end to end against a FAKE Supabase (every request to the fake host is
// intercepted; nothing reaches the network). Builds the app with a fake URL/key into a
// temp folder. Checks:
//  - the normal build (no config) shows no account card and never loads the library
//  - signed out: the card explains guest play; "send me a link" calls the OTP endpoint
//  - signed in (a stored session): local progress is uploaded with a default nickname;
//    later changes are saved; the nickname can be changed
//  - a fresh device signs in and gets the cloud progress (reload shows it)
//  - delete account calls the delete function and signs out
// PW_CORE / CHROME as smoke-v6.
import assert from 'node:assert'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const HOST = 'https://fake-project.supabase.invalid'
const OUT = mkdtempSync(join(tmpdir(), 'pb-acc-'))
execFileSync('npx', ['vite', 'build', '--outDir', OUT, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: HOST, VITE_SUPABASE_ANON_KEY: 'fake-anon-key' } })
// a build with accounts switched off (empty values override .env.production)
const PLAIN = mkdtempSync(join(tmpdir(), 'pb-plain-'))
execFileSync('npx', ['vite', 'build', '--outDir', PLAIN, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } })
const server = spawn('python3', ['-m', 'http.server', '8959', '-d', OUT], { stdio: 'ignore' })
const plain = spawn('python3', ['-m', 'http.server', '8960', '-d', PLAIN], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const USER = { id: '11111111-2222-4333-8444-555555555555', email: 'player@example.com' }

// a fake Supabase backend in memory
function fakeBackend(seed = {}) {
  const db = { profiles: seed.profiles ?? [], progress: seed.progress ?? [], calls: [] }
  return {
    db,
    async route(r) {
      const req = r.request(), url = new URL(req.url()), m = req.method()
      const body = req.postData() ? JSON.parse(req.postData()) : null
      db.calls.push(`${m} ${url.pathname}`)
      const json = (status, data) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(data) })
      if (m === 'OPTIONS') return json(200, {})
      if (url.pathname === '/auth/v1/otp') return json(200, {})
      if (url.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
      if (url.pathname === '/auth/v1/user') return json(200, { id: USER.id, email: USER.email, aud: 'authenticated', role: 'authenticated' })
      if (url.pathname === '/rest/v1/rpc/delete_my_account') { db.deleted = true; return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }) }
      const table = url.pathname.replace('/rest/v1/', '')
      if (m === 'GET') {
        const rows = db[table].filter(x => (x.id ?? x.user_id) === USER.id)
        const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
        return single ? (rows[0] ? json(200, rows[0]) : json(406, { code: 'PGRST116' })) : json(200, rows)
      }
      if (m === 'POST') {
        for (const row of [].concat(body)) {
          const k = row.id ?? row.user_id
          db[table] = db[table].filter(x => (x.id ?? x.user_id) !== k).concat([row])
        }
        return json(201, [])
      }
      return json(200, [])
    },
  }
}
const session = () => ({ access_token: 'fake.jwt.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: { id: USER.id, email: USER.email, aud: 'authenticated', role: 'authenticated' } })
const errors = []
async function ctxWith(fake, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.route(`${HOST}/**`, r => fake.route(r))
  await ctx.route(/^https?:\/\/(?!localhost|fake-project)/, r => { errors.push(`OTHER ${r.request().url()}`); r.abort() })
  await ctx.addInitScript(init.fn, init.arg)
  return ctx
}
const openSettings = async p => { await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.locator('button.tool-btn', { hasText: 'המשחק שלי' }).click() }
try {
  // ---- the normal build: nothing ----
  {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const lib = []; p.on('request', q => { if (/supabase/i.test(q.url())) lib.push(q.url()) })
    await p.addInitScript(() => localStorage.setItem('poker-coach-intro-v1', 'seen'))
    await p.goto('http://localhost:8960/', { waitUntil: 'networkidle' })
    await openSettings(p)
    assert.equal(await p.locator('.account-card').count(), 0); assert.deepEqual(lib, [])
    await p.close()
    console.log('✓ build without accounts config: no account card, no Supabase requests')
  }
  // ---- signed out: guest + email link ----
  {
    const fake = fakeBackend()
    const ctx = await ctxWith(fake, { fn: () => localStorage.setItem('poker-coach-intro-v1', 'seen') })
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)))
    await p.goto('http://localhost:8959/', { waitUntil: 'networkidle' })
    await openSettings(p)
    await p.locator('.account-card').waitFor()
    assert.ok((await p.locator('.account-card').innerText()).includes('כאורח'))
    await p.locator('#acc-mail').fill('not-an-email'); await p.getByRole('button', { name: 'שלחו לי קישור כניסה' }).click()
    assert.ok(await p.locator('.acc-err').isVisible(), 'bad email refused locally')
    await p.locator('#acc-mail').fill(USER.email); await p.getByRole('button', { name: 'שלחו לי קישור כניסה' }).click()
    await p.getByText('שלחנו קישור כניסה').waitFor()
    assert.ok(fake.db.calls.includes('POST /auth/v1/otp'))
    await ctx.close()
    console.log('✓ signed out: guest note; bad email refused; a login link is requested')
  }
  // ---- signed in: upload local progress, default nickname, autosave, rename ----
  {
    const fake = fakeBackend()
    const ctx = await ctxWith(fake, { fn: s => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('pokerbear-auth', JSON.stringify(s)); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 75, hearts: 5, heartsDay: '2026-11-30', doneNodes: ['select-1'], lessonDays: [], reinforce: {} })) }, arg: session() })
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)))
    await p.goto('http://localhost:8959/', { waitUntil: 'networkidle' })
    for (let i = 0; i < 20 && !fake.db.progress.length; i++) await p.waitForTimeout(250)
    assert.equal(fake.db.progress.length, 1, 'progress uploaded'); assert.ok(fake.db.progress[0].xp >= 75, `uploaded xp ${fake.db.progress[0].xp}`) // achievements unlocked on open may add XP
    assert.ok(fake.db.progress[0].data['poker-coach-game-v1'] && !fake.db.progress[0].data['poker-coach-anon-id-v1'])
    assert.match(fake.db.profiles[0]?.nickname ?? '', /^דוב /, 'default nickname')
    await openSettings(p)
    await p.locator('.account-card').getByText('מחובר').waitFor()
    await p.locator('#acc-nick').fill('הלל הדוב'); await p.getByRole('button', { name: 'לשמור' }).click()
    for (let i = 0; i < 10 && fake.db.profiles[0].nickname !== 'הלל הדוב'; i++) await p.waitForTimeout(200)
    assert.equal(fake.db.profiles[0].nickname, 'הלל הדוב')
    // a change is saved when the app is hidden
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.xp = 99; localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
    for (let i = 0; i < 20 && fake.db.progress[0].xp !== 99; i++) await p.waitForTimeout(250)
    assert.equal(fake.db.progress[0].xp, 99, 'saved on hide')
    console.log('✓ signed in: local progress uploaded (no analytics id), default nickname, rename, save on hide')
    // delete
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }) })
    await p.getByRole('button', { name: 'מחיקת החשבון' }).click()
    await p.getByRole('button', { name: 'כן, למחוק' }).click()
    await p.locator('.account-card').getByText('כאורח').waitFor()
    assert.ok(fake.db.deleted, 'delete function called')
    assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('poker-coach-game-v1'))).xp, 99, 'the device keeps its progress')
    await ctx.close()
    console.log('✓ delete account: function called, signed out, device progress kept')
  }
  // ---- a fresh device gets the cloud copy ----
  {
    const cloudGame = JSON.stringify({ xp: 240, hearts: 5, heartsDay: '2026-11-30', doneNodes: ['select-1', 'select-2'], lessonDays: [], reinforce: {} })
    const fake = fakeBackend({ profiles: [{ id: USER.id, nickname: 'הלל הדוב' }], progress: [{ user_id: USER.id, xp: 240, data: { 'poker-coach-game-v1': cloudGame } }] })
    const ctx = await ctxWith(fake, { fn: s => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('pokerbear-auth', JSON.stringify(s)) }, arg: session() })
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)))
    await p.goto('http://localhost:8959/', { waitUntil: 'networkidle' })
    for (let i = 0; i < 30; i++) { const x = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1') ?? 'null')?.xp ?? 0); if (x === 240) break; await p.waitForTimeout(250) }
    await p.waitForLoadState('networkidle')
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).xp), 240, 'cloud progress downloaded')
    await p.locator('.hs-pill.xp').waitFor()
    assert.ok((await p.locator('.hs-pill.xp').innerText()).includes('240'), 'the app shows it after the reload')
    await ctx.close()
    console.log('✓ fresh device: the cloud progress is downloaded and shown')
  }
  assert.deepEqual(errors, [], 'no page errors, no other hosts')
  console.log('SMOKE ACCOUNTS OK')
} finally { await browser.close(); server.kill(); plain.kill() }
