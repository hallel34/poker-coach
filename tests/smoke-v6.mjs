// V6 end-to-end smoke (2026-11-23): covers the app as it is today —
// scripted full hands, review at hand end, lesson completion, the hw6
// trips-with-a-3 hand (fold is correct, vs quiet Dani), the quick drill,
// the final exam, and hearts refilling at midnight while the app is open.
//
// Paths: set PW_CORE (playwright-core index.mjs) and CHROME (browser
// binary) to run outside the original workspace.
import { spawn } from 'node:child_process'
import assert from 'node:assert'
import { mkdirSync } from 'node:fs'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const PORT = 8937
const BASE = `http://localhost:${PORT}/`
mkdirSync(`${ROOT}qa-shots`, { recursive: true })

const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', 'dist'], { cwd: ROOT, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const errors = []
const IDEA_NODES = ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'weakace-2', 'reads-1', 'reads-2', 'draws-1', 'draws-2']

async function newPage(label, { clockAt, fixedRandom, viewport } = {}) {
  const ctx = await browser.newContext({ viewport: viewport ?? { width: 390, height: 844 } })
  if (clockAt) await ctx.clock.install({ time: clockAt })
  // deterministic lesson queue (and answer order) where a test needs a known first hand
  if (fixedRandom !== undefined) await ctx.addInitScript(v => { Math.random = () => v }, fixedRandom)
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`${label}: ${String(e)}`))
  await page.goto(BASE, { waitUntil: 'load' })
  await page.waitForSelector('.pnode')
  return { ctx, page }
}
const setGame = (page, patch) => page.evaluate(p => {
  const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
  localStorage.setItem('poker-coach-game-v1', JSON.stringify({ ...g, ...p }))
}, patch)
const gameState = page => page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
const heartsPill = page => page.locator('.hs-pill.hearts b').innerText()

async function enterCurrentNode(page) {
  // a DOM click: on short desktop windows the node can sit under the tab bar
  await page.locator('.pnode.current').evaluate(el => el.click())
  const intro = page.getByText('התחל שיעור')
  await page.waitForSelector('.opt-btn, .big-btn')
  if (await intro.isVisible().catch(() => false)) await intro.click()
  await page.waitForSelector('.opt-btn')
}

// Plays the open lesson to its end. `pick(handTitle)` returns the label of
// the button to press, or null for "first option".
// The right button for the decision on screen, from the scripted data
// (compiled by tests/compile-tests.mjs) — the DOM never says which is right.
const { ALL_HANDS: SCRIPTED } = await import('/tmp/pokertest/hands.js')
const IDEA_RAISE_TITLE = (await import('/tmp/pokertest/scenarios.js')).IDEAS.find(i => i.id === 'raise').title
async function labelFor(page, wantCorrect = true) {
  const title = await page.locator('.hand-title').innerText()
  const sit = (await page.locator('.situation-card .q-text').innerText()).trim()
  const d = SCRIPTED.find(h => h.title === title)?.decisions.find(x => x.situation.trim() === sit)
  assert.ok(d, `decision not found: ${title} / ${sit.slice(0, 40)}`)
  return d.actions.find(a => a.correct === wantCorrect).label
}

async function playLesson(page, pick = () => null) {
  const seen = []
  for (let i = 0; i < 80; i++) {
    if (await page.getByText('השיעור הושלם').isVisible().catch(() => false)) return seen
    if (await page.locator('.review-item').count() > 0) {
      await page.locator('.action-dock .big-btn').click()
      await page.waitForTimeout(80)
      continue
    }
    const title = await page.locator('.hand-title').innerText()
    if (!seen.includes(title)) seen.push(title)
    const label = pick(title) ?? await labelFor(page)
    if (label) await page.locator('.opt-btn', { hasText: label }).first().click()
    else await page.locator('.opt-btn').first().click()
    await page.waitForTimeout(80)
  }
  throw new Error('lesson never completed')
}

