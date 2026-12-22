// Persona 2: a regular. 30 table hands with 4 rebuys, an all-in with unequal stacks (a side pot), the bet
// slider to its top, the 60-second speed round (×2 after 3 right in a row, ×3 after 6), the daily challenge
// and the daily hand ("ביד אחת ביום": one try).
import assert from 'node:assert/strict'
import { serve, launch, closeBrowser, phone, suite, onboard, home, shot, noCrashScreen, game, DIST } from './lib.mjs'

const S = suite('persona-regular')
const srv = await serve(() => DIST, Number(process.env.REG_PORT ?? 9102))
// at the table, Math.random (the shuffle and the bots' choices — the table's only randomness) follows a fixed
// sequence: a side pot among shoves with unequal stacks shows in only a few hands in 100 of random play
const TABLE_SEED = Number(process.env.REG_SEED ?? 3) // seed 3: 4 rebuys and a side pot inside 35 hands
await launch()
const { ctx, page: p } = await phone({ tag: 'regular', init: () => { localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ botSpeed: 'fast' })) } })
const fast = () => p.evaluate(() => { const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? '{}'); pr.botSpeed = 'fast'; localStorage.setItem('poker-coach-prefs-v1', JSON.stringify(pr)) })
const setMax = sel => p.locator(sel).evaluate(el => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, el.max); el.dispatchEvent(new Event('input', { bubbles: true })) })
try {
  await S.step('onboarding as a regular ("משחק באופן קבוע" + ₪100)', async () => {
    await home(p, srv.base)
    await p.locator('.level-opt').nth(2).click(); await p.waitForTimeout(300)
    assert.ok(await p.locator('.setup-card .skip-btn', { hasText: 'בדיקה קצרה ודילוג' }).isVisible(), '"בדיקה קצרה ודילוג" is offered in onboarding')
    await shot(p, 'reg-00-stake-skip')
    await p.locator('.setup-card .stake-opt', { hasText: '₪100' }).first().click()
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(600)
    await fast()
    // a regular may skip ahead: the short check + skip is offered
    await home(p, srv.base)
    assert.equal(await p.locator('.setup-card, .level-card').count(), 0, 'onboarding done')
    await shot(p, 'reg-01-path')
  })

  let hands = 0, rebuys = 0, sidePot = false, maxed = 0, entries4 = '', toastChecked = false
  await S.step('30 table hands, 4 rebuys, all-in with unequal stacks → a side pot, the slider at its top', async () => {
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.evaluate(s => { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }, TABLE_SEED)
    await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    await shot(p, 'reg-02-table')
    const t0 = Date.now()
    while ((hands < 30 || rebuys < 4 || !sidePot) && hands < 120 && Date.now() - t0 < 540000) {
      await p.waitForTimeout(80)
      await noCrashScreen(p, `table hand ${hands}`)
      const toast = p.locator('.celebrate-wrap.at-table .celebrate.cel-quest')
      if (await toast.count() && !toastChecked) {
        const tb = await toast.boundingBox(), acts = await p.locator('.game-screen .actions').boundingBox().catch(() => null)
        if (tb) {
          toastChecked = true
          assert.ok(tb.y + tb.height < 844 * 0.25, `the toast sits at the top: y=${tb.y}`)
          if (acts) assert.ok(tb.y + tb.height <= acts.y || tb.y >= acts.y + acts.height, 'the toast is not over the action buttons')
          await shot(p, 'reg-02b-table-toast')
          const el = await toast.elementHandle(); const t0 = Date.now(); await p.waitForFunction(e => !e.isConnected, el, { timeout: 4000 })
          assert.ok(Date.now() - t0 < 3200, 'gone in about 2.5 s')
        }
      }
      const rebuy = p.locator('.game-screen .rebuy-btn')
      if (await rebuy.count()) {
        const line = (await p.locator('.rebuy-count').innerText()).trim()
        if (rebuys === 3) { entries4 = line; await shot(p, 'reg-04-rebuy-4') }
        await rebuy.click(); rebuys++; continue
      }
      const nxt = p.locator('.game-screen button', { hasText: 'יד הבאה' })
      if (await nxt.count()) {
        const res = await p.locator('.game-screen').innerText()
        if (/קופת צד/.test(res)) { if (!sidePot) await shot(p, 'reg-03-side-pot'); sidePot = true }
        await nxt.click(); hands++; continue
      }
      // our turn: the slider to the top (all our chips), or call an all-in. Since 22.12 the opponents fold most hands to
      // an all-in before the flop, so once the 30 hands and 4 rebuys are in, only the side pot is left to find: we
      // pay before the flop (several players stay) and go all-in after it.
      const wait = hands >= 30 && rebuys >= 4 && !(await p.locator('.game-screen .board .pcard:not(.back)').count())
      const open = p.locator('.game-screen .actions button.raise', { hasText: /העלאה…|הימור…/ })
      if (!wait && await open.count()) {
        await open.first().click(); await p.locator('.gt-bet-range').waitFor()
        await setMax('.gt-bet-range')
        const label = await p.locator('.sizer-amount').innerText()
        assert.ok(label.trim().length > 0)
        await p.locator('.sizer-go').click(); maxed++; continue
      }
      const shove = p.locator('.game-screen .actions button.allin')
      if (!wait && await shove.count()) { await shove.click(); continue }
      const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
      if (await c.count()) await c.click().catch(() => {})
    }
    console.log(`    table (seed ${TABLE_SEED}): ${hands} hands, ${rebuys} rebuys, side pot: ${sidePot}, slider at max ${maxed}×`)
    assert.ok(hands >= 30, `hands played: ${hands}`)
    assert.ok(rebuys >= 4, `rebuys: ${rebuys}`)
    assert.equal(entries4, 'כניסה 4 · מעבר לתקציב הערב (3)', `the 4th entry: "${entries4}"`)
    assert.ok(sidePot, 'an all-in with unequal stacks made a side pot')
    assert.ok(maxed > 10, `slider at max ${maxed} times`)
    assert.ok(toastChecked, 'the chips note showed at the table')
  })

  await S.step('the 60-second speed round: ×2 after 3 right in a row, ×3 after 6, and the end screen', async () => {
    await home(p, srv.base)
    await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.locator('.speed-entry').click(); await p.locator('.speed-body').waitFor()
    const t0 = Date.now(); const mults = []
    for (let k = 0; k < 9; k++) {
      const ans = await p.evaluate(() => window.__pbSpeedEx.answer)
      await p.locator(`.dc-btn.${ans}`).click(); await p.waitForTimeout(380)
      mults.push((await p.locator('.speed-mult').innerText()).replace(/[\s·\u00a0]+$/, '').trim())
    }
    assert.deepEqual(mults.slice(0, 3), ['×1', '×1', '×2'].map(x => x), `multipliers: ${mults}`)
    assert.equal(mults[5], '×3', `×3 after 6: ${mults}`)
    await shot(p, 'reg-05-speed')
    await p.locator('#speed-end-h').waitFor({ timeout: 75000 })
    const secs = (Date.now() - t0) / 1000
    assert.ok(secs > 50 && secs < 70, `the round lasted ${secs.toFixed(0)} s`)
    await shot(p, 'reg-06-speed-end')
    await noCrashScreen(p, 'speed end')
    await p.locator('#speed-end-h').locator('xpath=..').locator('.pb-dialog-x').click(); await p.waitForTimeout(500)
  })

  await S.step('the daily challenge (היום שלי) and the daily hand (one try)', async () => {
    await home(p, srv.base)
    await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(500)
    await p.locator('.daily-go').first().click()
    await p.locator('.daily-screen .opt-btn').first().waitFor()
    await shot(p, 'reg-07-daily-challenge')
    await p.locator('.daily-screen .opt-btn').first().click(); await p.waitForTimeout(600)
    assert.ok(await p.locator('.daily-screen .feedback').count(), 'the challenge answers')
    await shot(p, 'reg-08-daily-challenge-result')
    await noCrashScreen(p, 'daily challenge')
    await home(p, srv.base)
    await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor()
    await shot(p, 'reg-09-friday')
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click()
    await p.locator('.fr-situation').waitFor()
    await shot(p, 'reg-10-daily-hand')
    for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').first().click(); await p.waitForTimeout(150) }
    await p.locator('.fr-score').waitFor()
    const score = Number(await p.locator('.fr-score b').innerText())
    assert.ok(score >= 0 && score <= 100, `score ${score}`)
    await shot(p, 'reg-11-daily-hand-result')
    await home(p, srv.base)
    await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor()
    assert.match(await p.locator('.fr-home').innerText(), /יד אחת ביום/, '"יד אחת ביום" stays the daily hand')
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click(); await p.waitForTimeout(400)
    assert.equal(await p.locator('.fr-actions').count(), 0, 'one try a day')
    assert.ok((await game(p)).xp >= 0)
  })
} finally { await ctx.close(); await closeBrowser(); await srv.close() }
process.exit(S.done())
