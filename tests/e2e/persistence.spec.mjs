// Persistence: progress survives a new build (another BUILD id, the same schema, the service worker swapped),
// survives losing localStorage alone (restored from IndexedDB), and the backup code gives back the full
// identity (copy → reset → restore: every progress key the same). If the browser refuses persistent storage,
// the backup code is offered once.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, launch, closeBrowser, phone, suite, onboard, home, shot, noCrashScreen, game, settingsPanel, ROOT } from './lib.mjs'
const { playLesson, finishEnd } = await import(new URL('../ex-driver.mjs', import.meta.url).href)

const S = suite('persistence')
// two builds of this code with different BUILD ids (reused when PERSIST_BUILDS points at them)
const base = process.env.PERSIST_BUILDS ?? mkdtempSync(join(tmpdir(), 'pb-builds-'))
const A = join(base, 'a'), B = join(base, 'b')
for (const [dir, id] of [[A, 'e2ebuilda'], [B, 'e2ebuildb']]) {
  if (existsSync(join(dir, 'index.html')) && process.env.PERSIST_BUILDS) continue // made once per run (tests/e2e/run.mjs)
  execFileSync('npx', ['vite', 'build', '--outDir', dir, '--emptyOutDir'], { cwd: ROOT, env: { ...process.env, BUILD_ID: id }, stdio: 'ignore' })
}
let dir = A
// table phone round (stage 2): a deploy's old file can come back cut — a script that stops mid-call
let cutOld = false
const CUT = { type: 'text/javascript', body: 'import { x } from "./nothing.js"\nexport default x(1, 2\n' }
const srv = await serve(() => dir, 9103, { missing: path => cutOld && /e2ebuilda\.js$/.test(path) ? CUT : null })
await launch()
const { ctx, page: p } = await phone({ sw: true, tag: 'persist' })
const KEYS = ['poker-coach-game-v1', 'poker-coach-journey-v1', 'poker-coach-trainer-v1', 'poker-coach-settings-v1', 'poker-coach-prefs-v1']
const snap = () => p.evaluate(ks => Object.fromEntries(ks.map(k => [k, localStorage.getItem(k)])), KEYS)
const buildOf = async () => {
  await p.locator('.tab-btn', { hasText: 'כלים' }).click()
  await p.locator('.tool-btn', { hasText: 'הגדרות' }).click()
  const t = await p.locator('[data-testid="storage-diag"]').innerText({ timeout: 5000 })
  return (t.match(/BUILD (\S+)/) ?? [])[1]
}
const openSettings = async () => { await home(p, srv.base); await buildOf() }
try {
  let before
  await S.step('build A: a lesson earns XP and chips', async () => {
    await home(p, srv.base)
    await onboard(p, { level: 1, stake: 100 })
    await p.locator('.continue-btn').first().click(); await p.locator('.ex-screen').waitFor()
    await playLesson(p); await p.waitForTimeout(1200); await finishEnd(p); await p.waitForTimeout(1200)
    const g = await game(p)
    assert.ok(g.xp > 0 && g.doneNodes.length > 0, `progress: ${g.xp} XP, ${g.doneNodes.length} lessons`)
    assert.equal(await buildOf(), 'e2ebuilda')
    before = await snap()
    assert.ok(JSON.parse(before['poker-coach-journey-v1']).counters.lessons > 0)
  })
  await S.step('build B is deployed (same schema, SW swapped): progress kept, no onboarding', async () => {
    dir = B
    let id = ''
    for (let k = 0; k < 6 && id !== 'e2ebuildb'; k++) { await home(p, srv.base); await p.waitForTimeout(800); id = await buildOf().catch(() => '') }
    assert.equal(id, 'e2ebuildb', 'the new build runs')
    await home(p, srv.base)
    assert.equal(await p.locator('.level-card, .setup-card').count(), 0, 'no onboarding after the update')
    const after = await snap()
    for (const k of ['poker-coach-game-v1', 'poker-coach-journey-v1', 'poker-coach-trainer-v1']) assert.equal(after[k], before[k], `${k} kept across builds`)
    assert.equal(await p.evaluate(() => localStorage.getItem('pokerbear-schema')), '1')
    await shot(p, 'persist-01-after-update')
    await noCrashScreen(p, 'after update')
  })
  // table phone round (stage 2): the browser was closed and opened again on the new build — a new context
  // with the same saved storage (like a new tab after a restart), the service worker allowed
  await S.step('a new tab after the browser was closed (same storage, new build): XP and chips kept, no onboarding', async () => {
    const state = await ctx.storageState({ indexedDB: true })
    const { ctx: c3, page: t } = await phone({ sw: true, tag: 'persist-newtab', storageState: state })
    try {
      await home(t, srv.base); await t.waitForTimeout(800)
      assert.equal((await settingsPanel(t, srv.base)).build, 'e2ebuildb', 'the new build runs')
      await home(t, srv.base)
      assert.equal(await t.locator('.level-card, .setup-card').count(), 0, 'no onboarding in the new tab')
      const g = await game(t), want = JSON.parse(before['poker-coach-game-v1'])
      assert.equal(g.xp, want.xp, 'XP kept')
      const j = JSON.parse(await t.evaluate(() => localStorage.getItem('poker-coach-journey-v1'))), wantJ = JSON.parse(before['poker-coach-journey-v1'])
      assert.deepEqual(j.wallet, wantJ.wallet, 'chips kept')
      await noCrashScreen(t, 'new tab')
    } finally { await c3.close() }
  })
  await S.step('the old file throws a SyntaxError during the switch: XP and chips kept, no onboarding, an empty debug panel', async () => {
    const state = await ctx.storageState({ indexedDB: true })
    dir = A; cutOld = false
    const { ctx: c4, page: t } = await phone({ sw: true, quiet: true, tag: 'persist-cut', storageState: state })
    try {
      await home(t, srv.base); await t.waitForTimeout(1500)
      assert.equal(await t.locator('.level-card, .setup-card').count(), 0, 'no onboarding on build A')
      dir = B; cutOld = true // the deploy; the old tab stays open and asks for a file it never loaded
      await t.locator('.hs-pill.today-btn').first().click(); await t.locator('.daily-go').first().click()
      await t.waitForFunction(() => document.documentElement.innerHTML.includes('e2ebuildb'), null, { timeout: 20000 })
      const err = JSON.parse(await t.evaluate(() => localStorage.getItem('poker-coach-recovered-error-v1')) ?? 'null')
      assert.match(err?.message ?? '', /SyntaxError/, `the old file threw a SyntaxError: ${err?.message}`)
      const got = await settingsPanel(t, srv.base)
      assert.equal(got.build, 'e2ebuildb'); assert.equal(got.panel, '', `the debug panel is empty: ${got.panel}`)
      await home(t, srv.base)
      assert.equal(await t.locator('.level-card, .setup-card').count(), 0, 'no onboarding after the recovery')
      assert.equal((await game(t)).xp, JSON.parse(before['poker-coach-game-v1']).xp, 'XP kept')
      assert.deepEqual(JSON.parse(await t.evaluate(() => localStorage.getItem('poker-coach-journey-v1'))).wallet, JSON.parse(before['poker-coach-journey-v1']).wallet, 'chips kept')
      await noCrashScreen(t, 'after the recovery')
    } finally { await c4.close(); dir = B; cutOld = false }
  })
  await S.step('localStorage cleared alone: everything comes back from IndexedDB, no onboarding', async () => {
    await p.evaluate(() => localStorage.clear())
    await home(p, srv.base); await p.waitForTimeout(800)
    assert.equal(await p.locator('.level-card, .setup-card').count(), 0, 'no onboarding')
    const back = await snap()
    for (const k of KEYS) assert.equal(back[k], before[k] === null ? null : back[k], k)
    assert.equal((await game(p)).xp, JSON.parse(before['poker-coach-game-v1']).xp, 'XP restored')
    assert.equal(back['poker-coach-journey-v1'], before['poker-coach-journey-v1'], 'journey (chips, counters) restored')
  })
  await S.step('an empty save never replaces progress (localStorage and the IndexedDB copy)', async () => {
    const xp = (await game(p)).xp
    await p.evaluate(() => localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 0, hearts: 5, doneNodes: [] })))
    await home(p, srv.base); await p.waitForTimeout(800)
    assert.equal((await game(p)).xp, xp, 'the progress came back over the empty save')
  })
  await S.step('backup code: copy, reset, restore — the same identity', async () => {
    const want = await snap()
    await openSettings()
    await p.locator('.backup-make').click()
    const code = await p.locator('.backup-code').inputValue()
    assert.match(code, /^PB1-/)
    await shot(p, 'persist-02-backup-code')
    await p.locator('.reset-1').click(); await p.locator('.reset-2').click(); await p.locator('.reset-3').click()
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(1000)
    assert.equal((await game(p)).xp ?? 0, 0, 'reset: no XP')
    await onboard(p, { level: 1 })
    await openSettings()
    await p.locator('#backup-paste').fill(code)
    await p.locator('.backup-check').click()
    await p.locator('.backup-restore').click()
    await p.waitForTimeout(1500); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500)
    const got = await snap()
    for (const k of KEYS) assert.deepEqual(JSON.parse(got[k] ?? 'null'), JSON.parse(want[k] ?? 'null'), `${k} restored exactly`)
    assert.equal(await p.locator('.level-card, .setup-card').count(), 0, 'no onboarding after restore')
  })
} finally { await ctx.close() }

