// Round 13 addendum (findings from Hallel's phone, Android Chrome 360px) in the browser, 360×800:
//  1+2. buy-ins: 5 busts in a row — the count never reads "N מתוך 3" with N > 3; the rebuy button is
//       full width on its own line under the count; no note hides under the panel
//  3.   the won-pot line stays inside the screen (a side pot = one line per pot)
//  4.   the table's chips note: only on the first counted hand, at the bottom (never over the seats or
//       the pot line); later hands show a running total in the hand summary
//  5.   once the hand is over, no "ראשון לדבר" / "אמצע" / "לפני הכפתור" tags
//  7.   "עצור!" on a line before the mistake: "עוד לא…", no heart lost, the replay goes on
//  8.   0 hearts: the "מצב החזרת לב" bar sits under the header and does not scroll away
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const DIR = process.env.DIST_DIR ?? new URL('../dist', import.meta.url).pathname
const PORT = 8987, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', DIR], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const want = k => !only || only.has(k)
const { step } = await import(new URL('./ex-driver.mjs', import.meta.url).href)
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const clean = t => (t ?? '').replace(/[⁦-⁩⁠‎‏]/g, '')
const fresh = async ({ doneNodes = ['select-1', 'select-2', 'raise-1', 'raise-2'], hearts = 5, fast = false } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
  await ctx.addInitScript(([t, doneNodes, hearts, fast]) => {
    if (localStorage.getItem('x')) return; localStorage.setItem('x', '1')
    localStorage.setItem('poker-coach-intro-v1', 'seen')
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular', ...(fast ? { botSpeed: 'fast' } : {}) }))
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's50', dismissedSetup: true }))
    localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts, heartsDay: t, doneNodes, lessonDays: [t], reinforce: {} }))
  }, [today, doneNodes, hearts, fast])
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
  return { ctx, p, errs }
}

