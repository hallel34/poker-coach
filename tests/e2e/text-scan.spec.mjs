// text-scan: every screen, what is seen and what is read. 0 findings or the suite fails.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { serve, launch, closeBrowser, phone, suite, onboard, home, shot, noCrashScreen, DIST, SHOTS } from './lib.mjs'
import { rulesOn, visibleText, rawText, axNames, axNameGlue, domGlue } from './textscan.mjs'
const { flatGlue, axBorderGlue } = await import(new URL('../glue14.mjs', import.meta.url).href)
const { step, finishEnd, answerPlacement } = await import(new URL('../ex-driver.mjs', import.meta.url).href)

const S = suite('text-scan')
const srv = await serve(() => DIST, 9104)
await launch()
const found = new Set()
let scans = 0
async function scan(p, where) {
  scans++
  for (const f of rulesOn(await visibleText(p), where)) found.add(f)
  for (const f of rulesOn(await rawText(p), `${where} (raw)`)) found.add(f)
  for (const g of await axNameGlue(p)) found.add(`[${where}] name glue ${g}`)
  for (const n of await axNames(p)) for (const f of rulesOn(n, `${where} (name)`, { lines: false })) found.add(f)
  for (const g of await p.evaluate(flatGlue)) found.add(`[${where}] glue ${g}`)
  for (const g of await p.evaluate(domGlue)) found.add(`[${where}] text glue «${g}»`)
  // inside a block the reader reads (a paragraph, a list item, a control…); the borders BETWEEN blocks are
  // flatGlue's (it knows each element's display) — a generic container's pieces are not one line
  for (const g of await axBorderGlue(p)) if (!/^\S+> /.test(g)) found.add(`[${where}] reader glue ${g}`)
}
const { ctx, page: p } = await phone({ tag: 'scan', init: () => { localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ botSpeed: 'fast' })) } })
const fast = () => p.evaluate(() => { const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? '{}'); pr.botSpeed = 'fast'; localStorage.setItem('poker-coach-prefs-v1', JSON.stringify(pr)) })
const tools = async () => { await home(p, srv.base); await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(400) }
try {
  await S.step('onboarding, three lessons (every exercise, right and wrong), lesson end', async () => {
    // the opening dialog (#intro shows it to a test run too): what it says, before it closes by itself
    await p.goto(srv.base + '/#intro'); await p.locator('.mo-intro').waitFor()
    for (const f of rulesOn(await rawText(p), 'intro (raw)')) found.add(f)
    for (const g of await p.evaluate(domGlue)) found.add(`[intro] text glue «${g}»`)
    for (const g of await p.evaluate(flatGlue)) found.add(`[intro] glue ${g}`)
    await home(p, srv.base)
    await scan(p, 'level-card')
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await scan(p, 'stake-card')
    await p.locator('.setup-card .stake-opt', { hasText: '₪100' }).first().click()
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); await fast()
    await scan(p, 'path')
    for (let lesson = 1; lesson <= 3; lesson++) {
      await home(p, srv.base)
      await p.locator('.continue-btn').first().click(); await p.locator('.ex-screen').waitFor()
      for (let i = 0; i < 40 && !(await p.locator('.ex-screen.end').count()); i++) {
        const t = await p.evaluate(() => window.__pbEx?.type ?? 'x')
        await scan(p, `lesson ${lesson} ${t}`)
        await step(p, i % 4 !== 2, async () => scan(p, `lesson ${lesson} ${t} feedback`))
      }
      for (let k = 0; k < 4; k++) { await scan(p, `lesson ${lesson} end`); await p.waitForTimeout(450) }
      await finishEnd(p)
      await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('poker-coach-game-v1')); g.hearts = 5; delete g.heartAt; localStorage.setItem('poker-coach-game-v1', JSON.stringify(g)) })
    }
  })
  await S.step('a smart-rules lesson, the skip check ("בדיקה קצרה ודילוג"), a full hand', async () => {
    await home(p, srv.base)
    const rl = p.locator('.rules-lesson.open').first()
    await rl.waitFor({ timeout: 6000 }); await rl.click(); await p.locator('.ex-screen').waitFor()
    for (let i = 0; i < 30 && !(await p.locator('.ex-screen.end').count()); i++) {
      const t = await p.evaluate(() => window.__pbEx?.type ?? 'x')
      await scan(p, `rules lesson ${t}`)
      await step(p, i % 3 !== 1, async () => scan(p, `rules lesson ${t} feedback`))
    }
    await scan(p, 'rules lesson end'); await finishEnd(p)
    await home(p, srv.base)
    const skip = p.locator('.zz-skip .skip-btn')
    if (await skip.count()) {
      await skip.click()
      await answerPlacement(p, k => k !== 1, async () => scan(p, 'skip check'))
      await scan(p, 'skip check end'); await shot(p, 'scan-skip-end')
    }
    await tools(); await p.locator('.tool-btn', { hasText: 'ידיים מלאות' }).click(); await p.waitForTimeout(500)
    await p.locator('.hands-node').first().click(); await p.waitForTimeout(600)
    for (let k = 0; k < 30; k++) {
      await scan(p, 'full hand')
      const opt = p.locator('.opt-btn:not([disabled])')
      const next = p.locator('button', { hasText: /^(המשך|הבא|ליד הבאה|לסיכום)/ })
      if (await opt.count()) await opt.nth(k % (await opt.count())).click()
      else if (await next.count()) await next.first().click()
      else break
      await p.waitForTimeout(250)
    }
    await shot(p, 'scan-full-hand')
  })
  await S.step('path, היום שלי, profile, every tool, settings', async () => {
    await home(p, srv.base); await scan(p, 'path after lessons'); await shot(p, 'scan-path')
    await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(600); await scan(p, 'today')
    await home(p, srv.base); await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(700); await scan(p, 'profile')
    await tools(); await scan(p, 'tools'); await shot(p, 'scan-tools')
    const titles = await p.locator('.tool-btn .tool-title').allInnerTexts()
    for (const t of titles) {
      await tools(); await p.locator('.tool-btn', { hasText: t.trim() }).first().click(); await p.waitForTimeout(700)
      await scan(p, `tool ${t.trim()}`); await shot(p, `scan-tool-${titles.indexOf(t)}`)
      await noCrashScreen(p, t)
    }
  })
  await S.step('practice: drill, speed round, daily challenge, Friday, daily hand', async () => {
    await home(p, srv.base); await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(500); await scan(p, 'practice'); await shot(p, 'scan-practice')
    await p.locator('.speed-entry').click(); await p.locator('.speed-body').waitFor()
    for (let k = 0; k < 4; k++) { await scan(p, 'speed'); const a = await p.evaluate(() => window.__pbSpeedEx.answer); await p.locator(`.dc-btn.${a}`).click(); await p.waitForTimeout(400) }
    await home(p, srv.base); await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(500)
    if (await p.locator('.daily-go').count()) {
      await p.locator('.daily-go').first().click(); await p.locator('.daily-screen .opt-btn').first().waitFor(); await scan(p, 'daily challenge')
      await p.locator('.daily-screen .opt-btn').first().click(); await p.waitForTimeout(600); await scan(p, 'daily challenge result')
    }
    await home(p, srv.base); await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor(); await scan(p, 'friday')
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click(); await p.locator('.fr-situation').waitFor(); await scan(p, 'daily hand')
    for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').first().click(); await p.waitForTimeout(150); await scan(p, 'daily hand play') }
    await scan(p, 'daily hand result')
    await home(p, srv.base); await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor()
    await p.locator('.fr-step.s-open .fr-step-btn').first().click().catch(() => {}); await p.waitForTimeout(500); await scan(p, 'ladder intro')
  })
  await S.step('the table: 20 hands, every step', async () => {
    await home(p, srv.base); await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.waitForTimeout(400); await scan(p, 'table tab')
    await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    let hands = 0
    for (let k = 0; k < 600 && hands < 20; k++) {
      await p.waitForTimeout(90)
      if (k % 2 === 0) await scan(p, 'table')
      const rebuy = p.locator('.game-screen .rebuy-btn'); if (await rebuy.count()) { await scan(p, 'table rebuy'); await rebuy.click(); continue }
      const nxt = p.locator('.game-screen button', { hasText: 'יד הבאה' })
      if (await nxt.count()) { await scan(p, 'table hand end'); await nxt.click(); hands++; continue }
      const btns = p.locator('.game-screen .actions button.call, .game-screen .actions button.check, .game-screen .actions button.allin')
      const n = await btns.count(); if (n) await btns.nth(k % n).click().catch(() => {})
    }
    assert.ok(hands >= 10, `hands: ${hands}`)
  })
  if (process.env.FINDINGS_OUT) (await import('node:fs')).writeFileSync(process.env.FINDINGS_OUT, [...found].join('\n'))
  await S.step('0 findings', async () => {
    assert.ok(scans > 80, `screens scanned: ${scans}`)
    writeFileSync(join(SHOTS, "..", "text-scan-findings.txt"), [...found].join("\n")); assert.deepEqual([...found], [], `${found.size} text problems:\n${[...found].slice(0, 80).join("\n")}`)
  })
} finally { await ctx.close(); await closeBrowser(); await srv.close() }
process.exit(S.done())
