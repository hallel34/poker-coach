// Browser-test helper: answers the exercise on screen — rightly or on purpose wrongly — the
// way a player does (taps, swipes, drags). Reads the card from window.__pbEx (set only when
// navigator.webdriver is true) and works out the right answer with the compiled engines.
const { bestFive } = await import('/tmp/pokertest/exercises/gen.js')
const { CATEGORY_HE } = await import('/tmp/pokertest/poker.mjs')
const setRange = (p, sel, v) => p.locator(sel).evaluate((el, v) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true }))
}, v)
async function swipe(p, sel, dx) {
  const b = await p.locator(sel).boundingBox()
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  await p.mouse.move(x, y); await p.mouse.down()
  for (let k = 1; k <= 6; k++) await p.mouse.move(x + (dx * k) / 6, y)
  await p.mouse.up()
}
export async function exType(p) { return p.evaluate(() => window.__pbEx?.type ?? null) }
// returns the type answered
export async function answer(p, right = true) {
  const ex = await p.evaluate(() => window.__pbEx)
  if (!ex) return answerAny(p)
  const t = ex.type
  if (t === 'decision' && ex.payload.choices) {
    const c = right ? ex.answer : ex.payload.choices.find(x => x !== ex.answer)
    await p.locator('.dc-btn').filter({ hasText: new RegExp(`^${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click()
  } else if (t === 'decision') {
    const kinds = Object.keys(ex.payload.labels)
    const k = right ? ex.answer : kinds.find(x => x !== ex.answer)
    if (k === 'call') await p.locator('.dc-card').click()
    else await swipe(p, '.dc-card', k === 'raise' ? 150 : -150)
  } else if (t === 'build-hand') {
    const all = [...ex.payload.hole, ...ex.payload.board]
    const pickIdx = bestFive(all).picks[0]
    const idx = right ? pickIdx : [0, 1, 2, 3, 4, 5, 6].filter(i => !pickIdx.includes(i)).concat(pickIdx).slice(0, 5)
    for (const i of idx) await p.locator(i < 2 ? '.bh-group:nth-of-type(3) .xcard' : '.bh-group:nth-of-type(2) .xcard').nth(i < 2 ? i : i - 2).click()
    const cat = right ? ex.answer.category : ex.payload.names.find(n => n !== ex.answer.category)
    await p.locator('.bh-names .chip-opt').filter({ hasText: new RegExp(`^${CATEGORY_HE[cat].replace(/[()]/g, '\\$&')}$`) }).first().click()
  } else if (t === 'bet-size') {
    await p.locator('.bet-track').dispatchEvent('pointerdown', { button: 0 }) // round 8: touching the slider makes it count
    await setRange(p, '.bet-track', right ? ex.answer.lo : ex.payload.max)
  } else if (t === 'pot-odds') {
    await setRange(p, '.odds-range', right ? ex.answer : Math.min(100, ex.answer + 30))
  } else if (t === 'match-terms') {
    for (const pr of ex.payload.pairs) {
      await p.locator(`.match-col:nth-child(1) [data-pair="${pr.id}"]`).click()
      await p.locator(`.match-col:nth-child(2) [data-pair="${right ? pr.id : ex.payload.pairs.find(x => x.id !== pr.id).id}"]`).click()
      await p.waitForTimeout(340)
      if (!right) break
    }
    if (!right) { for (const pr of ex.payload.pairs) { await p.locator(`.match-col:nth-child(1) [data-pair="${pr.id}"]`).click(); await p.locator(`.match-col:nth-child(2) [data-pair="${ex.payload.pairs.find(x => x.id !== pr.id).id}"]`).click().catch(() => {}); await p.waitForTimeout(340) } for (const pr of ex.payload.pairs) { await p.locator(`.match-col:nth-child(1) [data-pair="${pr.id}"]`).click().catch(() => {}); await p.locator(`.match-col:nth-child(2) [data-pair="${pr.id}"]`).click().catch(() => {}); await p.waitForTimeout(340) } }
  } else if (t === 'who-wins') {
    const w = right ? ex.answer : ex.answer === 'tie' ? 'a' : 'tie'
    if (w === 'tie') await p.locator('.ww-tie').click(); else await p.locator(`.ww-hand.${w} .ww-name`).click()
  } else if (t === 'order-hands') {
    const want = right ? ex.answer : [...ex.answer].reverse()
    // the check needs a touch: a list dealt already in order gets one swap first (then sorted back)
    const ids0 = await p.locator('.ord-item').evaluateAll(els => els.map(e => [e.dataset.id, e.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]).map(x => x[0]))
    if (ids0.join() === want.join()) { await p.locator(`.ord-item[data-id="${want[1]}"] .ord-btns button`).first().click(); await p.waitForTimeout(80) }
    for (let i = 0; i < want.length; i++) {
      for (let g = 0; g < 8; g++) {
        const ids = await p.locator('.ord-item').evaluateAll(els => els.map(e => [e.dataset.id, e.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]).map(x => x[0]))
        const at = ids.indexOf(want[i]); if (at <= i) break
        await p.locator(`.ord-item[data-id="${want[i]}"] .ord-btns button`).first().click(); await p.waitForTimeout(80)
      }
    }
    const ids = await p.locator('.ord-item').evaluateAll(els => els.map(e => [e.dataset.id, e.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]).map(x => x[0]))
    void ids
  } else if (t === 'find-outs') {
    const ks = right ? ex.answer : [await p.locator('.outs-cell:not([disabled])').first().getAttribute('data-k')]
    for (const k of ks) if (right || !ex.answer.includes(k)) await p.locator(`.outs-cell[data-k="${k}"]`).click()
    if (!right && ks.every(k => ex.answer.includes(k))) await p.locator('.outs-cell:not([disabled]):not(.on)').nth(3).click()
  } else if (t === 'fill-blank') {
    await p.locator('.fill-chip').filter({ hasText: new RegExp(`^${right ? ex.answer : ex.payload.chips.find(c => c !== ex.answer)}$`) }).first().click()
  } else if (t === 'spot-mistake') {
    const at = ex.payload.lines.findIndex(l => l.mistake)
    if (right) {
      // tap-only (reduced motion): the lines come with "השורה הבאה"
      const more = p.locator('.mk-controls button', { hasText: 'השורה הבאה' })
      for (let g = 0; g < 200 && (await p.locator('.mk-lines li').count()) < at + 1; g++) { if (await more.count()) await more.click(); else await p.waitForTimeout(200) }
      await p.locator('.mk-stop').click()
      await p.locator('.mk-options .chip-opt').filter({ hasText: new RegExp(`^${ex.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click()
    } else {
      // a wrong answer: stop after the mistake (late), or let the replay end. Round 13 addendum (item 7):
      // a tap before the mistake only says "עוד לא" and grades nothing.
      const more = p.locator('.mk-controls button', { hasText: 'השורה הבאה' })
      for (let g = 0; g < 250 && (await p.locator('.mk-stop').count()) && (await p.locator('.mk-lines li').count()) < at + 2; g++) { if (await more.count()) await more.click(); else await p.waitForTimeout(150) }
      if (await p.locator('.mk-stop').count()) await p.locator('.mk-stop').click()
    }
  } else if (t === 'seat-pick') {
    await p.locator('.seat-btn').nth(right ? ex.answer : (ex.answer + 1) % ex.payload.seats).click()
  }
  await p.waitForTimeout(120)
  return t
}
// one full step: answer, check, (optional screenshot), continue
export async function step(p, right = true, shot = null) {
  const t = await answer(p, right)
  await p.locator('.ex-main:not([disabled])').waitFor({ timeout: 4000 }).catch(async e => {
    await p.screenshot({ path: '/tmp/claude-0/-home-user/fb23b9ea-010f-5f58-82a1-32dea9533e15/scratchpad/step-fail.png' })
    throw new Error(`${t}: the answer did not turn the check button on (${e.message.split('\n')[0]})`)
  })
  await p.locator('.ex-main').click()
  await p.locator('.ex-sheet').waitFor({ timeout: 3000 })
  if (shot) await shot(t)
  await p.waitForTimeout(420) // round 8: "המשך" ignores taps in the first 400 ms after the verdict (double-tap guard)
  await p.locator('.ex-main').click()
  await p.waitForTimeout(120)
  return t
}

// the skip check (placement) shows the same cards: answer, "בדיקה", "הבא" for each question
export async function answerPlacement(p, right = true, each = null) {
  await p.locator('.placement').waitFor()
  // an achievement can open mid-check (a point settles): close it like a player does
  const closeAch = async () => { for (let g = 0; g < 4 && await p.locator('.mo-ach').count(); g++) { await p.locator('.mo-ach').click().catch(() => {}); await p.waitForTimeout(500) } }
  for (let k = 0; k < 6 && await p.locator('.placement-card').count(); k++) {
    await closeAch()
    if (each) await each(k)
    await answer(p, typeof right === 'function' ? right(k) : right)
    // an achievement that opened a moment late swallowed the answer: close it and answer again
    for (let g = 0; g < 2; g++) {
      if (await p.locator('.placement-main:not([disabled])').waitFor({ timeout: 1500 }).then(() => true, () => false)) break
      await closeAch(); await answer(p, typeof right === 'function' ? right(k) : right)
    }
    await p.locator('.placement-main:not([disabled])').click({ timeout: 5000 }).catch(async e => { const ex = await p.evaluate(() => window.__pbEx); await p.screenshot({ path: '/tmp/claude-0/-home-user/fb23b9ea-010f-5f58-82a1-32dea9533e15/scratchpad/place-fail.png' }); throw new Error(`placement ${k}: ${ex?.type} ${JSON.stringify(ex?.answer)} ${JSON.stringify(ex?.payload?.choices ?? ex?.payload?.labels)} — the check button stayed off`) })
    await p.locator('.placement .feedback').waitFor()
    await closeAch()
    await p.locator('.placement-main').click()
    await p.waitForTimeout(120)
  }
  await closeAch()
}

// The full scripted hands (the earlier lesson player) live in Tools → "ידיים מלאות" since
// path lessons became exercise lessons (2026-12-02). Opens the n-th lesson's hands.
export async function openHands(page, n = 0) {
  await page.locator('.tab-btn', { hasText: 'כלים' }).click()
  await page.locator('.tool-btn', { hasText: 'ידיים מלאות' }).click()
  await page.locator('.hands-node').nth(n).click()
}
// plays the exercise lesson on screen to its end (all right unless `right(i)` says otherwise)
export async function playLesson(page, right = () => true) {
  await page.locator('.ex-screen').waitFor()
  for (let i = 0; i < 40 && !(await page.locator('.ex-screen.end').count()); i++) await step(page, right(i))
  await page.locator('.ex-screen.end').waitFor()
}
// from the lesson end back to the path
export async function finishEnd(page) {
  for (let i = 0; i < 4 && await page.locator('.ex-screen.end').count(); i++) { await page.locator('.end-actions .big-btn').first().click(); await page.waitForTimeout(250) }
}

// no card data (a test that hides navigator.webdriver): give SOME answer by tapping
async function answerAny(p) {
  const tries = ['.dc-card', '.ww-tie', '.seat-btn', '.fill-chip', '.bh-group .xcard', '.bh-names .chip-opt', '.outs-cell:not([disabled])', '.ord-btns button:not([disabled])', '.mk-stop', '.mk-options .chip-opt']
  for (let k = 0; k < 12 && !(await p.locator('.ex-main:not([disabled])').count()); k++) {
    if (await p.locator('.bet-track').count()) { await setRange(p, '.bet-track', 3); continue }
    if (await p.locator('.odds-range').count()) { await setRange(p, '.odds-range', 30); continue }
    if (await p.locator('.match-col').count()) { const a = p.locator('.match-col:nth-child(1) [data-pair]:not([disabled])'), n = await a.count(); for (let i = 0; i < n; i++) { const id = await a.nth(0).getAttribute('data-pair'); await a.nth(0).click(); await p.locator(`.match-col:nth-child(2) [data-pair="${id}"]`).click(); await p.waitForTimeout(340) } continue }
    for (const sel of tries) { const l = p.locator(sel); if (await l.count()) { await l.nth(k % (await l.count())).click({ timeout: 1000 }).catch(() => {}); break } }
    await p.waitForTimeout(150)
  }
  return 'any'
}