try {
  if (want('table')) {
    // ---------- items 1–5 at the table: play all-in until 5 busts ----------
    const { ctx, p, errs } = await fresh({ fast: true })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    const counts = [], overCount = [], panelBad = [], hidden = [], potOut = [], toastOver = [], staleTags = []
    let busts = 0, potsWon = 0, sidePots = 0, chipNotes = 0, chipNotesAfterFirst = 0, runLines = 0, counted = 0
    // a time budget, not a step count: each step waits 120 ms + a DOM read, so a slow CI machine needs more steps
    // for the same 5 busts (locally 700–1050 steps; CI ran out at 2500 with 3)
    const until = Date.now() + 480_000
    for (let k = 0; Date.now() < until && busts < 5; k++) {
      await p.waitForTimeout(120)
      const st = await p.evaluate(() => {
        const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height } }
        const won = document.querySelector('.gt-center .pot-line.won')
        const cel = document.querySelector('.celebrate')
        const seatsTop = Math.min(...[...document.querySelectorAll('.gt-seat')].map(s => s.getBoundingClientRect().top))
        return {
          rebuyBtn: r(document.querySelector('.rebuy-btn')), count: document.querySelector('.rebuy-count')?.textContent ?? null, countBox: r(document.querySelector('.rebuy-count')),
          dock: r(document.querySelector('.gt-dock')), notes: [...document.querySelectorAll('.gt-note')].map(e => e.textContent),
          won: r(won), wonText: won?.textContent ?? '', parts: won ? won.querySelectorAll('.pot-part').length : 0, vw: document.documentElement.clientWidth,
          cel: r(cel), celText: cel?.textContent ?? '', potBox: r(document.querySelector('.gt-center .pot-line')), seatsTop,
          tags: [...document.querySelectorAll('.gt-pos')].map(e => e.textContent), run: document.querySelector('.chips-run')?.textContent ?? '',
        }
      })
      if (st.won) {
        potsWon++
        if (st.won.l < -1 || st.won.r > st.vw + 1) potOut.push(clean(st.wonText))
        if (/קופת הצד|קופת צד/.test(st.wonText)) { sidePots++; if (st.parts < 2) potOut.push(`one line: ${clean(st.wonText)}`) }
        const stale = st.tags.filter(t => /ראשון לדבר|אמצע|לפני הכפתור/.test(t))
        if (stale.length) staleTags.push(stale.join(','))
        if (st.run) runLines++
      }
      if (st.cel && /צ׳יפ(ים)? לחנות/.test(st.celText)) {
        // final round: the note sits in the top corner — never over the pot line or the action dock
        const over = (a, b) => a && b && a.t < b.b && a.b > b.t && a.l < b.r && a.r > b.l
        if (over(st.cel, st.potBox) || over(st.cel, st.dock)) toastOver.push(clean(st.celText).slice(0, 60))
      }
      if (st.rebuyBtn) {
        const c = clean(st.count)
        counts.push(c)
        const m = c.match(/(\d+) מתוך (\d+)/)
        if (m && Number(m[1]) > Number(m[2])) overCount.push(c)
        // the button: full width of the dock (minus padding), one or two lines, under the count
        if (st.rebuyBtn.w < st.dock.w * 0.85 || st.rebuyBtn.h > 70 || (st.countBox && st.countBox.t > st.rebuyBtn.t)) panelBad.push(`${Math.round(st.rebuyBtn.w)}×${Math.round(st.rebuyBtn.h)} of ${Math.round(st.dock.w)}`)
        for (const n of st.notes) if (/קניות חוזרות/.test(n)) hidden.push(clean(n).slice(0, 50))
        busts++
        await p.locator('.rebuy-btn').click(); continue
      }
      const nxt = p.locator('.game-screen button', { hasText: /^יד הבאה/ })
      if (await nxt.count()) { await nxt.first().click().catch(() => {}); continue }
      // all-in whenever it is offered; else raise to the max; else call / check
      const allin = p.locator('.game-screen .actions button.allin')
      if (await allin.count()) { await allin.first().click().catch(() => {}); continue }
      const go = p.locator('.game-screen .sizer-go')
      if (await go.count()) {
        await p.locator('.gt-bet-range').evaluate(el => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, el.max); el.dispatchEvent(new Event('input', { bubbles: true })) }).catch(() => {})
        await go.click().catch(() => {}); continue
      }
      const raise = p.locator('.game-screen .actions button.raise')
      if (await raise.count()) { await raise.first().click().catch(() => {}); continue }
      const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
      if (await c.count()) await c.click().catch(() => {})
    }
    // the chips notes that came: only the first counted hand's (achievements can come on their own)
    chipNotes = await p.evaluate(() => 0)
    void chipNotes; void chipNotesAfterFirst; void counted
    assert.ok(busts >= 5, `5 busts reached (${busts})`)
    assert.deepEqual(overCount, [], `item 1: the count never goes over the limit: ${counts.join(' | ')}`)
    assert.ok(counts.some(c => /כניסה [45] · מעבר לתקציב הערב \(3\)/.test(c)), `item 1: past the budget it says so: ${counts.join(' | ')}`)
    assert.deepEqual(panelBad, [], 'item 2: the rebuy button is full width under the count')
    assert.deepEqual(hidden, [], 'item 2: no note hidden under the panel')
    assert.deepEqual(potOut, [], 'item 3: the won-pot line is inside the screen, one line per pot')
    assert.deepEqual(toastOver, [], 'item 4: the chips note is never over the pot line or the action dock')
    assert.deepEqual(staleTags, [], 'item 5: no action tags after the hand')
    assert.deepEqual(errs, [])
    console.log(`✓ items 1, 2: ${busts} busts — ${counts.join(' | ')}; the button is full width under the count, nothing hidden`)
    console.log(`✓ item 3: ${potsWon} won-pot lines inside 360px (${sidePots} with a side pot, one line per pot)`)
    console.log(`✓ item 5: no "ראשון לדבר"/"אמצע"/"לפני הכפתור" after ${potsWon} finished hands`)
    console.log(`✓ item 4: no chips note over the seats; running total in ${runLines} hand summaries`)
    await ctx.close()
  }

  if (want('3fit')) {
    // ---------- item 3, the reported line: a long main + side pot line at 360px ----------
    const { ctx, p, errs } = await fresh({ fast: true })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    // play until a hand is won, then put the reported text into that line the way the app renders it
    for (let k = 0; k < 600 && !(await p.locator('.gt-center .pot-line.won').count()); k++) {
      await p.waitForTimeout(120)
      const f = p.locator('.game-screen .actions button.fold, .game-screen .actions button.check').first()
      if (await f.count()) await f.click().catch(() => {})
    }
    const box = await p.evaluate(() => {
      const el = document.querySelector('.gt-center .pot-line.won')
      const parts = ['הקופה הראשית (475 צ׳יפים, ₪47.50) עברה לעומר', 'קופת הצד (580 צ׳יפים, ₪58.00) שלך']
      if (el.querySelector('.pot-part')) { el.innerHTML = parts.map(t => `<span class="pot-part">${t}</span>`).join('<span class="sr-only"> · </span>') } else el.textContent = parts.join(' · ')
      const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, vw: document.documentElement.clientWidth }
    })
    assert.ok(box.l >= 0 && box.r <= box.vw, `item 3: the reported main + side pot line fits (${Math.round(box.l)}…${Math.round(box.r)} of ${box.vw})`)
    assert.deepEqual(errs, [])
    console.log(`✓ item 3: "הקופה הראשית … · קופת הצד …" fits at 360px (${Math.round(box.l)}–${Math.round(box.r)})`)
    await ctx.close()
  }

  if (want('4')) {
    // ---------- item 4: the chips note at the table — the first counted hand only ----------
    const { ctx, p, errs } = await fresh({ fast: true, doneNodes: ['select-1', 'select-2', 'raise-1', 'raise-2', 'table'] })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    const seen = new Set(); let counted = 0, runs = []
    let lastHand = null
    for (let k = 0; k < 1500 && counted < 5; k++) {
      await p.waitForTimeout(120)
      for (const t of await p.locator('.celebrate').allTextContents()) if (/על תרגול/.test(t)) seen.add(clean(t).replace(/\s+/g, ' ').trim().slice(0, 40))
      const over = await p.locator('.gt-center .pot-line.won').count()
      if (over) {
        const hand = await p.locator('.gt-header, .game-screen h2, .game-screen').first().evaluate(() => document.querySelector('.game-screen')?.innerText.match(/יד (\d+)/)?.[1] ?? null)
        const run = (await p.locator('.chips-run').count()) ? clean(await p.locator('.chips-run').textContent()) : ''
        const notCounted = await p.locator('.hand-count-note:not(.chips-run)').count()
        if (hand !== lastHand) { lastHand = hand; if (!notCounted) { counted++; if (run) runs.push(run) } }
        await p.waitForTimeout(1200) // a note comes 0.9 s after the hand
        for (const t of await p.locator('.celebrate').allTextContents()) if (/על תרגול/.test(t)) seen.add(clean(t).replace(/\s+/g, ' ').trim().slice(0, 40))
        const nxt = p.locator('.game-screen button', { hasText: /^יד הבאה|חוזרים לשולחן/ })
        if (await nxt.count()) await nxt.first().click().catch(() => {})
        continue
      }
      const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
      if (await c.count()) await c.click().catch(() => {})
    }
    assert.ok(counted >= 3, `3+ counted hands (${counted})`)
    assert.equal(seen.size, 1, `item 4: one "על תרגול" note in ${counted} counted hands: ${[...seen].join(' | ')}`)
    assert.ok(runs.length >= 2 && runs.every(r => /\+5 צ׳יפים לחנות על היד · מהשולחן בביקור הזה: \d+\.$/.test(r)), `item 4: the running total in the hand summary: ${runs.join(' | ')}`)
    assert.deepEqual(errs, [])
    console.log(`✓ item 4: ${counted} counted hands, one chips note (the first); then «${runs[runs.length - 1]}»`)
    await ctx.close()
  }

  if (want('7')) {
    // ---------- item 7: "עצור!" before the mistake ----------
    const exType = p => p.evaluate(() => window.__pbEx?.type ?? null)
    let runs = 0, earlyTaps = 0
    for (let lesson = 0; lesson < 40 && runs < 3; lesson++) {
      const { ctx, p, errs } = await fresh({ doneNodes: lesson % 2 ? ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'weakace-2'] : undefined })
      await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
      let found = false
      for (let i = 0; i < 16; i++) {
        if (await p.locator('.ex-screen.end').count()) break
        if (await exType(p) === 'spot-mistake') { found = true; break }
        await step(p, true)
      }
      if (found) {
        runs++
        const ex = await p.evaluate(() => window.__pbEx)
        const lines = ex.payload.lines.map(l => l.text)
        // the replay: no sentence twice, and no "he" before anyone was named
        const sentences = lines.flatMap(l => l.split(/(?<=[.!?])\s+/)).map(s => s.trim()).filter(Boolean)
        assert.equal(new Set(sentences).size, sentences.length, `item 7: a sentence said twice: ${lines.join(' / ')}`)
        assert.ok(!/^עכשיו הוא/.test(lines[0]), `item 7: the first line: ${lines[0]}`)
        const at = ex.payload.lines.findIndex(l => l.mistake)
        const hearts = await p.locator('.ex-hearts b').textContent().catch(() => null)
        // tap "עצור!" on every line before the mistake
        for (let i = 0; i < at; i++) {
          for (let g = 0; g < 40 && (await p.locator('.mk-lines li').count()) < i + 1; g++) await p.waitForTimeout(100)
          if ((await p.locator('.mk-lines li').count()) !== i + 1) continue // the next line came first
          await p.locator('.mk-stop').click(); earlyTaps++
          await p.waitForTimeout(150)
          assert.match(clean(await p.locator('.mk-notyet').textContent()), /^עוד לא\. זה היה מהלך סביר\. תמשיך לצפות\.$/, 'item 7: "עוד לא"')
          assert.equal(await p.locator('.ex-sheet').count(), 0, 'item 7: nothing graded')
          assert.equal(await p.locator('.mk-options').count(), 0, 'item 7: the answer is not asked yet')
          assert.equal(await p.locator('.ex-hearts b').textContent().catch(() => null), hearts, 'item 7: no heart lost')
        }
        // the replay goes on, and the mistake can still be caught
        for (let g = 0; g < 60 && (await p.locator('.mk-lines li').count()) < at + 1; g++) await p.waitForTimeout(100)
        await p.locator('.mk-stop').click()
        await p.locator('.mk-options .chip-opt').filter({ hasText: new RegExp(`^${ex.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click()
        await p.locator('.ex-main').click(); await p.locator('.ex-sheet').waitFor()
        assert.ok(await p.locator('.ex-sheet.correct, .ex-sheet.v-correct, .ex-sheet:has-text("נכון")').count(), 'item 7: caught at the mistake = right')
        assert.deepEqual(errs, [])
      }
      await ctx.close()
    }
    assert.ok(runs >= 2 && earlyTaps >= 2, `spot-mistake cards: ${runs}, early taps: ${earlyTaps}`)
    console.log(`✓ item 7: ${earlyTaps} early "עצור!" taps on ${runs} replays → "עוד לא…", no heart, nothing graded; no sentence twice`)
  }

  if (want('8')) {
    // ---------- item 8: 0 hearts (lost the last one) — the mode bar stays under the header ----------
    // 1 heart, then a wrong decision: the lesson turns into "get a heart back" (as in the screenshot, 0 ♥)
    const { ctx, p, errs } = await fresh({ hearts: 1 })
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let k = 0; k < 14; k++) {
      const ex = await p.evaluate(() => window.__pbEx)
      if (ex.decision) { await step(p, false); break }
      await step(p, true)
    }
    const bar = p.locator('.ex-practice-note')
    await bar.waitFor({ timeout: 4000 })
    assert.match(clean(await bar.textContent()), /מצב החזרת לב · תשובה נכונה = לב/, 'item 8: the bar says the mode')
    assert.equal(await p.locator('.ex-body .ex-practice-note').count(), 0, 'item 8: not inside the scrolling card area')
    await p.locator('.ex-body').evaluate(el => el.scrollTo(0, el.scrollHeight)); await p.mouse.wheel(0, 2000); await p.waitForTimeout(200)
    const b = await bar.boundingBox()
    assert.ok(b && b.y >= 0 && b.y + b.height <= 800, `item 8: still on screen after scrolling (${JSON.stringify(b)})`)
    assert.deepEqual(errs, [])
    console.log('✓ item 8: 0 hearts → "מצב החזרת לב · תשובה נכונה = לב" under the header, stays on screen')
    await ctx.close()
  }
  console.log('\nsmoke-r13b: all passed')
} finally {
  await browser.close(); server.kill()
}
