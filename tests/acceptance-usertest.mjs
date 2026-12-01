// Acceptance for the user test round 2026-12-01: the whole path twice at 390×844 —
//  A) an absolute beginner who plays every lesson,
//  B) an experienced player who skips every idea with the short check —
// and on the way: the numbers in the lesson summaries, on the home and in the profile agree,
// and no screen shows "1 ימים", a space before punctuation or a lone letter.
// PW_CORE / CHROME as smoke-v6; serves dist on 8962. Takes a few minutes.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const { SCENARIOS } = await import('/tmp/pokertest/scenarios.js') // npm test compiles it
const BASE = 'http://localhost:8962'
const server = spawn('python3', ['-m', 'http.server', '8962', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const errors = [], lint = new Set()
async function domLint(p, where) {
  const text = await p.evaluate(() => {
    const out = []
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement
      if (!el || el.closest('.zz-letter, .day-num, .lg-num, .sm-flame, .gt-avatar, [aria-hidden="true"], script, style') || el.offsetParent === null) continue
      out.push(el.closest('p, li, div, span, button, h1, h2, h3, b')?.innerText ?? n.textContent)
    }
    return [...new Set(out)]
  })
  for (const block of text) for (const ln of block.split('\n')) {
    const s = ln.trim(); if (!s) continue
    if (/[^\s] +[.,:;!?](?!\d)/.test(s.replace(/\.\.\./g, ''))) lint.add(`${where}: space before punctuation :: ${s.slice(0, 90)}`)
    if (/(^|[\s(])[א-ת](?=[\s.,:;!?)]|$)/.test(s)) lint.add(`${where}: lone letter :: ${s.slice(0, 90)}`)
    if (/(^|[^\d.])1 (ימים|שיעורים|לבבות|החלטות|ידיים|נקודות|תשובות|משימות|צ׳יפים)/.test(s)) lint.add(`${where}: "1" + plural :: ${s.slice(0, 90)}`)
  }
}
async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen') })
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return { ctx, p }
}
const game = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
const closeOverlays = async p => { for (let i = 0; i < 10 && await p.locator('.mo-ach').count(); i++) { await p.locator('.mo-ach').click().catch(() => {}); await p.waitForTimeout(500) } }
async function profileNumbers(p) {
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await closeOverlays(p)
  await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click()
  await p.locator('.profile-stats').waitFor()
  await domLint(p, 'profile')
  const stat = async label => (await p.locator('.profile-stats div', { hasText: label }).first().locator('b').innerText()).trim()
  return { dec: Number(await stat('החלט')), acc: await stat('דיוק'), settled: await stat('נקודות יושבות'), sub: await p.locator('.profile-hero .sub').innerText() }
}
async function homeNumbers(p) {
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await closeOverlays(p)
  await domLint(p, 'home')
  const xp = Number((await p.locator('.hs-pill.xp').innerText()).replace(/\D/g, ''))
  const subs = await p.locator('.zz-sub').allInnerTexts()
  const settled = subs.reduce((a, s) => a + Number(s.match(/^(\d+)\//)?.[1] ?? 0), 0)
  const total = subs.reduce((a, s) => a + Number(s.match(/\/(\d+)/)?.[1] ?? 0), 0)
  return { xp, settled, total }
}
try {
  // ---------- A: an absolute beginner plays every lesson ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('.level-opt', { hasText: 'אף פעם לא שיחקתי' }).click()
    await p.locator('.today-btn').waitFor()
    let lessons = 0, sumOk = 0, sumDec = 0
    while (lessons < 10) {
      await p.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await closeOverlays(p)
      const title = await p.locator('.zz-bubble .zz-title').innerText()
      if (!/שיעור/.test(title)) break
      await p.locator('.continue-btn').click()
      for (let g = 0; g < 400 && !(await p.locator('.complete-screen').count()); g++) {
        if (await p.locator('.mo-ach').count()) await closeOverlays(p)
        else if (await p.locator('.hearts-continue').count()) await p.locator('.hearts-continue').click()
        else if (await p.locator('.action-dock .opt-btn').count()) { if (g % 5 === 0) await domLint(p, 'lesson play'); await p.locator('.action-dock .opt-btn').nth(g % 3 === 0 ? 1 : 0).click().catch(() => {}) }
        else if (await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).count()) { await domLint(p, 'lesson review'); await p.getByRole('button', { name: /ליד הבאה|לסיום השיעור|^המשך$/ }).click().catch(() => {}) }
        else await p.locator('.lesson-screen .big-btn:visible').first().click({ timeout: 600 }).catch(() => {})
        await p.waitForTimeout(120)
      }
      await closeOverlays(p)
      await domLint(p, 'lesson end')
      const [ok, dec] = (await p.locator('.complete-line b').innerText()).split('/').map(Number)
      sumOk += ok; sumDec += dec; lessons++
    }
    assert.equal(lessons, 10, 'all 10 lessons played')
    const home = await homeNumbers(p), prof = await profileNumbers(p), g = await game(p)
    assert.equal(prof.dec, sumDec, `profile decisions ${prof.dec} = sum of lesson summaries ${sumDec}`)
    assert.equal(prof.acc, `${Math.round(100 * sumOk / sumDec)}%`, 'profile accuracy = lesson summaries')
    assert.equal(home.xp, g.xp, 'home XP = saved XP')
    assert.ok(prof.sub.includes(`${g.xp} XP`), `profile XP: ${prof.sub}`)
    assert.equal(prof.settled, `${home.settled}/${home.total}`, `settled: home ${home.settled}/${home.total} vs profile ${prof.settled}`)
    console.log(`✓ A beginner: 10 lessons, ${sumOk}/${sumDec} right = profile ${prof.dec} · ${prof.acc}; XP ${g.xp} on home and profile; settled ${prof.settled} on both`)
    await ctx.close()
  }
  // ---------- B: an experienced player skips every idea ----------
  {
    const { ctx, p } = await fresh()
    await p.locator('.level-opt', { hasText: 'משחק באופן קבוע' }).click()
    await p.locator('.setup-later').click()
    let skipped = 0
    for (let k = 0; k < 6; k++) {
      await p.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await closeOverlays(p)
      if (!(await p.locator('.skip-btn').count())) break
      await p.locator('.skip-btn').click()
      await p.locator('.placement').waitFor()
      for (let q = 0; q < 6; q++) {
        const sit = (await p.locator('.placement .q-text').innerText()).trim()
        const btns = (await p.locator('.placement .opt-btn').allInnerTexts()).map(x => x.trim()).sort().join('|')
        const s = SCENARIOS.find(x => x.situation.trim() === sit && [...x.actions].sort().join('|') === btns)
        assert.ok(s, `placement spot not found: ${sit.slice(0, 40)}`)
        await domLint(p, 'skip check')
        await p.locator('.placement .opt-btn').filter({ hasText: s.actions[s.correct] }).first().click()
        await p.locator('.placement .big-btn').click()
      }
      await p.getByText('עברת את הבדיקה').waitFor()
      await domLint(p, 'skip passed')
      skipped++
    }
    assert.equal(skipped, 5, 'all five ideas skipped')
    const g = await game(p), home = await homeNumbers(p), prof = await profileNumbers(p)
    assert.ok(g.xp >= 5 * 2 * 15, `XP from skips: ${g.xp}`)
    assert.equal(home.xp, g.xp); assert.ok(prof.sub.includes(`${g.xp} XP`))
    assert.equal(prof.dec, 30, '30 check answers counted as decisions')
    assert.equal(prof.settled, `${home.settled}/${home.total}`)
    const streak = (await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).lessonDays)).length
    assert.equal(streak, 1, 'today counts for the streak')
    console.log(`✓ B experienced: 5 ideas skipped, XP ${g.xp} on home and profile, ${prof.dec} decisions, settled ${prof.settled}, streak day counted`)
    await ctx.close()
  }
  assert.deepEqual([...lint], [], 'Hebrew lint')
  console.log('✓ Hebrew lint on every screen of both runs')
  assert.deepEqual(errors, [], 'no page errors')
  console.log('ACCEPTANCE USERTEST OK')
} finally { await browser.close(); server.kill() }
