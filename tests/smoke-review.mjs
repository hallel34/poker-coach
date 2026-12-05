// Review 2026-11-30 end to end: #1 the next-step CTA comes first and is in the first
// viewport (390×844, 1440×900; new and returning), #2 a preflop fold at the practice
// table does not count (note shown, no quest/achievement/node), a hand that reaches the
// flop does — once, #3 the desktop decision screen has no void between table and
// answers, #4 the streak label agrees with the number. PW_CORE / CHROME as smoke-v6;
// serves dist on 8957.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8957'
const server = spawn('python3', ['-m', 'http.server', '8957', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const key = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const seed = ([returning, days, table]) => {
  localStorage.setItem('poker-coach-intro-v1', 'seen')
  if (!returning || localStorage.getItem('poker-coach-game-v1')) return
  localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 140, hearts: 5, heartsDay: days[0], doneNodes: table ? ['select-1', 'table'] : ['select-1'], lessonDays: days, reinforce: {} }))
  localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true }))
  localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: '50', dismissedSetup: true }))
}
const errors = []
async function page(w, h, returning, days = [key(0)], table = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } })
  await ctx.addInitScript(seed, [returning, days, table])
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return { ctx, p }
}
const ls = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), k)
try {
  // ---------- #1 ----------
  for (const [w, h] of [[390, 844], [1440, 900]]) for (const returning of [false, true]) {
    const { ctx, p } = await page(w, h, returning)
    // minimal home (2026-12-01): only the stats row and the path; secondary cards live on "today"
    const r = await p.evaluate(() => {
      const cta = document.querySelector('.continue-btn'), b = cta.getBoundingClientRect(), tab = document.querySelector('.tabbar').getBoundingClientRect()
      const top = tab.top < innerHeight / 2 // ≥768px: the nav is a bar at the top (Phase 3)
      return { inView: top ? b.top >= tab.bottom && b.bottom <= innerHeight : b.top >= 0 && b.bottom <= tab.top, n: document.querySelectorAll('.continue-btn').length, secondary: document.querySelectorAll('.player-card, .goal-card, .weekly-card, .quests-card, .coach-card, .daily-card').length }
    })
    assert.ok(r.n === 1 && r.inView && r.secondary === 0, `${w}×${h} ${returning ? 'returning' : 'new'}: ${JSON.stringify(r)}`)
    // the sticky top row never covers the start button; every other circle has a name
    const cover = await p.evaluate(() => document.querySelector('.continue-btn').getBoundingClientRect().top >= document.querySelector('.home-stats-row').getBoundingClientRect().bottom)
    assert.ok(cover, `${w}: the top row covers the start button`)
    assert.equal(await p.locator('.zz-node:not(.current) .zz-label').count(), await p.locator('.zz-node:not(.current)').count(), 'every circle is labelled')
    // no gold check after a lock (the table node played early shows as "open")
    const order = await p.evaluate(() => [...document.querySelectorAll('.zz-node')].map(n => ['done', 'locked', 'current', 'open'].find(c => n.classList.contains(c))))
    const firstLock = order.indexOf('locked')
    assert.ok(firstLock < 0 || order.lastIndexOf('done') < firstLock, `done after locked: ${order}`)
    await ctx.close()
  }
  {
    // a hand played at the table early: no gold check among the locks, the table node says "open"
    const { ctx, p } = await page(390, 844, true, [key(0)], true)
    const order = await p.evaluate(() => [...document.querySelectorAll('.zz-node')].map(n => ['done', 'locked', 'current', 'open'].find(c => n.classList.contains(c))))
    const firstLock = order.indexOf('locked')
    assert.ok(firstLock >= 0 && order.lastIndexOf('done') < firstLock, `done after locked: ${order}`)
    assert.ok((await p.locator('.zz-node.open .zz-label').innerText()).includes('שיחקת'), 'table node says it was played')
    await ctx.close()
  }
  console.log('✓ #1 one start button on the first screen, no secondary cards on the home (390, 1440; new + returning)')

  // ---------- #4 streak label ----------
  for (const [days, want] of [[[key(0)], 'יום ברצף'], [[key(0), key(1), key(2)], 'ימים ברצף']]) {
    const { ctx, p } = await page(390, 844, true, days)
    const label = (await p.locator('.streak-btn .stat-sub').innerText()).trim()
    assert.equal(label, want, `streak ${days.length}: "${label}"`)
    await ctx.close()
  }
  console.log('✓ #4 streak: 1 → "יום ברצף", 3 → "ימים ברצף"')

  // ---------- #2 the practice table ----------
  {
    const { ctx, p } = await page(390, 844, true)
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.getByRole('button', { name: /שב לשולחן|חזור לשולחן/ }).click()
    const xp0 = (await ls(p, 'poker-coach-game-v1')).xp
    // hand 1: fold at the first chance (or check through if nothing to call — then it is not a preflop fold)
    let folded = false
    for (let i = 0; i < 120 && !(await p.getByRole('button', { name: 'יד הבאה' }).count()); i++) {
      const fold = p.locator('.actions button.fold')
      if (!folded && await fold.count() && await p.locator('.gt-board .pcard, .board .pcard').count() === 0) { await fold.click(); folded = true }
      else if (await p.locator('.actions button.check').count()) await p.locator('.actions button.check').click()
      else if (await p.locator('.actions button.call').count()) await p.locator('.actions button.call').first().click()
      await p.waitForTimeout(250)
    }
    const g1 = await ls(p, 'poker-coach-game-v1'), j1 = await ls(p, 'poker-coach-journey-v1')
    if (folded) {
      assert.ok(await p.locator('.hand-count-note').isVisible(), 'the "needs to reach the flop" note is shown')
      assert.ok(!g1.doneNodes.includes('table') && (j1?.counters?.hands ?? 0) === 0 && !j1?.unlocked?.['first-hand'], `preflop fold counted: ${JSON.stringify({ nodes: g1.doneNodes, hands: j1?.counters?.hands })}`)
      assert.equal(g1.xp, xp0, 'no XP for a preflop fold')
      console.log('✓ #2 a preflop fold: note shown; no hand, node, achievement or XP')
    }
    // next hands: never fold, play to the end → counts once
    let counted = false
    for (let hand = 0; hand < 6 && !counted; hand++) {
      await p.getByRole('button', { name: 'יד הבאה' }).click()
      for (let i = 0; i < 160 && !(await p.getByRole('button', { name: 'יד הבאה' }).count()); i++) {
        if (await p.locator('.actions button.check').count()) await p.locator('.actions button.check').click()
        else if (await p.locator('.actions button.call').count()) await p.locator('.actions button.call').first().click()
        await p.waitForTimeout(200)
      }
      const j = await ls(p, 'poker-coach-journey-v1')
      counted = (j?.counters?.hands ?? 0) >= 1
      if (counted) assert.equal(await p.locator('.hand-count-note:not(.reward)').count(), 0, 'no "not counted" note on a counted hand (round 3: a reward note instead)')
    }
    assert.ok(counted, 'a hand that reaches the flop counts')
    const g2 = await ls(p, 'poker-coach-game-v1')
    assert.ok(g2.doneNodes.includes('table'), 'the table node completes')
    // one more counted hand must not give the node's XP again
    const xpNode = g2.xp
    await p.getByRole('button', { name: 'יד הבאה' }).click()
    for (let i = 0; i < 160 && !(await p.getByRole('button', { name: 'יד הבאה' }).count()); i++) {
      if (await p.locator('.actions button.check').count()) await p.locator('.actions button.check').click()
      else if (await p.locator('.actions button.call').count()) await p.locator('.actions button.call').first().click()
      await p.waitForTimeout(200)
    }
    const g3 = await ls(p, 'poker-coach-game-v1')
    assert.equal(g3.doneNodes.filter(x => x === 'table').length, 1)
    assert.ok(g3.xp - xpNode <= 10, `XP after a second counted hand: +${g3.xp - xpNode} (quest/achievement at most once each)`)
    console.log(`✓ #2 a hand that reaches the flop counts; the node and its XP once (+${g2.xp - xp0} XP)`)
    await ctx.close()
  }

  // ---------- #3 desktop decision screen ----------
  for (const [w, h] of [[1440, 900], [1920, 1080], [390, 844]]) {
    const { ctx, p } = await page(w, h, true)
    await (await import(new URL('./ex-driver.mjs', import.meta.url))).openHands(p, 1) // the full-hand player (Tools)
    for (let i = 0; i < 8 && !(await p.locator('.action-dock .opt-btn:enabled').count()); i++) { await p.locator('.lesson-screen .big-btn:visible').first().click().catch(() => {}); await p.waitForTimeout(350) }
    const r = await p.evaluate(() => {
      const felt = document.querySelector('.felt-box').getBoundingClientRect(), dock = document.querySelector('.action-dock').getBoundingClientRect()
      const btns = [...document.querySelectorAll('.action-dock .opt-btn')].map(b => b.getBoundingClientRect())
      return { gap: Math.round(dock.top - felt.bottom), lastBottom: Math.round(btns[btns.length - 1].bottom), h: innerHeight, scroll: document.documentElement.scrollWidth > innerWidth }
    })
    assert.ok(r.gap >= 0 && r.gap < 40, `${w}: table → answers gap ${r.gap}px`)
    assert.ok(r.lastBottom <= r.h && !r.scroll, `${w}: answers reachable: ${JSON.stringify(r)}`)
    await ctx.close()
  }
  console.log('✓ #3 decision screen: table and answers together (1440, 1920), mobile unchanged and all answers on screen')

  assert.deepEqual(errors, [], 'no page errors')
  console.log('SMOKE REVIEW OK')
} finally { await browser.close(); server.kill() }
