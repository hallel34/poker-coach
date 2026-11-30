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
  const tapWeekly = async () => { try { await page.locator('.weekly-card .big-btn').tap({ timeout: 1500 }); return true } catch { return false } }
  assert.equal(await tapWeekly(), false, 'new profile: weekly card not tappable')
  assert.ok(await page.locator('.home-side[inert], .home-path[inert]').count() === 2, 'side cards and path are inert')
  assert.ok(await page.locator('.continue-btn').isEnabled(), 'the start button stays live')
  await page.locator('.level-opt').first().click()
  assert.equal(await tapWeekly(), false, 'still waiting after step 1')
  await page.getByText('אחר כך').click()
  assert.equal(await page.locator('.ob-wait').count(), 0, 'nothing dimmed after step 2')
  assert.equal(await tapWeekly(), true, 'weekly card works after onboarding')
  console.log('✓ new profile: cards wait until both questions are answered; start button live throughout')
  // a profile with history but no onboarding answers (from before onboarding existed): no change
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await c2.addInitScript(() => { if (!localStorage.getItem('poker-coach-game-v1')) localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 40, doneNodes: ['a1'], hearts: 5 })) })
  const p2 = await c2.newPage()
  await p2.goto('http://localhost:8953/', { waitUntil: 'networkidle' })
  assert.equal(await p2.locator('.ob-wait').count(), 0, 'existing profile: nothing dimmed')
  console.log('✓ existing profile: no change')
  console.log('SMOKE ONBOARDING OK')
} finally { await browser.close(); server.kill() }
