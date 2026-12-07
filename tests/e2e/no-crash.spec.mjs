// no-crash: every screen opens with no page error, no console error and never "משהו השתבש" — for a new
// player, a seasoned one, and one whose saved data is broken. (Every other suite listens too: lib.watch.)
import assert from 'node:assert/strict'
import { serve, launch, closeBrowser, phone, suite, onboard, home, noCrashScreen, shot, DIST } from './lib.mjs'

const S = suite('no-crash')
const srv = await serve(() => DIST, 9105)
await launch()
const today = new Date().toISOString().slice(0, 10)
async function everyScreen(p, tag) {
  await home(p, srv.base); await noCrashScreen(p, `${tag} path`)
  for (const tab of ['תרגול', 'שולחן', 'כלים', 'מסלול']) {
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
} finally { await closeBrowser(); await srv.close() }
process.exit(S.done())
