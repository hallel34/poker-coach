// V3 mobile smoke: home shows 5 ideas -> complete idea א's set with
// deliberate wrong answers (spots must return) -> table: hint button
// mid-hand, play 2 hands, leak summary renders. Zero console errors.
import { chromium } from '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import assert from 'node:assert'

const server = spawn('python3', ['-m', 'http.server', '8931', '-d', 'dist'], { cwd: '/home/hatch/workspace/poker-coach', stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push(String(e)))

const shot = (name) => page.screenshot({ path: `qa-shots/${name}`, fullPage: true })
try {
  await page.goto('http://localhost:8931/', { waitUntil: 'networkidle' })

  // --- home: the training path with 5 ideas ---
  const homeText = await page.locator('body').innerText()
  assert.ok(homeText.includes('אימון החלטות'), 'home must lead with אימון החלטות')
  for (const title of ['לא כל יד משחקים', 'יד טובה? מעלים', 'זוג עליון עם קלף שני חלש', 'מי שכמעט לא מעלה', 'מתי שווה לשלם על הקלף הבא'])
    assert.ok(homeText.includes(title), `home missing idea: ${title}`)
  assert.ok(homeText.includes('השיעורים המלאים'), 'home missing secondary lessons entry')
  await shot('v3-home.png')
  console.log('✓ home: 5 ideas + training path')

  // --- idea א: intro, then a full session answering "first option" ---
  await page.getByText('לא כל יד משחקים').first().click()
  await page.waitForSelector('text=הרעיון בשישים שניות')
  await shot('v3-idea-intro.png')
  await page.getByText('בוא נתאמן').click()
  await page.waitForSelector('.opt-btn')

  let wrongSeen = 0, answered = 0
  const situations = []
  for (let i = 0; i < 45; i++) {
    const bodyText = await page.locator('body').innerText()
    if (bodyText.includes('תשובות נכונות בסיבוב הזה')) break
    const sit = await page.locator('.q-text').first().innerText().catch(() => '')
    situations.push(sit)
    await page.locator('.opt-btn').first().click() // deterministic: always the first option
    await page.waitForSelector('.feedback')
    const fb = await page.locator('.feedback').innerText()
    if (fb.includes('✗')) wrongSeen++
    answered++
    const nextLabel = (await page.locator('body').innerText()).includes('לסיכום') ? 'לסיכום' : 'הבא'
    await page.getByText(nextLabel, { exact: false }).last().click()
    await page.waitForTimeout(120)
  }
  const endText = await page.locator('body').innerText()
  assert.ok(endText.includes('תשובות נכונות בסיבוב הזה'), 'session must reach its summary')
  assert.ok(wrongSeen >= 1, 'first-option strategy must produce at least one wrong answer')
  const repeated = situations.filter((s, i) => situations.indexOf(s) !== i)
  const ls = await page.evaluate(() => localStorage.getItem('poker-coach-trainer-v1'))
  const prog = JSON.parse(ls || '{}')
  const maxAttempts = Math.max(0, ...Object.values(prog.select ?? {}).map(sp => sp.attempts ?? 0))
  assert.ok(maxAttempts >= 2 || repeated.length > 0, `missed spot must return (maxAttempts=${maxAttempts}, repeated=${repeated.length})`)
  await shot('v3-trainer-summary.png')
  console.log(`✓ trainer: session completed, ${answered} answers, ${wrongSeen} wrong, missed spots returned (maxAttempts=${maxAttempts})`)

  // --- practice table: hint mid-hand, 2 hands, leak summary ---
  await page.getByText('חזרה לרעיונות').click()
  await page.getByText('שולחן אימון').first().click()
  await page.getByText('שב לשולחן').click()
  await page.waitForTimeout(600)

  let hintUsed = false, handsDone = 0, leakSeen = false
  for (let i = 0; i < 260 && handsDone < 2; i++) {
    const newHand = page.getByText('יד הבאה')
    if (await newHand.count() > 0 && await newHand.first().isVisible().catch(() => false)) {
      handsDone++
      await newHand.first().click()
      await page.waitForTimeout(500)
      continue
    }
    const rebuy = page.getByText('קנייה חוזרת')
    if (await rebuy.count() > 0 && await rebuy.first().isVisible().catch(() => false)) {
      await rebuy.first().click(); await page.waitForTimeout(400); continue
    }
    const hintBtn = page.locator('.hint-btn')
    if (!hintUsed && await hintBtn.count() > 0 && await hintBtn.isVisible().catch(() => false)) {
      await hintBtn.click()
      await page.waitForSelector('.hint-panel')
      const panel = await page.locator('.hint-panel').innerText()
      assert.ok(panel.includes('המאמן אומר'), 'hint panel must show a recommendation')
      hintUsed = true
      await shot('v3-table-hint.png')
      console.log('✓ table: hint button gave a recommendation mid-hand')
    }
    if (await page.locator('.leak-panel').count() > 0) leakSeen = true
    const acts = page.locator('.actions button')
    let clicked = false
    // prefer check, then call/limp, then fold — never raise/shove in the smoke
    for (const re of [/צ׳ק/, /קריאה/, /לימפ/, /קיפול/]) {
      const n = await acts.count()
      for (let k = 0; k < n; k++) {
        const t = await acts.nth(k).innerText()
        if (re.test(t)) { await acts.nth(k).click(); clicked = true; break }
      }
      if (clicked) break
    }
    await page.waitForTimeout(clicked ? 500 : 700)
  }
  assert.ok(hintUsed, 'hint button must be usable during a hand')
  assert.ok(handsDone >= 1, `expected at least 1 finished hand, got ${handsDone}`)
  if (await page.locator('.leak-panel').count() > 0) leakSeen = true
  assert.ok(leakSeen, 'leak summary panel must render')
  const leakText = await page.locator('.leak-panel').innerText()
  assert.ok(leakText.includes('סיכום ביניים'), 'leak panel title')
  await shot('v3-table-leaks.png')
  console.log(`✓ table: ${handsDone} hands finished, leak summary rendered`)

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('✓ zero console errors')
  console.log('SMOKE V3 PASSED')
} finally {
  await browser.close()
  server.kill()
}
