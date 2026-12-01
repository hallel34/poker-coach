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
  await page.locator('.level-opt').first().click()
  assert.equal(await page.locator('.today-btn').count(), 0, 'still none after step 1')
  await page.getByText('אחר כך').click()
  await page.locator('.today-btn').waitFor()
  await page.locator('.today-btn').tap()
  assert.ok(await page.locator('.weekly-card').isVisible(), 'the weekly card is on "today" after onboarding')
  console.log('✓ new profile: start button first, questions under it, "today" after both answers')
  // a profile with history but no onboarding answers (from before onboarding existed): no change
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await c2.addInitScript(() => { if (!localStorage.getItem('poker-coach-game-v1')) localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 40, doneNodes: ['select-1'], hearts: 5 })) })
  const p2 = await c2.newPage()
  await p2.goto('http://localhost:8953/', { waitUntil: 'networkidle' })
  assert.ok(await p2.locator('.today-btn').isVisible() && await p2.locator('.level-card').count() === 0, 'existing profile: no questions, "today" available')
  console.log('✓ existing profile: no change')
  console.log('SMOKE ONBOARDING OK')
} finally { await browser.close(); server.kill() }