try {
  // ---------- A. a whole lesson: hands, reviews, completion, persistence ----------
  {
    const { ctx, page } = await newPage('A')
    assert.equal(await page.locator('.pnode.current').count(), 1, 'exactly one current node')
    await setGame(page, { hearts: 99 })
    await page.reload({ waitUntil: 'load' })
    await enterCurrentNode(page)
    assert.equal(await page.locator('.review-item').count(), 0, 'no review before the hand ends')
    const hands = await playLesson(page)
    assert.ok(hands.length >= 2, `lesson played ${hands.length} hands`)
    await page.screenshot({ path: `${ROOT}qa-shots/v6-complete.png` })
    const g = await gameState(page)
    assert.ok(g.doneNodes.includes('select-1'), `select-1 done, got ${g.doneNodes}`)
    assert.ok(g.xp > 0, 'xp awarded')
    // first-option play is random now (shuffled), so the end screen may be
    // the reinforcement variant — reload straight to the map either way
    await page.reload({ waitUntil: 'load' })
    await page.waitForSelector('.pnode.done')
    assert.ok((await page.locator('body').innerText()).includes(`${g.xp} XP`), 'XP persists after reload')
    console.log(`✓ A: select-1 played (${hands.length} hands), reviewed, completed, persisted`)
    await ctx.close()
  }

  // ---------- B. hw6: trips with a 3 — fold is right, one decision, vs Dani ----------
  {
    const { ctx, page } = await newPage('B')
    await setGame(page, { hearts: 99, doneNodes: IDEA_NODES.slice(0, 5) }) // weakace-2 is current
    await page.reload({ waitUntil: 'load' })
    await enterCurrentNode(page)
    let checked = false
    for (let i = 0; i < 80 && !checked; i++) {
      if (await page.getByText('השיעור הושלם').isVisible().catch(() => false)) break
      if (await page.locator('.review-item').count() > 0) { await page.locator('.action-dock .big-btn').click(); continue }
      const title = await page.locator('.hand-title').innerText()
      if (title === 'שלישיית אסים עם 3 בצד') {
        await page.locator('.hh-toggle').click() // the story so far is folded by default
        const hist = await page.locator('.hand-history').innerText()
        assert.ok(hist.includes('דני'), 'hw6 is played against Dani')
        await page.locator('.opt-btn', { hasText: 'קיפול' }).click()
        await page.waitForSelector('.review-item')
        assert.equal(await page.locator('.review-item').count(), 1, 'hw6 has a single decision')
        assert.equal(await page.locator('.review-item.ok').count(), 1, 'folding the trips is graded correct')
        await page.screenshot({ path: `${ROOT}qa-shots/v6-hw6-review.png` })
        checked = true
        break
      }
      await page.locator('.opt-btn').first().click()
    }
    assert.ok(checked, 'hw6 never showed up in the weakace-2 lesson')
    console.log('✓ B: hw6 — fold graded correct, single decision, villain is Dani')
    await ctx.close()
  }

  // ---------- C. hearts refill at midnight while the app stays open ----------
  {
    const now = new Date()
    const lateTonight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 0)
    const { ctx, page } = await newPage('C', { clockAt: lateTonight })
    const today = await page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).heartsDay)
    await setGame(page, { hearts: 0, heartsDay: today })
    await page.reload({ waitUntil: 'load' })
    await page.waitForSelector('.hs-pill.hearts')
    assert.equal(await heartsPill(page), '0', 'starts the night with 0 hearts')
    await page.clock.fastForward('03:00') // past midnight, app still open
    await page.waitForFunction(() => document.querySelector('.hs-pill.hearts b')?.textContent === '5')
    assert.equal((await gameState(page)).hearts, 5, 'refill was saved')
    console.log('✓ C: hearts refill to 5 after midnight without a reload')
    await ctx.close()
  }

  // ---------- D. quick drill: one spot answered, feedback, next ----------
  {
    const { ctx, page } = await newPage('D')
    await page.locator('.tab-btn', { hasText: 'תרגול מהיר' }).click()
    await page.locator('.day-card').first().click()
    await page.getByText('בוא נתאמן').click()
    await page.waitForSelector('.opt-btn')
    await page.locator('.opt-btn').first().click()
    await page.getByRole('button', { name: /^הבא$|לסיכום/ }).waitFor()
    const box = await page.locator('.rule-box').innerText()
    assert.ok(box.includes('הכלל:') && box.includes('מתי זה אחרת:'), 'the rule and when it changes follow the answer')
    await page.screenshot({ path: `${ROOT}qa-shots/v9-drill-rule.png`, fullPage: true })
    console.log('✓ D: quick drill — spot answered, feedback, the rule + when it changes, next button')
    await ctx.close()
  }

  // ---------- E. final exam: 15 questions to the score screen ----------
  {
    const { ctx, page } = await newPage('E')
    await setGame(page, { doneNodes: [...IDEA_NODES, 'table'] }) // exam is current
    await page.reload({ waitUntil: 'load' })
    // a DOM click: on short desktop windows the node can sit under the tab bar
  await page.locator('.pnode.current').evaluate(el => el.click())
    for (let q = 0; q < 15; q++) {
      await page.locator('.opt-btn:not([disabled])').first().click()
      await page.getByRole('button', { name: /^הבא$|^לסיום$/ }).click()
    }
    await page.waitForSelector('.score-end .big')
    assert.match(await page.locator('.score-end .big').innerText(), /^\d+\/15$/)
    assert.ok((await gameState(page)).doneNodes.includes('exam'), 'exam node completed')
    console.log('✓ E: exam — 15 questions, score shown, node completed')
    await ctx.close()
  }

  // ---------- F. stake level: ₪100 game -> every amount doubles ----------
  {
    const { ctx, page } = await newPage('F', { fixedRandom: 0.5 }) // first hand = hs1
    const clean = s => s.replaceAll('⁠', '')
    // a fresh profile is first asked how much they play, then the stake level
    assert.ok(await page.locator('.level-card').isVisible(), 'level question shown on a fresh profile')
    await page.locator('.level-card .level-opt', { hasText: 'שיחקתי כמה פעמים' }).click()
    assert.ok(await page.locator('.setup-card .stake-opt').first().isVisible(), 'setup card shown after the level')
    await page.locator('.setup-card .stake-opt', { hasText: '₪100' }).click()
    await page.waitForLoadState('load')
    await page.waitForSelector('.pnode')
    // the card comes back with ₪100 chosen and waits for "later" / "add a date"
    assert.ok(await page.locator('.setup-card .stake-opt.on', { hasText: '₪100' }).isVisible(), 'the chosen stake is shown')
    await page.locator('.setup-card .setup-later').click()
    assert.equal(await page.locator('.setup-card').count(), 0, 'setup card gone after "later"')
    assert.ok(clean(await page.locator('.logo-stake').innerText()).includes('כניסה ₪100 · הימורי חובה ₪1 ו־₪2'), 'header shows the ₪100 game')
    await enterCurrentNode(page)
    const labels = clean((await page.locator('.opt-btn').allInnerTexts()).join(' | '))
    assert.ok(labels.includes('העלאה ל־₪6'), `hs1 raise is ₪6 in a ₪100 game, got: ${labels}`)
    assert.ok(labels.includes('רק ₪2, בלי להעלות'), `limp button scaled, got: ${labels}`)
    const pot = clean(await page.locator('.felt-box .pot-line').innerText())
    assert.ok(pot.includes('₪3'), `pot ₪1.5 doubles to ₪3, got: ${pot}`)
    await page.screenshot({ path: `${ROOT}qa-shots/v6-stakes-100.png` })
    // the rule under the decision is scaled too ("מעלים ל־₪3 עם כל זוג" -> ₪6)
    await page.locator('.opt-btn', { hasText: /העלאה ל־₪\u2060?6/ }).click()
    for (let k = 0; k < 6 && !(await page.locator('.review-item').count()); k++) {
      await page.locator('.opt-btn').first().click()
      await page.waitForSelector('.opt-btn, .review-item')
    }
    const rule = clean(await page.locator('.review-item .rule-box').first().innerText())
    assert.ok(rule.includes('הכלל:') && rule.includes('₪6') && !rule.includes('₪3 '), `rule scaled to the ₪100 game, got: ${rule}`)
    await page.locator('.review-item .rule-box .review-more').first().click()
    assert.ok(clean(await page.locator('.review-item .rule-box').first().innerText()).includes('מתי זה אחרת:'))
    console.log('✓ F: ₪100 stake level — header, buttons, pot and the rule under each decision all doubled')
    await ctx.close()
  }

  // ---------- G. game date: badge, checklist, nothing personal hard-coded ----------
  {
    const { ctx, page } = await newPage('G')
    let body = await page.locator('body').innerText()
    assert.ok(!/28\/11|מוצ״ש|מוצאי שבת/.test(body), 'no hard-coded game night on the path')
    assert.equal(await page.locator('.chip-badge').count(), 0, 'no date badge before a date is set')
    await page.locator('.tab-btn', { hasText: 'כלים' }).click()
    await page.locator('.tool-btn', { hasText: 'המשחק שלי' }).click()
    const d = new Date(); d.setDate(d.getDate() + 3)
    // never pick 28/11 itself: that is the old hard-coded date the test looks for
    if (d.getDate() === 28 && d.getMonth() === 10) d.setDate(d.getDate() + 1)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.locator('.date-input').fill(iso)
    await page.waitForLoadState('load')
    await page.waitForSelector('.chip-badge')
    const badge = await page.locator('.chip-badge').innerText()
    assert.ok(badge.includes(`${d.getDate()}/${d.getMonth() + 1}`), `badge shows the date, got: ${badge}`)
    await page.locator('.tab-btn', { hasText: 'כלים' }).click()
    await page.locator('.tool-btn', { hasText: 'צ׳קליסט' }).click()
    await page.getByText('צ׳קליסט לערב המשחק').first().waitFor() // tools load on first open
    body = await page.locator('body').innerText()
    assert.ok(body.includes('צ׳קליסט לערב המשחק') && body.includes(`${d.getDate()}/${d.getMonth() + 1}`), 'checklist is for the chosen date')
    assert.ok(!/28\/11|מוצ״ש|מוצאי שבת/.test(body), 'checklist has no hard-coded date')
    console.log(`✓ G: game date ${badge} shown in badge and checklist; nothing hard-coded`)
    await ctx.close()
  }

  // ---------- H. the decision's table state is never covered (Change 2) ----------
  {
    // every element the decision depends on must be fully inside the viewport,
    // and the dock must start below the table — at the first preflop and the
    // first postflop decision of hs1, in the review, and after the term popup.
    const visible = async (page, label) => page.evaluate(lbl => {
      const vh = window.innerHeight, vw = window.innerWidth
      const need = ['.felt-hero-cards', '.felt-box .pot-line', '.dock-meta', '.action-dock']
      if (document.querySelector('.seat-diagram')) need.push('.seat-diagram')
      if (document.querySelector('.felt-board')) need.push('.felt-board')
      const bad = []
      for (const sel of need) {
        const r = document.querySelector(sel)?.getBoundingClientRect()
        if (!r) { bad.push(`${sel} missing`); continue }
        if (r.top < -1 || r.bottom > vh + 1 || r.left < -1 || r.right > vw + 1) bad.push(`${sel} out of view (${Math.round(r.top)}..${Math.round(r.bottom)} of ${vh})`)
      }
      for (const b of document.querySelectorAll('.action-dock .opt-btn')) {
        const r = b.getBoundingClientRect()
        if (r.top < -1 || r.bottom > vh + 1) bad.push(`button "${b.textContent}" out of view`)
      }
      const felt = document.querySelector('.felt-box').getBoundingClientRect()
      const dock = document.querySelector('.action-dock').getBoundingClientRect()
      if (felt.bottom > dock.top + 1) bad.push(`dock overlaps the table by ${Math.round(felt.bottom - dock.top)}px`)
      return bad.length ? `${lbl}: ${bad.join('; ')}` : ''
    }, label)
    for (const [w, h] of [[390, 844], [360, 740], [1280, 800]]) {
      const { ctx, page } = await newPage(`H${w}`, { fixedRandom: 0.5, viewport: { width: w, height: h } })
      await setGame(page, { hearts: 99 })
      await page.reload({ waitUntil: 'load' })
      await enterCurrentNode(page)
      assert.equal(await visible(page, `${w}x${h} preflop`), '')
      await page.screenshot({ path: `${ROOT}qa-shots/v6-layout-preflop-${w}x${h}.png` })
      await page.locator('.opt-btn', { hasText: 'העלאה ל־₪3' }).click() // hs1 continues to the flop
      await page.waitForSelector('.felt-board')
      assert.equal(await visible(page, `${w}x${h} flop`), '')
      // the term popup opens over everything and closes back to the same state
      const term = page.locator('.situation-card .term').first()
      if (await term.count()) {
        await term.click(); await page.waitForSelector('.term-pop')
        await page.getByRole('button', { name: 'הבנתי' }).click(); await page.waitForSelector('.term-pop', { state: 'detached' })
        assert.equal(await visible(page, `${w}x${h} flop after popup`), '')
      }
      await page.screenshot({ path: `${ROOT}qa-shots/v6-layout-flop-${w}x${h}.png` })
      await page.locator('.opt-btn', { hasText: 'צ׳ק' }).click() // a wrong check ends hs1
      await page.waitForSelector('.review-item')
      const cta = await page.locator('.action-dock .big-btn').boundingBox()
      assert.ok(cta && cta.y >= 0 && cta.y + cta.height <= h + 1, `${w}x${h} review: continue button out of view`)
      console.log(`✓ H ${w}x${h}: hero cards, pot, seats/board and every button visible; dock never overlaps; review CTA visible`)
      await ctx.close()
    }
  }

  // ---------- I. "needs reinforcement": a label, never a gate (Change 3) ----------
  {
    // answer from the scripted data (compiled by tests/compile-tests.mjs):
    // the DOM never says which button is right, and the buttons are shuffled
    const { ALL_HANDS } = await import('/tmp/pokertest/hands.js')
    const actionsFor = async page => {
      const title = await page.locator('.hand-title').innerText()
      const sit = (await page.locator('.situation-card .q-text').innerText()).trim()
      const hand = ALL_HANDS.find(h => h.title === title)
      const d = hand.decisions.find(x => x.situation.trim() === sit)
      assert.ok(d, `decision not found: ${title} / ${sit.slice(0, 40)}`)
      return d.actions
    }
    const playAll = async (page, wantCorrect) => {
      for (let i = 0; i < 120; i++) {
        if (await page.locator('.complete-screen').isVisible().catch(() => false)) return
        if (await page.locator('.review-item').count() > 0) { await page.locator('.action-dock .big-btn').click(); await page.waitForTimeout(60); continue }
        const a = (await actionsFor(page)).find(x => x.correct === wantCorrect)
        await page.locator('.opt-btn', { hasText: a.label }).first().click()
        await page.waitForTimeout(60)
      }
      throw new Error('lesson never completed')
    }

    const { ctx, page } = await newPage('I')
    await setGame(page, { hearts: 99 })
    await page.reload({ waitUntil: 'load' })
    await enterCurrentNode(page)
    await playAll(page, false)
    let g = await gameState(page)
    assert.ok(g.doneNodes.includes('select-1'), 'an all-wrong lesson still completes')
    assert.ok(g.reinforce['select-1']?.length > 0, 'label stored with the missed types')
    const missedRows = await page.locator('.skill-row.missed .skill-name').allInnerTexts()
    assert.ok(missedRows.length >= 1, 'missed spot-types are named on the end screen')
    assert.ok(await page.getByRole('button', { name: 'לתרגל את הנקודות האלה עכשיו' }).isVisible())
    assert.ok(await page.getByRole('button', { name: 'לשחק שוב את השיעור' }).isVisible())
    await page.screenshot({ path: `${ROOT}qa-shots/v6-reinforce-end.png`, fullPage: true })
    // path 1: continue to the next lesson — it is open
    await page.getByRole('button', { name: /^לשיעור הבא/ }).click()
    await page.waitForSelector('.opt-btn')
    await page.locator('.x-btn').click()
    await page.waitForSelector('.pnode')
    const states = await page.locator('.pnode').evaluateAll(xs => xs.slice(0, 2).map(x => x.className))
    assert.ok(states[0].includes('done') && states[1].includes('current'), `next node unlocked: ${states}`)
    assert.equal(await page.locator('.zz-node').first().locator('.zz-flag').count(), 1, 'marker on the map')
    // (the per-type list moved off the minimal home; the lesson end screen and the quick drill show it)
    await page.screenshot({ path: `${ROOT}qa-shots/v6-reinforce-map.png` })
    // path 2: practice now — replay the lesson badly again, then the quick drill opens for this idea
    await page.locator('.zz-node .pnode').first().evaluate(el => el.click())
    await page.waitForSelector('.opt-btn, .big-btn')
    if (await page.getByText('התחל שיעור').isVisible().catch(() => false)) await page.getByText('התחל שיעור').click()
    await playAll(page, false)
    await page.getByRole('button', { name: 'לתרגל את הנקודות האלה עכשיו' }).click()
    await page.waitForSelector('.tab-btn.on')
    assert.equal(await page.locator('.tab-btn.on').innerText(), 'תרגול מהיר')
    // the label clears once the missed types are mastered again
    g = await gameState(page)
    await page.evaluate(types => {
      const tp = JSON.parse(localStorage.getItem('poker-coach-trainer-v1') || '{}')
      tp.select = tp.select || {}
      for (const t of types) tp.select[t] = { streak: 2, attempts: 4, correct: 2, mastered: true }
      localStorage.setItem('poker-coach-trainer-v1', JSON.stringify(tp))
    }, g.reinforce['select-1'])
    await page.reload({ waitUntil: 'load' })
    await page.waitForSelector('.pnode')
    assert.equal(await page.locator('.zz-node').first().locator('.zz-flag').count(), 0, 'marker cleared on mastery')
    await ctx.close()

    // above the threshold: the normal end screen, no marker
    const b = await newPage('I2')
    await setGame(b.page, { hearts: 99 })
    await b.page.reload({ waitUntil: 'load' })
    await enterCurrentNode(b.page)
    await playAll(b.page, true)
    assert.equal(await b.page.locator('.reinforce-intro').count(), 0)
    assert.ok(await b.page.getByRole('button', { name: 'חזרה למסלול' }).isVisible())
    assert.ok(await b.page.locator('.skill-row').count() >= 3, 'per-type breakdown on the normal end screen')
    await b.page.screenshot({ path: `${ROOT}qa-shots/v6-complete-good.png`, fullPage: true })
    assert.deepEqual((await gameState(b.page)).reinforce, {})
    await b.page.getByRole('button', { name: 'חזרה למסלול' }).click()
    assert.equal(await b.page.locator('.reinforce-tag').count(), 0)
    console.log(`✓ I: all-wrong lesson completes, next unlocks, marker + ${missedRows.length} missed types shown, both paths work, clears on mastery; good lesson -> no marker`)
    await b.ctx.close()
  }

  // ---------- J. easier lessons: level question, placement skip, demo, term hints, folded text ----------
  {
    const { SCENARIOS } = await import('/tmp/pokertest/scenarios.js')
    const answerPlacement = async (page, wantCorrect) => {
      for (let k = 0; k < 6; k++) {
        const sit = (await page.locator('.placement .q-text').innerText()).trim()
        const btns = (await page.locator('.placement .opt-btn').allInnerTexts()).map(x => x.trim()).sort().join('|')
        const s = SCENARIOS.find(x => x.situation.trim() === sit && [...x.actions].sort().join('|') === btns)
        assert.ok(s, `placement spot not found: ${sit.slice(0, 40)}`)
        const idx = wantCorrect ? s.correct : (s.correct + 1) % s.actions.length
        await page.locator('.placement .opt-btn').filter({ hasText: s.actions[idx] }).first().click()
        await page.locator('.placement .big-btn').click()
      }
    }
    // a regular player skips "select" with a passed check
    const { ctx, page } = await newPage('J')
    assert.ok(await page.locator('.level-card').isVisible())
    assert.equal(await page.locator('.skip-card').count(), 0, 'no skip offer before the level is known')
    await page.screenshot({ path: `${ROOT}qa-shots/v7-level-card.png` })
    await page.locator('.level-opt', { hasText: 'משחק באופן קבוע' }).click()
    assert.ok((await page.locator('.skip-card').innerText()).includes('לא כל יד משחקים'))
    await page.screenshot({ path: `${ROOT}qa-shots/v7-skip-card.png` })
    await page.locator('.skip-btn').click()
    await page.waitForSelector('.placement')
    await page.screenshot({ path: `${ROOT}qa-shots/v7-placement.png` })
    await answerPlacement(page, true)
    await page.getByText('עברת את הבדיקה').waitFor()
    let g = await gameState(page)
    assert.deepEqual(g.doneNodes, ['select-1', 'select-2'], `skipped select only, got ${g.doneNodes}`)
    // user test 2026-12-01 (stage 5): a passed check earns XP per skipped lesson and counts today
    assert.ok(g.xp >= 30, `a passed skip earns 15 XP per skipped lesson (+ an achievement it may unlock), got ${g.xp}`)
    assert.equal(g.lessonDays.length, 1, 'and today counts for the streak')
    await page.getByRole('button', { name: 'חזרה למסלול' }).click()
    assert.ok((await page.locator('.skip-card').innerText()).includes(IDEA_RAISE_TITLE), 'the offer moves to the next idea')
    // a failed check skips nothing and offers the lesson
    await page.locator('.skip-btn').click()
    await page.waitForSelector('.placement')
    await answerPlacement(page, false)
    await page.getByText('כדאי לעבור את השיעורים').waitFor()
    assert.deepEqual((await gameState(page)).doneNodes, ['select-1', 'select-2'], 'failed check changes nothing')
    await page.getByRole('button', { name: 'להתחיל את השיעור' }).click()
    await page.waitForSelector('.demo')
    await ctx.close()

    // a beginner: no skip offer, an animated demo, inline word hints, folded story, short review
    const b = await newPage('J2', { fixedRandom: 0.5 })
    await b.page.locator('.level-opt', { hasText: 'אף פעם לא שיחקתי' }).click()
    assert.equal(await b.page.locator('.skip-card').count(), 0, 'beginners are not offered to skip')
    await setGame(b.page, { hearts: 99 })
    await b.page.reload({ waitUntil: 'load' })
    await b.page.locator('.pnode.current').evaluate(el => el.click())
    await b.page.waitForSelector('.demo')
    const dots = await b.page.locator('.demo-dot').count()
    assert.ok(dots >= 4, `demo has ${dots} steps`)
    await b.page.waitForTimeout(3800)
    const on = await b.page.locator('.demo-dot').evaluateAll(xs => xs.findIndex(x => x.classList.contains('on')))
    assert.ok(on >= 1, 'the demo plays by itself')
    await b.page.screenshot({ path: `${ROOT}qa-shots/v7-intro-demo.png` })
    await b.page.getByText('התחל שיעור').click()
    await b.page.waitForSelector('.opt-btn')
    assert.equal(await b.page.locator('.hand-history').count(), 0, 'story folded by default')
    const hints = await b.page.locator('.term-hint').allInnerTexts()
    assert.ok(hints.length >= 1, 'new words explained inline')
    const speakable = await b.page.locator('.situation-card .speak-btn').count()
    await b.page.screenshot({ path: `${ROOT}qa-shots/v7-play-hints.png` })
    await b.page.locator('.opt-btn', { hasText: await labelFor(b.page, false) }).first().click()
    for (let k = 0; k < 6 && !(await b.page.locator('.review-item').count()); k++) {
      await b.page.locator('.opt-btn', { hasText: await labelFor(b.page, true) }).first().click()
    }
    await b.page.waitForSelector('.review-item')
    assert.equal(await b.page.locator('.review-money').count(), 0, 'review starts short')
    await b.page.locator('.review-more', { hasText: 'עוד הסבר' }).first().click()
    assert.equal(await b.page.locator('.review-money').count(), 1, 'full explanation on tap')
    await b.page.screenshot({ path: `${ROOT}qa-shots/v7-review.png` })
    console.log(`✓ J: level question; regular player skips an idea with ${'6'} right answers (no XP), fails keep the path; beginner gets demo (${dots} steps), ${hints.length} word hint(s), folded story, short review; read-aloud button ${speakable ? 'shown' : 'hidden (no speech engine)'}`)
    await b.ctx.close()
  }

  // ---------- K. percentages like on TV ----------
  {
    const { ctx, page } = await newPage('K', { fixedRandom: 0.5 })
    await setGame(page, { hearts: 99, doneNodes: IDEA_NODES.slice(0, 8) }) // draws-1 is current
    await page.reload({ waitUntil: 'load' })
    await page.locator('.pnode.current').evaluate(el => el.click())
    await page.waitForSelector('.demo')
    assert.equal(await page.locator('.demo .eq').count(), 1, 'demo shows both hands with win bars')
    assert.equal(await page.locator('.demo-villain .pcard').count(), 2, "the opponent's cards are face up in the demo")
    await page.screenshot({ path: `${ROOT}qa-shots/v8-demo-odds.png` })
    await page.getByText('התחל שיעור').click()
    let price = false, improve = false
    for (let k = 0; k < 6; k++) {
      await page.waitForSelector('.opt-btn, .review-item')
      if (await page.locator('.review-item').count()) break
      const meta = await page.locator('.dock-meta').innerText()
      if (meta.includes('צריך לנצח')) price = true
      if (meta.includes('סיכוי לשפר')) { improve = true; await page.screenshot({ path: `${ROOT}qa-shots/v8-play-odds.png` }) }
      await page.locator('.opt-btn', { hasText: await labelFor(page, true) }).first().click()
    }
    await page.waitForSelector('.review-item')
    const bars = await page.locator('.review-item .eq').count()
    assert.ok(price && improve, `table odds shown (price ${price}, improve ${improve})`)
    assert.ok(bars >= 1, 'review shows the TV bar for each decision')
    await page.screenshot({ path: `${ROOT}qa-shots/v8-review-odds.png`, fullPage: true })
    // the setting turns it all off
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') || '{}'); p.showOdds = false; localStorage.setItem('poker-coach-prefs-v1', JSON.stringify(p)) })
    await page.reload({ waitUntil: 'load' })
    await page.locator('.pnode.current').evaluate(el => el.click())
    await page.waitForSelector('.demo')
    assert.equal(await page.locator('.demo .eq').count(), 0, 'no bars when the setting is off')
    console.log(`✓ K: demo with both hands + win bar; price and chance to improve in the dock; ${bars} win bar(s) in the review; setting turns them off`)
    await ctx.close()
  }

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE V6 OK')
} finally {
  await browser.close()
  server.kill()
}
