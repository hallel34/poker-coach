// Round 9 acceptance in the browser, 360×800, a brand-new user (no storage, like incognito):
//  1. onboarding as a beginner with ₪50, "אחר כך", then "התחל": the lesson opens — 5 out of 5
//  2. quick practice and 3 tools screens (checklist, ranges, glossary) open
//  3. when a screen's file cannot load: "משהו השתבש" with "חזרה למסלול", never an empty page
//  4. "המשחק שלי": reset progress needs two confirmations and starts the app from zero
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const PORT = 8973, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const errors = []
const blank = p => p.evaluate(() => (document.getElementById('root')?.innerText ?? '').trim().length < 5)
async function newUser({ block = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
  if (block) await ctx.route(/assets\/(ExerciseLesson|Trainer|Tools)-[^/]*\.js/, r => r.fulfill({ status: 404, contentType: 'text/html', body: 'not found' }))
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(600)
  await p.locator('button', { hasText: /^אף פעם לא שיחקתי/ }).click(); await p.waitForTimeout(400)
  await p.locator('button', { hasText: /^₪50/ }).click(); await p.waitForTimeout(400)
  // since round 13 (item 11) choosing the buy-in closes the card by itself; "אחר כך" stays only as a fallback
  const later = p.locator('button', { hasText: /^אחר כך/ })
  if (await later.count()) await later.first().click()
  await p.waitForTimeout(500)
  assert.equal(await later.count(), 0, 'the onboarding card closed after the buy-in')
  return { ctx, p }
}
try {
  // ---------- 1. "התחל" 5 out of 5 ----------
  for (let i = 1; i <= 5; i++) {
    const { ctx, p } = await newUser()
    await p.locator('button', { hasText: /^התחל$/ }).first().click()
    await p.locator('.ex-screen').waitFor({ timeout: 6000 })
    assert.ok(!(await blank(p)), `run ${i}: not an empty page`)
    await ctx.close()
  }
  console.log('✓ new user, beginner, ₪50, "אחר כך" → "התחל" opens the lesson: 5/5')
  // ---------- 2. quick practice + tools ----------
  {
    const { ctx, p } = await newUser()
    await p.locator('.tab-btn', { hasText: 'תרגול מהיר' }).click(); await p.locator('.day-card').first().click()
    await p.getByText('בוא נתאמן').waitFor({ timeout: 6000 })
    for (const name of ['צ׳קליסט לערב המשחק', 'טבלת טווחים', 'מילון בקטנה']) {
      for (let k = 0; k < 2; k++) { // the glossary failed "on and off": open each twice
        await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
        await p.locator('button', { hasText: name }).first().click(); await p.waitForTimeout(700)
        assert.ok(!(await blank(p)), `${name}: not an empty page`)
        assert.equal(await p.locator('.err-screen').count(), 0, `${name}: opened without an error`)
      }
    }
    console.log('✓ quick practice and the tools (checklist, ranges, glossary ×2) open for a new user')
    await ctx.close()
  }
  // ---------- 3. a file that cannot load → "משהו השתבש", never blank ----------
  {
    const { ctx, p } = await newUser({ block: true })
    for (let k = 0; k < 3 && !(await p.locator('.err-screen').count()); k++) {
      const start = p.locator('button', { hasText: /^התחל$/ }).first()
      if (await start.count()) await start.click().catch(() => {})
      await p.waitForTimeout(2500)
      assert.ok(!(await blank(p)), 'never an empty page')
    }
    const err = p.locator('.err-screen')
    await err.waitFor({ timeout: 6000 })
    assert.match(await err.innerText(), /משהו השתבש/)
    await err.getByRole('button', { name: 'חזרה למסלול' }).click()
    await p.locator('button', { hasText: /^התחל$/ }).first().waitFor()
    // the error is kept for debugging in "המשחק שלי"
    await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
    await p.locator('button', { hasText: 'המשחק שלי' }).first().click().catch(() => {})
    await p.waitForTimeout(800)
    console.log(`✓ a file that cannot load: "משהו השתבש" + "חזרה למסלול"; last error kept (${await p.locator('.last-error').count() ? 'shown' : 'not shown: tools themselves are blocked'})`)
    await ctx.close()
  }
  // ---------- 4. reset progress, two confirmations ----------
  {
    const { ctx, p } = await newUser()
    await p.locator('button', { hasText: /^התחל$/ }).first().click(); await p.locator('.ex-screen').waitFor()
    await p.locator('.ex-x').click(); await p.locator('.ex-leave').click(); await p.waitForTimeout(500)
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.xp = 123; g.doneNodes = ['select-1']; localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500)
    await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
    await p.locator('button', { hasText: 'המשחק שלי' }).first().click(); await p.waitForTimeout(500)
    await p.locator('.reset-1').click(); await p.locator('.reset-2').click(); await p.locator('.reset-3').click()
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(800)
    const g = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1') ?? '{}'))
    assert.ok(!g.xp && !(g.doneNodes ?? []).length, `progress cleared (xp ${g.xp}, done ${JSON.stringify(g.doneNodes)})`)
    assert.ok(await p.locator('button', { hasText: /^אף פעם לא שיחקתי/ }).isVisible(), 'onboarding again')
    console.log('✓ "איפוס התקדמות": two confirmations, then the app starts from onboarding')
    await ctx.close()
  }
  // ---------- 5. head to head is discoverable for a new user (item 7) ----------
  {
    const { ctx, p } = await newUser()
    const card = p.locator('.friday-entry.locked')
    await card.waitFor({ timeout: 4000 })
    const t = await card.innerText()
    assert.match(t, /ראש בראש/); assert.match(t, /נפתח אחרי השיעור הראשון/)
    assert.ok(await card.isDisabled(), 'locked card is not a dead tap')
    console.log('✓ new user: "החבר\'ה של ערב שישי" card shows "ראש בראש" and "נפתח אחרי השיעור הראשון"')
    await ctx.close()
  }
  // ---------- 6. bots: from a tap until the next button ≤ 2.5 s (item 3) ----------
  for (const speed of ['normal', 'fast']) {
    const { ctx, p } = await newUser()
    await p.evaluate(sp => { const k = 'poker-coach-prefs-v1'; const v = JSON.parse(localStorage.getItem(k) ?? '{}'); v.botSpeed = sp; localStorage.setItem(k, JSON.stringify(v)) }, speed)
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400)
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    const ready = '.gt-dock .actions button.check, .gt-dock .actions button.call, .gt-dock .actions button.fold, .gt-dock .actions button.raise'
    const times = []
    for (let k = 0; k < 30 && times.length < 16; k++) {
      await p.locator(ready).first().waitFor({ timeout: 8000 })
      const btns = p.locator('.gt-dock .actions button.check, .gt-dock .actions button.call')
      const b = (await btns.count()) ? btns.first() : p.locator(ready).first()
      const t0 = Date.now(); await b.click()
      // the next thing to tap: an action of yours, or "יד הבאה"
      await p.waitForFunction(() => [...document.querySelectorAll('.gt-dock .actions button')].some(x => !x.disabled && x.offsetParent), null, { timeout: 8000, polling: 50 })
      times.push(Date.now() - t0)
    }
    const max = Math.max(...times)
    assert.ok(max <= 2500, `${speed}: slowest wait ${max} ms (${times.join(', ')})`)
    console.log(`✓ bots (${speed === 'fast' ? 'מהיר' : 'רגיל'}): ${times.length} taps, slowest ${max} ms until the next button (≤2500)`)
    await ctx.close()
  }
  // ---------- 7. the full-hands lesson end is the same Dialog with X (item 8) ----------
  {
    const { ctx, p } = await newUser()
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.hearts = 99; localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
    await p.reload({ waitUntil: 'networkidle' })
    const { openHands } = await import(new URL('./ex-driver.mjs', import.meta.url))
    await openHands(p, 0); await p.getByText('התחל שיעור').click(); await p.waitForSelector('.opt-btn')
    for (let k = 0; k < 40 && !(await p.locator('.complete-screen').count()); k++) {
      const next = p.locator('.big-btn', { hasText: /^(ליד הבאה|לסיום השיעור)$/ })
      if (await next.count()) { await next.click(); await p.waitForTimeout(250); continue }
      const o = p.locator('.opt-btn'); if (await o.count()) await o.first().click().catch(() => {})
      await p.waitForTimeout(250)
    }
    const end = p.locator('.complete-screen[role="dialog"]')
    await end.waitFor({ timeout: 5000 })
    assert.equal(await end.getAttribute('aria-labelledby'), 'complete-h')
    await end.locator('.pb-dialog-x[aria-label="סגירה"]').click()
    await p.locator('.complete-screen').waitFor({ state: 'detached', timeout: 4000 })
    console.log('✓ full-hands lesson end: one Dialog, X "סגירה" closes it')
    await ctx.close()
  }
  const real = errors.filter(e => !/dynamically imported module|Failed to fetch/.test(e))
  assert.deepEqual(real, [], 'no page errors')
  console.log('\nsmoke-r9: all passed')
} finally {
  await browser.close(); server.kill()
}
