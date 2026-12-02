// Round 3 (2026-12-02 evening) — mobile fixes, at 360×740 and 390×844:
//  - decision cards: fold/call/raise buttons are visible, not covered, ≥ 44 px; a tap selects
//    (aria-pressed) and turns "בדיקה" on; the choice can change; a swipe selects the same way
//    and the card springs back to rest, fully on screen; no horizontal scroll
//  - speed round: every hand answered by tap or swipe is counted
//  - fill the blank: a real touch drag drops the word into the gap; a drop elsewhere sends it
//    back with "אפשר גם להקיש"
// PW_CORE / CHROME as smoke-v6; serves dist on 8965. Screenshots: qa-shots/round3/.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const { chromium } = await import(process.env.PW_CORE)
const { step } = await import(new URL('./ex-driver.mjs', import.meta.url))
const ROOT = new URL('..', import.meta.url).pathname
const SHOTS = `${ROOT}qa-shots/round3`; mkdirSync(SHOTS, { recursive: true })
const BASE = 'http://localhost:8965'
const server = spawn('python3', ['-m', 'http.server', '8965', '-d', `${ROOT}dist`], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const errors = []
export async function open(w, h, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })
  await ctx.addInitScript(e => {
    if (localStorage.getItem('x')) return
    localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen')
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: e.stakes ?? 's50', dismissedSetup: true }))
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' }))
  }, extra)
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return { ctx, p }
}
const noHScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth)
async function toType(p, type) {
  for (let i = 0; i < 30; i++) {
    const t = await p.evaluate(() => window.__pbEx?.type)
    if (t === type) return true
    if (await p.locator('.ex-screen.end').count()) return false
    await step(p, true)
  }
  return false
}
async function touchDrag(p, from, to) {
  const cdp = await p.context().newCDPSession(p)
  const pt = (x, y) => [{ x, y, id: 1 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from.x, from.y) })
  for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(from.x + (to.x - from.x) * k / 10, from.y + (to.y - from.y) * k / 10) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
