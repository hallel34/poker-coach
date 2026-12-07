// Round 5 (item 4): no glued text on any screen. The owner's regexes run over the page's text
// (innerText + the flat text of what is visible) on the path, today, profile, a full lesson with
// its sheets and end, a practice drill, a smart-rules lesson and ~100 table steps. Must be 0.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8963'
const server = spawn('python3', ['-m', 'http.server', '8963', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const { innerTextScan, ariaScan, wordScan, GLUED_WORDS, flexScan, FLEX_WORDS } = await import(new URL('./glue-scan.mjs', import.meta.url))
const { flatGlue } = await import(new URL('./glue14.mjs', import.meta.url)) // round 14: the flat copy (what a reader joins)
const { step, finishEnd, openHands } = await import(new URL('./ex-driver.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
try {
  for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: vp })
    await ctx.addInitScript(t => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })) }, today)
    const p = await ctx.newPage()
    const all = new Set(); const scan = async tag => { if (process.env.FLEX_WHERE) await p.evaluate(() => { globalThis.__flexWhere = 1 }); for (const x of [...await p.evaluate(innerTextScan), ...await p.evaluate(ariaScan), ...await p.evaluate(wordScan, GLUED_WORDS), ...await p.evaluate(flexScan, FLEX_WORDS), ...await p.evaluate(flatGlue)]) all.add(`[${tag}] ${x}`) }
    const home = async () => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500) }
    await home(); await scan('path')
    await p.locator('.hs-pill').first().click().catch(() => {}); await p.waitForTimeout(500); await scan('today')
    await home(); await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(600); await scan('profile')
    // round 6: the shop, the daily-goal dialog, the hearts tip, the tools page
    await home(); await p.locator('.coin-chip, [aria-label*="צ׳יפים"]').first().click().catch(() => {}); await p.waitForTimeout(500); await scan('shop')
    await home(); await p.locator('.hs-pill.hearts').click().catch(() => {}); await p.waitForTimeout(200); await scan('hearts-tip')
    await p.locator('.hs-pill.xp').click().catch(() => {}); await p.waitForTimeout(200); await scan('xp-tip')
    await home(); await p.locator('.tab-btn', { hasText: 'כלים' }).click().catch(() => {}); await p.waitForTimeout(500); await scan('tools')
    await home(); await p.locator('.continue-btn').click(); await p.locator('.ex-screen').waitFor()
    for (let i = 0; i < 30 && !(await p.locator('.ex-screen.end').count()); i++) { await scan('lesson'); await step(p, i % 3 !== 1, async () => scan('lesson-sheet')) }
    await scan('lesson-end'); await finishEnd(p); await scan('path-after')
    // a smart-rules lesson (the rules section shows once there is history)
    const rl = p.locator('.rules-lesson.open').first()
    if (await rl.count()) {
      await rl.click(); await p.locator('.ex-screen').waitFor()
      for (let i = 0; i < 20 && !(await p.locator('.ex-screen.end').count()); i++) { await scan('rules-lesson'); await step(p, i % 4 !== 2, async () => scan('rules-sheet')) }
      await home()
    }
    await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(400); await scan('practice')
    await p.locator('.day-card:not(.personal-drill)').first().click().catch(() => {}); await p.waitForTimeout(600); await scan('practice-drill')
    // round 9: a full-hands lesson (street pill + "יד 1 מתוך 4", the seat map, the review, the XP line)
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.hearts = 99; localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
    await home(); await openHands(p, 0); await p.getByText('התחל שיעור').click(); await p.waitForSelector('.opt-btn')
    for (let k = 0; k < 14; k++) {
      await scan('hands')
      const next = p.locator('.big-btn', { hasText: 'ליד הבאה' })
      if (await next.count()) { await next.click(); await p.waitForTimeout(300); continue }
      const o = p.locator('.opt-btn'); if (!(await o.count())) break
      await o.nth(k % 2).click().catch(() => {}); await p.waitForTimeout(350)
    }
    await home(); await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).click()
    for (let k = 0; k < 100; k++) {
      await scan('table')
      if (await p.getByText(/^יד הבאה$/).count()) { await p.getByText(/^יד הבאה$/).first().click(); continue }
      const bt = p.locator('.actions button'); if (await bt.count()) { const tx = await bt.allInnerTexts(); const i = tx.findIndex(x => /צ׳ק|קריאה/.test(x)); await bt.nth(i >= 0 ? i : 0).click().catch(() => {}) }
      await p.waitForTimeout(150)
    }
    assert.deepEqual([...all], [], `glued text at ${vp.width}px:\n${[...all].join('\n')}`)
    await ctx.close()
  }
  console.log('smoke-glue: 0 glued matches (text + aria-label) on path, today, profile, shop, tips, tools, lesson, lesson end, rules lesson, practice, full hands, table (incl. flex rows as a reader joins them)')
} finally { await browser.close(); server.kill() }