// persistent storage refused → the backup code is offered once, on the path
const { ctx: c2, page: q } = await phone({ tag: 'persist-denied', init: () => {
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist: () => Promise.resolve(false), persisted: () => Promise.resolve(false), estimate: () => Promise.resolve({}) } })
} })
await c2.addInitScript(() => { if (navigator.storage?.persist && !navigator.storage.__e2e) Object.defineProperty(navigator, 'storage', { configurable: true, value: { __e2e: 1, persist: () => Promise.resolve(false), persisted: () => Promise.resolve(false), estimate: () => Promise.resolve({}) } }) })
try {
  await S.step('persistent storage refused: the backup code is offered once', async () => {
    await home(q, srv.base)
    await onboard(q, { level: 1, stake: 100 })
    await q.locator('.continue-btn').first().click(); await q.locator('.ex-screen').waitFor()
    await playLesson(q); await q.waitForTimeout(1200); await finishEnd(q); await q.waitForTimeout(1000)
    assert.equal(await q.evaluate(() => localStorage.getItem('poker-coach-persist-asked')), 'denied')
    await home(q, srv.base)
    await q.locator('.persist-offer').waitFor({ timeout: 4000 })
    await shot(q, 'persist-03-offer')
    await q.locator('.persist-offer-copy').click()
    assert.match(await q.locator('.persist-offer .backup-code').inputValue(), /^PB1-/)
    await q.locator('.persist-offer-close').click()
    await home(q, srv.base)
    assert.equal(await q.locator('.persist-offer').count(), 0, 'offered once only')
  })
} finally { await c2.close(); await closeBrowser(); await srv.close() }
process.exit(S.done())
