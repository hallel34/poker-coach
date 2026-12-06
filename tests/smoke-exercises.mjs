// Interactive lessons (2026-12-02): a path lesson is a run of exercise cards. At 390×844:
//  - the bottom button is "בדיקה", off until there is an answer, then "המשך"
//  - every exercise type renders and is answered by touch (taps / swipes / drags)
//  - a miss shows a red sheet with the right answer and comes back at the end
//  - 3 right in a row → "3 ברצף!"; a wrong decision costs a heart, a knowledge card does not
//  - ✕ asks before leaving; the lesson end shows XP / accuracy / time, and XP + hearts agree
//    with the home
// Screenshots: qa-shots/exercises/*.png. PW_CORE / CHROME as smoke-v6; serves dist on 8963.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const { answer, step } = await import(new URL('./ex-driver.mjs', import.meta.url))
const ROOT = new URL('..', import.meta.url).pathname
const SHOTS = `${ROOT}qa-shots/exercises`
mkdirSync(SHOTS, { recursive: true })
const BASE = 'http://localhost:8963'
const server = spawn('python3', ['-m', 'http.server', '8963', '-d', `${ROOT}dist`], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const errors = []
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
async function open(seed = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await ctx.addInitScript(([s, t]) => {
    if (localStorage.getItem('x')) return
    localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen')
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's50', dismissedSetup: true }))
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'lesson' }))
    if (s.hearts !== undefined) localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 0, hearts: s.hearts, heartsDay: t, doneNodes: [], lessonDays: [], reinforce: {} }))
  }, [seed, today()])
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return { ctx, p }
}
const game = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
try {
  // ---- a whole lesson: every type, a deliberate miss, its retry, the combo, the end ----
  {
    const { ctx, p } = await open()
    await p.locator('.continue-btn').click()
    await p.locator('.ex-screen').waitFor()
    assert.ok(await p.locator('.ex-main').isDisabled(), '"בדיקה" is off until there is an answer')
    assert.equal((await p.locator('.ex-main').innerText()).trim(), 'בדיקה')
    const firstType = await p.evaluate(() => window.__pbEx.type)
    const seen = new Set(), types = []
    let missedOnce = false, comboSeen = false, n = 0, hearts0 = (await game(p))?.hearts ?? 5, heartLoss = 0
    while (!(await p.locator('.ex-screen.end').count()) && n++ < 40) {
      const ex = await p.evaluate(() => window.__pbEx)
      const t = ex.type
      await p.waitForTimeout(450)
      if (!seen.has(t)) await p.screenshot({ path: `${SHOTS}/${String(seen.size + 1).padStart(2, '0')}-${t}.png` })
      const wrongNow = !missedOnce && n === 2 // miss the second card on purpose
      await answer(p, !wrongNow)
      await p.locator('.ex-main:not([disabled])').waitFor({ timeout: 3000 }).catch(() => {})
      assert.ok(await p.locator('.ex-main:not([disabled])').count(), `${t}: an answer turns the check button on`)
      const t0 = Date.now()
      await p.locator('.ex-main').click()
      await p.locator('.ex-sheet').waitFor({ timeout: 5000 }).catch(async e => { await p.screenshot({ path: `${SHOTS}/FAIL-${t}.png` }); throw new Error(`${t}: no sheet after the check — ${JSON.stringify(ex.answer)} ${e.message.split('\n')[0]}`) })
      assert.ok(Date.now() - t0 < 1500, 'the sheet comes right away')
      const sheet = await p.locator('.ex-foot').getAttribute('class')
      if (wrongNow) {
        assert.ok(/bad|close/.test(sheet), `${t}: a wrong answer gives the red sheet (${sheet})`)
        assert.ok((await p.locator('.ex-sheet-answer').innerText()).includes('התשובה הנכונה'), 'the right answer is shown')
        await p.locator('.ex-why-btn').click()
        assert.ok(await p.locator('.ex-sheet-why').isVisible(), '"למה?" opens the rule')
        await p.screenshot({ path: `${SHOTS}/sheet-wrong.png` })
        missedOnce = true
        if (t !== 'match-terms' && !/close/.test(sheet)) heartLoss++ // round 3: every mistake costs a heart (not a "close" amount, not matching)
        types.push(`${t}✗`)
      } else {
        assert.ok(/good/.test(sheet), `${t}: a right answer gives the green sheet (${sheet}) ${JSON.stringify(ex.answer)}`)
        if (!seen.has('sheet-good')) { seen.add('sheet-good'); await p.screenshot({ path: `${SHOTS}/sheet-right.png` }) }
        types.push(t)
      }
      if (await p.locator('.ex-combo').count()) { comboSeen = true; if (!seen.has('combo')) { seen.add('combo'); await p.screenshot({ path: `${SHOTS}/combo.png` }) } }
      seen.add(t)
      assert.equal((await p.locator('.ex-main').innerText()).trim(), 'המשך')
      await p.waitForTimeout(420); await p.locator('.ex-main').click() // round 8: 400 ms double-tap guard on "המשך"
      await p.waitForTimeout(150)
    }
    const kinds = [...seen].filter(x => !['sheet-good', 'combo'].includes(x))
    assert.ok(kinds.length >= 5, `≥ 5 exercise types in the lesson: ${kinds}`)
    for (let i = 1; i < types.length - 1; i++) assert.notEqual(types[i].replace('✗', ''), types[i - 1].replace('✗', ''), `two ${types[i]} in a row`)
    assert.ok(missedOnce && types.length === 13, `12 cards + the retry of the miss: ${types.length} (${types.join(', ')})`)
    assert.ok(comboSeen, '"3 ברצף!" showed')
    await p.locator('.end-card.xp').waitFor()
    await p.waitForTimeout(1300)
    await p.screenshot({ path: `${SHOTS}/end-1-score.png` })
    const acc = await p.locator('.end-card.acc b').innerText()
    assert.equal(acc, `${Math.round(100 * 12 / 13)}%`, 'accuracy = right checks / all checks')
    await p.locator('.end-actions .big-btn').click(); await p.waitForTimeout(900)
    await p.screenshot({ path: `${SHOTS}/end-2-streak.png` })
    await p.locator('.end-actions .big-btn').click(); await p.waitForTimeout(900)
    await p.screenshot({ path: `${SHOTS}/end-3-goal.png` })
    let g = await game(p)
    assert.equal(g.hearts, hearts0 - heartLoss, `hearts: ${hearts0} − ${heartLoss}`)
    assert.ok(g.doneNodes.includes('select-1'))
    // the bonus speed round: swipes, a growing multiplier, bonus XP
    await p.evaluate(() => { window.__pbSpeedSeconds = 8 })
    await p.getByRole('button', { name: /סבב מהיר/ }).click()
    await p.locator('.speed-card').waitFor()
    let swipes = 0
    for (; swipes < 30 && !(await p.locator('.speed-end').count()); swipes++) {
      const sx = await p.evaluate(() => window.__pbEx)
      const card = await p.locator('.speed-card').boundingBox().catch(() => null); if (!card) break
      void sx
      // the deck's answer is not on window here: answer by tap (call) — some right, some wrong
      await p.locator('.speed-card').click().catch(() => {}); await p.waitForTimeout(320)
    }
    await p.locator('.speed-end').waitFor({ timeout: 12000 })
    await p.screenshot({ path: `${SHOTS}/speed-end.png` })
    const bonus = Number((await p.locator('.speed-end .end-card.xp b').innerText()).replace(/\D/g, ''))
    await p.locator('.speed-end .big-btn').click()
    await p.locator('.hs-pill.xp').waitFor({ timeout: 5000 }).catch(async e => { await p.screenshot({ path: `${SHOTS}/FAIL-after-speed.png` }); console.log('URL', p.url(), await p.evaluate(() => [history.length, JSON.stringify(history.state), document.body.innerText.slice(0, 300)])); throw e })
    assert.equal((await game(p)).xp, g.xp + bonus, `speed-round bonus XP added: +${bonus}`)
    g = await game(p)
    assert.equal(Number((await p.locator('.hs-pill.xp').innerText()).replace(/\D/g, '')), g.xp, 'XP on the home = saved XP')
    assert.equal(Number(await p.locator('.hs-pill.hearts b').innerText()), g.hearts, 'hearts on the home = saved hearts')
    console.log(`✓ speed round: ${swipes} cards in 8 s, +${bonus} bonus XP`)
    console.log(`✓ a full lesson at 390×844: ${types.join(' → ')}; first ${firstType}; the miss came back; combo shown; XP ${g.xp} and hearts ${g.hearts} agree with the home`)
    await ctx.close()
  }
  // ---- ✕ asks first ----
  {
    const { ctx, p } = await open()
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    await step(p, true)
    await p.locator('.ex-x').click()
    await p.locator('.ex-confirm').waitFor(); await p.waitForTimeout(300)
    await p.screenshot({ path: `${SHOTS}/exit-dialog.png` })
    await p.getByRole('button', { name: 'להמשיך ללמוד' }).click()
    assert.ok(await p.locator('.ex-card-wrap').isVisible(), 'staying keeps the lesson')
    await p.locator('.ex-x').click(); await p.locator('.ex-leave').click()
    await p.locator('.continue-btn').waitFor()
    console.log('✓ ✕ asks "בטוח?" first; staying keeps the lesson, leaving goes home')
    await ctx.close()
  }
  // ---- out of hearts: practise to win one back, then carry on ----
  {
    const { ctx, p } = await open({ hearts: 1 })
    await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let k = 0; k < 14; k++) {
      const ex = await p.evaluate(() => window.__pbEx)
      if (ex.decision) { await step(p, false); break }
      await step(p, true)
    }
    await p.locator('.ex-practice-note').waitFor({ timeout: 4000 })
    await p.screenshot({ path: `${SHOTS}/hearts-practice.png` })
    await step(p, true)
    assert.equal((await game(p)).hearts, 1, 'one right review card = one heart back')
    assert.equal(await p.locator('.ex-practice-note').count(), 0, 'and the lesson goes on')
    console.log('✓ out of hearts: "תרגל כדי להחזיר לב" — one right card gives a heart, the lesson continues')
    await ctx.close()
  }
  assert.deepEqual(errors, [], 'no page errors')
  console.log('SMOKE EXERCISES OK')
} finally { await browser.close(); server.kill() }
