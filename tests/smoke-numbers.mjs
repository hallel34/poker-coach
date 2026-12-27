// "המספרים והחישוב" in the browser at 360, 390 px and on a computer: at the table (the same chance and price
// as on the coach card), in the hand review, and under the table of ranges. SHOTS=<dir> also saves pictures.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const { chromium } = await import(process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs')
const { innerTextScan, ariaScan, wordScan, GLUED_WORDS } = await import(new URL('./glue-scan.mjs', import.meta.url))
const { flatGlue } = await import(new URL('./glue14.mjs', import.meta.url))
const SHOTS = process.env.SHOTS ?? '', PORT = 8972
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] })
const seed = () => {
  const real = window.setTimeout; window.setTimeout = (f, ms = 0, ...a) => real(f, ms > 40 ? ms / 6 : ms, ...a)
  if (localStorage.getItem('poker-coach-intro-v1')) return
  const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
  put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
  put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular', botSpeed: 'fast' })
  put('poker-coach-game-v1', { xp: 620, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })
}
async function run(vp) {
  const bad = new Set(), errors = [], streets = new Set()
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }); await ctx.addInitScript(seed)
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message))
  const scan = async (where, box, full = false) => {
    await p.waitForTimeout(250); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${vp.width}-${where}.png`, fullPage: full })
    for (const x of [...await p.evaluate(innerTextScan), ...await p.evaluate(ariaScan), ...await p.evaluate(wordScan, GLUED_WORDS), ...await p.evaluate(flatGlue)]) bad.add(`[${where}] ${typeof x === 'string' ? x : JSON.stringify(x)}`)
    for (const x of await p.evaluate(b => { const w = innerWidth, out = []
      if (document.documentElement.scrollWidth > w) out.push('sideways scroll')
      for (const e of document.querySelectorAll(`${b} .nm-row *, .gt-coachbtns *`)) { const r = e.getBoundingClientRect(); if (r.width && !e.closest('.sep-i') && (r.left < -1 || r.right > w + 1)) out.push(`outside: ${e.textContent.slice(0, 30)}`) }
      for (const e of document.querySelectorAll('.nm-head')) if (e.getBoundingClientRect().height < 48) out.push('small row')
      return out }, box)) bad.add(`[${where}] ${x}`)
  }
  const openAll = async box => { const c = p.locator(`${box} .nm-head[aria-expanded="false"]`); while (await c.count()) await c.first().click() }
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' })
  // ---- the table of ranges ----
  await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.locator('.tool-btn', { hasText: 'טבלת טווחים' }).click()
  await p.locator('.nm-start').waitFor();   assert.equal(await p.locator('.grid13 button.cell').count(), 169)
  await p.locator('.grid13 .cell').filter({ hasText: /^77$/ }).click(); await p.locator('.nm-start h3', { hasText: '77' }).waitFor()
  assert.equal(await p.locator('.nm-start .nm-row').count(), 4); assert.match(await p.locator('.nm-start [data-id="dealt"]').innerText(), /221/)
  await openAll('.nm-start'); await p.locator('.nm-start').scrollIntoViewIfNeeded(); await scan('range', '.nm-start', true)
  // ---- the table ----
  await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.locator('.big-btn', { hasText: 'שולחן' }).first().click()
  let hands = 0, reviewed = false; const until = Date.now() + 60000
  while (Date.now() < until && !(reviewed && streets.has(0) && streets.has(3) && hands >= 3)) {
    await p.waitForTimeout(40); const b = p.locator('.gt-dock .actions button'), x = await b.allInnerTexts().catch(() => []); if (!x.length) continue
    if (x.some(z => /יד הבאה|חוזרים לשולחן/.test(z))) {
      hands++
      if (streets.has(3) && !reviewed && await p.locator('.review-btn').count()) {
        await p.locator('.review-btn').click(); await p.locator('.pro-dec').first().waitFor({ timeout: 25000 })
        const f = p.locator('.pro-dec .pro-fold button.link-btn'), n = await p.locator('.pro-dec').count(); assert.equal(await f.count(), n, 'numbers for every decision')
        for (let i = 0; i < n; i++) await f.nth(i).click()
        assert.equal(await p.locator('.pro-dec .nm-list').count(), n)
        // the price in the numbers is the price in the text above it
        for (const d of await p.locator('.pro-dec').all()) { const pr = d.locator('[data-id="price"] .nm-value'); if (await pr.count() && await d.locator('.pro-opts').count()) assert.ok((await d.locator('.pro-think').innerText()).includes((await pr.innerText()).trim()), 'one price in the review') }
        await openAll('.pro-dec'); await p.locator('.pro-dec').last().scrollIntoViewIfNeeded(); await scan('review', '.pro-dec'); reviewed = true
        await p.keyboard.press('Escape'); await p.locator('.pro-sheet').waitFor({ state: 'detached' })
      }
      await b.filter({ hasText: /יד הבאה|חוזרים לשולחן/ }).first().click({ timeout: 1500 }).catch(() => {}); continue
    }
    const st = await p.locator('.gt-center .board .pcard').count()
    if (await p.locator('.nums-btn').count() && !streets.has(st)) {
      const card = (await p.locator('.gt-odds-tag').innerText()).match(/\d+%/g)
      if (!streets.size) await scan('table', '.gt-coachcard')
      await p.locator('.nums-btn').click(); await p.locator('.nm-sheet .nm-row').first().waitFor()
      const v = async id => (await p.locator(`.nm-sheet [data-id="${id}"] .nm-value`).innerText()).trim()
      assert.equal(await v('chance'), card[0], 'the same chance as on the card')
      if (/צריך/.test(await p.locator('.gt-odds-tag').innerText())) assert.equal(await v('price'), card[1], 'the same price as on the card')
      await scan(`sheet-${st}`, '.nm-sheet'); await openAll('.nm-sheet')
      assert.equal(await p.locator('.nm-sheet .nm-steps').count(), await p.locator('.nm-sheet .nm-row').count()); await scan(`sheet-${st}-open`, '.nm-sheet')
      await p.keyboard.press('Escape'); await p.locator('.pro-sheet').waitFor({ state: 'detached' }); assert.equal(await p.locator('.game-screen').count(), 1); streets.add(st)
    }
    const stay = x.findIndex(z => /קריאה|צ׳ק/.test(z)); await b.nth(Math.max(0, stay)).click({ timeout: 1500 }).catch(() => {})
  }
  assert.ok(streets.has(0) && streets.has(3) && reviewed, `opened on boards of ${[...streets]} cards, review: ${reviewed}`)
  assert.deepEqual([...bad], []); assert.deepEqual(errors, []); await ctx.close(); console.log(`smoke-numbers ${vp.width}: OK (${hands} hands, boards of ${[...streets].join(', ')} cards)`)
}
try {
  const r = await Promise.allSettled([{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 1280, height: 800 }].map(run))
  for (const x of r) if (x.status === 'rejected') { console.error(x.reason); process.exitCode = 1 }
} finally { await browser.close(); server.kill() }
