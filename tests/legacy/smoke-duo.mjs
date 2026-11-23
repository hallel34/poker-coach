// V4 (Duolingo shell) mobile smoke:
// path states -> lesson -> deliberate wrong answer (heart 5->4, red
// banner) -> hearts-out screen at 0 hearts + restart refills -> lesson
// completion (celebration, XP, node done) -> streak 1 -> reload persists.
// Zero console errors. (Completion is played with a big hearts buffer in
// storage: blind first-option play errs ~50% and would burn 5 hearts
// before finishing — the hearts mechanics themselves are asserted
// separately in the hearts-out step and in the unit tests.)
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const server = spawn('python3', ['-m', 'http.server', '8932', '-d', 'dist'], { cwd: '/home/hatch/workspace/poker-coach', stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(12000)
const errors = []
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push(String(e)))

const shot = (name) => page.screenshot({ path: `qa-shots/${name}`, fullPage: true })
const gameState = () => page.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1') || 'null'))
const setHearts = (n) => page.evaluate((v) => {
  const g = JSON.parse(localStorage.getItem('poker-coach-game-v1'))
  g.hearts = v
  localStorage.setItem('poker-coach-game-v1', JSON.stringify(g))
}, n)
const bodyText = () => page.locator('body').innerText()

async function startLessonFromPath() {
  await page.locator('.pnode.current').click({ force: true }) // current node pulses
  await page.waitForSelector('text=הרעיון בשישים שניות')
  await page.getByText('התחל שיעור').click()
  await page.waitForSelector('.opt-btn')
}

// Answer spots with the first option until a wrong answer lands (banner
// turns red). Returns with the red banner on screen.
async function answerUntilWrong(maxSpots = 14) {
  for (let i = 0; i < maxSpots; i++) {
    await page.locator('.opt-btn:not([disabled])').first().click()
    await page.waitForSelector('.fbanner')
    const banner = await page.locator('.fbanner').innerText()
    if (banner.includes('לא בדיוק')) return true
    await page.locator('.fbanner-btn').click()
    await page.waitForSelector('.opt-btn:not([disabled])')
  }
  return false
}

try {
  await page.goto('http://localhost:8932/', { waitUntil: 'networkidle' })

  // --- path renders: sections, node states, stats ---
  const home = await bodyText()
  for (const title of ['לא כל יד משחקים', 'יד טובה? מעלים', 'זוג עליון עם קלף שני חלש', 'מי שכמעט לא מעלה', 'מתי שווה לשלם על הקלף הבא'])
    assert.ok(home.includes(title), `path missing section: ${title}`)
  assert.ok(home.includes('הגמר'), 'path missing finals section')
  assert.ok(home.includes('התחל'), 'path missing the התחל bubble')
  assert.ok(home.includes('חדש בשולחן'), 'path missing level title')
  const nodeCount = await page.locator('.pnode').count()
  assert.ok(nodeCount >= 13, `expected >=13 path nodes, got ${nodeCount}`)
  assert.equal(await page.locator('.pnode.current').count(), 1, 'exactly one current node')
  assert.ok(await page.locator('.pnode.locked').count() >= 10, 'most nodes locked at start')
  assert.equal(await page.locator('.pnode.done').count(), 0, 'nothing done on a fresh profile')
  await shot('duo-path.png')
  console.log('✓ path: 5 sections + finals, current/locked states, stats bar')

  // --- lesson: one wrong answer drops a heart, red banner ---
  await startLessonFromPath()
  assert.ok(await page.locator('.pbar-track').isVisible(), 'progress bar visible')
  assert.ok((await page.locator('.hearts').innerText()).includes('5'), 'starts with 5 hearts')
  await shot('duo-lesson.png')
  assert.ok(await answerUntilWrong(), 'no wrong answer landed')
  assert.ok(await page.locator('.fbanner.bad').isVisible(), 'red banner for a wrong answer')
  assert.equal((await gameState()).hearts, 4, 'heart must drop 5 -> 4')
  await shot('duo-feedback.png')
  console.log('✓ wrong answer: red banner + heart 5 -> 4')

  // --- hearts-out: set 1 heart, miss once, land on the pause screen ---
  await page.locator('.x-btn').click()
  await page.waitForSelector('.pnode.current')
  await setHearts(1)
  await page.reload({ waitUntil: 'networkidle' })
  await startLessonFromPath()
  assert.ok(await answerUntilWrong(), 'no wrong answer landed (hearts-out step)')
  await page.locator('.fbanner-btn').click() // continue -> hearts-out screen
  await page.waitForSelector('text=נגמרו הלבבות')
  await shot('duo-heartsout.png')
  await page.getByText('התחל את השיעור מחדש').click()
  await page.waitForSelector('.opt-btn')
  assert.equal((await gameState()).hearts, 5, 'restart refills hearts to 5')
  console.log('✓ hearts-out screen + restart refills hearts')

  // --- completion run (hearts buffer in storage, see header note) ---
  await page.locator('.x-btn').click()
  await page.waitForSelector('.pnode.current')
  await setHearts(99)
  await page.reload({ waitUntil: 'networkidle' })
  await startLessonFromPath()
  let completed = false
  for (let i = 0; i < 120 && !completed; i++) {
    const text = await bodyText()
    if (text.includes('השיעור הושלם')) { completed = true; break }
    if (await page.locator('.fbanner').isVisible().catch(() => false)) {
      await page.locator('.fbanner-btn').click(); await page.waitForTimeout(120); continue
    }
    const opt = page.locator('.opt-btn:not([disabled])').first()
    if (await opt.isVisible().catch(() => false)) { await opt.click(); await page.waitForTimeout(120) }
    else await page.waitForTimeout(250)
  }
  assert.ok(completed, 'lesson never reached the complete screen')
  const doneText = await bodyText()
  assert.ok(doneText.includes('XP'), 'complete screen shows XP')
  assert.ok(doneText.includes('דיוק'), 'complete screen shows accuracy')
  await shot('duo-complete.png')
  const g2 = await gameState()
  assert.ok(g2.doneNodes.includes('select-1'), `select-1 must be completed, got ${JSON.stringify(g2.doneNodes)}`)
  assert.ok(g2.xp > 0, `xp must be positive, got ${g2.xp}`)
  assert.equal(g2.lessonDays.length, 1, 'one lesson day recorded (today)')
  console.log(`✓ lesson complete: XP total ${g2.xp}, node done, day recorded`)

  // --- back on the path: node done, streak 1, persistence across reload ---
  await page.locator('.pause-screen').getByText('חזרה למפה').click()
  await page.waitForSelector('.pnode.done')
  assert.ok((await page.locator('.stats-bar').innerText()).includes('1'), 'streak pill shows 1')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.pnode.done')
  assert.ok((await bodyText()).includes(`${g2.xp} XP`), 'XP persists after reload')
  assert.equal(await page.locator('.pnode.current').count(), 1, 'next node is current after reload')
  await shot('duo-path-after.png')
  console.log('✓ path after: first node done, streak 1, progress persisted across reload')

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE DUO OK')
} finally {
  await browser.close()
  server.kill()
}
