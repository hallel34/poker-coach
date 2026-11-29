// P0 launch-blocker smoke (2026-11-29), 390x844: onboarding → lesson 1 → home.
// 1. the stake card ("כמה עולה כניסה אצלכם?") does not come back once answered
// 2. path counters move after a finished lesson (partial progress shown)
// 3. the "החלטה נכונה" flash never carries into the next hand
// 4. a new question never shows an answer as already chosen
// 5. the practice table is open from the path, like from the tab bar
// Run after `npm run build` and `node tests/compile-tests.mjs`. PW_CORE / CHROME as smoke-v6.
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const PORT = 8941
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', 'dist'], { cwd: ROOT, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const errors = []
const { ALL_HANDS: SCRIPTED } = await import('/tmp/pokertest/hands.js')

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' })
  await page.waitForSelector('.pnode')

  // onboarding: level, then the stake card → "later"
  await page.locator('.level-opt', { hasText: 'שיחקתי כמה פעמים' }).click()
  assert.ok(await page.locator('.setup-card').isVisible(), 'stake card shown to a new user')
  await page.locator('.setup-card .link-btn.muted').click()
  assert.equal(await page.locator('.setup-card').count(), 0)

  // lesson 1: right on odd hands, one wrong answer on even hands
  await page.locator('.pnode.current').evaluate(el => el.click())
  await page.getByText('התחל שיעור').click()
  let hand = 0, decisions = 0, newHandChecks = 0
  for (let i = 0; i < 90; i++) {
    if (await page.getByText('השיעור הושלם').isVisible().catch(() => false)) break
    if (await page.locator('.review-item').count() > 0) {
      await page.locator('.action-dock .big-btn').click()
      await page.waitForSelector('.opt-btn, .complete-screen, .pause-screen')
      if (await page.locator('.opt-btn').count()) {
        // (3) a new hand never starts with the flash on screen
        assert.equal(await page.locator('.decision-flash').count(), 0, 'flash carried into the next hand')
        newHandChecks++
      }
      hand++
      continue
    }
    // (4) nothing pre-chosen: no graded class, and every option looks the same
    const looks = await page.$$eval('.action-dock .opt-btn', bs => bs.map(b => {
      const c = getComputedStyle(b); return `${b.className.includes('correct') || b.className.includes('wrong')}|${c.borderColor}|${c.backgroundImage}`
    }))
    assert.ok(looks.length >= 2 && looks.every(l => l === looks[0]) && !looks[0].startsWith('true'), `an option looks pre-selected: ${looks.join(' / ')}`)
    decisions++
    const title = await page.locator('.hand-title').innerText()
    const sit = (await page.locator('.situation-card .q-text').innerText()).trim()
    const d = SCRIPTED.find(h => h.title === title)?.decisions.find(x => x.situation.trim() === sit)
    assert.ok(d, `decision not found: ${title}`)
    const a = d.actions.find(x => x.correct === (hand % 2 === 0))
    await page.locator('.opt-btn', { hasText: a.label }).first().click()
    await page.waitForTimeout(60)
  }
  assert.ok(decisions >= 3 && newHandChecks >= 1, `played ${decisions} decisions, ${newHandChecks} new hands`)

  // back to the map
  await page.locator('.x-btn').first().click().catch(() => {})
  // the end screen has "חזרה למפה" unless the lesson asks to reinforce (then: practice / replay / next) — go home either way
  await page.locator('.pnode, .complete-screen').first().waitFor()
  if (!(await page.locator('.pnode').count())) {
    const home = page.getByRole('button', { name: 'חזרה למפה' })
    if (await home.count()) await home.first().click(); else await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' })
  }
  await page.waitForSelector('.pnode.done')
  // (1) the stake card stays gone, also after a reload
  assert.equal(await page.locator('.setup-card').count(), 0, 'stake card came back after lesson 1')
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.pnode')
  assert.equal(await page.locator('.setup-card').count(), 0, 'stake card came back after a reload')
  // (2) counters moved
  const sub = await page.locator('.path-section[data-idea="select"] .sb-sub').innerText()
  const node = await page.locator('.node-row.done .node-mastery').first().innerText()
  assert.ok(/בדרך/.test(sub) || !/^0\//.test(sub.split('·')[1]?.trim() ?? ''), `idea counter did not move: ${sub}`)
  assert.ok(/בדרך/.test(node) || !node.startsWith('0/'), `lesson counter did not move: ${node}`)
  // (5) the table node is open from the path
  const tableRow = page.locator('.node-row', { hasText: 'שולחן אימון' })
  assert.ok(await tableRow.evaluate(el => el.classList.contains('open') || el.classList.contains('current') || el.classList.contains('done')), 'table node locked on the path')
  await tableRow.locator('.pnode').evaluate(el => el.click())
  await page.getByText('שב לשולחן').waitFor()
  console.log(`✓ P0: stake card stays answered · counters "${node}" / "${sub.split('·').slice(1).join('·').trim()}" · no flash on ${newHandChecks} new hands · ${decisions} questions with nothing pre-chosen · table open from the path`)
  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE P0 OK')
  await ctx.close()
} finally {
  await browser.close()
  server.kill()
}
