// V6 full-hands smoke (user request, 2026-11-22):
//  - A lesson plays a scripted FULL HAND: pick an action, the hand
//    CONTINUES, and NO feedback (no .fbanner, no review) appears mid-hand.
//  - A deliberately WRONG decision mid-hand still just continues/ends the
//    hand silently; grading appears only in the hand-end review, which
//    lists EVERY decision with its verdict.
//  - XP and hearts are applied AT THE REVIEW (not mid-hand): the review
//    of hand 1 must show +10 XP for the one correct decision and one
//    heart lost for the wrong one; a perfect hand 2 shows the +10 bonus.
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const server = spawn('python3', ['-m', 'http.server', '8936', '-d', 'dist'], { cwd: '/home/hatch/workspace/poker-coach', stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const errors = []
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.addInitScript(() => { Math.random = () => 0.5 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('http://localhost:8936/', { waitUntil: 'networkidle' })
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
    g.hearts = 99
    localStorage.setItem('poker-coach-game-v1', JSON.stringify(g))
  })
  await page.reload({ waitUntil: 'networkidle' })

  // the full hands of the first lesson (Tools → ידיים מלאות since 2026-12-02) -> intro -> start
  const { openHands } = await import(new URL('./ex-driver.mjs', import.meta.url))
  await openHands(page, 0)
  await page.getByText('התחל שיעור').click()
  await page.waitForSelector('.opt-btn')

  // --- hand 1 (hs1): we are inside a hand, history visible, no feedback UI
  // the story so far is folded behind a toggle (less text on screen)
  assert.equal(await page.locator('.hand-history').count(), 0, 'history folded by default')
  await page.locator('.hh-toggle').click()
  assert.ok(await page.locator('.hand-history').isVisible(), 'hand history opens on tap')
  assert.equal(await page.locator('.fbanner').count(), 0, 'no feedback banner in hand mode')
  assert.equal(await page.locator('.review-item').count(), 0, 'no review mid-hand')
  await page.screenshot({ path: 'qa-shots/hands-01-play.png' })

  // D1: pick the CORRECT raise (by label) — the hand must CONTINUE
  // silently: new decision buttons, still no banner, no review, no XP text.
  // answers are shuffled now: pick the correct raise by its label, not its position
  await page.locator('.opt-btn', { hasText: 'העלאה ל־₪3' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.opt-btn').length >= 3)
  assert.equal(await page.locator('.fbanner').count(), 0, 'still no banner after a correct pick')
  assert.equal(await page.locator('.review-item').count(), 0, 'still no review after a correct pick')
  if (!(await page.locator('.hand-history').count())) await page.locator('.hh-toggle').click()
  const hist = await page.locator('.hand-history').innerText()
  assert.ok(hist.includes('העלית ל־₪3'), 'history recorded the raise')
  await page.screenshot({ path: 'qa-shots/hands-02-midhand.png' })

  // D2: deliberately WRONG decision (check with top pair) — the hand ends,
  // and ONLY NOW the review appears, grading both decisions.
  await page.locator('.opt-btn', { hasText: 'צ׳ק' }).first().click()
  await page.waitForSelector('.review-item')
  assert.equal(await page.locator('.review-item').count(), 2, 'review lists both decisions')
  assert.equal(await page.locator('.review-item.ok').count(), 1, 'one decision graded correct')
  assert.equal(await page.locator('.review-item.bad').count(), 1, 'one decision graded wrong')
  assert.ok(await page.locator('.hand-result').isVisible(), 'hand result banner visible')
  const score = await page.locator('.hand-score').innerText()
  assert.ok(score.includes('+10 XP'), `review shows +10 XP for the single correct decision, got: ${score}`)
  // result vs decision (user test 2026-12-01): checking top pair here still WINS the pot, so the
  // wrong decision costs no heart — the review says "this time it worked, but…" instead
  const won = await page.locator('.hand-result').innerText()
  if (await page.locator('.lucky-card').count()) assert.ok(!score.includes('לב'), `lucky win: no heart, got: ${score}`)
  else assert.ok(score.includes('ירד לב אחד'), `review shows one heart lost, got: ${score} (${won})`)
  await page.screenshot({ path: 'qa-shots/hands-03-review.png' })

  // --- hand 2 (hs2): one decision; play it perfectly -> perfect bonus.
  await page.locator('.big-btn', { hasText: 'ליד הבאה' }).click()
  await page.waitForSelector('.opt-btn')
  await page.locator('.opt-btn', { hasText: 'קיפול' }).first().click()
  await page.waitForSelector('.review-item')
  assert.equal(await page.locator('.review-item').count(), 1, 'second hand review lists its decision')
  assert.equal(await page.locator('.review-item.ok').count(), 1, 'second hand decision correct')
  const score2 = await page.locator('.hand-score').innerText()
  assert.ok(score2.includes('+20 XP'), `perfect hand shows 10 + 10 bonus, got: ${score2}`)
  assert.ok(score2.includes('בונוס'), 'perfect-hand bonus labeled')
  await page.screenshot({ path: 'qa-shots/hands-04-review2.png' })

  // --- quick drill entry exists and opens the spot trainer
  await page.evaluate(() => { location.hash = '' })
  await page.goto('http://localhost:8936/', { waitUntil: 'networkidle' })
  await page.locator('.tab-btn', { hasText: 'תרגול מהיר' }).click()
  await page.waitForSelector('.day-card')
  await page.locator('.day-card:not(.personal-drill)').first().click() // the idea cards (the personal drill card comes first when there is history)
  await page.waitForSelector('.big-btn')
  assert.ok((await page.locator('body').innerText()).includes('בוא נתאמן'), 'quick drill trainer opens')

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('smoke-hands: PASS')
} finally {
  await browser.close()
  server.kill()
}
