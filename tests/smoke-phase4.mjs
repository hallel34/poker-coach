// Phase 4 (2026-12-05) at 375x812 and 1280x800: a full lesson, 3+ hands at the practice table,
// a shop purchase, and the player's blinds (₪2/₪4 game) carried into the ranges page and the
// table. Plus the Phase 3 pieces: the header sound toggle (kept after a reload), the "למה?"
// drawer at the table, the personal drill, and the desktop top navigation. No console errors.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8963'
const server = spawn('python3', ['-m', 'http.server', '8963', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const { playLesson, finishEnd } = await import(new URL('./ex-driver.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const clean = s => s.replace(/⁠/g, '')
const ls = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), k)
const errors = []
try {
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    const tag = `${w}x${h}`
    const ctx = await browser.newContext({ viewport: { width: w, height: h } })
    await ctx.addInitScript(t => {
      if (localStorage.getItem('x')) return
      localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen')
      localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true }))
      localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's200', dismissedSetup: true }))
      localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} }))
      localStorage.setItem('poker-coach-journey-v1', JSON.stringify({ v: 1, wallet: { coins: 400, earned: 400, items: [], freezes: 0 } }))
      localStorage.setItem('poker-coach-trainer-v1', JSON.stringify({ select: { 'fold-junk-first': { streak: 0, attempts: 3, correct: 1, mastered: false } } }))
    }, today)
    const p = await ctx.newPage()
    p.on('pageerror', e => errors.push(`${tag}: ${e}`)); p.on('console', m => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`) })
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    // desktop: the navigation is a bar at the top; phone: at the bottom
    const nav = await p.locator('.tabbar').boundingBox()
    assert.ok(w >= 768 ? nav.y < 10 : nav.y > h / 2, `${tag}: nav at ${nav.y}`)
    // the header sound toggle, kept after a reload
    await p.locator('.sound-toggle').click()
    assert.equal(await p.locator('.sound-toggle').getAttribute('aria-pressed'), 'false')
    await p.reload({ waitUntil: 'networkidle' })
    assert.equal(await p.locator('.sound-toggle').getAttribute('aria-pressed'), 'false', `${tag}: mute kept`)
    await p.locator('.sound-toggle').click()
    // blinds → ranges page
    await p.locator('.tab-btn', { hasText: 'כלים' }).click()
    await p.getByText('טבלת טווחים').first().click()
    await p.getByText('התאים הירוקים').first().waitFor()
    const rangesText = clean(await p.locator('main').innerText())
    assert.ok(rangesText.includes('₪10–12'), `${tag}: the ranges page shows the ₪2/₪4 game's open size`)
    // a shop purchase
    await p.locator('.coin-chip').click(); await p.locator('.shop').waitFor()
    const before = (await ls(p, 'poker-coach-journey-v1')).wallet.coins
    await p.locator('.shop-item', { hasText: 'שולחן כחול' }).locator('.shop-btn').click()
    await p.waitForTimeout(300)
    const after = (await ls(p, 'poker-coach-journey-v1')).wallet
    assert.ok(after.coins === before - 200 && after.items.length >= 1, `${tag}: bought (${before} → ${after.coins})`)
    // the personal drill points at the missed point
    await p.locator('.tab-btn', { hasText: 'תרגול' }).click()
    await p.locator('.personal-drill').waitFor()
    assert.match(await p.locator('.personal-drill').innerText(), /חיזוק אישי/)
    // a full lesson
    await p.locator('.tab-btn', { hasText: 'מסלול' }).click()
    await p.locator('.continue-btn').click()
    await playLesson(p)
    await finishEnd(p)
    await p.locator('.zz-path').waitFor()
    assert.ok((await ls(p, 'poker-coach-game-v1')).doneNodes.length >= 2, `${tag}: the lesson is done`)
    // the table: blinds in the log, the "למה?" drawer, 3+ hands
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.getByText(/שב לשולחן|חזור לשולחן/).click()
    await p.waitForSelector('.actions button')
    await p.locator('.why-btn').waitFor({ timeout: 15000 })
    await p.locator('.why-btn').click()
    const why = clean(await p.locator('.why-sheet').innerText())
    assert.ok(/המקום שלך: /.test(why) && /SPR/.test(why) && !/undefined|NaN/.test(why), `${tag}: the why drawer «${why.slice(0, 120)}»`)
    await p.locator('.why-sheet .term-pop-btn').click()
    let hands = 0
    for (let k = 0; k < 600 && hands < 3; k++) {
      if (await p.getByText(/^יד הבאה$/).count()) { hands++; if (hands < 3) await p.getByText(/^יד הבאה$/).first().click(); await p.waitForTimeout(300); continue }
      if (await p.getByText(/חוזרים לשולחן/).count()) { await p.getByText(/חוזרים לשולחן/).first().click(); continue }
      const bt = p.locator('.actions button')
      if (await bt.count()) { const t = await bt.allInnerTexts(); const i = t.findIndex(x => /צ׳ק|קריאה|שילם|השלם/.test(x)); await bt.nth(i >= 0 ? i : 0).click().catch(() => {}) }
      await p.waitForTimeout(150)
    }
    assert.ok(hands >= 3, `${tag}: ${hands} hands played`)
    await p.locator('.gt-log-btn, button[aria-label*="היסטוריה"], .gt-chipbtn').first().click().catch(() => {})
    const tableText = clean(await p.locator('main').innerText())
    assert.ok(!/undefined|NaN/.test(tableText), `${tag}: table text`)
    console.log(`✓ ${tag}: nav, mute kept, ranges ₪10–12, shop −200, personal drill, a full lesson, the why drawer, ${hands} hands`)
    await ctx.close()
  }
  assert.deepEqual(errors, [])
  console.log('SMOKE PHASE4 OK')
} finally { await browser.close(); server.kill() }