try {
  for (const [w, h] of [[360, 740], [390, 844]]) {
    const { ctx, p } = await open(w, h)
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    assert.ok(await toType(p, 'decision'), 'a decision card')
    await p.waitForTimeout(450)
    await p.screenshot({ path: `${SHOTS}/${w}-decision-before.png` })
    // the buttons: visible, big, on top
    const btns = p.locator('.dc-buttons .dc-btn')
    const n = await btns.count()
    assert.ok(n >= 2, 'answer buttons shown')
    for (let i = 0; i < n; i++) {
      const b = await btns.nth(i).boundingBox()
      assert.ok(b.height >= 44 && b.width >= 44 && b.x >= 0 && b.x + b.width <= w, `button ${i}: ${JSON.stringify(b)}`)
      const top = await btns.nth(i).evaluate(el => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el === hit || el.contains(hit) })
      assert.ok(top, `button ${i} is not covered`)
    }
    assert.ok(await p.locator('.ex-main').isDisabled())
    await btns.nth(0).tap()
    assert.equal(await btns.nth(0).getAttribute('aria-pressed'), 'true')
    await p.locator('.ex-main:not([disabled])').waitFor({ timeout: 2000 }).catch(() => {})
    assert.ok(!(await p.locator('.ex-main').isDisabled()), 'a tap turns "בדיקה" on')
    await btns.nth(n - 1).tap()
    assert.equal(await btns.nth(0).getAttribute('aria-pressed'), 'false', 'the choice can change')
    await p.screenshot({ path: `${SHOTS}/${w}-decision-tap.png` })
    // a swipe: selects, then the card is back at rest and on screen
    const card = await p.locator('.dc-card').boundingBox()
    await touchDrag(p, { x: card.x + card.width / 2, y: card.y + card.height / 2 }, { x: card.x + card.width / 2 + 140, y: card.y + card.height / 2 })
    await p.waitForTimeout(700)
    const st = await p.locator('.dc-card').evaluate(el => ({ t: getComputedStyle(el).transform, r: el.getBoundingClientRect().right, l: el.getBoundingClientRect().left }))
    const m = st.t === 'none' ? [1, 0, 0, 1, 0, 0] : st.t.match(/-?[\d.e-]+/g).map(Number)
    assert.ok(Math.abs(m[1]) < 0.01 && Math.abs(m[4]) < 1 && Math.abs(m[5]) < 1, `card at rest after the swipe: ${st.t}`)
    assert.ok(st.l >= 0 && st.r <= w, `card on screen: ${st.l}..${st.r}`)
    assert.ok(await p.locator('.dc-buttons .dc-btn[aria-pressed="true"]').count() === 1, 'the swipe selected one answer')
    assert.ok(await noHScroll(p), 'no horizontal scroll')
    await p.screenshot({ path: `${SHOTS}/${w}-decision-swipe.png` })
    await p.locator('.ex-main').click(); await p.locator('.ex-sheet').waitFor()
    await p.screenshot({ path: `${SHOTS}/${w}-decision-checked.png` })
    console.log(`✓ ${w}: decision buttons visible + tappable, check turns on, swipe selects and the card returns to rest on screen`)
    await ctx.close()
  }
  // ---- speed round: taps and swipes all counted ----
  {
    const { ctx, p } = await open(390, 844)
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let i = 0; i < 40 && !(await p.locator('.ex-screen.end').count()); i++) await step(p, true)
    for (let k = 0; k < 3 && !(await p.getByRole('button', { name: /סבב מהיר/ }).count()); k++) { await p.locator('.end-actions .big-btn').first().click(); await p.waitForTimeout(300) }
    await p.evaluate(() => { window.__pbSpeedSeconds = 12 })
    await p.getByRole('button', { name: /סבב מהיר/ }).click(); await p.locator('.speed-card').waitFor()
    await p.locator('.speed-body .dc-btn').first().tap(); await p.waitForTimeout(400)
    await p.locator('.speed-body .dc-btn').last().tap(); await p.waitForTimeout(400)
    const c = await p.locator('.speed-card').boundingBox()
    await touchDrag(p, { x: c.x + c.width / 2, y: c.y + c.height / 2 }, { x: c.x + c.width / 2 - 140, y: c.y + c.height / 2 }); await p.waitForTimeout(400)
    await p.locator('.speed-end').waitFor({ timeout: 15000 })
    const total = await p.locator('.speed-end .end-card').nth(1).locator('b').innerText()
    assert.ok(/מתוך 3$/.test(total.trim()), `3 hands counted: ${total}`)
    console.log(`✓ speed round: 2 taps + 1 swipe → "${total}"`)
    await ctx.close()
  }
  // ---- fill the blank: real touch drag ----
  {
    const { ctx, p } = await open(390, 844)
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    assert.ok(await toType(p, 'fill-blank'), 'a fill-the-blank card')
    const ex = await p.evaluate(() => window.__pbEx)
    // a drop away from the gap: the chip comes back with the hint
    const chip = p.locator('.fill-chip').filter({ hasText: new RegExp(`^${ex.answer}$`) })
    let b = await chip.boundingBox()
    await touchDrag(p, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2, y: b.y + 200 })
    await p.waitForTimeout(200)
    assert.ok(await p.locator('.fill-hint').isVisible(), '"אפשר גם להקיש" after a missed drop')
    assert.ok(await p.locator('.ex-main').isDisabled())
    // a drop on the gap
    b = await chip.boundingBox(); const g = await p.locator('.fill-gap').boundingBox()
    await touchDrag(p, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: g.x + g.width / 2, y: g.y + g.height / 2 })
    await p.waitForTimeout(200)
    assert.equal((await p.locator('.fill-gap').innerText()).trim(), ex.answer, 'the word landed in the gap')
    await p.screenshot({ path: `${SHOTS}/fill-drag.png` })
    console.log('✓ fill the blank: a real touch drag drops the word; a drop elsewhere returns it with the hint')
    await ctx.close()
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('SMOKE ROUND3 OK')
} finally { await browser.close(); server.kill() }
