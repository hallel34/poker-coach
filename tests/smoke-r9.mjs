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
  await p.locator('button', { hasText: /^אחר כך/ }).click(); await p.waitForTimeout(500)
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
  const real = errors.filter(e => !/dynamically imported module|Failed to fetch/.test(e))
  assert.deepEqual(real, [], 'no page errors')
  console.log('\nsmoke-r9: all passed')
} finally {
  await browser.close(); server.kill()
}
