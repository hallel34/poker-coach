// The arena (2026-12-21), in the browser at 360 and 390 px:
//  - a new player sees the first cup open and the next ones locked, with the reason
//  - a season prize is collected once, shown, put on the table, and is still there after a reload
//  - the cabinet opens a trophy and closes with Escape
//  - a cup: the coach and his numbers are silent, no ₪; leaving in the middle of a hand and reloading gives
//    the same cards and the same table; it is played to the end; the result pays exactly what it says, once
//  - the second try at the weekly cup is practice: no chips and the recorded result does not change
//  - no glued text, no sideways scroll, no small buttons, no page errors
// SHOTS=<dir> also saves pictures.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? ''
const SHOTS = process.env.SHOTS ?? ''
const { chromium } = await import(PW_CORE)
const { innerTextScan, ariaScan, wordScan, GLUED_WORDS, flexScan, FLEX_WORDS } = await import(new URL('./glue-scan.mjs', import.meta.url))
const { flatGlue } = await import(new URL('./glue14.mjs', import.meta.url))
const PORT = 8966, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })

const seed = rich => {
  if (localStorage.getItem('x')) return
  const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, t = `${k}-${String(d.getDate()).padStart(2, '0')}`
  const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
  put('x', '1'); put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
  put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular', botSpeed: 'fast' })
  put('poker-coach-game-v1', { xp: rich ? 620 : 20, hearts: 5, heartsDay: t, doneNodes: rich ? ['select-1', 'select-2'] : [], lessonDays: [t], reinforce: {} })
  if (rich) put('poker-coach-journey-v1', { v: 1, days: { [`${k}-01`]: { dec: 9, ok: 8, lessons: 2, hands: 0, xp: 610 } }, wallet: { coins: 210, earned: 400, items: [], freezes: 0 }, trophies: [1, 0, 2], unlocked: {} })
}
const journey = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-journey-v1')))

