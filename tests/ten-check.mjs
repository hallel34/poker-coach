// Ten-rendering check: a ten must show as "10" everywhere — never "T".
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'

const BASE = 'http://localhost:8931'
const SHOTS = '/home/hatch/workspace/poker-coach/qa-shots'
const errors = []
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1 }

await page.goto(BASE, { waitUntil: 'networkidle' })

// --- glossary: the T entry exists ---
await page.locator('.tab-btn', { hasText: 'כלים' }).click()
await page.getByText('מילון בקטנה').first().click()
await page.waitForTimeout(300)
const gloss = await page.locator('body').innerText()
if (!gloss.includes('כותבים T במקום 10')) fail('glossary T entry missing')
else console.log('glossary T entry: present')
await page.locator('.back-btn').click()
await page.waitForTimeout(300)

// --- ranges grid: cells use 10, no T anywhere ---
await page.getByText('טבלת טווחים').first().click()
await page.waitForTimeout(400)
const cells = await page.locator('.grid13 .cell').allInnerTexts()
console.log('grid cells:', cells.length)
for (const want of ['1010', '109s', 'A10o', 'AA', 'AKs']) {
  if (!cells.includes(want)) fail(`grid cell "${want}" missing`)
}
const tCells = cells.filter(c => c.includes('T'))
if (tCells.length) fail(`grid cells still contain T: ${tCells.slice(0, 5).join(', ')}`)
else console.log('grid: 1010 / 109s / A10o present, zero T cells')
await page.screenshot({ path: `${SHOTS}/09-ranges-10.png` })
await page.locator('.back-btn').click()
await page.waitForTimeout(300)

// --- practice table: play hands until a ten shows on a card face ---
// v4: the table is a path node, locked on a fresh profile — seed the idea
// nodes as done (a returning player's state), then enter via the node.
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

let tenSeen = false
let isoSeen = false
for (let step = 0; step < 900 && !(tenSeen && isoSeen); step++) {
  const scan = await page.evaluate(() => {
    const ranks = [...document.querySelectorAll('.pcard')].map(el => el.querySelector('span')?.textContent ?? '')
    const iso = document.querySelector('.status-line .ltr-iso')
    return { ranks, isoText: iso ? iso.textContent : null }
  })
  if (scan.ranks.includes('T')) { fail(`card face still shows T (ranks: ${scan.ranks.join(',')})`); break }
  if (scan.isoText) {
    isoSeen = true
    if (!/^\d{1,2}[♠♥♦♣](, \d{1,2}[♠♥♦♣])*$/.test(scan.isoText) && !/^[AKQJ][♠♥♦♣]/.test(scan.isoText)) {
      // board list should be plain "rank+suit" items separated by ", "
      if (!/^([2-9]|10|[AKQJ])[♠♥♦♣](, ([2-9]|10|[AKQJ])[♠♥♦♣])*$/.test(scan.isoText)) {
        fail(`status board list malformed: "${scan.isoText}"`)
      }
    }
    if (scan.isoText.includes('T')) fail(`status board list contains T: "${scan.isoText}"`)
  }
  if (scan.ranks.includes('10') && !tenSeen) {
    tenSeen = true
    console.log('ten on a card face, rendered as "10". status board list:', scan.isoText)
    await page.screenshot({ path: `${SHOTS}/10-table-ten.png` })
  }
  const nextBtn = page.getByText(/יד הבאה|חוזרים לשולחן/)
  if (await nextBtn.count() > 0 && await nextBtn.first().isVisible().catch(() => false)) {
    await nextBtn.first().click(); await page.waitForTimeout(400); continue
  }
  const acted = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.actions button')]
    const pick = (txt) => btns.find(b => b.textContent.includes(txt) && !b.disabled)
    const b = pick('צ׳ק') || pick('קריאה') || pick('לימפ') || pick('קיפול')
    if (b) { b.click(); return true }
    return false
  })
  await page.waitForTimeout(acted ? 250 : 500)
}
if (!tenSeen) fail('no ten appeared on any card face within the step budget')
if (!isoSeen) fail('status-line .ltr-iso board list never appeared')
else console.log('status-line bidi-isolated board list: seen and well-formed')
console.log('console errors:', errors.length ? errors : 'none')
if (errors.length) fail('console errors present')
await browser.close()
console.log(process.exitCode ? 'TEN CHECK FAILED' : 'TEN CHECK OK')
