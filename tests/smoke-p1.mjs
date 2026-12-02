// P1 polish smoke (2026-11-29): checks items 6–14 of the launch plan.
// Run after `npm run build` and `node tests/compile-tests.mjs`. PW_CORE / CHROME as smoke-v6.
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const PORT = 8943
const BASE = `http://localhost:${PORT}/`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', 'dist'], { cwd: ROOT, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const errors = []
const { ALL_HANDS: SCRIPTED } = await import('/tmp/pokertest/hands.js')
async function newPage(label, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`${label}: ${String(e)}`))
  await page.goto(BASE, { waitUntil: 'load' })
  await page.waitForSelector('.pnode')
  return { ctx, page }
}

try {
  // #6 onboarding: dots, back, change the answer
  {
    const { ctx, page } = await newPage('6')
    assert.ok((await page.locator('.level-card .ob-step').innerText()).includes('שלב 1 מתוך 2'))
    await page.locator('.level-opt', { hasText: 'שיחקתי כמה פעמים' }).click()
    assert.ok((await page.locator('.setup-card .ob-step').innerText()).includes('שלב 2 מתוך 2'))
    await page.locator('.ob-back').click()
    assert.ok(await page.locator('.level-opt.on', { hasText: 'שיחקתי כמה פעמים' }).isVisible(), 'previous answer shown as chosen')
    await page.locator('.level-opt', { hasText: 'משחק באופן קבוע' }).click()
    assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-prefs-v1')))).level, 'regular', 'answer changed')
    console.log('✓ #6 onboarding: step dots, back to step 1, answer changed')
    await ctx.close()
  }
  // #7 percents isolated, #8 seat map marks, #12 completion celebration
  {
    const { ctx, page } = await newPage('7')
    await page.locator('.tab-btn', { hasText: 'כלים' }).click()
    await page.locator('.tool-btn', { hasText: 'השיעורים המלאים' }).click()
    await page.locator('.day-card').first().click()
    await page.locator('p bdi[dir="ltr"]', { hasText: '%' }).first().waitFor() // the day screen loads on first open
    const pct = await page.locator('p bdi[dir="ltr"]', { hasText: '%' }).count()
    assert.ok(pct > 0, 'percent figures are bidi-isolated')
    await page.goBack(); await page.goBack(); await page.waitForSelector('.tool-list')
    console.log(`✓ #7 RTL: ${pct} percent runs isolated on day 1`)
    const { openHands } = await import(new URL('./ex-driver.mjs', import.meta.url))
    await openHands(page, 0) // the full hands keep the seat map (Tools → ידיים מלאות)
    await page.getByText('התחל שיעור').click()
    await page.waitForSelector('.seat-diagram')
    assert.equal(await page.locator('.seat-diagram g[aria-label*="כפתור"]').count(), 1, 'button D on the map')
    assert.equal(await page.locator('.seat-diagram g[aria-label="סמול בליינד"], .seat-diagram g[aria-label="ביג בליינד"]').count(), 2, 'both blinds on the map')
    const named = await page.$$eval('.felt-box .pcard', cs => cs.map(c => c.getAttribute('aria-label')))
    assert.ok(named.length && named.every(n => /^(אס|מלך|מלכה|נסיך|\d+) (פיק|לב|יהלום|תלתן)$/.test(n ?? '')), `cards have spoken names: ${named}`)
    console.log('✓ #8 seat map: D and both blinds · #14 cards named like', named[0])
    for (let i = 0; i < 90; i++) {
      if (await page.getByText('השיעור הושלם').isVisible().catch(() => false)) break
      if (await page.locator('.review-item').count() > 0) { await page.locator('.action-dock .big-btn').click(); await page.waitForTimeout(60); continue }
      const title = await page.locator('.hand-title').innerText()
      const sit = (await page.locator('.situation-card .q-text').innerText()).trim()
      const d = SCRIPTED.find(h => h.title === title)?.decisions.find(x => x.situation.trim() === sit)
      await page.locator('.opt-btn', { hasText: d.actions.find(x => x.correct).label }).first().click()
      await page.waitForTimeout(60)
    }
    assert.ok(await page.locator('.confetti i').count() > 0, 'confetti on a good lesson')
    await page.waitForTimeout(900)
    assert.match(await page.locator('.xp-line').innerText(), /^\+\d+ XP$/, 'XP counted up')
    console.log('✓ #12 completion: confetti + XP count-up')
    await ctx.close()
  }
  // #9 table tab, #10 Hebrew date, #11 back
  {
    const { ctx, page } = await newPage('9')
    await page.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await page.getByRole('button', { name: 'שב לשולחן' }).waitFor() // the table screen loads on first open
    assert.equal(await page.locator('.app > .sub').count(), 0, 'no duplicate intro paragraph')
    await page.evaluate(() => { const j = JSON.parse(localStorage.getItem('poker-coach-journey-v1')); j.counters.hands = 3; localStorage.setItem('poker-coach-journey-v1', JSON.stringify(j)) })
    await page.reload({ waitUntil: 'load' }); await page.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await page.getByRole('button', { name: 'חזור לשולחן' }).waitFor({ timeout: 5000 }) // returning player CTA
    console.log('✓ #9 table tab: one intro, CTA by new/returning')
    await page.locator('.tab-btn', { hasText: 'כלים' }).click()
    await page.locator('.tool-btn', { hasText: 'המשחק שלי' }).click()
    const input = page.locator('.date-input')
    assert.equal(await input.evaluate(el => getComputedStyle(el).textAlign), 'right')
    const d = new Date(Date.now() + 5 * 864e5), p2 = x => String(x).padStart(2, '0')
    const he = `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`
    await input.fill('31/02/2026')
    assert.ok((await page.locator('.date-hint').innerText()).includes('לא תקין'), 'invalid date flagged')
    await input.fill(he)
    await page.waitForLoadState('load'); await page.waitForSelector('.pnode, .date-input')
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-settings-v1')).gameDate)
    assert.equal(saved, `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, 'dd/mm/yyyy saved as the right date')
    console.log(`✓ #10 date: ${he} typed in Hebrew order, invalid dates refused`)
    await page.locator('.tab-btn', { hasText: 'כלים' }).click()
    await page.locator('.tool-btn', { hasText: 'מילון' }).click()
    await page.goBack(); await page.waitForSelector('.tool-list')
    await page.locator('.tool-btn', { hasText: 'השיעורים המלאים' }).click(); await page.locator('.day-card').first().click()
    await page.goBack(); assert.ok(await page.locator('.day-list').isVisible(), 'back: day → lessons')
    await page.goBack(); assert.ok(await page.locator('.tool-list').isVisible(), 'back: lessons → tools')
    console.log('✓ #11 back: tool → tools, day → lessons → tools')
    await ctx.close()
  }
  // #13 wide layouts, #14 touch targets + contrast
  {
    for (const [w, h] of [[820, 1180], [1024, 768]]) {
      const { ctx, page } = await newPage(`13-${w}`, { width: w, height: h })
      // the home is one centred path (owner 2026-12-01: minimal); the CTA is centred and on screen
      const r = await page.locator('.continue-btn').evaluate(el => { const b = el.getBoundingClientRect(); return { mid: (b.left + b.right) / 2, bottom: b.bottom, w: innerWidth, h: innerHeight } })
      assert.ok(Math.abs(r.mid - r.w / 2) < 120 && r.bottom < r.h, `${w}px: start button centred and visible ${JSON.stringify(r)}`)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= w)
      await ctx.close()
    }
    console.log('✓ #13 tablet 820 and 1024: centred path with the start button on screen, no horizontal scroll')
    const { ctx, page } = await newPage('14')
    await page.locator('.level-opt').first().click()
    const small = await page.$$eval('button', bs => bs.filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== 'hidden' && (r.height < 43.5 || r.width < 43.5) }).map(b => `${b.className || b.textContent?.slice(0, 20)} ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`))
    assert.deepEqual(small, [], `touch targets under 44px: ${small.join(', ')}`)
    // muted text (--text-3) on the darkest and lightest surfaces it sits on: AA (≥ 4.5:1)
    const ratios = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement)
      const hex = v => css.getPropertyValue(v).trim()
      const lum = h => { const n = h.replace('#', ''); const c = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
      const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
      return ['--bg', '--surface', '--surface-2', '--surface-3'].map(bg => [bg, cr(hex('--text-3'), hex(bg)), cr(hex('--text-2'), hex(bg))])
    })
    for (const [bg, r3, r2] of ratios) { assert.ok(r3 >= 4.5, `--text-3 on ${bg}: ${r3.toFixed(2)}`); assert.ok(r2 >= 4.5, `--text-2 on ${bg}: ${r2.toFixed(2)}`) }
    console.log('✓ #14 a11y: every home button ≥44px, muted text AA')
    await ctx.close()
  }
  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE P1 OK')
} finally {
  await browser.close()
  server.kill()
}