async function run(vp, rich) {
  const tag = `${vp.width}${rich ? '' : ' new'}`, found = new Set(), errors = []
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 })
  await ctx.addInitScript(seed, rich)
  // the bots' thinking time runs 6 times faster, so a whole cup fits in the test
  if (rich) await ctx.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (f, ms = 0, ...a) => real(f, location.hash === '#slow' ? ms : ms / 6, ...a) })
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${vp.width}-${n}.png`, fullPage: full }) }
  const scan = async where => {
    for (const x of [...await p.evaluate(innerTextScan), ...await p.evaluate(ariaScan), ...await p.evaluate(wordScan, GLUED_WORDS), ...await p.evaluate(flexScan, FLEX_WORDS), ...await p.evaluate(flatGlue)]) found.add(`[${where}] ${x}`)
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) found.add(`[${where}] sideways scroll ${wide}px`)
    for (const x of await p.evaluate(() => [...document.querySelectorAll('.ar button, .ar-open button, .actions button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => `small button ${b.className} ${b.getBoundingClientRect().height}`))) found.add(`[${where}] ${x}`)
  }
  const arena = async () => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn', { hasText: 'זירה' }).click(); await p.locator('.ar-hero').waitFor(); await p.waitForTimeout(500) }
  const back = async () => { await p.locator('.back-btn').click(); await p.locator('.ar-hero').waitFor() }
  await arena(); await scan('hub'); await p.waitForTimeout(700); await shot(rich ? 'hub' : 'hub-new', true)
  if (!rich) {
    assert.deepEqual(await p.locator('.ar-cup').evaluateAll(b => b.map(x => x.disabled)), [false, true, true], 'only the first cup is open')
    assert.match(await p.locator('.ar-cup').nth(1).innerText(), /נפתח אחרי/)
    await p.locator('.ar-hero').click(); await p.locator('.ar-step').first().waitFor(); await scan('season-new'); assert.equal(await p.locator('.ar-take').count(), 0, 'nothing to collect yet'); await back()
    await p.locator('.ar-room-btn').first().click(); await p.waitForTimeout(300); await scan('room-new'); await shot('room-new', true)
  } else {
    // ---- the season ----
    await p.locator('.ar-hero').click(); await p.locator('.ar-step').first().waitFor(); await scan('season'); await shot('season', true)
    const n = await p.locator('.ar-take').count(), before = (await journey(p)).wallet.coins
    assert.equal(n, 6, 'six steps are reached with 610 XP')
    await p.locator('.ar-take').nth(2).click(); await p.locator('.ar-open-btns').waitFor(); await p.waitForTimeout(500); await scan('reveal'); await shot('reveal')
    await p.locator('.ar-open-btns .big-btn').first().click(); await p.waitForTimeout(300)
    if (await p.locator('.ar-open-btns .ghost').count()) await p.locator('.ar-open-btns .ghost').click()
    await p.waitForTimeout(300); assert.equal(await p.locator('.ar-take').count(), n - 1)
    await p.locator('.ar-take').first().click(); await p.locator('.ar-open-btns').waitFor(); await p.locator('.ar-open-btns button').last().click(); await p.waitForTimeout(300)
    let j = await journey(p); assert.equal(j.wallet.coins, before + 30); assert.equal(j.arena.looks.length, 1); assert.equal(j.look.cardBack, j.arena.looks[0].split(':')[1], 'the look is on the table')
    // ---- the cabinet ----
    await back(); await p.locator('.ar-room-btn').first().click(); await p.locator('.ar-item').first().waitFor(); await scan('room'); await shot('room', true)
    await p.locator('.ar-item').first().click(); await p.waitForTimeout(400); await scan('trophy'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.equal(await p.locator('[role=dialog]').count(), 0, 'Escape closes the trophy')
    // ---- the weekly cup ----
    await arena(); assert.equal((await journey(p)).arena.looks.length, 1, 'the prize is there after a reload')
    await p.locator('.ar-week').click(); await p.locator('.ar-intro').waitFor(); await scan('cup-intro'); await shot('intro', true)
    await p.locator('.ar-intro .big-btn').click(); await p.locator('.game-screen').waitFor()
    const state = () => p.evaluate(() => ({ run: localStorage.getItem('pokerbear-cup-run-v1:week') }))
    const myTurn = () => p.waitForFunction(() => document.querySelector('.gt-dock .actions button'), null, { timeout: 20000 })
    const mine = () => p.evaluate(() => [...document.querySelectorAll('.game-screen .hero-cards, .game-screen [class*=hero] .card, .game-screen .gt-hero')].map(x => x.textContent).join('|') + '#' + document.querySelector('.gt-statusbar')?.textContent)
    let hands = 0, moves = 0, left = 0, silent = 0
    const t0 = Date.now()
    while (Date.now() - t0 < 90000) {
      await myTurn()
      const done = p.getByRole('button', { name: 'לתוצאות הגביע' }), next = p.getByRole('button', { name: 'יד הבאה' })
      if (await done.count()) { await scan('cup-over'); await p.waitForTimeout(600); await shot('over'); await done.click(); break }
      if (await next.count()) { hands++; if (hands < 3 || hands % 6 === 0) await scan('cup-hand-over'); if (hands === 8) await shot('later'); await next.click(); await p.waitForTimeout(60); continue }
      if (silent < 6) { silent++; const tx = await p.locator('.game-screen').innerText(); assert.ok(!tx.includes('₪'), `no money in a cup: ${tx.split('\n').filter(l => l.includes('₪'))}`); assert.ok(!/לנצח|מה המאמן|למה\?/.test(tx), `the coach is silent: ${tx}`); await scan('cup-table'); if (silent === 1) await shot('table') }
      if (moves > 0 && left < 3 && (await p.locator('.gt-statusbar').innerText()).includes('המקום שלך') && JSON.parse((await state()).run)?.acts.length > 0) {
        // leave in the middle of a hand, close the app, come back
        left++; const a = await mine(), s = (await state()).run
        await arena(); await p.locator('.ar-week').click(); await p.locator('.ar-intro .big-btn').click(); await myTurn(); await p.waitForTimeout(500)
        assert.equal(await mine(), a, 'the same hand after coming back'); assert.equal((await state()).run, s)
      }
      // a careful player: checks when it is free, pays small prices, folds to big ones; all-in when the chips are low
      const price = Number(((await p.locator('.actions .call').allInnerTexts())[0] ?? '').match(/\((\d+)\)/)?.[1] ?? 0)
      const big = Number((await p.locator('.ar-strip-l b').innerText()).match(/(\d+)\s*$/)?.[1] ?? 10)
      const pick = await p.locator('.actions .check').count() ? '.check' : price && price <= 3 * big && moves % 3 ? '.call' : '.fold'
      const el = p.locator(`.actions ${await p.locator(`.actions ${pick}`).count() ? pick : '.fold'}`).first()
      await el.click({ timeout: 1500 }).then(() => { moves++ }).catch(() => {}); await p.waitForTimeout(60)
    }
    assert.ok(await p.locator('.ar-result').waitFor({ timeout: 5000 }).then(() => true, () => false), `the cup did not end: ${hands} hands, ${moves} moves, ${(await state()).run}`); await p.waitForTimeout(1300); await scan('cup-result'); await shot('result', true)
    const w0 = j.wallet.coins; j = await journey(p)
    const said = Number((await p.locator('.ar-chips b').innerText().catch(() => '0')).replace(/\D/g, ''))
    assert.ok(j.wallet.coins >= w0 + said, 'the chips on the result are in the wallet') // an achievement on the way may add more
    assert.equal(j.arena.cups.week.played, 1); assert.equal((await state()).run, null, 'the finished cup is not saved')
    assert.ok(left > 0, 'left in the middle at least once')
    // ---- a second try is practice ----
    await p.locator('.ar-result .ghost').first().click(); await p.locator('.game-screen').waitFor(); await myTurn()
    assert.equal(JSON.parse((await state()).run).counts, false); assert.deepEqual((await journey(p)).arena.week, j.arena.week)
    await p.locator('.gt-top .x-btn').click(); await p.waitForTimeout(400); await scan('cup-intro-again')
    // ---- the regular table still talks and shows money ----
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).click(); await p.locator('.hint-btn:not(.nums-btn)').waitFor({ timeout: 20000 })
    assert.match(await p.locator('.game-screen').innerText(), /לנצח/); assert.match(await p.locator('.game-screen').innerText(), /₪/); await shot('regular')
    console.log(`  ${tag}: cup of ${hands + 1} hands, ${moves} moves, left and came back ${left} times, place ${j.arena.week.place}, ${Math.round((Date.now() - t0) / 1000)}s`)
  }
  assert.deepEqual(errors, [], `page errors at ${tag}`); assert.deepEqual([...found], [], `problems at ${tag}:\n${[...found].join('\n')}`)
  await ctx.close()
}
try {
  const all = await Promise.allSettled([run({ width: 360, height: 800 }, true), run({ width: 390, height: 844 }, true), run({ width: 360, height: 800 }, false)])
  for (const x of all) if (x.status === 'rejected') console.log(String(x.reason?.stack ?? x.reason).slice(0, 1800))
  assert.ok(all.every(x => x.status === 'fulfilled'), 'the arena smoke failed')
  console.log('smoke-arena: hub, season, cabinet, a whole cup, coming back in the middle of a hand, practice, and the regular table')
} finally { await browser.close(); server.kill() }
