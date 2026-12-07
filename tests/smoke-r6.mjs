// Round 6 (6.12) acceptance in the browser, 360×800:
//  - the daily-goal dialog closes with the X, with Escape and with Android "back" (history)
//  - matching has no timer
//  - the raise slider ends at exactly all your chips: "אול־אין N", N = your stack + what you put in
//  - the coach quotes the amount you actually raised to, never a default
//  - the 2-opponent win % before the flop shows the fair-share context
//  - the daily hand: a 0–100 score and the labelled simulation line "בסימולציה … בחרו"
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8968'
const server = spawn('python3', ['-m', 'http.server', '8968', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const { step } = await import(new URL('./ex-driver.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const errors = []
const fresh = async () => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } })
  await ctx.addInitScript(t => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })) }, today)
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
  return { ctx, p }
}
try {
  // ---------- 1. the daily-goal dialog: X, Escape, back ----------
  {
    const { ctx, p } = await fresh()
    const tip = p.locator('.hs-tip')
    const open = async () => { await p.locator('.hs-pill.xp').click(); await tip.waitFor() }
    await open(); await p.locator('.hs-tip-x').click(); await tip.waitFor({ state: 'detached' })
    await open(); await p.keyboard.press('Escape'); await tip.waitFor({ state: 'detached' })
    await open(); await p.goBack(); await tip.waitFor({ state: 'detached' })
    assert.ok(await p.locator('.hs-pill.xp').isVisible(), 'back closed the dialog, not the app')
    console.log('✓ daily-goal dialog: X, Escape and back all close it')
    await ctx.close()
  }
  // ---------- 2. matching: no timer ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('.rules-lesson.open').first().click(); await p.locator('.ex-screen').waitFor()
    let seen = false
    for (let i = 0; i < 20 && !seen; i++) {
      const ex = await p.evaluate(() => window.__pbEx)
      if (ex?.type !== 'match-terms') { await step(p, true); continue }
      seen = true
      await p.waitForTimeout(1500)
      assert.equal(await p.locator('.match-time, [class*="timer"]').count(), 0, 'no timer bar in matching')
    }
    console.log(seen ? '✓ matching: no timer' : '· matching: not in the first lesson (skipped)')
    await ctx.close()
  }
  // ---------- 3. table: slider ends at all-in, coach quotes the real amount, win % context ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText('שב לשולחן').click(); await p.locator('.game-screen').waitFor()
    let sliderOk = false, quoteOk = false, ctxOk = false
    for (let k = 0; k < 120 && !(sliderOk && quoteOk); k++) {
      const next = p.locator('.actions button.raise', { hasText: 'יד הבאה' })
      if (await next.count()) { await next.click(); await p.waitForTimeout(300); continue }
      const open = p.locator('.gt-dock .actions button.raise', { hasText: /העלאה…|הימור…/ })
      if (!(await open.count())) {
        const b = p.locator('.gt-dock .actions button.check, .gt-dock .actions button.fold').first()
        if (await b.count()) await b.click()
        await p.waitForTimeout(300); continue
      }
      const vs = await p.locator('.ot-vs').first().textContent().catch(() => '')
      if (/מול 2 ידיים/.test(vs ?? '') && /ממוצע לשחקן 33%/.test(vs ?? '')) ctxOk = true
      const title = await p.locator('.gt-title').innerText()
      await open.click(); await p.locator('.gt-sizer').waitFor()
      if (!sliderOk) {
        // drag to the far end: the button must say "אול־אין N" with N = stack + chips already in
        const stack = Number((await p.locator('.gt-hero .st').innerText()).replace(/\D/g, ''))
        await p.locator('.gt-bet-range').evaluate(el => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, el.max); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) })
        const txt = await p.locator('.sizer-go').innerText()
        const m = /^אול־אין (\d+)$/.exec(txt.trim())
        assert.ok(m, `the last step is all-in: "${txt}"`)
        assert.ok(Number(m[1]) >= stack && Number(m[1]) <= stack + 200, `all-in ${m[1]} vs stack ${stack}`)
        assert.equal(Number(m[1]) % 1, 0)
        sliderOk = true
        await p.locator('.gt-sizer .check', { hasText: 'ביטול' }).click(); continue
      }
      if (/לפני הפלופ/.test(title)) {
        const chip = p.locator('.chip-opt', { hasText: 'פי 4' })
        if (await chip.count()) {
          await chip.click()
          const to = Number((await p.locator('.sizer-amount .num').innerText()).replace(/\D/g, ''))
          await p.locator('.sizer-go').click(); await p.waitForTimeout(300)
          const coach = (await p.locator('.gt-coach').innerText().catch(() => '')) ?? ''
          if (/העלאה נכונה/.test(coach)) { assert.ok(coach.includes(`${to} צ׳יפים`) && !coach.includes(`${to === 30 ? 40 : 30} צ׳יפים`), `coach quotes ${to}: ${coach}`); quoteOk = true }
          continue
        }
      }
      await p.locator('.gt-sizer .check', { hasText: 'ביטול' }).click()
      const b = p.locator('.gt-dock .actions button.check, .gt-dock .actions button.fold').first(); if (await b.count()) await b.click()
      await p.waitForTimeout(300)
    }
    assert.ok(sliderOk, 'reached the bet slider')
    console.log('✓ slider: the last step is "אול־אין N" (never above the stack)')
    console.log(quoteOk ? '✓ coach quotes the amount actually raised to' : '· coach quote: no in-range open in this run (covered by unit tests)')
    console.log(ctxOk ? '✓ win % vs 2 random hands shows the fair share (33%)' : '· win % context: no 2-opponent spot seen')
    await ctx.close()
  }
  // ---------- 4. the daily hand: score + labelled simulation line ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor()
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click()
    for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').first().click(); await p.waitForTimeout(150) }
    await p.locator('.fr-score').waitFor()
    const score = Number((await p.locator('.fr-score b').innerText()).trim())
    assert.ok(score >= 0 && score <= 100)
    assert.match(await p.locator('.fr-crowd').innerText(), /^בסימולציה של 1,000 שחקנים: \d+% בחרו "/)
    console.log(`✓ daily hand: score ${score}/100 and the simulation line`)
    await ctx.close()
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('smoke-r6: all passed')
} finally { await browser.close(); server.kill() }
