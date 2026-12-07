// Round 12 in the browser, 360×800 (P0 items 1–2 are unit tests and tests/boot-r11.mjs):
//  5. no glued text: on every screen, the joined text of each card / row (what a reader gets) never
//     glues a Hebrew letter to a digit, a number to a word, or a period to a letter — DOM scan
//     (readerScan) + Chrome's own accessibility tree (axReaderGlue). A planted glue must be caught.
//  4. one level ladder: the XP line says "רמה N", none of the old XP titles ("שחקן רציני"…)
//  6. the table dock never ends a sentence on a comma ("אין הימור מולך," / "צריך לנצח 13%,")
//  7. a toast never repeats its title ("אתגר השבוע הושלם · … · אתגר השבוע הושלם")
//  8. the profile has no lone "." reader nodes
// 10. the table shows every ₪ amount with two decimals
// 11. "היום שלי": the coach card says its numbers are cumulative (lessons, practice and the table)
// 14. a wallet addition at the table comes with its reason ("+N צ׳יפים לחנות" + why, or "פרס תרגול")
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const { playLesson } = await import(new URL('./ex-driver.mjs', import.meta.url).href)
const { readerScan } = await import(new URL('./glue-scan.mjs', import.meta.url).href)
const { axReaderGlue } = await import(new URL('./ax-snap.mjs', import.meta.url).href)
const PORT = 8985, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const errors = []
const found = new Map()
const scan = async (p, where) => {
  for (const g of [...await p.evaluate(readerScan), ...(await axReaderGlue(p)).map(x => `AX ${x}`)]) if (!found.has(g)) found.set(g, where)
}
const clean = s => s.replace(/[⁦-⁩⁠‎‏]/g, '')
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen')
    const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? 'null')
    if (pr && pr.botSpeed !== 'fast') localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ ...pr, botSpeed: 'fast' }))
  })
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })

  // ---------- the scanners catch a planted glue (both the DOM join and the reader tree) ----------
  await p.evaluate(() => { const d = document.createElement('div'); d.id = 'plant'; d.innerHTML = '<p><span>12% לנצח</span><span>מול 4 ידיים</span></p><p>נכון.שחקן</p>'; document.body.appendChild(d) })
  const planted = await p.evaluate(readerScan)
  assert.ok(planted.some(g => g.includes('לנצח¦מול')), `DOM scan catches "לנצחמול": ${planted}`)
  assert.ok(planted.some(g => g.includes('נכון.שחקן')), 'DOM scan catches "נכון.שחקן"')
  assert.ok((await axReaderGlue(p)).some(g => g.includes('נכון.שחקן')), 'reader-tree scan catches "נכון.שחקן"')
  await p.evaluate(() => document.getElementById('plant').remove())
  console.log('✓ a planted glue is caught by both scans')

  // ---------- a new player: one lesson, the end window, the path ----------
  await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
  await p.locator('.setup-card button:visible').last().click(); await p.waitForTimeout(300)
  await p.locator('button:visible', { hasText: /^התחל$/ }).first().click(); await p.waitForTimeout(300)
  await playLesson(p); await p.waitForTimeout(1500); await scan(p, 'lesson end')
  await p.keyboard.press('Escape'); await p.waitForTimeout(1500); await scan(p, 'path + toast')

  // item 4: one ladder — the XP pill / level line names "רמה N"
  const body0 = clean(await p.evaluate(() => document.body.innerText))
  for (const old of ['חדש בשולחן', 'לומד את המשחק', 'שחקן רציני', 'קורא את השולחן', 'הכריש של השולחן']) assert.ok(!body0.includes(old), `old XP title "${old}" on the path`)

  // ---------- היום שלי, the daily challenge ----------
  await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(800); await scan(p, 'today')
  const today = clean(await p.evaluate(() => document.body.innerText))
  assert.match(today, /רמה \d/, 'today: the level is "רמה N"')
  assert.ok(today.includes('האחוזים כאן מצטברים מכל ההחלטות שלך'), 'item 11: the coach card says its numbers are cumulative')
  console.log('✓ items 4, 11: "רמה N" only; the coach card explains its numbers are cumulative')
  await p.locator('.daily-go').click().catch(() => {}); await p.waitForTimeout(800); await scan(p, 'daily')
  await p.locator('.opt-btn, .choice, button.option, .dc-btn').first().click().catch(() => {}); await p.waitForTimeout(1200); await scan(p, 'daily answered')

  // ---------- profile ----------
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(800); await scan(p, 'profile')
  // item 8: no lone "." the reader announces on its own
  const cdp = await ctx.newCDPSession(p)
  const { nodes } = await cdp.send('Accessibility.getFullAXTree'); await cdp.detach()
  const dots = nodes.filter(n => !n.ignored && n.role?.value === 'StaticText' && /^[\s.]+$/.test(n.name?.value ?? '') && n.name.value.includes('.'))
  assert.equal(dots.length, 0, `profile: ${dots.length} lone "." reader nodes`)
  console.log('✓ item 8: no lone "." reader nodes in the profile')

  // ---------- the table: odds, sizer, end, toasts ----------
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
  let docks = 0, chipNotes = 0, toastsSeen = 0
  const shekels = new Set(), badAt = new Set()
  // round 13: on a slow runner (CI) 160 rounds saw the player's turn only 3 times — keep going until
  // the dock was checked enough (still bounded)
  for (let k = 0; k < 160 || ((docks <= 5 || chipNotes === 0) && k < 600); k++) {
    await p.waitForTimeout(250)
    // item 6: the dock line, as read: never ends on a comma
    for (const t of await p.locator('.gt-odds').allTextContents()) { docks++; assert.ok(!/,\s*$/.test(clean(t).trim()), `dock ends on a comma: «${t}»`); assert.ok(!/,\s*\.|,\s*,/.test(clean(t)), `dock: «${t}»`) }
    // item 10: one ₪ format on the table
    { const gt = clean(await p.locator('.game-screen').innerText()); for (const m of gt.matchAll(/₪\d+(?:\.\d+)?/g)) { shekels.add(m[0]); if (!/\.\d\d$/.test(m[0])) badAt.add(gt.slice(Math.max(0, m.index - 40), m.index + 10).replace(/\n/g, '⏎')) } }
    // items 7, 14: toasts — never the title twice; a chips note carries its reason
    for (const t of await p.locator('.celebrate .cel-text .sr-only').allTextContents()) {
      toastsSeen++
      const parts = clean(t).split(/ · |: |\. /).map(x => x.trim()).filter(Boolean)
      assert.equal(new Set(parts).size, parts.length, `toast repeats itself: «${t}»`)
      if (/צ׳יפ(ים)? לחנות/.test(t)) { chipNotes++; assert.match(clean(t), /\+\d+ צ׳יפ(ים)? לחנות · \d+ [א-ת]/, `chips note with its reason: «${t}»`) }
    }
    for (const t of await p.locator('.gt-toast').allTextContents()) if (/צ׳יפים/.test(t)) { chipNotes++; assert.match(clean(t), /פרס תרגול/, t) }
    if (k % 4 === 0) await scan(p, 'table')
    const sz = p.locator('.game-screen .actions button', { hasText: /העלאה|הימור/ })
    if (k % 11 === 5 && await sz.count()) { await sz.first().click().catch(() => {}); await p.waitForTimeout(300); await scan(p, 'table sizer'); await p.locator('.gt-sizer button', { hasText: 'ביטול' }).click().catch(() => {}) }
    const nxt = p.locator('.game-screen button', { hasText: /יד הבאה/ })
    if (await nxt.count()) { await scan(p, 'table end'); await nxt.first().click().catch(() => {}); continue }
    // calling every hand loses the stack now and then: take the rebuy (as smoke-r8 does), or the loop waits on it
    const rebuy = p.locator('.game-screen button:visible', { hasText: 'חוזרים לשולחן' })
    if (await rebuy.count()) { await rebuy.first().click().catch(() => {}); await p.waitForTimeout(300); continue }
    const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
    if (await c.count()) await c.click().catch(() => {})
  }
  assert.ok(docks > 5, `the dock was checked ${docks} times`)
  const bad = [...shekels].filter(x => !/\.\d\d$/.test(x))
  assert.ok(shekels.size > 3 && bad.length === 0, `table ₪ amounts: ${[...shekels].join(' ')}\n${[...badAt].join('\n')}`)
  assert.ok(chipNotes > 0, 'item 14: a chips addition at the table was shown with its reason')
  console.log(`✓ items 6, 7, 10, 14: dock lines end cleanly (${docks}); ₪ always with two decimals (${[...shekels].slice(0, 6).join(' ')}…); ${toastsSeen} toasts without repeats; chips shown with a reason`)

  // ---------- tools, shop, practice ----------
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300); await scan(p, 'tools')
  await p.locator('button', { hasText: 'חנות' }).first().click().catch(() => {}); await p.waitForTimeout(500); await scan(p, 'shop')
  await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(500); await scan(p, 'practice')
  await ctx.close()

  const list = [...found].map(([g, w]) => `[${w}] ${g}`)
  assert.equal(list.length, 0, `glued text:\n${list.join('\n')}`)
  console.log('✓ item 5: no glued text on: lesson end, path, today, daily, profile, table (odds, sizer, end, toasts), tools, shop, practice')
  assert.deepEqual(errors, [], 'no page errors')
  console.log('\nsmoke-r12: all passed')
} finally {
  await browser.close(); server.kill()
}
