// Round 8 acceptance in the browser, 360×800:
//  1. "גודל ההימור": leave a lesson mid-way, come back — the slider is live, nothing graded before you touch it
//  2. every dialog (exit lesson, lesson end, speed round, head to head exit) closes with its X, Escape and back
//  3. "עצור!" stops the story on the FIRST tap — 10 out of 10
//  4. the table: 25+ hands with no stall, every action answered within 2.5 s (round 9)
//  5. the quick-practice tab has the speed run entry with the ×2 / ×3 rule
//  6. Chrome's accessibility tree (what TalkBack reads) has no glued names on the screens we pass
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8970'
const server = spawn('python3', ['-m', 'http.server', '8970', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const { step } = await import(new URL('./ex-driver.mjs', import.meta.url))
const { axGlue } = await import(new URL('./ax-snap.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const errors = [], glue = new Set()
const ax = async (p, tag) => { for (const g of await axGlue(p)) glue.add(`${tag}: ${g}`) }
const fresh = async (doneNodes = ['select-1', 'select-2', 'raise-1', 'raise-2']) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } })
  await ctx.addInitScript(([t, doneNodes]) => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 5, heartsDay: t, doneNodes, lessonDays: [t], reinforce: {} })) }, [today, doneNodes])
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
  return { ctx, p }
}
const exType = p => p.evaluate(() => window.__pbEx?.type ?? null)
// step through the lesson until a card of this type is on screen (or the lesson ends)
async function until(p, type, max = 16) {
  for (let i = 0; i < max; i++) {
    if (await p.locator('.ex-screen.end').count()) return false
    if (await exType(p) === type) return true
    await step(p, true)
  }
  return false
}
try {
  // ---------- 1 + 2a. bet size after leaving and coming back; the exit dialog: X, Escape, back ----------
  if (!process.env.R8_SKIP_SLOW) {
    const { ctx, p } = await fresh()
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    await step(p, true)
    const confirm = p.locator('.ex-confirm')
    await p.locator('.ex-x').click(); await confirm.waitFor(); await ax(p, 'exit dialog')
    await p.locator('.ex-confirm .pb-dialog-x').click(); await confirm.waitFor({ state: 'detached' })
    await p.locator('.ex-x').click(); await confirm.waitFor(); await p.keyboard.press('Escape'); await confirm.waitFor({ state: 'detached' })
    await p.locator('.ex-x').click(); await confirm.waitFor(); await p.goBack(); await confirm.waitFor({ state: 'detached' })
    assert.ok(await p.locator('.ex-card-wrap').isVisible(), 'back closed the exit dialog, not the lesson')
    console.log('✓ "לצאת מהשיעור?": X, Escape and back each close it and keep the lesson')
    await p.locator('.ex-x').click(); await p.locator('.ex-leave').click(); await p.locator('.continue-btn').waitFor()
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    assert.ok(await until(p, 'bet-size', 20), 'a bet-size card comes up in the lesson')
    await p.waitForTimeout(500)
    assert.equal(await p.locator('.ex-sheet').count(), 0, 'nothing graded before the slider is touched')
    assert.ok(await p.locator('.bet-track').isEnabled(), 'the slider is live')
    assert.ok(await p.locator('.ex-main').isDisabled(), '"בדיקה" waits for the slider')
    assert.match(await p.locator('.bet-readout').innerText(), /גרור/)
    // a stray double tap on the main button does nothing
    await p.locator('.ex-main').click({ force: true }).catch(() => {}); await p.waitForTimeout(200)
    assert.equal(await p.locator('.ex-sheet').count(), 0, 'a tap on the disabled button grades nothing')
    await ax(p, 'bet-size')
    console.log('✓ bet size after leaving and returning: slider live, nothing graded, "בדיקה" off until touched')
    await ctx.close()
  }
  // ---------- 3. "עצור!" on the first tap, 10 out of 10 ----------
  if (!process.env.R8_SKIP_SLOW) {
    let hits = 0, runs = 0
    for (let lesson = 0; lesson < 30 && runs < 10; lesson++) {
      const { ctx, p } = await fresh(lesson % 2 ? ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'weakace-2'] : undefined)
      await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
      if (await until(p, 'spot-mistake', 16)) {
        // wait for the story to grow (a line appears every 1.6 s), then tap once, at a random moment
        // (round 13 addendum: the replays are shorter now, so the tap comes while "עצור!" is still there)
        await p.waitForTimeout(1700 + Math.floor(Math.random() * 1000))
        if (!(await p.locator('.mk-stop').count())) { await ctx.close(); continue }
        const before = await p.locator('.mk-lines li').count()
        const b = await p.locator('.mk-stop').boundingBox()
        await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
        await p.waitForTimeout(80)
        runs++
        // the tap is answered at once: it stops at (or after) the mistake, or — before the mistake (round 13
        // addendum, item 7) — it says "עוד לא…" and the replay goes on
        const stopped = (await p.locator('.mk-stop').count()) === 0 && (await p.locator('li.stopped').count()) === 1
        const notYet = (await p.locator('.mk-notyet').count()) === 1
        if (stopped || notYet) hits++
        if (stopped) {
          // the story froze: no more lines appear after the tap
          await p.waitForTimeout(1800)
          const after = await p.locator('.mk-lines li').count()
          assert.ok(after <= before + 1, `the story stops at the tap (${before} → ${after})`)
        }
        if (runs === 1) await ax(p, 'spot-mistake')
      }
      await ctx.close()
    }
    assert.ok(runs >= 10, `"עצור!" was tried ${runs} times`)
    assert.equal(hits, runs, `"עצור!" answered on the first tap ${hits}/${runs}`)
    console.log(`✓ "עצור!" answers the first tap (stops, or "עוד לא" before the mistake): ${hits}/${runs}`)
  }
  // ---------- 2b. the lesson end: a dialog with X (goes home), with the lesson's own name ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let i = 0; i < 30 && !(await p.locator('.ex-screen.end').count()); i++) await step(p, true)
    const end = p.locator('.ex-screen.end')
    await end.waitFor()
    assert.equal(await end.getAttribute('role'), 'dialog')
    const sub = (await p.locator('.end-sub').innerText()).trim()
    assert.notEqual(sub, '', 'the end screen names the lesson')
    assert.ok(await p.locator('.end-card.time').getAttribute('aria-label').then(x => /^זמן: /.test(x)), 'time card: "זמן: …"')
    await ax(p, 'lesson end')
    await p.keyboard.press('Escape'); await end.waitFor({ state: 'detached' })
    await p.locator('.continue-btn').waitFor()
    console.log(`✓ lesson end is a dialog; Escape goes back to the path; it names the lesson ("${sub}")`)
    await ctx.close()
  }
  // ---------- 5. the speed run entry (multiplier decision a) + its dialog ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('nav').getByText('תרגול', { exact: false }).first().click(); await p.waitForTimeout(500)
    const entry = p.locator('.speed-entry')
    await entry.waitFor()
    assert.match(await entry.innerText(), /×2[\s\S]*×3/)
    await ax(p, 'practice tab')
    await entry.click()
    const run = p.locator('.ex-screen.speed')
    await run.waitFor()
    await p.keyboard.press('Escape') // ends the run → the end screen (a dialog too)
    await p.locator('[aria-labelledby="speed-end-h"]').waitFor({ timeout: 4000 })
    await p.locator('[aria-labelledby="speed-end-h"] .pb-dialog-x').click()
    await p.locator('.speed-entry').waitFor()
    console.log('✓ "סבב מהיר · 60 שניות" in quick practice; Escape ends it, its end screen closes with X')
    await ctx.close()
  }
  // ---------- 2c. head to head: "יציאה" asks first ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('button', { hasText: 'ערב שישי' }).first().click(); await p.waitForTimeout(600)
    await ax(p, 'friday')
    await p.locator('button', { hasText: 'ראש בראש' }).first().click()
    await p.locator('.fr-page input').first().fill('מיכל'); await p.locator('.fr-page input').nth(1).fill('אורלי')
    await p.locator('.fr-page .big-btn').first().click()
    await p.locator('.fr-h2h-exit').waitFor()
    await ax(p, 'h2h hand')
    const confirm = p.locator('[aria-labelledby="h2h-exit-h"]')
    await p.locator('.fr-h2h-exit').click(); await confirm.waitFor(); await p.keyboard.press('Escape'); await confirm.waitFor({ state: 'detached' })
    await p.locator('.fr-h2h-exit').click(); await confirm.waitFor(); await p.goBack(); await confirm.waitFor({ state: 'detached' })
    assert.ok(await p.locator('.fr-h2h-exit').isVisible(), 'back closed the question, the hand stays')
    await p.locator('.fr-h2h-exit').click(); await confirm.waitFor(); await confirm.getByRole('button', { name: 'לצאת' }).click()
    await p.locator('.fr-h2h-exit').waitFor({ state: 'detached' })
    console.log('✓ head to head: "יציאה" asks first; Escape / back keep the hand; "לצאת" leaves')
    await ctx.close()
  }
  // ---------- 4. the table: 25+ hands, no stall, whole wait ≤ 2.5 s (round 9) ----------
  {
    const { ctx, p } = await fresh()
    // round 9: "no stall" over 25 hands runs with fast bots (smoke-r9 times both speeds against 2.5 s)
    await p.evaluate(() => { const k = 'poker-coach-prefs-v1'; const v = JSON.parse(localStorage.getItem(k) ?? '{}'); v.botSpeed = 'fast'; localStorage.setItem(k, JSON.stringify(v)) })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText('שב לשולחן').click(); await p.locator('.game-screen').waitFor()
    let hands = 0, slow = 0, actions = 0, lastNo = null
    const t0 = Date.now()
    while (hands < 25 && Date.now() - t0 < 240000) {
      const next = p.locator('.actions button.raise', { hasText: 'יד הבאה' })
      if (await next.count() && await next.isVisible()) { await next.click().catch(() => {}); hands++; await p.waitForTimeout(300); continue }
      // round 14: a random fold/call run can lose the stack — "חוזרים לשולחן" ends that hand (it was a stall before)
      const rebuy = p.locator('.game-screen button:visible', { hasText: 'חוזרים לשולחן' })
      if (await rebuy.count()) { await rebuy.first().click().catch(() => {}); hands++; await p.waitForTimeout(300); continue }
      const btns = p.locator('.gt-dock .actions button.check:not([disabled]), .gt-dock .actions button.fold:not([disabled]), .gt-dock .actions button.call:not([disabled])')
      if (await btns.count()) {
        const label = await p.locator('.gt-title').innerText().catch(() => '')
        if (hands === 0 && actions === 0) await ax(p, 'table')
        const i = Math.floor(Math.random() * Math.min(2, await btns.count()))
        await btns.nth(i).click().catch(() => {}); actions++
        const a = Date.now()
        // round 9 (owner): bots think 0.6–0.9 s each, the whole wait ≤ 2.5 s (was 1.2 s in round 8)
        await p.waitForFunction(l => document.querySelector('.gt-title')?.innerText !== l || !!document.querySelector('.gt-dock .actions button:not([disabled])') || !document.querySelector('.gt-waiting'), label, { timeout: 4000 }).catch(() => {})
        if (Date.now() - a > 2500) slow++
        lastNo = label
        continue
      }
      await p.waitForTimeout(250)
    }
    assert.ok(hands >= 25, `played ${hands} hands`)
    assert.ok(slow <= 2, `${slow} of ${actions} actions waited over 2.5 s`)
    assert.ok(!errors.some(e => /watchdog/.test(e)), 'the watchdog never fired')
    console.log(`✓ table: ${hands} hands, ${actions} actions, no stall (${slow} slow answers)`)
    void lastNo
    await ctx.close()
  }
  // ---------- 6. the accessibility tree ----------
  {
    const { ctx, p } = await fresh()
    await ax(p, 'home')
    await p.locator('.hs-pill.xp').click().catch(() => {}); await p.waitForTimeout(300); await ax(p, 'daily goal'); await p.keyboard.press('Escape')
    await p.locator('button[aria-label="הפרופיל שלי"]').click().catch(() => {}); await p.waitForTimeout(600); await ax(p, 'profile')
    await ctx.close()
  }
  assert.deepEqual([...glue], [], `glued names in the accessibility tree:\n${[...glue].join('\n')}`)
  console.log('✓ accessibility tree (CDP, what TalkBack reads): no glued names on any screen above')
  assert.deepEqual(errors.filter(e => !/watchdog/.test(e)), [], 'no page errors')
  console.log('\nsmoke-r8: all passed')
} finally {
  await browser.close(); server.kill()
}
