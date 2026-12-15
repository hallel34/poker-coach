// Round 11 in the browser, 360×800 (the boot / three-build part is tests/boot-r11.mjs):
//  2. table: every "צ׳ק" moves the hand on (the screen changes, the button does not stay)
//  6. after a fold: no "יש לך כרגע" on the table
//  3. daily challenge: the fixed "כמה שחקנים בחרו כמוך?" line after the answer, no "X%"
//  4. profile: the title above = the step marked "הדרגה שלך" on the ladder
//  5. the "הישג חדש" / "משימה הושלמה" toast has an X, and Escape closes it
// 11. the toast is read as one sentence ("הישג חדש! השיעור הראשון · ..."), nothing glued
// 12. lesson titles say "50 הימורי חובה גדולים (50BB)"
// 13. a story sentence with a term ("יוסי דילג. התור שלך.") is read whole, not "דילג" + "ו."
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const { playLesson } = await import(new URL('./ex-driver.mjs', import.meta.url).href)
const PORT = 8986, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const errors = []
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
async function player(level = 'some') {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
  await ctx.addInitScript(([t, level]) => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level, autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular', botSpeed: 'fast' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 99, heartsDay: t, doneNodes: ['select-1', 'select-2'], lessonDays: [t], reinforce: {} })) }, [today, level])
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(400)
  return { ctx, p }
}
const GLUE = [/[א-ת][0-9₪]/, /[0-9%][א-ת]/, /[א-ת)][:.,!][א-ת0-9(]/, /\d(XP|צ׳יפים)/, /(הושלמה|הושלם|חדש!)[א-ת0-9]/]
const glued = s => GLUE.some(rx => rx.test(s.replace(/[⁦-⁩⁠‎‏]/g, '')))
try {
  // ---------- 2 + 6. table ----------
  {
    const { ctx, p } = await player()
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click()
    await p.locator('.game-screen').waitFor()
    let checks = 0, stuck = 0, folds = 0, mineAfterFold = 0
    for (let k = 0; k < 1800 && (checks < 6 || folds < 6); k++) {
      await p.waitForTimeout(200)
      const txt = await p.locator('.game-screen').innerText()
      if (await p.locator('.gt-hero.folded').count() && /יש לך כרגע/.test(txt)) mineAfterFold++
      const chk = p.locator('.game-screen .actions button.check', { hasText: 'צ׳ק' })
      if (checks < 6 && await chk.count() && await chk.first().isVisible()) {
        await chk.first().click({ timeout: 2000 }).catch(() => {}); checks++
        await p.waitForTimeout(2200)
        const after = await p.locator('.game-screen').innerText()
        if (after === txt) stuck++
        continue
      }
      const fold = p.locator('.game-screen .actions button.fold')
      if (await fold.count() && await fold.first().isVisible() && (checks >= 6 || k % 2 === 0)) { await fold.first().click({ timeout: 2000 }).catch(() => {}); folds++; continue }
      // after the 6 counted checks, a spot with nothing to call (first to act after the flop, or the big blind
      // checked to) offers only צ׳ק / הימור / אול־אין: check through it, uncounted. Without this the loop sat on
      // that spot until the end and failed with "folds: 2" whenever the cards led there (15.12.2026)
      if (await chk.count() && await chk.first().isVisible()) { await chk.first().click({ timeout: 2000 }).catch(() => {}); continue }
      const nxt = p.locator('.game-screen button', { hasText: /יד הבאה/ })
      if (await nxt.count() && await nxt.first().isVisible()) { await nxt.first().click({ timeout: 2000 }).catch(() => {}); continue }
      // the player calls every bet and can go bust: then only the rebuy button is offered — take it and play on
      // (before, the loop spent its remaining steps on a bust screen; since a call bigger than the stack is an
      // explicit all-in call, that came sooner and the loop ended with 2 folds)
      const rebuy = p.locator('.game-screen .rebuy-btn')
      if (await rebuy.count() && await rebuy.first().isVisible()) { await rebuy.first().click({ timeout: 2000 }).catch(() => {}); continue }
      const call = p.locator('.game-screen .actions button.call')
      if (await call.count() && await call.first().isVisible()) await call.first().click({ timeout: 2000 }).catch(() => {})
    }
    assert.ok(checks >= 3, `checks tried: ${checks}`); assert.equal(stuck, 0, `"צ׳ק" left the table unchanged ${stuck}/${checks} times`)
    assert.ok(folds >= 3, `folds: ${folds}`); assert.equal(mineAfterFold, 0, '"יש לך כרגע" after a fold')
    console.log(`✓ table: ${checks}/${checks} "צ׳ק" moved the hand on; ${folds} folds, never "יש לך כרגע" after one`)
    await ctx.close()
  }
  // ---------- 13. a story sentence is read whole ----------
  {
    const { ctx, p } = await player()
    // "ידיים מלאות": the situations are story sentences with terms ("יוסי וההימור החובה הגדול דילגו. התור שלך.")
    let seen = 0
    const bad = []
    const nodes = async () => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300); await p.locator('button', { hasText: 'ידיים מלאות' }).first().click(); await p.waitForTimeout(400); return p.locator('.hands-node') }
    const count = await (await nodes()).count()
    for (let i = 0; i < count && !seen; i++) {
      if (i) await nodes()
      await p.locator('.hands-node').nth(i).click(); await p.waitForTimeout(600)
      for (let k = 0; k < 4 && !seen; k++) {
        const said = await p.evaluate(() => [...document.querySelectorAll('.q-text .term-text')].map(e => ({ text: e.textContent, own: [...e.querySelectorAll('.term')].filter(t => t.onclick || t.getAttribute('role') || t.tabIndex >= 0).length })))
        for (const x of said) { seen++; if (x.own) bad.push(x.text) }
        if (!seen) { const go = p.locator('button:visible', { hasText: /^(התחל|להתחיל|בוא נתחיל|המשך)/ }).first(); if (await go.count()) await go.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(500) }
      }
    }
    const snap = seen ? await p.locator('.q-text').first().ariaSnapshot() : ''
    assert.deepEqual(bad, [])
    if (seen) {
      assert.ok(!/- text: ו\./.test(snap) && !/- (button|link)/.test(snap), `snapshot: ${snap}`)
      const sit = (await p.locator('.q-text').first().innerText()).trim(), head = sit.slice(0, 15)
      assert.equal(sit.split(head).length - 1, 1, `the sentence is on the page once: ${sit}`)
      await p.locator('.q-text .term').first().click(); await p.locator('.term-pop').waitFor({ timeout: 3000 })
      console.log('  ✓ tapping a term still opens its explanation')
      console.log(`✓ a situation with a term is one text for the reader: ${snap.split('\n')[0].slice(0, 90)}`)
    } else console.log('· no situation with a term on the first cards (unit test covers splitTerms)')
    await ctx.close()
  }
  // ---------- 3. daily challenge ----------
  {
    const { ctx, p } = await player('regular')
    await p.locator('.hs-pill.today-btn').click(); await p.locator('.daily-go').click(); await p.getByText(/אתגר היום ·/).waitFor()
    await p.locator('.opt-btn, .choice, button.option, .dc-btn').first().click().catch(() => {})
    await p.waitForTimeout(900)
    const after = await p.locator('body').innerText()
    assert.doesNotMatch(after, /% מהשחקנים|\d+% בחרו/)
    assert.match(after, /כמה שחקנים בחרו כמוך\?/, 'the fixed line after the answer')
    console.log('✓ daily challenge: after the answer, "כמה שחקנים בחרו כמוך? את זה לא נדע…", no "X%"')
    // ---------- 4. profile ----------
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.locator('.profile').waitFor()
    const title = (await p.locator('.profile-hero h1').innerText()).trim()
    const cur = p.locator('.lg-tier.current')
    assert.equal(await cur.count(), 1, 'one current step on the ladder')
    assert.match(await cur.getAttribute('aria-label'), new RegExp(`${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*הדרגה שלך`))
    console.log(`✓ profile: the title "${title}" is the step marked "הדרגה שלך" on the ladder`)
    // ---------- 12. 50BB ----------
    await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
    await p.locator('button', { hasText: 'השיעורים המלאים' }).first().click(); await p.waitForTimeout(500)
    const days = await p.locator('body').innerText()
    assert.match(days, /50 הימורי חובה גדולים \(50BB\)/); assert.doesNotMatch(days, /[^(]50BB[^)]/)
    console.log('✓ lesson titles: "50 הימורי חובה גדולים (50BB)"')
    await ctx.close()
  }
  // ---------- 5 + 11. toast: X, Escape, one sentence ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
    await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen') })
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click(); await p.waitForTimeout(300)
    await p.locator('button:visible', { hasText: /^התחל$/ }).first().click(); await p.waitForTimeout(300)
    await playLesson(p)
    await p.waitForTimeout(300)
    assert.ok(await p.locator('.pb-dialog .pb-dialog-x').first().isVisible(), '"השיעור הושלם" has an X')
    await p.keyboard.press('Escape'); await p.waitForTimeout(700)
    await p.locator('.celebrate').first().waitFor({ timeout: 5000 })
    const sr = await p.locator('.celebrate .cel-text .sr-only').first().textContent()
    assert.ok(!glued(sr), `toast read as: ${sr}`); assert.match(sr, /^(הישג חדש!|משימה הושלמה|אתגר השבוע הושלם) /)
    assert.ok(await p.locator('.celebrate .cel-x').isVisible(), 'the toast has an X')
    const n0 = await p.evaluate(() => document.querySelector('.celebrate .cel-text .sr-only')?.textContent)
    await p.keyboard.press('Escape'); await p.waitForTimeout(600)
    const n1 = await p.evaluate(() => document.querySelector('.celebrate .cel-text .sr-only')?.textContent ?? null)
    assert.notEqual(n1, n0, 'Escape closed that toast')
    if (n1) { await p.locator('.celebrate .cel-x').click(); await p.waitForTimeout(600); assert.notEqual(await p.evaluate(() => document.querySelector('.celebrate .cel-text .sr-only')?.textContent ?? null), n1, 'X closed the next one') }
    console.log(`✓ toast "${sr}": one sentence; Escape and X close it`)
    await ctx.close()
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('\nsmoke-r11: all passed')
} finally {
  await browser.close(); server.kill()
}
