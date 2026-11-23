// Lesson-screen smoke (2026-11-22 fix, after the user's "הטקסט שגוי"
// verdict + two phone screenshots):
//  1) The lesson is a clean full-screen view: the lesson header (✕ /
//     progress / hearts) is the ONLY header — no home topbar, no
//     "חזרה למפה" link, no footer, no home-game fragments in the DOM.
//  2) A spot always opens scrolled to the top of the lesson's own
//     scroll container, with the situation text fully visible from its
//     first word (nothing sticky covering it).
//  3) One wrong + one right answer work at BOTH a tall viewport
//     (390x844) and a short one (~390x660, phone with browser chrome).
//  4) Screenshot-1 replication: the exact c5 spot (A♥6♣ on
//     A♦10♠3♥2♣, second ₪8 bet) rendered fully readable from word one.
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const server = spawn('python3', ['-m', 'http.server', '8933', '-d', 'dist'], { cwd: '/home/hatch/workspace/poker-coach', stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const errors = []

const HOME_FRAGMENTS = ['המשחק: מוצ״ש', 'שולחן הבית שלך', 'המאמן האישי', 'חזרה למפה']

async function assertCleanLesson(page, label) {
  assert.equal(await page.locator('.lesson-screen').count(), 1, `${label}: lesson screen missing`)
  assert.equal(await page.locator('.lesson-top').count(), 1, `${label}: expected exactly one lesson header`)
  assert.equal(await page.locator('.topbar').count(), 0, `${label}: home topbar leaked into the lesson`)
  assert.equal(await page.locator('.back-btn').count(), 0, `${label}: home back link leaked into the lesson`)
  assert.equal(await page.locator('.foot').count(), 0, `${label}: home footer leaked into the lesson`)
  assert.equal(await page.locator('.app').count(), 0, `${label}: home .app shell present during lesson`)
  const text = await page.locator('body').innerText()
  for (const frag of HOME_FRAGMENTS) assert.ok(!text.includes(frag), `${label}: home fragment visible: "${frag}"`)
}

async function assertSpotFullyVisible(page, label) {
  const st = await page.evaluate(() => document.querySelector('.lesson-screen').scrollTop)
  assert.equal(st, 0, `${label}: spot did not open scrolled to top (scrollTop=${st})`)
  const q = await page.locator('.q-text').boundingBox()
  const top = await page.locator('.lesson-top').boundingBox()
  assert.ok(q && top, `${label}: missing q-text / lesson-top boxes`)
  assert.ok(q.y >= top.y + top.height - 1, `${label}: situation text starts under the header (q.y=${q.y}, header bottom=${top.y + top.height})`)
  const vh = page.viewportSize().height
  assert.ok(q.y + 30 <= vh, `${label}: first line of the situation is below the fold (q.y=${q.y}, vh=${vh})`)
  const covered = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y)
    return !(el && el.closest('.q-text'))
  }, { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + 10) })
  assert.ok(!covered, `${label}: first line of the situation is covered by another element`)
}

async function startLesson(page) {
  await page.locator('.pnode.current').click({ force: true })
  await page.waitForSelector('text=הרעיון בשישים שניות')
  await page.getByText('התחל שיעור').click()
  await page.waitForSelector('.opt-btn')
}

