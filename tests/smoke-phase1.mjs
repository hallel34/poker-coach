// Phase 1 acceptance smoke (feat/phase-1-polish-measure):
// T2 a finished lesson shows the primary "next lesson" CTA
// T3 the home CTA is fully visible without scrolling at 390x844 and 320x640
// T4 at the end of a table hand no text is clipped behind the sticky button (320/390)
// T5 axe-core: no serious/critical violations on home, lesson, review, table, profile
// T1 analytics stay off in a normal build (nothing recorded)
// Run after `npm run build` and `node tests/compile-tests.mjs`. PW_CORE / CHROME as smoke-v6.
import { spawn } from 'node:child_process'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const AXE = readFileSync(`${ROOT}node_modules/axe-core/axe.min.js`, 'utf8')
const PORT = 8945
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
async function axe(page, label) {
  await page.addScriptTag({ content: AXE })
  const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations
    .filter(x => x.impact === 'serious' || x.impact === 'critical').map(x => `${x.id}×${x.nodes.length} [${x.nodes.slice(0, 4).map(n => `${n.target.join(' ')}: ${(n.any[0]?.message ?? '').slice(0, 90)}`).join(' | ')}]`))
  assert.deepEqual(v, [], `${label}: axe serious/critical violations: ${v.join(', ')}`)
}
async function playToEnd(page) {
  for (let i = 0; i < 90; i++) {
    if (await page.getByText('השיעור הושלם').isVisible().catch(() => false)) return
    if (await page.locator('.review-item').count() > 0) { await page.locator('.action-dock .big-btn').click(); await page.waitForTimeout(60); continue }
    const title = await page.locator('.hand-title').innerText()
    const sit = (await page.locator('.situation-card .q-text').innerText()).trim()
    const d = SCRIPTED.find(h => h.title === title)?.decisions.find(x => x.situation.trim() === sit)
    await page.locator('.opt-btn', { hasText: d.actions.find(x => x.correct).label }).first().click()
    await page.waitForTimeout(60)
  }
  throw new Error('lesson never completed')
}

try {
  // T3 home CTA above the fold
  for (const [w, h] of [[390, 844], [320, 640]]) {
    const { ctx, page } = await newPage(`T3-${w}`, { width: w, height: h })
    const r = await page.evaluate(() => { const c = document.querySelector('.continue-btn').getBoundingClientRect(); const t = document.querySelector('.tabbar').getBoundingClientRect(); return { top: c.top, bottom: c.bottom, tabTop: t.top } })
    assert.ok(r.top >= 0 && r.bottom <= r.tabTop, `${w}x${h}: CTA not fully visible (${Math.round(r.top)}..${Math.round(r.bottom)}, tab bar at ${Math.round(r.tabTop)})`)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= w, `${w}: horizontal scroll`)
    await ctx.close()
  }
  console.log('✓ T3: home CTA fully visible without scrolling at 390x844 and 320x640')

  // T5 home, lesson, review, profile + T2 lesson CTA + T1 analytics off
  {
    const { ctx, page } = await newPage('T2')
    await axe(page, 'home')
    await page.locator('.level-opt').first().click()
    const { step, playLesson } = await import(new URL('./ex-driver.mjs', import.meta.url))
    await page.locator('.pnode.current').evaluate(el => el.click())
    await page.locator('.ex-screen').waitFor(); await page.waitForTimeout(450)
    await axe(page, 'lesson')
    await (await import(new URL('./ex-driver.mjs', import.meta.url))).answer(page, true)
    await page.locator('.ex-main').click(); await page.locator('.ex-sheet').waitFor()
    await axe(page, 'review')
    await page.waitForTimeout(420); await page.locator('.ex-main').click() // round 8: double-tap guard
    await playLesson(page)
    const cta = page.locator('.end-actions .big-btn').first()
    for (let k = 0; k < 3 && !(await page.locator('.next-lesson-cta').count()); k++) { await cta.click(); await page.waitForTimeout(300) }
    const next = page.locator('.next-lesson-cta')
    assert.ok((await next.innerText()).includes('שיעור 2'), 'the last end screen names the next lesson')
    const box = await next.boundingBox()
    assert.ok(box.y + box.height <= 844, 'CTA reachable on screen')
    await page.screenshot({ path: `${ROOT}qa-shots/phase1-lesson-complete-390.png` })
    await next.click()
    await page.locator('.zz-node.current').waitFor()
    assert.ok((await page.locator('.zz-node.current .zz-title').innerText()).includes('שיעור 2'), 'back on the path, the next lesson is the current one')
    console.log('✓ T2: lesson end → "המשך: שיעור 2" → the path with the next lesson open')
    void step
    assert.equal(await page.evaluate(() => document.querySelector('.debug-panel')), null)
    await page.goto(`${BASE}#debug`, { waitUntil: 'load' }); await page.waitForSelector('.debug-panel')
    assert.ok((await page.locator('.debug-panel').innerText()).includes('OFF'), 'analytics are off in a normal build')
    console.log('✓ T1: analytics off in the production build; #debug panel reachable')
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForSelector('.pnode')
    await page.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await page.waitForSelector('.profile')
    await axe(page, 'profile')
    await ctx.close()
  }

  // T4 + T5 table
  for (const [w, h] of [[390, 844], [320, 640]]) {
    const { ctx, page } = await newPage(`T4-${w}`, { width: w, height: h })
    await page.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await page.getByText(/שב לשולחן|חזור לשולחן/).click()
    await page.waitForSelector('.actions button')
    if (w === 390) await axe(page, 'table')
    for (let k = 0; k < 300; k++) {
      if (await page.getByText(/יד הבאה|חוזרים לשולחן/).count()) break
      const bt = page.locator('.actions button')
      if (await bt.count()) { const t = await bt.allInnerTexts(); const i = t.findIndex(x => /צ׳ק|קריאה/.test(x)); await bt.nth(i >= 0 ? i : 0).click() }
      await page.waitForTimeout(200)
    }
    await page.waitForTimeout(600)
    const r = await page.evaluate(() => {
      const info = document.querySelector('.gt-info'), dock = document.querySelector('.gt-dock').getBoundingClientRect()
      info.scrollTop = info.scrollHeight
      const kids = [...info.children]
      const last = kids[kids.length - 1].getBoundingClientRect()
      return { infoBottom: info.getBoundingClientRect().bottom, dockTop: dock.top, lastBottom: last.bottom }
    })
    assert.ok(r.infoBottom <= r.dockTop + 1, `${w}: review area runs under the button`)
    assert.ok(r.lastBottom <= r.dockTop + 1, `${w}: last review line clipped behind the button`)
    console.log(`✓ T4 ${w}x${h}: hand review scrolls fully above "יד הבאה"`)
    await ctx.close()
  }
  console.log('✓ T5: axe — no serious/critical violations on home, lesson, review, table, profile')
  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE PHASE1 OK')
} finally {
  await browser.close()
  server.kill()
}
