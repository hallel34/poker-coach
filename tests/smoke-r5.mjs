// Round 5 (5.12) acceptance in the browser:
//  - match: a wrong pair shows red on both tiles; the second wrong pair costs a heart at once;
//    found pairs stay green and the card ends with "כל הזוגות נמצאו!" (the screen never empties)
//  - 0 hearts: a wrong answer on the retry card keeps 0, a right one gives a heart back
//  - speed round: ×2 after 3 in a row, ×3 after 6, "המכפיל אופס" on a break, the summary shows
//    the multiplier's extra XP
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8964'
const server = spawn('python3', ['-m', 'http.server', '8964', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const { step, answer, finishEnd } = await import(new URL('./ex-driver.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const errors = []
const ctxWith = async (hearts, doneNodes = ['select-1']) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } })
  await ctx.addInitScript(([t, hearts, doneNodes]) => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts, heartsDay: t, doneNodes, lessonDays: [t], reinforce: {} })) }, [today, hearts, doneNodes])
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
  return { ctx, p }
}
const hearts = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).hearts)
try {
  // ---------- A. match: red tiles, a heart at the second wrong pair, green tiles stay ----------
  {
    const { ctx, p } = await ctxWith(5)
    await p.locator('.rules-lesson.open').first().click(); await p.locator('.ex-screen').waitFor()
    let found = false
    for (let i = 0; i < 20 && !found; i++) {
      const ex = await p.evaluate(() => window.__pbEx)
      if (ex?.type !== 'match-terms') { await step(p, true); continue }
      found = true
      const [a, b, c] = ex.payload.pairs
      const h0 = await hearts(p)
      await p.locator(`.match-col:nth-child(1) [data-pair="${a.id}"]`).click()
      await p.locator(`.match-col:nth-child(2) [data-pair="${b.id}"]`).click()
      await p.waitForTimeout(60)
      const reds = await p.locator('.match-tile.wrong').count(); if (reds !== 2) console.log(await p.locator('.match-tile').evaluateAll(es => es.map(e => e.className + ' ' + e.dataset.pair)))
      assert.equal(reds, 2, 'a wrong pair: both tiles turn red')
      assert.equal(await hearts(p), h0, 'the first wrong pair is free')
      await p.waitForTimeout(450)
      assert.equal(await p.locator('.match-tile.wrong').count(), 0, 'red for 400ms only')
      await p.locator(`.match-col:nth-child(1) [data-pair="${a.id}"]`).click()
      await p.locator(`.match-col:nth-child(2) [data-pair="${c.id}"]`).click()
      await p.waitForTimeout(100)
      assert.equal(await hearts(p), h0 - 1, 'the second wrong pair costs a heart right away')
      await p.waitForTimeout(400)
      for (const pr of ex.payload.pairs) {
        await p.locator(`.match-col:nth-child(1) [data-pair="${pr.id}"]`).click()
        await p.locator(`.match-col:nth-child(2) [data-pair="${pr.id}"]`).click()
        await p.waitForTimeout(320)
      }
      assert.equal(await p.locator('.match-tile.found').count(), ex.payload.pairs.length * 2, 'every tile stays on the card, green')
      assert.ok(await p.locator('.match-tile.found').first().isVisible(), 'found tiles are visible')
      assert.match(await p.locator('.match-note').innerText(), /כל הזוגות נמצאו!/)
      await p.locator('.ex-main').click(); await p.locator('.ex-sheet').waitFor()
      assert.equal(await hearts(p), h0 - 1, 'no second heart for the same card at the check')
    }
    assert.ok(found, 'a match card came up in the rules lesson')
    console.log('✓ match: red pair, heart at the second mistake, green tiles + "כל הזוגות נמצאו!"')
    await ctx.close()
  }
  // ---------- B. 0 hearts: wrong keeps 0, right gives one back ----------
  {
    const { ctx, p } = await ctxWith(1)
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    // lose the last heart on a card that costs one (not matching)
    for (let i = 0; i < 10 && (await hearts(p)) > 0; i++) {
      const t = (await p.evaluate(() => window.__pbEx))?.type
      await step(p, t === 'match-terms')
    }
    assert.equal(await hearts(p), 0, 'down to 0 hearts')
    await p.locator('.ex-practice-note').waitFor({ timeout: 4000 })
    const ty = (await p.evaluate(() => window.__pbEx)).type
    if (ty === 'bet-size' || ty === 'pot-odds') assert.ok(await p.locator('.ex-main:not([disabled])').count(), 'a slider retry card: "בדיקה" works without moving it')
    await step(p, false)
    assert.equal(await hearts(p), 0, '0 hearts + a mistake: still 0, no lower')
    assert.ok(await p.locator('.ex-practice-note').count(), 'another retry card comes')
    await step(p, true)
    assert.equal(await hearts(p), 1, '0 hearts → a right answer gives a heart back')
    console.log('✓ 0 hearts: mistake stays at 0, a right answer gives a heart back')
    await ctx.close()
  }
  // ---------- C. speed round: ×2 at 3, ×3 at 6, reset message, multiplier XP in the summary ----------
  {
    const { ctx, p } = await ctxWith(5)
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let i = 0; i < 30 && !(await p.locator('.ex-screen.end').count()); i++) await step(p, true)
    await p.evaluate(() => { window.__pbSpeedSeconds = 15 })
    for (let k = 0; k < 4 && !(await p.getByRole('button', { name: /סבב מהיר/ }).count()); k++) { await p.locator('.end-actions .big-btn').first().click(); await p.waitForTimeout(900) }
    await p.getByRole('button', { name: /סבב מהיר/ }).click(); await p.locator('.speed-card').waitFor()
    const tapRight = async (right = true) => {
      const ex = await p.evaluate(() => window.__pbSpeedEx)
      const kinds = Object.keys(ex.payload.labels)
      const k = right ? ex.answer : kinds.find(x => x !== ex.answer)
      await p.locator(`.speed .dc-btn.${k}`).click(); await p.waitForTimeout(330)
    }
    const mult = async () => (await p.locator('.speed-mult').innerText()).trim()
    // the header shows the multiplier the NEXT answer gets: ×2 once 3 are right (paid from the 4th, round 10)
    for (let n = 1; n <= 6; n++) { await tapRight(); if (n === 3) assert.equal(await mult(), '×2', '×2 after 3 in a row') }
    assert.equal(await mult(), '×3', '×3 after 6 in a row')
    await tapRight(); assert.equal(await mult(), '×3', '×3 is the top')
    await tapRight(false)
    assert.ok(await p.locator('.speed-reset').filter({ hasText: 'המכפיל אופס' }).isVisible(), '"המכפיל אופס" when the streak breaks')
    assert.equal(await mult(), '×1')
    await p.locator('.speed-end').waitFor({ timeout: 20000 })
    const bonus = Number((await p.locator('.speed-end .speed-bonus b').innerText()).replace(/\D/g, ''))
    // 7 right: 2,2,2,4,4,4,6 → base 14, multiplier extra 10 (round 10: ×2 from the 4th, ×3 from the 7th, as the label says)
    assert.equal(bonus, 10, `the summary shows the multiplier's extra XP (+${bonus})`)
    console.log(`✓ speed round: ×2 at 3, ×3 at 6, reset message, +${bonus} XP from the multiplier`)
    await ctx.close()
  }
  // ---------- D. table: rename the bots (no יוסי), the street once in the title ----------
  {
    const { ctx, p } = await ctxWith(5)
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.locator('.rename-bots').click()
    assert.ok(!(await p.locator('.table-intro').innerText()).includes('יוסי'), 'after the switch no bot is called יוסי')
    await p.getByText(/שב לשולחן|חזור לשולחן/).click(); await p.locator('.gt-title').waitFor()
    assert.match(await p.locator('.gt-title').innerText(), /יד 1 · לפני הפלופ/)
    const body = await p.locator('body').innerText()
    assert.ok(!body.includes('יוסי'), 'the renamed bots sit at the table')
    assert.equal((body.match(/לפני הפלופ/g) ?? []).length, 1, 'the street shows once')
    console.log('✓ table: bots renamed in one tap, the street once in the title')
    await ctx.close()
  }
  // ---------- E. splash: 1.2s, "דלג", taps pass through from the start of the fade ----------
  {
    const { ctx, p } = await ctxWith(5)
    await p.goto(BASE + '/#intro'); await p.reload()
    await p.locator('.mo-intro').waitFor()
    const t0 = Date.now()
    assert.ok(await p.getByRole('button', { name: 'דלג' }).isVisible(), 'a "דלג" button')
    await p.locator('.mo-intro.out').waitFor({ timeout: 2500 })
    assert.equal(await p.locator('.mo-intro.out').evaluate(e => getComputedStyle(e).pointerEvents), 'none', 'no taps caught while fading')
    await p.locator('.mo-intro').waitFor({ state: 'detached', timeout: 2000 })
    assert.ok(Date.now() - t0 < 2200, `the splash is short (${Date.now() - t0}ms)`)
    await p.reload(); await p.locator('.mo-intro').waitFor({ timeout: 3000 })
    await p.getByRole('button', { name: 'דלג' }).click()
    await p.locator('.mo-intro').waitFor({ state: 'detached', timeout: 1000 })
    console.log('✓ splash: 1.2s, "דלג", no taps caught while it fades')
    await ctx.close()
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('smoke-r5: all checks passed')
} finally { await browser.close(); server.kill() }
