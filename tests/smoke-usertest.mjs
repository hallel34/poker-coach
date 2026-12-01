// User test round 2026-12-01 (Hallel's screenshots + the 6-stage brief), end to end at 390×844.
// PW_CORE / CHROME as smoke-v6; serves dist on 8961.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8961'
const server = spawn('python3', ['-m', 'http.server', '8961', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const errors = []
export async function open(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.addInitScript(([s, t]) => {
    if (localStorage.getItem('x')) return
    localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen')
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's50', dismissedSetup: true }))
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: s.level ?? 'some', autoSpeak: false, termsSeen: {}, showOdds: true }))
    localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 20, hearts: s.hearts ?? 5, heartsDay: t, doneNodes: s.done ?? ['select-1'], lessonDays: [t], reinforce: {} }))
  }, [seed, today()])
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return { ctx, p }
}
const game = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
// play the current decision with the n-th visible answer
async function answer(p, n = 0) {
  const b = p.locator('.action-dock .opt-btn')
  await b.first().waitFor({ timeout: 5000 })
  await b.nth(Math.min(n, (await b.count()) - 1)).click()
  await p.waitForTimeout(250)
}
async function toPlay(p) {
  await p.locator('.continue-btn').click()
  for (let i = 0; i < 8 && !(await p.locator('.action-dock .opt-btn').count()); i++) { await p.locator('.lesson-screen .big-btn:visible').first().click().catch(() => {}); await p.waitForTimeout(300) }
}
try {
  // ---- hearts: running out never restarts the lesson ----
  {
    const { ctx, p } = await open({ hearts: 1 })
    await toPlay(p)
    let guard = 0, handsSeen = 0
    while (!(await p.locator('.hearts-continue').count()) && guard++ < 60) {
      if (await p.locator('.action-dock .opt-btn').count()) await answer(p, guard % 3)
      else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) { handsSeen++; await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click(); await p.waitForTimeout(300) }
      else if (await p.locator('.complete-screen').count()) break
      else await p.waitForTimeout(200)
    }
    if (await p.locator('.hearts-continue').count()) {
      assert.ok((await p.locator('.pause-screen').innerText()).includes('ממשיכים מאותה נקודה'))
      await p.locator('.hearts-continue').click()
      await p.waitForTimeout(400)
      assert.equal((await game(p)).hearts, 3, 'continue gives 3 hearts')
      const where = await p.evaluate(() => document.querySelector('.complete-screen') ? 'complete' : document.querySelector('.action-dock .opt-btn') ? 'play' : 'other')
      assert.ok(where === 'play' || where === 'complete', `after continue: ${where}`)
      console.log(`✓ hearts out: "continue from where I stopped" → 3 hearts, the lesson goes on (${where}), no restart`)
    } else console.log('· hearts: no wrong answer happened in this run (nothing to check)')
    await ctx.close()
  }

  // ---- stage 1: the lesson summary and the profile show the same numbers ----
  {
    const { ctx, p } = await open({ done: [], level: 'some' })
    await toPlay(p)
    let guard = 0, lucky = 0
    while (!(await p.locator('.complete-screen').count()) && guard++ < 120) {
      if (await p.locator('.hearts-continue').count()) await p.locator('.hearts-continue').click()
      else if (await p.locator('.action-dock .opt-btn').count()) await answer(p, guard % 2)
      else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) {
        lucky += await p.locator('.lucky-card').count()
        await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click(); await p.waitForTimeout(300)
      } else await p.waitForTimeout(200)
    }
    const line = await p.locator('.complete-line b').innerText()
    const [ok, dec] = line.split('/').map(Number)
    assert.ok(dec > 0, `summary: ${line}`)
    assert.equal(await p.locator('.skill-state', { hasText: 'עוד תשובה נכונה אחת' }).count(), 0, 'no "one more right" on the lesson end')
    await p.waitForTimeout(500)
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click()
    const stat = async label => (await p.locator('.profile-stats div', { hasText: label }).locator('b').innerText()).trim()
    assert.equal(Number(await stat('החלטות')), dec, 'profile decisions = lesson summary')
    assert.equal(await stat('דיוק'), `${Math.round(100 * ok / dec)}%`, 'profile accuracy = lesson summary')
    assert.ok((await p.locator('.profile').innerText()).includes('נקודה יושבת: ענית עליה נכון פעמיים ברצף'))
    console.log(`✓ stage 1: lesson ${ok}/${dec} = profile ${dec} decisions · ${Math.round(100 * ok / dec)}%; "יושבת" explained; ${lucky} lucky-win card(s) seen`)
    await ctx.close()
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('SMOKE USERTEST OK')
} finally { await browser.close(); server.kill() }
