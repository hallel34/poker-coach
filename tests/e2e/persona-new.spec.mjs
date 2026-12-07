// Persona 1: a new player. Onboarding ("אף פעם לא שיחקתי" + ₪100, the card closes), lesson 1 to the end,
// the end screen with the chips breakdown, leaving a lesson with ONE tap, "היום שלי", the profile.
import assert from 'node:assert/strict'
import { serve, launch, closeBrowser, phone, suite, onboard, home, shot, noCrashScreen, game, DIST } from './lib.mjs'
const { playLesson, finishEnd, step } = await import(new URL('../ex-driver.mjs', import.meta.url).href)

const S = suite('persona-new')
const srv = await serve(() => DIST, 9101)
await launch()
const { ctx, page: p } = await phone({ tag: 'new' })
try {
  await S.step('onboarding: "אף פעם לא שיחקתי" + ₪100, the card closes', async () => {
    await home(p, srv.base)
    await p.locator('.level-card').waitFor({ timeout: 8000 })
    await shot(p, 'new-01-level-card')
    await p.locator('.level-opt').first().click(); await p.waitForTimeout(300)
    await shot(p, 'new-02-stake-card')
    assert.equal(await p.locator('.setup-card .skip-btn').count(), 0, 'no "בדיקה קצרה ודילוג" for a beginner')
    await p.locator('.setup-card .stake-opt', { hasText: '100' }).first().click()
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(800)
    assert.equal(await p.locator('.setup-card').count(), 0, 'the onboarding card closed')
    const st = JSON.parse(await p.evaluate(() => localStorage.getItem('poker-coach-settings-v1')))
    assert.equal(st.stakes, 's100', `stake saved: ${JSON.stringify(st)}`)
    const pr = JSON.parse(await p.evaluate(() => localStorage.getItem('poker-coach-prefs-v1')))
    assert.equal(pr.level, 'new')
    await shot(p, 'new-03-path')
    await noCrashScreen(p, 'path')
  })
  await S.step('lesson 1 to the end: the end screen has the chips breakdown', async () => {
    await p.locator('.continue-btn').first().click()
    await p.locator('.ex-screen').waitFor()
    await shot(p, 'new-04-lesson-first-card')
    await playLesson(p)
    await p.waitForTimeout(1500)
    const line = (await p.locator('[data-testid="end-chips"]').innerText({ timeout: 4000 })).trim()
    assert.match(line, /^\+\d+ צ׳יפים(?: לחנות)? · \d+ על XP/, line)
    await shot(p, 'new-05-lesson-end')
    await finishEnd(p)
    assert.ok((await game(p)).xp > 0, 'XP saved')
    await noCrashScreen(p, 'after lesson 1')
  })
  await S.step('lesson 2 has the hand replay "עצור!": an early tap says "עוד לא" and gives nothing away, the right tap works', async () => {
    await p.locator('.continue-btn').first().click()
    await p.locator('.ex-screen').waitFor()
    let seen = false
    for (let i = 0; i < 40 && !(await p.locator('.ex-screen.end').count()); i++) {
      if (await p.evaluate(() => window.__pbEx?.type) === 'spot-mistake' && !seen) {
        seen = true
        await p.locator('.mk-stop').waitFor()
        await shot(p, 'new-05b-spot-mistake')
        const at = await p.evaluate(() => window.__pbEx.payload.lines.findIndex(l => l.mistake))
        assert.ok(at > 0, 'the mistake is not the first line')
        await p.locator('.mk-stop').click()
        await p.locator('.mk-notyet').waitFor({ timeout: 2000 })
        assert.match(await p.locator('.mk-notyet').innerText(), /^עוד לא/)
        assert.equal(await p.locator('.mk-lines li.mistake, .mk-lines li.stopped').count(), 0, 'nothing revealed')
        assert.ok(await p.locator('.mk-stop').isVisible(), 'the replay goes on')
      }
      await step(p, true)
    }
    assert.ok(seen, 'lesson 2 had a hand replay')
    await p.locator('.ex-screen.end').waitFor(); await finishEnd(p)
  })
  await S.step('leaving a lesson takes one tap', async () => {
    await p.locator('.continue-btn').first().click()
    await p.locator('.ex-screen').waitFor()
    await p.locator('.ex-x').click()
    await p.locator('.zz-path').waitFor({ timeout: 3000 })
    assert.equal(await p.locator('.ex-screen').count(), 0, 'the lesson closed')
    assert.equal(await p.locator('.ex-confirm').count(), 0, 'no "לצאת?" question')
  })
  await S.step('0 hearts: the lesson opens in "מצב החזרת לב"', async () => {
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.hearts = 0; g.heartAt = Date.now(); localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
    await home(p, srv.base)
    await p.locator('.continue-btn').first().click()
    await p.locator('.ex-screen').waitFor()
    const bar = await p.locator('.ex-mode-bar').innerText({ timeout: 3000 })
    assert.match(bar, /מצב החזרת לב/, bar)
    await shot(p, 'new-06-hearts-zero')
    await p.locator('.ex-x').click(); await p.locator('.zz-path').waitFor({ timeout: 3000 })
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.hearts = 5; delete g.heartAt; localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
  })
  await S.step('"היום שלי" and the profile open', async () => {
    await home(p, srv.base)
    await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(700)
    assert.ok(await p.locator('text=משימות היום').count(), '"היום שלי" shows the day\'s tasks')
    await shot(p, 'new-07-today')
    await home(p, srv.base)
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(700)
    assert.ok(await p.locator('.profile').count(), 'the profile')
    await shot(p, 'new-08-profile')
    await noCrashScreen(p, 'profile')
  })
} finally { await ctx.close(); await closeBrowser(); await srv.close() }
process.exit(S.done())
