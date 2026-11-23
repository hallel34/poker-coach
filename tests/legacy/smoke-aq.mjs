// AQ-spot smoke (2026-11-22): the exact spot from the user's phone
// screenshot — A♥ Q♦ vs Yossi (scenario c7, idea ג node 2) — must render
// in the user-CONFIRMED plain style: the approved wording verbatim,
// broken into one fact per line, fully readable from the first word.
// Also asserts the line breaks actually render (rendered height spans
// several lines) and that the correct answer (₪6 raise) is accepted.
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const ANCHOR = [
  'העלית לפני הפלופ, ויוסי שילם ונשאר ביד.',
  'ליוסי יש הרגל: הוא נשאר כמעט תמיד כשיש לו אס ביד, גם כשהקלף השני שלו חלש, כמו 3.',
  'על הלוח יש אס, אז יש לך זוג אסים. הקלף השני שלך הוא מלכה — קלף גבוה.',
  'יוסי מהמר ₪2, ובקופה ₪8.50.',
].join('\n')

const server = spawn('python3', ['-m', 'http.server', '8934', '-d', 'dist'], { cwd: '/home/hatch/workspace/poker-coach', stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const errors = []

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  // deterministic queues: rng 0 makes buildNodeQueue pick the first deal
  // of each type, and c7 is the first deal of its type
  await ctx.addInitScript(() => { Math.random = () => 0 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('http://localhost:8934/', { waitUntil: 'networkidle' })

  // unlock everything before weakace-2 (the node that holds c7's type),
  // and top up hearts so the walk through the queue cannot pause
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
    g.doneNodes = ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1']
    g.hearts = 99
    localStorage.setItem('poker-coach-game-v1', JSON.stringify(g))
  })
  await page.reload({ waitUntil: 'networkidle' })

  // weakace-2 is not the first node of its idea -> straight into play
  await page.locator('.pnode.current').click({ force: true })
  await page.waitForSelector('.opt-btn')

  let found = false
  for (let i = 0; i < 14 && !found; i++) {
    const raw = await page.locator('.q-text').evaluate(el => el.textContent)
    if (raw.includes('ליוסי יש הרגל')) {
      found = true
      // the rendered situation is the approved wording, byte for byte
      assert.equal(raw, ANCHOR, 'AQ spot situation must equal the approved anchor verbatim')
      // the lesson chrome is the only header, and the spot opens at top
      assert.equal(await page.locator('.lesson-top').count(), 1, 'expected exactly one lesson header')
      assert.equal(await page.locator('.app').count(), 0, 'home shell leaked into the lesson')
      const st = await page.evaluate(() => document.querySelector('.lesson-screen').scrollTop)
      assert.equal(st, 0, `spot did not open scrolled to top (scrollTop=${st})`)
      // line breaks render: 4 text lines must occupy real vertical space
      const box = await page.locator('.q-text').boundingBox()
      assert.ok(box && box.height >= 90, `situation looks collapsed (height=${box && box.height}) — line breaks not rendering?`)
      const rendered = await page.locator('.q-text').innerText()
      assert.ok(rendered.split('\n').filter(l => l.trim()).length >= 4, 'rendered text is not broken into lines')
      await page.screenshot({ path: 'qa-shots/aq-spot-new-style.png' })
      // the correct answer is the ₪6 raise
      await page.getByRole('button', { name: 'העלאה ל־₪6' }).click()
      await page.waitForSelector('.fbanner.good')
      console.log('✓ AQ spot: approved wording verbatim, lines render, fully readable, raise = correct')
      break
    }
    await page.locator('.opt-btn:not([disabled])').first().click()
    await page.waitForSelector('.fbanner')
    await page.locator('.fbanner-btn').click()
    if (await page.locator('.pause-screen').isVisible().catch(() => false)) break
    await page.waitForSelector('.opt-btn:not([disabled])')
  }
  assert.ok(found, 'the AQ-vs-Yossi spot (c7) never appeared in the weakace-2 lesson queue')
  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE AQ OK')
  await ctx.close()
} finally {
  await browser.close()
  server.kill()
}
