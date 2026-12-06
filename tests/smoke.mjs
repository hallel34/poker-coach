import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'

const BASE = 'http://localhost:8931'
const SHOTS = '/home/hatch/workspace/poker-coach/qa-shots'
const errors = []
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.screenshot({ path: `${SHOTS}/01-home.png` })
console.log('home title:', await page.title())

// glossary reachable from home
await page.locator('.tab-btn', { hasText: 'כלים' }).click()
const glossBtn = page.getByText('מילון בקטנה')
console.log('glossary button on home:', await glossBtn.count() > 0)
await glossBtn.first().click()
await page.waitForTimeout(300)
const glossText = await page.locator('body').innerText()
console.log('glossary explains blinds:', glossText.includes('הימור חובה'))
await page.screenshot({ path: `${SHOTS}/02-glossary.png` })
await page.locator('.back-btn').click()
await page.waitForTimeout(300)

// --- Day 1 drill: 6 GENERATED questions; on a wrong answer, take the fresh variant ---
// v4: the full lessons live behind the "השיעורים המלאים" tools button.
await page.getByText('השיעורים המלאים').first().click()
await page.waitForTimeout(300)
await page.locator('.day-card').first().click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${SHOTS}/03-day1.png` })
let variantSeen = false
let finished = false
for (let attempt = 0; attempt < 3 && !finished; attempt++) {
  for (let step = 0; step < 40 && !finished; step++) {
    if (await page.locator('.score-end .big').count() > 0) { finished = true; break }
    const variantBtn = page.getByText('עוד אחד כזה')
    if (!variantSeen && await variantBtn.count() > 0 && await variantBtn.first().isVisible().catch(() => false)) {
      variantSeen = true
      console.log('variant offered after wrong answer — clicking it')
      await variantBtn.first().click()
      await page.waitForTimeout(250)
      await page.screenshot({ path: `${SHOTS}/04-variant.png` })
      await page.locator('.opt-btn').nth(1).click() // answer the variant (practice only)
      await page.waitForTimeout(200)
    }
    const nextBtn = page.getByText(/^הבא$|סיום/)
    if (await nextBtn.count() > 0 && await nextBtn.first().isVisible().catch(() => false)) {
      await nextBtn.first().click()
      await page.waitForTimeout(200)
      continue
    }
    // answer current question (first option)
    const opts = page.locator('.opt-btn:not([disabled])')
    if (await opts.count() > 0) { await opts.first().click(); await page.waitForTimeout(200); continue }
    await page.waitForTimeout(300)
  }
  if (!finished) {
    const again = page.getByText('נסה שוב')
    if (await again.count() > 0) { await again.first().click(); await page.waitForTimeout(300) }
  }
}
const endText = await page.locator('.score-end .big').textContent().catch(() => 'NONE')
console.log('day1 drill end score:', endText)
console.log('variant flow seen:', variantSeen)
await page.screenshot({ path: `${SHOTS}/05-day1-done.png` })

// --- Practice table: 3 hands ---
// v4: the table is a path node — seed the idea nodes as done, enter via it.
await page.locator('.back-btn').click()
await page.waitForTimeout(300)
await page.evaluate(() => {
  const p = (x) => String(x).padStart(2, '0')
  const d = new Date()
  const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  localStorage.setItem('poker-coach-game-v1', JSON.stringify({
    xp: 500, hearts: 5, heartsDay: today,
    doneNodes: ['select-1', 'select-2', 'raise-1', 'raise-2', 'weakace-1', 'weakace-2', 'reads-1', 'reads-2', 'draws-1', 'draws-2'],
    lessonDays: [today],
  }))
})
await page.reload({ waitUntil: 'networkidle' })
await page.locator('.pnode.current').evaluate(el => el.click()) // DOM click: the node may sit under the tab bar
await page.waitForTimeout(300)
await page.getByText('שב לשולחן').click()
await page.waitForTimeout(500)
const statusVisible = await page.locator('.status-line').isVisible().catch(() => false)
console.log('table status line visible:', statusVisible)
await page.screenshot({ path: `${SHOTS}/06-table.png` })

let handsDone = 0
for (let step = 0; step < 400 && handsDone < 3; step++) {
  const nextBtn = page.getByText(/יד הבאה|חוזרים לשולחן/)
  if (await nextBtn.count() > 0 && await nextBtn.first().isVisible().catch(() => false)) {
    handsDone++
    console.log(`hand ${handsDone} finished`)
    await page.screenshot({ path: `${SHOTS}/07-hand${handsDone}-done.png` })
    if (handsDone >= 3) break
    await nextBtn.first().click()
    await page.waitForTimeout(400)
    continue
  }
  const acted = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.actions button')]
    const pick = (txt) => btns.find(b => b.textContent.includes(txt) && !b.disabled)
    const b = pick('צ׳ק') || pick('קריאה') || pick('לימפ') || pick('קיפול')
    if (b) { b.click(); return b.textContent }
    return null
  })
  if (!acted) await page.waitForTimeout(500)
  else await page.waitForTimeout(250)
}
console.log('hands completed:', handsDone)
await page.screenshot({ path: `${SHOTS}/08-table-final.png` })
console.log('console errors:', errors.length ? errors : 'none')
await browser.close()
if (!finished) { console.error('FAIL: day1 drill never finished'); process.exit(1) }
if (!variantSeen) { console.error('FAIL: variant-after-wrong-answer never offered'); process.exit(1) }
if (!statusVisible) { console.error('FAIL: table status line not visible'); process.exit(1) }
if (handsDone < 3) { console.error('FAIL: fewer than 3 hands'); process.exit(1) }
if (errors.length) { console.error('FAIL: console errors'); process.exit(1) }
console.log('SMOKE OK')
