// no-crash: every screen opens with no page error, no console error and never "משהו השתבש" — for a new
// player, a seasoned one, and one whose saved data is broken. (Every other suite listens too: lib.watch.)
import assert from 'node:assert/strict'
import { serve, launch, closeBrowser, phone, suite, onboard, home, noCrashScreen, shot, game, twoBuilds, settingsPanel, DIST } from './lib.mjs'

const S = suite('no-crash')
const srv = await serve(() => DIST, 9105)
await launch()
const today = new Date().toISOString().slice(0, 10)
async function everyScreen(p, tag) {
  await home(p, srv.base); await noCrashScreen(p, `${tag} path`)
  for (const tab of ['תרגול', 'שולחן', 'זירה', 'כלים', 'מסלול']) {
    await p.locator('.tab-btn', { hasText: tab }).click(); await p.waitForTimeout(400); await noCrashScreen(p, `${tag} ${tab}`)
  }
  await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
  const n = await p.locator('button.tool-btn').count()
  for (let i = 0; i < n; i++) {
    await home(p, srv.base); await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
    await p.locator('button.tool-btn').nth(i).click(); await p.waitForTimeout(500); await noCrashScreen(p, `${tag} tool ${i}`)
  }
  await home(p, srv.base)
  if (await p.locator('.hs-pill.today-btn').count()) { await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(400); await noCrashScreen(p, `${tag} today`) }
  await home(p, srv.base)
  if (await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').count()) { await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(400); await noCrashScreen(p, `${tag} profile`) }
}
try {
  await S.step('a new player: every screen', async () => {
    const { ctx, page: p } = await phone({ tag: 'nc-new' })
    await home(p, srv.base); await onboard(p, { level: 0, stake: 50 })
    await everyScreen(p, 'new'); await ctx.close()
  })
  await S.step('a seasoned player (lessons done, Friday open): every screen', async () => {
    const { ctx, page: p } = await phone({ tag: 'nc-old', init: new Function(`
      localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'regular', botSpeed: 'fast', dailyGoal: 'regular' }))
      localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's200', dismissedSetup: true }))
      localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 2400, hearts: 3, heartsDay: '${today}', doneNodes: ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'table'], lessonDays: ['${today}'], reinforce: {} }))
    `) })
    await everyScreen(p, 'seasoned'); await shot(p, 'nc-seasoned-profile')
    await home(p, srv.base); await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor(); await noCrashScreen(p, 'friday')
    await ctx.close()
  })
  await S.step('broken saved data (bad JSON, wrong types): the app starts, nothing is thrown away', async () => {
    const { ctx, page: p } = await phone({ tag: 'nc-broken', init: () => {
      localStorage.setItem('poker-coach-game-v1', '{"xp": "lots", "doneNodes": 7, "hearts": null')
      localStorage.setItem('poker-coach-journey-v1', '[]')
      localStorage.setItem('poker-coach-prefs-v1', '"oops"')
      localStorage.setItem('poker-coach-trainer-v1', 'not json')
    } })
    await home(p, srv.base); await noCrashScreen(p, 'broken start')
    const kept = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('poker-coach-game-v1.backup')).map(k => localStorage.getItem(k)))
    assert.ok(kept.includes('{"xp": "lots", "doneNodes": 7, "hearts": null'), `the broken save is kept: ${kept}`)
    await everyScreen(p, 'broken'); await ctx.close()
  })
  // table phone round (stage 0, item 3): switching builds left "SyntaxError: missing ) after argument list ·
  // promise" in the debug panel. A deploy while the app is open, the service worker active: the old tab asks
  // for a screen file of the old build, and what comes back is cut (here: a script that stops mid-call).
  // The one clean reload fixes it — and the panel stays empty: it shows only a fault that was not fixed.
  await S.step('a build switch with an active service worker: the old file breaks, the app recovers, the debug panel is empty', async () => {
    const { A, B } = await twoBuilds()
    let dir = A
    const cut = { type: 'text/javascript', body: 'import { x } from "./nothing.js"\nexport default x(1, 2\n' }
    const hits = []
    const sw = await serve(() => dir, 9107, { missing: path => /e2ebuilda\.js$/.test(path) ? (hits.push(path), cut) : null })
    const { ctx, page: p } = await phone({ sw: true, quiet: true, tag: 'nc-switch' })
    try {
      await home(p, sw.base); await onboard(p, { level: 1, stake: 100 })
      await home(p, sw.base); await p.waitForTimeout(1500)
      assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker is active')
      const xp = (await game(p)).xp ?? 0
      dir = B // the deploy: the old tab stays open on build A
      // a screen file the old tab never loaded (the daily challenge, in the trainer's file): it comes back cut
      await p.locator('.hs-pill.today-btn').first().click(); await p.locator('.daily-go').first().click()
      // the clean reload takes it to build B by itself (no navigation from the test)
      await p.waitForFunction(() => document.documentElement.innerHTML.includes('e2ebuildb'), null, { timeout: 15000 })
      assert.ok(hits.some(h => /Trainer/.test(h)), `the old trainer file was asked for: ${hits}`)
      let got = { build: '', panel: '' }
      for (let k = 0; k < 8 && got.build !== 'e2ebuildb'; k++) { await p.waitForTimeout(1200); got = await settingsPanel(p, sw.base).catch(() => got) }
      assert.equal(got.build, 'e2ebuildb', 'the new build runs')
      assert.equal(got.panel, '', `the debug panel is empty: ${got.panel}`)
      await noCrashScreen(p, 'after the switch')
      for (const tab of ['תרגול', 'שולחן', 'זירה', 'כלים', 'מסלול']) { await p.locator('.tab-btn', { hasText: tab }).click(); await p.waitForTimeout(400); await noCrashScreen(p, `after the switch: ${tab}`) }
      assert.equal(await p.locator('.level-card, .setup-card').count(), 0, 'no onboarding')
      assert.equal((await game(p)).xp ?? 0, xp, 'XP kept')
      assert.equal((await settingsPanel(p, sw.base)).panel, '', 'still empty after every tab')
      const recovered = JSON.parse(await p.evaluate(() => localStorage.getItem('poker-coach-recovered-error-v1')) ?? 'null')
      assert.ok(recovered, 'the old file\'s error is kept as recovered (the start-up log), not in the panel')
      console.log(`    recovered: ${recovered.where} · ${recovered.message.split('\n')[0]}`)
      await shot(p, 'nc-build-switch')
    } finally { await ctx.close(); await sw.close() }
  })
} finally { await closeBrowser(); await srv.close() }
process.exit(S.done())
