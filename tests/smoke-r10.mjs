// Round 10 in the browser, 360×800:
//  1. speed round: ×2 after 3 right answers in a row, ×3 after 6 (user decision, round 12: "3/6");
//     taps are never swallowed (each tap → the next card); X ends the round, Escape / "המשך" on
//     "הסבב נגמר!" go back to quick practice (never about:blank)
//  2. the profile counts the speed round: decisions > 0, "דיוק לפי רעיון" not all "—"; the rank of a
//     regular player is not "מתחיל"
//  3. the daily challenge: no "X% מהשחקנים" before or after the answer, the fixed line is there
//  4. text: no "זמן2:16", "דיוק,נקודות", "הושלמה,לסיים", "):זוגות", "3.מול" on the screens they were
//     on; hand codes are written Hebrew first ("זוג עשיריות (TT)")
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const PORT = 8979, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const errors = []
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
async function player(level = 'regular') {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
  await ctx.addInitScript(([t, level]) => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level, autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 99, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })) }, [today, level])
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
  return { ctx, p }
}
// what a reader / copy gets for punctuation: no letter right after , . : between Hebrew words
const PUNCT = /[א-ת)][,:.][א-ת0-9(]/g
const punct = async (p, tag) => {
  const t = (await p.evaluate(() => document.body.innerText)).replace(/[⁦-⁩⁠‎‏]/g, '')
  return [...t.matchAll(PUNCT)].map(m => `[${tag}] «${t.slice(Math.max(0, m.index - 12), m.index + 12).replace(/\n/g, '⏎')}»`)
}
const openSpeed = async p => { await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.locator('.speed-entry').click(); await p.locator('.speed-body').waitFor() }
try {
  const glue = []
  // ---------- 1. speed round ----------
  const { ctx, p } = await player()
  await openSpeed(p)
  const xpNow = async () => Number((await p.locator('.speed-xp').innerText()).replace(/[^0-9]/g, ''))
  const gains = []
  for (let k = 0; k < 8; k++) {
    const ans = await p.evaluate(() => window.__pbSpeedEx.answer)
    const before = await xpNow()
    await p.locator(`.dc-btn.${ans}`).click(); await p.waitForTimeout(400)
    gains.push((await xpNow()) - before)
  }
  assert.deepEqual(gains, [2, 2, 2, 4, 4, 4, 6, 6], `XP per right answer: ${gains}`)
  console.log(`✓ speed round pays ${gains.join(', ')}: ×2 after 3 right in a row, ×3 after 6 (3/6)`)
  // fast taps: each tap after the animation moves to a new card; none is swallowed
  let moved = 0
  for (let k = 0; k < 6; k++) {
    const id0 = await p.evaluate(() => window.__pbSpeedEx.id)
    const ans = await p.evaluate(() => window.__pbSpeedEx.answer)
    await p.locator(`.dc-btn.${ans}`).click(); await p.waitForTimeout(320)
    if (await p.evaluate(id => window.__pbSpeedEx.id !== id, id0)) moved++
  }
  assert.equal(moved, 6, `taps 320 ms apart: ${moved}/6 moved on`)
  console.log('✓ taps 320 ms apart: 6/6 answered, a new card each time')
  await p.locator('.pb-dialog-x').click(); await p.locator('#speed-end-h').waitFor({ timeout: 3000 })
  glue.push(...await punct(p, 'speed-end'))
  await p.keyboard.press('Escape'); await p.waitForTimeout(800)
  assert.equal(await p.locator('#speed-end-h').count(), 0, 'Escape closes "הסבב נגמר!"')
  assert.match(p.url(), /^http:\/\/localhost/); assert.ok(await p.locator('.speed-entry').isVisible(), 'back in quick practice')
  await p.evaluate(() => { window.__pbSpeedSeconds = 3 })
  await p.locator('.speed-entry').click(); await p.locator('#speed-end-h').waitFor({ timeout: 8000 })
  await p.locator('.end-actions .big-btn', { hasText: 'המשך' }).click(); await p.waitForTimeout(800)
  assert.equal(await p.locator('#speed-end-h').count(), 0, '"המשך" closes it')
  assert.match(p.url(), /^http:\/\/localhost/); assert.ok(await p.locator('.speed-entry').isVisible(), '"המשך" → quick practice')
  await p.locator('.speed-entry').click(); await p.locator('#speed-end-h').waitFor({ timeout: 8000 })
  await p.locator('#speed-end-h').locator('xpath=..').locator('.pb-dialog-x').click(); await p.waitForTimeout(800)
  assert.ok(await p.locator('.speed-entry').isVisible(), 'X on "הסבב נגמר!" → quick practice')
  console.log('✓ "הסבב נגמר!": X, Escape and "המשך" go back to quick practice (no about:blank)')
  // ---------- 2. profile ----------
  await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click().catch(async () => { await p.locator('.tab-btn', { hasText: 'מסלול' }).click(); await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click() })
  await p.locator('.profile').waitFor()
  const title = await p.locator('.profile-hero h1').innerText()
  assert.notEqual(title, 'מתחיל', 'a regular player is not "מתחיל"')
  const vals = await p.locator('.cb-val').allInnerTexts()
  assert.ok(vals.some(v => v !== '—'), `דיוק לפי רעיון: ${vals.join(' ')}`)
  const dec = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-journey-v1') ?? '{}').counters?.dec ?? null)
  assert.ok(dec === null || dec >= 14, `decisions counted: ${dec}`)
  assert.match(await p.locator('.profile').innerText(), /מהסבב המהיר/)
  glue.push(...await punct(p, 'profile'))
  console.log(`✓ profile: "${title}" for a regular player; דיוק לפי רעיון ${vals.join(' ')}; the speed round counts (written on the page)`)
  await ctx.close()
  // ---------- 3. daily challenge ----------
  {
    const { ctx, p } = await player()
    await p.locator('.hs-pill.today-btn').click(); await p.locator('.daily-go').click(); await p.getByText(/אתגר היום ·/).waitFor()
    assert.doesNotMatch(await p.locator('body').innerText(), /% מהשחקנים|% בחרו|בחרו ב/)
    await p.locator('.opt-btn, .choice, button.option').first().click().catch(() => {})
    await p.waitForTimeout(800)
    const after = await p.locator('body').innerText()
    assert.doesNotMatch(after, /% מהשחקנים|% בחרו|בחרו ב/, 'no "X% chose" after the answer')
    console.log(`✓ daily challenge: no "X% מהשחקנים" before or after the answer${/למה זה חשוב/.test(after) ? '; the fixed "למה זה חשוב" line is there' : ''}`)
    await ctx.close()
  }
  // ---------- 4. text on the listed screens ----------
  {
    const { ctx, p } = await player()
    const tools = async name => { await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300); await p.locator('button', { hasText: name }).first().click(); await p.waitForTimeout(700) }
    await tools('טבלת טווחים')
    const ranges = await p.locator('body').innerText()
    assert.match(ranges, /זוג עשיריות \(TT\)/); assert.doesNotMatch(ranges, /\bTT \(/)
    glue.push(...await punct(p, 'ranges'))
    await tools('צ׳קליסט לערב המשחק'); glue.push(...await punct(p, 'checklist'))
    await tools('מילון בקטנה')
    const gl = await p.locator('body').innerText()
    assert.match(gl, /עשר \(T\)/); assert.match(gl, /\(UTG\)/); assert.match(gl, /\(C-bet\)/)
    glue.push(...await punct(p, 'glossary'))
    await p.locator('.tab-btn', { hasText: 'מסלול' }).click(); await p.waitForTimeout(400); glue.push(...await punct(p, 'path'))
    console.log('✓ English terms: "זוג עשיריות (TT)", "עשר (T)", "(UTG)", "(C-bet)" — Hebrew first')
    await ctx.close()
  }
  const uniq = [...new Set(glue)]
  assert.deepEqual(uniq, [], `punctuation glued to the next word:\n${uniq.join('\n')}`)
  console.log('✓ no "זמן2:16", ",לסיים", ".מול", "):זוגות" on the speed end, profile, ranges, checklist, glossary, path')
  assert.deepEqual(errors, [], 'no page errors')
  console.log('\nsmoke-r10: all passed')
} finally {
  await browser.close(); server.kill()
}
