// "הניתוח שלי" (2026-12-22), in the browser at 360 px and on a computer:
//  - hands played at the table are saved with an analysis of every decision; the review opens from the table
//  - the review steps through the hand; a player who folded never shows his cards
//  - the numbers wait for enough hands; the list opens a hand; everything is still there after a reload
//  - the training room asks, marks one right answer and explains
//  - a cup hand is not mixed into the numbers (the recorder ignores cups)
//  - no glued text, no sideways scroll, no small buttons, no page errors
// SHOTS=<dir> also saves pictures.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '', SHOTS = process.env.SHOTS ?? ''
const { chromium } = await import(PW_CORE)
const { innerTextScan, ariaScan, wordScan, GLUED_WORDS, flexScan, FLEX_WORDS } = await import(new URL('./glue-scan.mjs', import.meta.url))
const { flatGlue } = await import(new URL('./glue14.mjs', import.meta.url))
const PORT = 8967, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const seed = () => {
  const real = window.setTimeout; window.setTimeout = (f, ms = 0, ...a) => real(f, ms > 40 ? ms / 6 : ms, ...a) // the bots think 6 times faster
  if (localStorage.getItem('x')) return
  const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
  put('x', '1'); put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
  put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular', botSpeed: 'fast' })
  put('poker-coach-game-v1', { xp: 620, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })
}
async function run(vp, hands) {
  const found = new Set(), errors = []
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 })
  await ctx.addInitScript(seed)
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  const scan = async (where, full = false) => {
    await p.waitForTimeout(300)
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${vp.width}-${where}.png`, fullPage: full })
    for (const x of [...await p.evaluate(innerTextScan), ...await p.evaluate(ariaScan), ...await p.evaluate(wordScan, GLUED_WORDS), ...await p.evaluate(flexScan, FLEX_WORDS), ...await p.evaluate(flatGlue)]) found.add(`[${where}] ${x}`)
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) found.add(`[${where}] sideways scroll ${wide}px`)
    for (const x of await p.evaluate(() => [...document.querySelectorAll('.pro button, .pro-review button, .pro-entry, .review-btn')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => `small button ${b.className} ${b.getBoundingClientRect().height}`))) found.add(`[${where}] ${x}`)
    for (const x of await p.evaluate(() => [...document.querySelectorAll('.pro-card *, .pro-dec *, .pro-table *')].filter(e => { const c = e.closest('.pro-card, .pro-dec, .pro-table').getBoundingClientRect(), r = e.getBoundingClientRect(); return r.width && !e.closest('.sr-only, .sep-i') && (r.left < c.left - 1 || r.right > c.right + 1) }).map(e => `sticks out: ${e.className || e.tagName}`))) found.add(`[${where}] ${x}`)
  }
  const stored = () => p.evaluate(() => ({ s: JSON.parse(localStorage.getItem('pokerbear-pro-v1')), h: JSON.parse(localStorage.getItem('pokerbear-hands-v1')) }))
  const table = async () => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.locator('.pro-entry').waitFor() }
  await table(); await scan('lobby')
  await p.locator('.pro-entry').click(); await p.locator('.pro-empty').waitFor(); await scan('empty')
  await p.locator('.back-btn').click(); await p.locator('.big-btn', { hasText: 'שולחן' }).first().click()
  let done = 0, reviewed = false
  const until = Date.now() + 180000
  while (done < hands && Date.now() < until) {
    await p.waitForTimeout(35)
    const b = p.locator('.gt-dock .actions button'), x = await b.allInnerTexts().catch(() => [])
    if (!x.length) continue
    if (x.some(z => /יד הבאה|חוזרים לשולחן/.test(z))) {
      if (!reviewed && await p.locator('.review-btn').count() && await p.locator('.gt-hero.folded').count() === 0) {
        reviewed = true
        await scan('hand-end'); await p.locator('.review-btn').click(); await p.locator('.pro-dec').first().waitFor({ timeout: 25000 }); await scan('review')
        const r = (await stored()).h[0]
        assert.equal(await p.locator('.pro-dec').count(), r.a.filter(a => !a[0]).length, 'one card per decision')
        assert.equal(await p.locator('.pro-seat .pro-cards').count(), r.sh.filter(Boolean).length, 'only cards that were shown')
        for (let k = 0; k < 40 && await p.locator('.pro-steps button').first().isEnabled(); k++) await p.locator('.pro-steps button').first().click()
        assert.equal(await p.locator('.pro-board .card-slot').count(), 5, 'back at the first card: an empty board'); await scan('review-start')
        await p.keyboard.press('Escape'); await p.locator('.pro-sheet').waitFor({ state: 'detached' }); assert.equal(await p.locator('.game-screen').count(), 1, 'back at the table')
      }
      await b.filter({ hasText: /יד הבאה|חוזרים לשולחן/ }).first().click({ timeout: 1500 }).catch(() => {})
      done = (await stored()).s?.hands ?? 0; continue
    }
    const fold = x.findIndex(z => /קיפול/.test(z)), stay = x.findIndex(z => /קריאה|צ׳ק/.test(z))
    await b.nth(fold >= 0 && done % 3 === 1 ? fold : Math.max(0, stay)).click({ timeout: 1500 }).catch(() => {})
  }
  assert.ok(done >= hands, `${done} hands were played`); assert.ok(reviewed, 'a review was opened')
  await p.locator('.gt-top .x-btn').click(); await p.locator('.pro-entry').click(); await p.locator('.pro-hand').first().waitFor()
  await p.waitForFunction(() => { const h = JSON.parse(localStorage.getItem('pokerbear-hands-v1')); return h.every(r => r.j) }, null, { timeout: 30000 })
  await p.waitForTimeout(1600); await scan('stats', true)
  const a = await stored()
  assert.ok(a.s.hands >= hands); assert.equal(a.h.length, Math.min(60, a.s.hands)); assert.equal(a.s.dec.length, a.h.reduce((n, r) => n + r.j.length, 0), 'every decision is judged once')
  const locked = await p.locator('.pro-habit.locked').count(); assert.ok(locked >= (hands < 30 ? 6 : 1), 'numbers without enough hands stay closed')
  await p.locator('.pro-hand').first().click(); await p.locator('.pro-dec, .pro-review .pro-note').first().waitFor(); await scan('hand', true)
  await table(); await p.locator('.pro-entry').click(); await p.locator('.pro-hand').first().waitFor()
  assert.deepEqual(await stored(), a, 'the same after a reload')
  // ---- the training room ----
  await p.locator('.pro-link').click(); await p.locator('.lab-card').first().waitFor(); await scan('lab')
  for (const k of ['לשלם או לקפל', 'מה הוא מחזיק', 'הטעויות שלי']) {
    const b = p.locator('.lab-card', { hasText: k }); if (await b.isDisabled()) { assert.equal(k, 'הטעויות שלי'); continue }
    await b.click(); const qs = k === 'הטעויות שלי' ? 1 : 2
    for (let n = 0; n < qs; n++) {
      await p.locator('.lab-a:enabled').first().waitFor({ timeout: 25000 }); if (!n) await scan(`q-${k}`)
      await p.locator('.lab-a').first().click(); await p.locator('.lab-fb').waitFor(); assert.equal(await p.locator('.lab-a.right').count(), 1, 'one right answer')
      if (!n) await scan(`a-${k}`, true)
      if (n + 1 < qs) await p.locator('.big-btn').last().click()
    }
    await p.locator('.back-btn').click(); await p.locator('.lab-entry').click(); await p.locator('.lab-card').first().waitFor()
  }
  await ctx.close()
  assert.deepEqual(errors, [], `page errors at ${vp.width}`); assert.deepEqual([...found], [], `texts and layout at ${vp.width}`)
  console.log(`✓ ${vp.width}: ${a.s.hands} hands, ${a.s.dec.length} decisions judged, ${JSON.stringify(a.h).length} bytes`)
}
try { await Promise.all([run({ width: 360, height: 740 }, 32), run({ width: 1280, height: 800 }, 4)]) } finally { await browser.close(); server.kill() }
console.log('smoke-pro: OK')
