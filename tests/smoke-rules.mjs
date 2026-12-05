// כללי המשחק החכם in the browser (2026-12-05): the path section, a lesson with a wrong answer
// (common mistake + why), the lesson order and the locked advanced unit, at 375x812 and 1280x800.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8962'
const server = spawn('python3', ['-m', 'http.server', '8962', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const { step, finishEnd } = await import(new URL('./ex-driver.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const errors = []
const badText = s => /undefined|NaN|₪⁠?\d+\.\d|אגורות/.test(s)
try {
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    const tag = `${w}x${h}`
    const ctx = await browser.newContext({ viewport: { width: w, height: h } })
    await ctx.addInitScript(t => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's200', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 40, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })) }, today)
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${tag}: ${e}`)); p.on('console', m => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`) })
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    const sec = p.locator('.rules-path')
    await sec.waitFor({ timeout: 8000 })
    assert.match(await sec.locator('.rules-path-sub').innerText(), /^0\/70 כללים יושבים$/)
    assert.equal(await p.locator('.rules-unit').count(), 10)
    // the advanced unit waits for the first six; a later lesson waits for the one before it
    await p.locator('[data-lesson="rules-BLOCK-1"]').scrollIntoViewIfNeeded()
    assert.ok((await p.locator('[data-lesson="rules-BLOCK-1"]').getAttribute('class')).includes('locked'), `${tag}: BLOCK locked`)
    await p.locator('[data-lesson="rules-BLOCK-1"]').click()
    assert.match(await p.locator('.lock-msg').innerText(), /החוסמים נפתחים/)
    assert.ok((await p.locator('[data-lesson="rules-PRE-2"]').getAttribute('class')).includes('locked'))
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${tag}: no sideways scroll`)
    // a lesson: the first answer wrong → the common mistake and the reason; then all right
    await p.locator('[data-lesson="rules-PRE-1"]').click()
    await p.locator('.ex-screen').waitFor()
    assert.match(await p.locator('.ex-screen').getAttribute('aria-label'), /כללי המשחק החכם/)
    let n = 0
    const shot = async () => { const s = await p.locator('.ex-screen').innerText(); assert.ok(!badText(s), `${tag}: bad text «${s.match(/undefined|NaN|₪⁠?\d+\.\d|אגורות/)?.[0]}»`) }
    await step(p, false, async () => {
      await shot()
      const miss = await p.locator('.ex-rule-miss').innerText()
      assert.ok(/הטעות הנפוצה/.test(miss) && /למה/.test(miss), `${tag}: a wrong answer shows the common mistake and why`)
    }); n++
    for (; n < 40 && !(await p.locator('.ex-screen.end').count()); n++) {
      if (await p.locator('.ex-practice, .hearts-out').count()) break
      await step(p, true, shot)
    }
    await p.locator('.ex-screen.end').waitFor({ timeout: 8000 })
    assert.ok(n >= 10 && n <= 17, `${tag}: ${n} answers (10–15 exercises + the retry)`)
    await finishEnd(p)
    await p.locator('.rules-path').waitFor()
    assert.ok((await p.locator('[data-lesson="rules-PRE-1"]').getAttribute('class')).includes('done'))
    assert.ok((await p.locator('[data-lesson="rules-PRE-2"]').getAttribute('class')).includes('open'))
    const settled = Number((await p.locator('.rules-path-sub').innerText()).split('/')[0])
    assert.ok(settled >= 1, `${tag}: rules settled after a lesson (${settled})`)
    console.log(`✓ ${tag}: rules path, a lesson of ${n} answers, ${settled} rules settled, order and lock`)
    await ctx.close()
  }
  assert.deepEqual(errors, [])
  console.log('SMOKE RULES OK')
} finally { await browser.close(); server.kill() }
