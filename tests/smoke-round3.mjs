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
const { step, answer } = await import(new URL('./ex-driver.mjs', import.meta.url))
const { glueScan } = await import(new URL('./glue-scan.mjs', import.meta.url))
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


  // ---- the practice table at 360 and 390 (and landscape): everything on screen, no overlaps, the coach readable ----
  for (const [w, h] of [[360, 740], [390, 844], [740, 360]]) {
    const { ctx, p } = await open(w, h)
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByRole('button', { name: /שב לשולחן|חזור לשולחן/ }).click()
    for (let k = 0; k < 30 && !(await p.locator('.hint-btn:not(.nums-btn)').count()); k++) await p.waitForTimeout(300)
    await p.locator('.status-line').click().catch(() => {}); await p.locator('.hint-btn:not(.nums-btn)').click(); await p.waitForTimeout(500)
    const r = await p.evaluate(() => {
      const vw = innerWidth, out = []
      for (const el of document.querySelectorAll('.gt-seat, .gt-hero, .gt-badge, .gt-plate, .hint-panel, .status-line, .gt-dock')) { const b = el.getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > vw + 1)) out.push(`${el.className} ${Math.round(b.left)}..${Math.round(b.right)}`) }
      const hero = document.querySelector('.gt-hero-cards').getBoundingClientRect()
      const overl = [...document.querySelectorAll('.gt-seat .gt-badge, .gt-bet')].filter(e => { const b = e.getBoundingClientRect(); return b.width && !(b.right < hero.left || b.left > hero.right || b.bottom < hero.top || b.top > hero.bottom) }).map(e => e.className)
      // the coach text: scroll it to its end, then its last line must be the top element (not the action bar)
      const info = document.querySelector('.gt-info'); info.scrollTop = info.scrollHeight
      const hint = document.querySelector('.hint-panel').getBoundingClientRect()
      const hit = document.elementFromPoint(hint.left + hint.width / 2, Math.min(hint.bottom - 6, innerHeight - 2))
      return { out, overl, covered: hit && !document.querySelector('.hint-panel').contains(hit) ? hit.className : null, hscroll: document.documentElement.scrollWidth > vw }
    })
    assert.deepEqual(r.out, [], `${w}×${h}: off screen`)
    assert.deepEqual(r.overl, [], `${w}×${h}: a bet label under the hero's cards`)
    assert.equal(r.covered, null, `${w}×${h}: the coach text is covered by ${r.covered}`)
    assert.ok(!r.hscroll, `${w}×${h}: horizontal scroll`)
    await p.screenshot({ path: `${SHOTS}/table-${w}x${h}.png` })
    console.log(`✓ table ${w}×${h}: every seat and label on screen, no bet label under the hero's cards, the coach text readable above the buttons`)
    await ctx.close()
  }
  // ---- the bet / raise slider after the flop (items 18–19): shortcuts, the slider, confirm ----
  {
    const { ctx, p } = await open(390, 844)
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByRole('button', { name: /שב לשולחן|חזור לשולחן/ }).click()
    const seen = new Set()
    for (let k = 0; k < 400 && seen.size < 2; k++) {
      if (await p.getByRole('button', { name: /יד הבאה|חוזרים לשולחן/ }).count()) { await p.getByRole('button', { name: /יד הבאה|חוזרים לשולחן/ }).first().click(); continue }
      if (seen.has('bet') && k > 250) break // a raise spot is luck of the deal; the bet is required
      const open1 = p.locator('.actions button.raise', { hasText: /^(הימור|העלאה)…/ })
      if (await open1.count()) {
        const kind = (await open1.innerText()).startsWith('הימור') ? 'bet' : 'raise'
        if (seen.has(kind)) { await p.locator('.actions button.call, .actions button.check').first().click().catch(() => {}); continue }
        await open1.click()
        await p.locator('.gt-sizer').waitFor()
        const chips = await p.locator('.gt-sizer .sizer-chips button').allInnerTexts()
        const sets = kind === 'bet' ? [['½ קופה', '⅔ קופה', 'קופה']] : [['פי 2.5', 'פי 3', 'קופה'], ['פי 3', 'פי 4', 'קופה']] // the second: before the flop, nobody raised
        assert.ok(sets.some(x => JSON.stringify(x) === JSON.stringify(chips.map(c => c.trim()))), `shortcuts: ${chips}`)
        const r = await p.evaluate(() => {
          const els = [...document.querySelectorAll('.gt-sizer button, .gt-bet-range')]
          return { small: els.filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent), off: els.filter(e => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.bottom > innerHeight }).map(e => e.textContent), min: +document.querySelector('.gt-bet-range').min, max: +document.querySelector('.gt-bet-range').max }
        })
        assert.deepEqual(r.small, [], 'slider controls are at least 44px'); assert.deepEqual(r.off, [], 'slider controls on screen')
        await p.locator('.gt-sizer .sizer-chips button').nth(1).click()
        const picked = Number((await p.locator('.sizer-amount b').innerText()).replace(/\D/g, ''))
        assert.ok(picked >= r.min && picked <= r.max, `the shortcut lands in range: ${picked} in ${r.min}..${r.max}`)
        assert.equal(await p.locator('.gt-sizer .sizer-chips button').nth(1).getAttribute('aria-pressed'), 'true')
        // the slider moves the amount
        await p.locator('.gt-bet-range').evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })) }, r.min)
        assert.equal(Number((await p.locator('.sizer-amount b').innerText()).replace(/\D/g, '')), r.min)
        await p.locator('.gt-sizer .sizer-chips button').nth(0).click()
        const to = Number((await p.locator('.sizer-amount b').innerText()).replace(/\D/g, ''))
        for (const g of await p.evaluate(glueScan)) assert.fail(`glued: ${g}`)
        await p.screenshot({ path: `${SHOTS}/table-sizer-${kind}.png` })
        const stackOf = async () => Number((await p.locator('.gt-hero .gt-plate .st').innerText()).replace(/\D/g, ''))
        const before = await stackOf()
        await p.locator('.sizer-go').click()
        await p.waitForTimeout(150)
        assert.equal(await p.locator('.gt-sizer').count(), 0, 'the slider closes after the bet')
        const after = await stackOf()
        assert.ok(after < before || await p.getByRole('button', { name: 'יד הבאה' }).count(), `the chips went in: ${before} → ${after}`)
        void to; seen.add(kind); continue
      }
      const c = p.locator('.actions button.call, .actions button.check').first()
      if (await c.count()) await c.click().catch(() => {}); else await p.waitForTimeout(300)
    }
    assert.ok(seen.has('bet'), 'a bet with the slider was made')
    console.log(`✓ table slider: ${[...seen].join(' + ')} — shortcuts ½ / ⅔ / pot (raise: ×2.5 / ×3 / pot), the slider moves the amount, controls ≥44px and on screen`)
    await ctx.close()
  }
  // ---- no glued words in what the screens render (textContent, as a screen reader reads it) ----
  {
    const { ctx, p } = await open(390, 844, { stakes: 's100' })
    const all = new Map(); const scan = async w => { for (const g of await p.evaluate(glueScan)) if (!all.has(g)) all.set(g, w) }
    await scan('home')
    await p.locator('.today-btn').click(); await p.waitForTimeout(300); await scan('today'); await p.goBack()
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let i = 0; i < 40 && !(await p.locator('.ex-screen.end').count()); i++) {
      await p.waitForTimeout(250); await scan('lesson')
      await answer(p, i % 4 !== 1)
      await p.locator('.ex-main').click(); await p.locator('.ex-sheet').waitFor(); await p.locator('.ex-why-btn').click().catch(() => {}); await scan('sheet')
      await p.locator('.ex-main').click()
    }
    for (let k = 0; k < 3; k++) { await p.waitForTimeout(1200); await scan('lesson end'); await p.locator('.end-actions .big-btn').first().click().catch(() => {}) }
    await p.waitForTimeout(3000); await scan('home + celebrations')
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(500); await scan('profile')
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByRole('button', { name: /שב לשולחן|חזור לשולחן/ }).click(); await p.waitForTimeout(2500); await scan('table')
    for (let k = 0; k < 40; k++) { const c = p.locator('.actions button.call, .actions button.check').first(); if (await c.count()) await c.click().catch(() => {}); if (await p.getByRole('button', { name: 'יד הבאה' }).count()) { await scan('table end'); break } await p.waitForTimeout(400) }
    await p.goto(`${BASE}/#intro`); await p.reload(); await p.waitForTimeout(2500); await scan('splash')
    await ctx.close()
    // the later units' lessons too (outs, pot odds, spot the mistake), at the ₪200 level
    const t0 = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
    for (const done of [['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'weakace-2'], ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'weakace-2', 'reads-1', 'reads-2']]) {
      const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
      await c2.addInitScript(([d, t]) => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's200', dismissedSetup: true })); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 100, hearts: 5, heartsDay: t, doneNodes: d, lessonDays: [t], reinforce: {} })) }, [done, t0])
      const q = await c2.newPage(); q.on('pageerror', e => errors.push(String(e)))
      await q.goto(`${BASE}/`, { waitUntil: 'networkidle' })
      for (let k = 0; k < 6 && await q.locator('.mo-ach').count(); k++) { await q.locator('.mo-ach').click(); await q.waitForTimeout(500) }
      await q.locator('.continue-btn').click(); await q.locator('.ex-screen').waitFor()
      for (let i = 0; i < 30 && !(await q.locator('.ex-screen.end').count()); i++) {
        const t = await q.evaluate(() => window.__pbEx?.type)
        await q.waitForTimeout(250); for (const g of await q.evaluate(glueScan)) all.set(g, t)
        if (t === 'spot-mistake') { await q.waitForTimeout(1700); /* round 13 addendum: the replays are shorter (no repeated intro lines) — scan one more line, before it ends */ for (const g of await q.evaluate(glueScan)) all.set(g, t) }
        await answer(q, i % 3 !== 1)
        await q.locator('.ex-main').click(); await q.locator('.ex-sheet').waitFor(); await q.locator('.ex-why-btn').click().catch(() => {})
        for (const g of await q.evaluate(glueScan)) all.set(g, `${t} sheet`)
        await q.locator('.ex-main').click()
      }
      await c2.close()
    }
    assert.deepEqual([...all].map(([g, w]) => `${w}: ${g}`), [], 'glued words')
    console.log('✓ no glued words on home, today, lessons of units 1, 4 and 5 (cards + sheets), the lesson end, celebrations, profile, the table and the splash')
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('SMOKE ROUND3 OK')
} finally { await browser.close(); server.kill() }
