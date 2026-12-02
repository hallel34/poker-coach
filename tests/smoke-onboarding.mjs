// Brief task 5: on a new profile the home cards are dimmed and not tappable until
// both onboarding questions are answered; the start button stays live; a profile
// with history sees no change. PW_CORE / CHROME as smoke-v6; serves dist on 8953.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const server = spawn('python3', ['-m', 'http.server', '8953', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const page = await ctx.newPage()
  await page.goto('http://localhost:8953/', { waitUntil: 'networkidle' })
  // new profile (minimal home, 2026-12-01): the two questions sit under the first lesson's start
  // button; the "today" button (goal, quests, weekly…) appears only after both are answered
  assert.ok(await page.locator('.continue-btn').isEnabled(), 'the start button is live')
  const below = await page.evaluate(() => { const b = document.querySelector('.continue-btn').getBoundingClientRect(), q = document.querySelector('.level-card').getBoundingClientRect(); return q.top > b.bottom })
  assert.ok(below, 'the questions come after the start button')
  assert.equal(await page.locator('.today-btn').count(), 0, 'no "today" before onboarding')
  await page.locator('.level-opt', { hasText: 'שיחקתי כמה פעמים' }).click()
  assert.equal(await page.locator('.today-btn').count(), 0, 'still none after step 1')
  // the stake step explains both words and waits for a tap (it no longer closes on its own)
  const defs = await page.locator('.setup-defs').innerText()
  assert.ok(defs.includes('כניסה:') && defs.includes('הימורי חובה:'), 'one line per word')
  await page.locator('.stake-opt.on').click()
  await page.waitForTimeout(300)
  assert.ok(await page.locator('.setup-card .setup-later').isVisible(), 'the date / later step waits for a tap')
  await page.locator('.setup-later').click()
  await page.locator('.today-btn').waitFor()
  await page.locator('.today-btn').tap()
  assert.ok(await page.locator('.weekly-card').isVisible(), 'the weekly card is on "today" after onboarding')
  console.log('✓ new profile: start button first, questions under it, "today" after both answers')
  // "never played" (round 3): the same step 2 in a simple version — "לא יודע? השאר ₪50" 
  {
    const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
    await c3.addInitScript(() => localStorage.setItem('poker-coach-intro-v1', 'seen'))
    const p3 = await c3.newPage()
    await p3.goto('http://localhost:8953/', { waitUntil: 'networkidle' })
    await p3.locator('.level-opt', { hasText: 'אף פעם לא שיחקתי' }).click()
    assert.ok((await p3.locator('.setup-card .ob-step').innerText()).includes('שלב 2 מתוך 2'), 'step 2 is shown')
    assert.ok((await p3.locator('.setup-title').innerText()).includes('על כמה כסף משחקים'), 'the simple wording')
    assert.equal(await p3.locator('.setup-defs').count(), 0, 'no definitions list for a beginner')
    assert.ok(await p3.locator('.stake-opt.on', { hasText: '₪50' }).isVisible(), '₪50 is already chosen')
    await p3.locator('.setup-later').click()
    await p3.locator('.today-btn').waitFor()
    const st = await p3.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-settings-v1')))
    assert.equal(st.stakes, 's50'); assert.equal(st.dismissedSetup, true)
    await c3.close()
    console.log('✓ "never played": a simple step 2 ("לא יודע? השאר ₪50"), ₪50 chosen')
  }
  // a profile with history but no onboarding answers (from before onboarding existed): no change
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await c2.addInitScript(() => { if (!localStorage.getItem('poker-coach-game-v1')) localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 40, doneNodes: ['select-1'], hearts: 5 })) })
  const p2 = await c2.newPage()
  await p2.goto('http://localhost:8953/', { waitUntil: 'networkidle' })
  assert.ok(await p2.locator('.today-btn').isVisible() && await p2.locator('.level-card').count() === 0, 'existing profile: no questions, "today" available')
  console.log('✓ existing profile: no change')
  console.log('SMOKE ONBOARDING OK')
} finally { await browser.close(); server.kill() }
