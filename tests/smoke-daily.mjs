// Brief tasks 2 + 3: daily challenge, my goal for today, streak calendar.
// PW_CORE / CHROME as smoke-v6; serves dist on 8954. Needs tests/compile-tests.mjs first (for the day's answer).
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const { dailySpot } = await import('/tmp/pokertest/daily.js')
const { todayKey } = await import('/tmp/pokertest/game.js')
const server = spawn('python3', ['-m', 'http.server', '8954', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const key = d => todayKey(d)
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return key(d) }
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  // an existing player: lessons on days that cross into last month
  await ctx.addInitScript(([days]) => {
    if (localStorage.getItem('poker-coach-game-v1')) return
    localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 40, hearts: 3, heartsDay: days[0], doneNodes: ['a1'], lessonDays: days, reinforce: {} }))
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true }))
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: '50', dismissedSetup: true }))
  }, [[ago(0), ago(1), ago(2), ago(35)]])
  const page = await ctx.newPage()
  const errors = []; page.on('pageerror', e => errors.push(String(e)))
  await page.goto('http://localhost:8954/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(3500) // let streak celebrations pass
  const xpNow = async () => page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).xp)

  // ---- task 2: goal (on "today") ----
  await page.locator('.today-btn').click()
  await page.locator('.goal-opt', { hasText: 'לצבור' }).click()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-prefs-v1')).dailyGoal), 'xp30', 'goal saved in settings')
  const goalBefore = await page.locator('.goal-card bdi').last().innerText()

  // ---- task 3: daily challenge ----
  const spot = dailySpot(key(new Date()))
  const xp0 = await xpNow(), hearts0 = await page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).hearts)
  await page.locator('.daily-go').click()
  await page.locator('.daily-screen .opt-btn').first().waitFor()
  const wrong = spot.correct === 0 ? 1 : 0
  await page.locator('.daily-screen .opt-btn').nth(wrong).click()
  assert.ok(await page.getByText('לא עולה לב').first().isVisible(), 'wrong answer: no heart, try again')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).hearts), hearts0, 'no heart lost')
  assert.equal(await xpNow(), xp0)
  await page.getByRole('button', { name: 'לנסות שוב' }).click()
  await page.locator('.daily-screen .opt-btn').nth(spot.correct).click()
  await page.locator('.feedback.good').waitFor()
  await page.waitForTimeout(300)
  assert.equal(await xpNow(), xp0 + 15, '+15 XP on the right answer')
  await page.getByRole('button', { name: 'חזרה להיום שלי' }).click()
  await page.locator('.daily-card.done').waitFor()
  console.log(`✓ daily: point ${spot.id} (same for everyone today), wrong = no heart, right = +15 XP once, card shows done`)
  // the goal moved with the same XP event, live
  const goalAfter = await page.locator('.goal-card bdi').last().innerText()
  assert.notEqual(goalAfter, goalBefore, `goal progress updates live (${goalBefore} → ${goalAfter})`)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.today-btn').click()
  assert.ok(await page.locator('.daily-card.done').isVisible(), 'done survives reload')
  assert.equal(await page.locator('.goal-card bdi').last().innerText(), goalAfter, 'goal + progress survive reload')
  console.log(`✓ goal: saved, progress ${goalBefore} → ${goalAfter} from the same XP event, kept after reload`)

  // ---- task 2: calendar (the streak on the home's top row) ----
  await page.locator('.tab-btn', { hasText: 'מסלול' }).click()
  await page.locator('.streak-btn').click()
  await page.locator('.cal-sheet').waitFor()
  assert.equal(await page.locator('.cal-day.today').count(), 1, 'today highlighted')
  const now = new Date(); const onThisMonth = [0, 1, 2, 35].map(n => { const d = new Date(); d.setDate(d.getDate() - n); return d }).filter(d => d.getMonth() === now.getMonth()).length
  assert.equal(await page.locator('.cal-day.on').count(), onThisMonth, 'active days of this month marked')
  assert.ok(await page.locator('.cal-nav').last().isDisabled(), 'no future months')
  await page.locator('.cal-nav').first().click()
  const prev = [0, 1, 2, 35].map(n => { const d = new Date(); d.setDate(d.getDate() - n); return d }).filter(d => d.getMonth() === (now.getMonth() + 11) % 12).length
  assert.equal(await page.locator('.cal-day.on').count(), prev, 'previous month shows its active days (streak crossing months)')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.cal-sheet').count(), 0, 'Escape closes')
  console.log('✓ calendar: today highlighted, active days per month, previous month reachable, closes')
  assert.deepEqual(errors, [])
  console.log('SMOKE DAILY OK')
} finally { await browser.close(); server.kill() }
