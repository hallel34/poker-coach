// User test round 2026-12-01 (Hallel's screenshots + the 6-stage brief), end to end at 390×844.
// PW_CORE / CHROME as smoke-v6; serves dist on 8961.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8961'
const server = spawn('python3', ['-m', 'http.server', '8961', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const errors = []
// the same Hebrew lint as the unit test, on the text the player actually sees
const lintIssues = []
async function domLint(p, where) {
  const lines = await p.evaluate(() => {
    const skip = el => el.closest('.zz-letter, .day-num, .lg-num, .sm-flame, .gt-avatar, [aria-hidden="true"]')
    const out = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (skip(n) || n.children.length > 0 && [...n.childNodes].every(c => c.nodeType !== 3)) continue
      const t = n.innerText?.trim(); if (t && n.offsetParent !== null) out.push(t)
    }
    return out
  })
  for (const l of lines) for (const ln of l.split('\n')) {
    const s = ln.trim(); if (!s) continue
    const bad = []
    if (/[^\s] +[.,:;!?](?!\d)/.test(s.replace(/\.\.\./g, ''))) bad.push('space before punctuation')
    if (/(^|[\s(])[א-ת](?=[\s.,:;!?)]|$)/.test(s)) bad.push('lone letter')
    if (/[א-ת]:(?=[^\s\d"'])/.test(s)) bad.push('no space after colon')
    if (/(^|[^\d.])1 (ימים|שיעורים|לבבות|החלטות|ידיים|נקודות|תשובות|משימות|צ׳יפים)/.test(s)) bad.push('"1" + plural')
    if (bad.length) lintIssues.push(`${where}: ${bad.join(', ')} :: ${s.slice(0, 100)}`)
  }
}
export async function open(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.addInitScript(([s, t]) => {
    if (localStorage.getItem('x')) return
    localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen')
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's50', dismissedSetup: true }))
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: s.level ?? 'some', autoSpeak: false, termsSeen: {}, showOdds: true }))
    localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 20, hearts: s.hearts ?? 5, heartsDay: t, doneNodes: s.done ?? ['select-1'], lessonDays: [t], reinforce: {} }))
  }, [seed, today()])
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return { ctx, p }
}
const game = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
// play the current decision with the n-th visible answer
async function answer(p, n = 0) {
  const b = p.locator('.action-dock .opt-btn')
  await b.first().waitFor({ timeout: 5000 })
  await b.nth(Math.min(n, (await b.count()) - 1)).click()
  await p.waitForTimeout(250)
}
// the full-hand player (Tools → ידיים מלאות since 2026-12-02); path lessons are exercise lessons
const { openHands } = await import(new URL('./ex-driver.mjs', import.meta.url))
async function toPlay(p) {
  await openHands(p, 0)
  for (let i = 0; i < 8 && !(await p.locator('.action-dock .opt-btn').count()); i++) { await p.locator('.lesson-screen .big-btn:visible').first().click().catch(() => {}); await p.waitForTimeout(300) }
}
try {
  // ---- hearts: running out never restarts the lesson ----
  {
    const { ctx, p } = await open({ hearts: 1 })
    await toPlay(p)
    let guard = 0, handsSeen = 0
    while (!(await p.locator('.hearts-continue').count()) && guard++ < 60) {
      if (await p.locator('.action-dock .opt-btn').count()) await answer(p, guard % 3)
      else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) { handsSeen++; await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click(); await p.waitForTimeout(300) }
      else if (await p.locator('.complete-screen').count()) break
      else await p.waitForTimeout(200)
    }
    if (await p.locator('.hearts-continue').count()) {
      assert.ok((await p.locator('.pause-screen').innerText()).includes('ממשיכים מאותה נקודה'))
      await p.locator('.hearts-continue').click()
      await p.waitForTimeout(400)
      assert.equal((await game(p)).hearts, 3, 'continue gives 3 hearts')
      const where = await p.evaluate(() => document.querySelector('.complete-screen') ? 'complete' : document.querySelector('.action-dock .opt-btn') ? 'play' : 'other')
      assert.ok(where === 'play' || where === 'complete', `after continue: ${where}`)
      console.log(`✓ hearts out: "continue from where I stopped" → 3 hearts, the lesson goes on (${where}), no restart`)
    } else console.log('· hearts: no wrong answer happened in this run (nothing to check)')
    await ctx.close()
  }

  // ---- stage 1: the lesson summary and the profile show the same numbers ----
  {
    const { ctx, p } = await open({ done: [], level: 'some' })
    await toPlay(p)
    let guard = 0, lucky = 0
    while (!(await p.locator('.complete-screen').count()) && guard++ < 120) {
      if (await p.locator('.hearts-continue').count()) await p.locator('.hearts-continue').click()
      else if (await p.locator('.action-dock .opt-btn').count()) { await domLint(p, 'lesson play'); await answer(p, guard % 2) }
      else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) {
        lucky += await p.locator('.lucky-card').count()
        await domLint(p, 'lesson review')
        await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click(); await p.waitForTimeout(300)
      } else await p.waitForTimeout(200)
    }
    const line = await p.locator('.complete-line b').innerText()
    const [ok, dec] = line.split('/').map(Number)
    assert.ok(dec > 0, `summary: ${line}`)
    assert.equal(await p.locator('.skill-state', { hasText: 'עוד תשובה נכונה אחת' }).count(), 0, 'no "one more right" on the lesson end')
    await p.waitForTimeout(500)
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click()
    const stat = async label => (await p.locator('.profile-stats div', { hasText: label }).locator('b').innerText()).trim()
    assert.equal(Number(await stat('החלטות')), dec, 'profile decisions = lesson summary')
    assert.equal(await stat('דיוק'), `${Math.round(100 * ok / dec)}%`, 'profile accuracy = lesson summary')
    assert.ok((await p.locator('.profile').innerText()).includes('נקודה יושבת: ענית עליה נכון פעמיים ברצף'))
    await domLint(p, 'profile')
    console.log(`✓ stage 1: lesson ${ok}/${dec} = profile ${dec} decisions · ${Math.round(100 * ok / dec)}%; "יושבת" explained; ${lucky} lucky-win card(s) seen`)
    await ctx.close()
  }

  // ---- stage 2: the table speaks whole sentences; bots never use the player's name ----
  {
    const { ctx, p } = await open({ done: ['select-1'] })
    await p.evaluate(() => localStorage.setItem('pokerbear-nick', 'דני הדוב'))
    await p.reload({ waitUntil: 'networkidle' })
    await domLint(p, 'home')
    await p.locator('.today-btn').click(); await domLint(p, 'today'); await p.goBack()
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await domLint(p, 'table intro')
    await p.getByRole('button', { name: /שב לשולחן|חזור לשולחן/ }).click()
    let hands = 0
    for (let i = 0; i < 400 && hands < 4; i++) {
      const seats = await p.evaluate(() => document.body.innerText)
      const named = seats.replace(/דני הדוב/g, '').split('\n').filter(l => /(^|\s)דני([\s:,.]|$)/.test(l))
      assert.deepEqual(named, [], 'a bot is called by the player\'s name')
      if (await p.locator('.hint-btn').count() && i % 7 === 0) await p.locator('.hint-btn').click()
      await domLint(p, 'table')
      if (await p.getByRole('button', { name: 'יד הבאה' }).count()) { hands++; await p.getByRole('button', { name: 'יד הבאה' }).click() }
      else if (await p.locator('.actions button.raise').count() && i % 3 === 0) await p.locator('.actions button.raise').first().click()
      else if (await p.locator('.actions button.check').count()) await p.locator('.actions button.check').click()
      else if (await p.locator('.actions button.call').count()) await p.locator('.actions button.call').first().click()
      await p.waitForTimeout(150)
    }
    const raiseBtn = await p.evaluate(() => document.body.innerText.includes('פתיחה ל־30'))
    assert.ok(!raiseBtn, 'the raise button says "העלאה ל־30", like the coach')
    console.log(`✓ stage 2: ${hands} table hands, no bot named like the player, the coach and the button say "העלאה"`)
    await ctx.close()
  }

  // ---- stage 3: the intro's "skip" sits top-right (RTL start), like every close button ----
  {
    const { ctx, p } = await open({ done: [] })
    await p.goto(`${BASE}/#intro`); await p.reload({ waitUntil: 'networkidle' })
    const r = await p.locator('.mo-skip').boundingBox()
    assert.ok(r && r.x + r.width > 390 - 40 && r.y < 80, `skip at ${JSON.stringify(r)}`)
    console.log('✓ stage 3: "דלג" on the intro is in the top-right corner')
    await ctx.close()
  }

  // ---- stage 5: a tap on the achievement closes it and never opens the next lesson ----
  {
    const { ctx, p } = await open({ done: [], level: 'some' })
    await toPlay(p)
    for (let g = 0; g < 150 && !(await p.locator('.complete-screen').count()); g++) {
      if (await p.locator('.mo-ach').count()) break
      if (await p.locator('.hearts-continue').count()) await p.locator('.hearts-continue').click()
      else if (await p.locator('.action-dock .opt-btn').count()) await answer(p, 0)
      else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click({ force: true }).catch(() => {})
      await p.waitForTimeout(200)
    }
    await p.locator('.mo-ach').waitFor({ timeout: 8000 })
    await p.locator('.complete-screen').waitFor()
    const btn = await p.locator('.complete-screen .big-btn').first().boundingBox()
    await p.mouse.click(btn.x + btn.width / 2, btn.y + btn.height / 2) // tap where the next-lesson button is
    await p.waitForTimeout(150)
    await p.mouse.click(btn.x + btn.width / 2, btn.y + btn.height / 2) // and the "ghost" tap right after
    await p.waitForTimeout(700)
    assert.ok(await p.locator('.complete-screen').count(), 'still on the lesson end after tapping the achievement')
    assert.equal(await p.locator('.mo-ach').count(), 0, 'the achievement closed')
    console.log('✓ stage 5: tapping the achievement closes it; the lesson end stays (no next lesson opened)')
    await ctx.close()
  }

  // ---- stage 6: lesson end buttons on the first screen; toast never blocks the tab bar; short table intro ----
  {
    const { ctx, p } = await open({ done: [], level: 'some' })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.getByRole('button', { name: 'שב לשולחן' }).waitFor()
    const lines = await p.locator('.table-intro').evaluate(el => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))
    assert.ok(lines <= 3, `table intro: ${lines} lines`)
    await p.getByRole('button', { name: 'שב לשולחן' }).click()
    await p.waitForTimeout(300)
    await p.reload({ waitUntil: 'networkidle' })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.getByRole('button', { name: 'חזור לשולחן' }).waitFor({ timeout: 5000 })
    console.log(`✓ stage 6: table intro ${lines} lines; "שב לשולחן" first, "חזור לשולחן" only after sitting`)
    // a toast on screen: the tab bar still works
    await p.locator('.tab-btn', { hasText: 'מסלול' }).click()
    await p.evaluate(() => {
      const w = document.createElement('div'); w.className = 'celebrate-wrap'; w.innerHTML = '<div class="celebrate cel-quest" style="height:400px">משימה הושלמה</div>'; document.body.appendChild(w)
    })
    await p.locator('.tab-btn', { hasText: 'כלים' }).click({ timeout: 3000 })
    await p.locator('.tool-list').waitFor({ timeout: 3000 })
    console.log('✓ stage 6: with a toast showing, "כלים" in the tab bar still opens')
    await p.locator('.tab-btn', { hasText: 'מסלול' }).click()
    await p.evaluate(() => document.querySelectorAll('.celebrate-wrap').forEach(e => e.remove()))
    await toPlay(p)
    for (let g = 0; g < 150 && !(await p.locator('.complete-screen').count()); g++) {
      if (await p.locator('.mo-ach').count()) await p.locator('.mo-ach').click()
      else if (await p.locator('.hearts-continue').count()) await p.locator('.hearts-continue').click()
      else if (await p.locator('.action-dock .opt-btn').count()) await answer(p, g % 2)
      else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) {
        const r = await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).boundingBox()
        assert.ok(r.y + r.height <= 844, `"ליד הבאה" below the fold: ${r.y + r.height}`)
        await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click()
      }
      await p.waitForTimeout(200)
    }
    for (let i = 0; i < 20 && await p.locator('.mo-ach').count(); i++) { await p.locator('.mo-ach').click().catch(() => {}); await p.waitForTimeout(500) }
    const below = await p.locator('.complete-dock .big-btn').evaluateAll(bs => bs.filter(b => b.getBoundingClientRect().bottom > innerHeight).length)
    assert.equal(below, 0, 'every lesson-end button is on the first screen')
    console.log('✓ stage 6: 390×844 — "ליד הבאה" and all lesson-end buttons above the fold')
    await ctx.close()
  }
  assert.deepEqual([...new Set(lintIssues)], [], 'Hebrew lint on screen')
  console.log('✓ stage 2: Hebrew lint on every screen visited — no space before punctuation, lone letter or "1 ימים"')
  assert.deepEqual(errors, [], 'no page errors')
  console.log('SMOKE USERTEST OK')
} finally { await browser.close(); server.kill() }
