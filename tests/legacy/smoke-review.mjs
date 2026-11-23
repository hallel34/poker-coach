// Review-fix smoke (Instinct review, 2026-11-22):
//  A) The A5 spot from the review screenshot (A♠5♥ in the small blind vs
//     a ₪3 raise, scenario a4): the position diagram renders, and after
//     missing it, the re-ask inside the SAME lesson shows DIFFERENT
//     cards — the identical situation never comes back.
//  B) Tap-to-define: tapping "פלופ" in a flop spot opens the definition
//     popup; closing it leaves the spot and the answer buttons intact.
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const server = spawn('python3', ['-m', 'http.server', '8935', '-d', 'dist'], { cwd: '/home/hatch/workspace/poker-coach', stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const errors = []

async function newLessonPage(doneNodes) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  // deterministic queues: rng 0.5 fixes which deal of each type is served
  await ctx.addInitScript(() => { Math.random = () => 0.5 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('http://localhost:8935/', { waitUntil: 'networkidle' })
  await page.evaluate(nodes => {
    const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
    g.doneNodes = nodes
    g.hearts = 99
    localStorage.setItem('poker-coach-game-v1', JSON.stringify(g))
  }, doneNodes)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.pnode.current').click({ force: true })
  // first node of an idea opens with the intro; later nodes go straight in
  const intro = page.getByText('התחל שיעור')
  if (await intro.isVisible().catch(() => false)) await intro.click()
  await page.waitForSelector('.opt-btn')
  return { ctx, page }
}

async function answerAndContinue(page, pickFirst = true) {
  if (pickFirst) await page.locator('.opt-btn:not([disabled])').first().click()
  await page.waitForSelector('.fbanner')
  await page.locator('.fbanner-btn').click()
  await page.waitForSelector('.opt-btn:not([disabled])')
}

try {
  // ---------- Part A: A5 spot — diagram + different-cards re-ask ----------
  {
    const { ctx, page } = await newLessonPage([])
    let a4Text = null
    let reaskSeen = false
    for (let i = 0; i < 16; i++) {
      const text = await page.locator('.q-text').evaluate(el => el.textContent)
      if (!a4Text && text.includes('אבי יושב במקום האחרון והעלה ל־₪3')) {
        a4Text = text
        // the mini position diagram renders for this preflop spot
        assert.ok(await page.locator('.seat-diagram').isVisible(), 'seat diagram missing on the A5 spot')
        assert.ok((await page.locator('.seat-diagram').innerText()).includes('אתה בזהב'), 'diagram caption missing')
        await page.screenshot({ path: 'qa-shots/review-a5-diagram.png' })
        // miss it on purpose: the correct answer is fold, so raise instead
        await page.getByRole('button', { name: 'העלאה ל־₪9' }).click()
        await page.waitForSelector('.fbanner.bad')
        const note = await page.locator('.fbanner-note').innerText()
        assert.ok(note.includes('תחזור שוב בשיעור הזה'), `banner must promise a re-ask in this lesson, got: ${note}`)
        await page.locator('.fbanner-btn').click()
        await page.waitForSelector('.opt-btn:not([disabled])')
        continue
      }
      if (a4Text && !reaskSeen) {
        assert.notEqual(text, a4Text, 'the identical A5 situation came back in the same lesson')
        if (text.includes('דני דיבר ראשון והעלה ל־₪3') || text.includes('יוסי העלה ל־₪3 מהמקום השני')) {
          reaskSeen = true
          await page.screenshot({ path: 'qa-shots/review-reask-different.png' })
          // answer the re-ask correctly (fold) to prove it is playable
          await page.getByRole('button', { name: 'קיפול' }).click()
          await page.waitForSelector('.fbanner.good')
          await page.locator('.fbanner-btn').click()
          if (await page.locator('.pause-screen').isVisible().catch(() => false)) break
          await page.waitForSelector('.opt-btn:not([disabled])')
          continue
        }
      }
      if (a4Text && reaskSeen) break
      await answerAndContinue(page)
    }
    assert.ok(a4Text, 'the A5 spot (a4) never appeared in the select-1 lesson')
    assert.ok(reaskSeen, 'no different-cards re-ask of the A5 spot appeared in the same lesson')
    console.log('✓ A5 spot: diagram shown; missed spot re-asked with different cards; identical text never repeated')
    await ctx.close()
  }

  // ---------- Part B: tap-to-define popup ----------
  {
    const { ctx, page } = await newLessonPage(['select-1', 'select-2', 'raise-1', 'raise-2'])
    let done = false
    for (let i = 0; i < 5 && !done; i++) {
      const term = page.locator('.q-text .term', { hasText: 'פלופ' }).first()
      if (await term.count() === 0) { await answerAndContinue(page); continue }
      const before = await page.locator('.q-text').evaluate(el => el.textContent)
      await term.click()
      await page.waitForSelector('.term-pop')
      const pop = await page.locator('.term-pop').innerText()
      assert.ok(pop.includes('שלושת הקלפים הראשונים'), `flop definition wrong: ${pop}`)
      await page.screenshot({ path: 'qa-shots/review-term-popup.png' })
      // state intact: same spot text, answer buttons still enabled
      assert.equal(await page.locator('.q-text').evaluate(el => el.textContent), before, 'spot text changed while popup was open')
      assert.equal(await page.locator('.opt-btn:not([disabled])').count(), await page.locator('.opt-btn').count(), 'answer buttons got disabled by the popup')
      await page.getByRole('button', { name: 'הבנתי' }).click()
      await page.waitForSelector('.term-pop', { state: 'detached' })
      // and the spot is still answerable afterwards
      await page.locator('.opt-btn:not([disabled])').first().click()
      await page.waitForSelector('.fbanner')
      done = true
    }
    assert.ok(done, 'no flop term found in the weakace-1 lesson')
    console.log('✓ tap-to-define: flop popup opens with the plain definition, closes, spot state untouched')
    await ctx.close()
  }

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE REVIEW OK')
} finally {
  await browser.close()
  server.kill()
}