async function runViewport(width, height) {
  const label = `${width}x${height}`
  const ctx = await browser.newContext({ viewport: { width, height } })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`${label}: ${String(e)}`))
  await page.goto('http://localhost:8933/', { waitUntil: 'networkidle' })

  // intro phase: clean lesson chrome already
  await page.locator('.pnode.current').click({ force: true })
  await page.waitForSelector('text=הרעיון בשישים שניות')
  await assertCleanLesson(page, `${label} intro`)
  await page.getByText('התחל שיעור').click()
  await page.waitForSelector('.opt-btn')

  // first spot: clean + fully visible from word one
  await assertCleanLesson(page, `${label} play`)
  await assertSpotFullyVisible(page, `${label} spot 1`)
  await page.screenshot({ path: `qa-shots/lesson-clean-${height}.png` })

  // hearts buffer so the answer loop cannot hit the hearts-out screen
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
    g.hearts = 99
    localStorage.setItem('poker-coach-game-v1', JSON.stringify(g))
  })

  // answer spots (first option) until we have seen one wrong + one right;
  // every new spot must again open at the top, fully visible.
  let sawWrong = false, sawRight = false
  for (let i = 0; i < 16 && !(sawWrong && sawRight); i++) {
    await assertSpotFullyVisible(page, `${label} spot ${i + 1}`)
    await page.locator('.opt-btn:not([disabled])').first().click()
    await page.waitForSelector('.fbanner')
    const banner = await page.locator('.fbanner').innerText()
    if (banner.includes('לא בדיוק')) {
      sawWrong = true
      await page.screenshot({ path: `qa-shots/lesson-feedback-${height}.png` })
    }
    if (banner.includes('נכון')) sawRight = true
    await page.locator('.fbanner-btn').click()
    if (await page.locator('.pause-screen').isVisible().catch(() => false)) break
    await page.waitForSelector('.opt-btn:not([disabled])')
  }
  assert.ok(sawWrong, `${label}: never landed a wrong answer`)
  assert.ok(sawRight, `${label}: never landed a right answer`)
  console.log(`✓ ${label}: single clean header, spots open at top fully visible, wrong + right answers work`)
  await ctx.close()
}

// ---- screenshot-1 replication: the c5 spot, fully readable ----
async function replicateC5() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  // deterministic queues: rng 0 makes buildNodeQueue pick the first deal
  // of each type, and c5 is the first deal of its type
  await ctx.addInitScript(() => { Math.random = () => 0 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(`c5: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`c5: ${String(e)}`))
  await page.goto('http://localhost:8933/', { waitUntil: 'networkidle' })
  // unlock up to the first weakace node (weakace-1 holds c5's spot type)
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
    g.doneNodes = ['select-1', 'select-2', 'select-3', 'raise-1', 'raise-2', 'raise-3']
    g.hearts = 99
    localStorage.setItem('poker-coach-game-v1', JSON.stringify(g))
  })
  await page.reload({ waitUntil: 'networkidle' })
  await startLesson(page)
  let found = false
  for (let i = 0; i < 14 && !found; i++) {
    const q = await page.locator('.q-text').innerText()
    if (q.startsWith('דני העלה ל־₪3 לפני הפלופ')) {
      found = true
      await assertCleanLesson(page, 'c5 replica')
      await assertSpotFullyVisible(page, 'c5 replica')
      const full = await page.locator('.q-text').innerText()
      assert.ok(full.includes('דני מהמר ₪8'), 'c5 replica: situation must run to the ₪8 bet')
      await page.screenshot({ path: 'qa-shots/lesson-c5-replica.png' }) // viewport shot, like the user's phone shot
      // answer it right (fold) and capture the short feedback
      await page.getByRole('button', { name: 'קיפול' }).click()
      await page.waitForSelector('.fbanner.good')
      await page.screenshot({ path: 'qa-shots/lesson-c5-feedback.png' })
      break
    }
    await page.locator('.opt-btn:not([disabled])').first().click()
    await page.waitForSelector('.fbanner')
    await page.locator('.fbanner-btn').click()
    await page.waitForSelector('.opt-btn:not([disabled])')
  }
  assert.ok(found, 'c5 spot never appeared in the weakace-1 lesson queue')
  console.log('✓ c5 replica: screenshot-1 spot fully readable from its first word; fold = correct')
  await ctx.close()
}

try {
  await runViewport(390, 844)
  await runViewport(390, 660)
  await replicateC5()
  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE LESSON OK')
} finally {
  await browser.close()
  server.kill()
}
