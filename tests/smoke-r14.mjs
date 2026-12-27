// Round 14 in the browser, 360×800. DIST_DIR picks the build (default ../dist), ONLY=a,b runs some sections.
//  table    (P0 1)  hands at the practice table: never the same card twice on screen, no "[cards]" error
//  storage  (P0 2)  after the first lesson: storage asked to stay, the settings line "נשמר לאחרונה · אחסון קבוע · BUILD",
//                   localStorage cleared alone → the XP comes back from IndexedDB
//  backup   (P0 2)  "העתק קוד גיבוי" → wipe everything → paste the code → "שחזר מהקוד" → the XP is back
//  chips    (P1 3)  the lesson end says where the chips came from: "+N צ׳יפים · N על XP · …"
//  glue     (P1 4)  today, profile, lesson end (with its toasts), table: nothing glued (DOM + accessibility tree)
//  comma    (P1 5)  "ערב שישי , שישה" — no space before a comma in a flattened copy
//  settled  (P1 6)  "עוד אין נקודות יושבות" instead of "0% מהנקודות יושבות"
//  kicker   (P2 7)  "מי מנצח?" with the same hand type names the deciding card
//  skip     (P2 8)  the skip check: hidden for "אף פעם לא שיחקתי" (on purpose), shown for the others
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const { playLesson, finishEnd, step, exType, answer } = await import(new URL('./ex-driver.mjs', import.meta.url).href)
const { flatGlue, axBorderGlue } = await import(new URL('./glue14.mjs', import.meta.url).href)
const DIR = process.env.DIST_DIR ?? new URL('../dist', import.meta.url).pathname
const PORT = Number(process.env.PORT ?? 8989), BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', DIR], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const want = k => !only || only.has(k)
const failed = []
async function section(name, fn) {
  if (!want(name)) return
  try { await fn() } catch (e) { failed.push(name); console.log(`✗ ${name}: ${e.message.split('\n').slice(0, 8).join('\n  ')}`) }
}

async function newPlayer({ level = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' })
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen')
    const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? '{}'); if (pr.botSpeed !== 'fast') { pr.botSpeed = 'fast'; localStorage.setItem('poker-coach-prefs-v1', JSON.stringify(pr)) }
  })
  const p = await ctx.newPage()
  const errors = []
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  if (level !== null) await pickLevel(p, level)
  return { ctx, p, errors }
}
async function pickLevel(p, level) {
  await p.locator('.level-opt').nth(level).click(); await p.waitForTimeout(300)
  for (let g = 0; g < 3 && await p.locator('.setup-card button:visible').count(); g++) { await p.locator('.setup-card button:visible').last().click().catch(() => {}); await p.waitForTimeout(300) }
}
const home = async p => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(400) }
const xpOf = p => p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1') ?? '{}').xp ?? 0)
async function firstLesson(p) {
  await p.locator('.continue-btn').first().click()
  await playLesson(p)
}
async function openSettings(p) {
  await p.locator('.tab-btn', { hasText: 'כלים' }).click()
  await p.locator('.tool-btn', { hasText: 'הגדרות' }).click()
  await p.locator('.settings-h', { hasText: 'גיבוי התקדמות' }).waitFor({ timeout: 4000 })
}
async function sitAtTable(p) {
  await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
}
// one table step: rebuy, next hand, or check/call. Returns 'hand' when a hand ended.
async function tableStep(p) {
  const rebuy = p.locator('.game-screen .rebuy-panel button'); if (await rebuy.count()) { await rebuy.first().click().catch(() => {}); return 'step' }
  const nxt = p.locator('.game-screen button', { hasText: /יד הבאה|חוזרים לשולחן/ })
  if (await nxt.count()) { await nxt.first().click().catch(() => {}); return 'hand' }
  const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
  if (await c.count()) await c.click().catch(() => {})
  return 'step'
}

try {
  await section('table', async () => {
    const { ctx, p, errors } = await newPlayer()
    await sitAtTable(p)
    let hands = 0, looks = 0; const dups = []
    const t0 = Date.now()
    while (hands < 40 && Date.now() - t0 < 90000) {
      await p.waitForTimeout(60)
      const seen = await p.evaluate(() => [...document.querySelectorAll('.game-screen .pcard')].map(e => e.getAttribute('aria-label')).filter(x => x && x !== 'קלף הפוך'))
      looks++
      if (new Set(seen).size !== seen.length) dups.push(seen.join(' '))
      if (await tableStep(p) === 'hand') hands++
    }
    assert.deepEqual(dups, [], 'a card seen twice on the table')
    assert.deepEqual(errors.filter(e => e.includes('[cards]')), [], 'the deck check never fired')
    assert.ok(hands >= 10, `played ${hands} hands`)
    console.log(`✓ table: ${hands} hands, ${looks} looks at the table — no card twice, no deck error`)
    await ctx.close()
  })

  await section('storage', async () => {
    const { ctx, p } = await newPlayer()
    await firstLesson(p); await finishEnd(p)
    const xp = await xpOf(p)
    assert.ok(xp > 0, `XP after the first lesson: ${xp}`)
    await p.waitForTimeout(800)
    const persist = await p.evaluate(() => localStorage.getItem('poker-coach-persist-asked'))
    assert.match(persist ?? '', /granted|denied/, `after the first lesson the app asked for persistent storage (${persist})`)
    await openSettings(p)
    // the line fills in once the browser answers about storage (slower on CI): wait for it, up to 8 s
    await p.waitForFunction(() => !document.querySelector('[data-testid="storage-diag"]')?.textContent?.includes('…'), null, { timeout: 8000 }).catch(() => {})
    const diag = (await p.locator('[data-testid="storage-diag"]').innerText({ timeout: 3000 })).trim()
    assert.match(diag, /^נשמר לאחרונה: \d{1,2}:\d{2} · אחסון קבוע: (כן|לא|לא ידוע) · BUILD \S+$/, `diagnostics line: "${diag}"`)
    // the player's localStorage alone is wiped (the browser kept IndexedDB): the XP comes back
    await p.evaluate(() => Object.keys(localStorage).filter(k => k !== 'poker-coach-intro-v1').forEach(k => localStorage.removeItem(k)))
    await home(p); await p.waitForTimeout(800)
    const back = await xpOf(p)
    assert.equal(back, xp, `XP after localStorage was cleared and the page reloaded: ${back}, was ${xp}`)
    console.log(`✓ storage: persist asked (${persist}), "${diag}", localStorage cleared → ${back} XP back from IndexedDB`)
    await ctx.close()
  })

  await section('backup', async () => {
    const { ctx, p } = await newPlayer()
    await firstLesson(p); await finishEnd(p)
    const xp = await xpOf(p)
    await openSettings(p)
    await p.locator('.backup-make').click()
    const code = await p.locator('.backup-code').inputValue()
    assert.match(code, /^PB1-[A-Za-z0-9+/=]+$/, 'a backup code')
    // start over: everything on the device is gone (localStorage and the IndexedDB copy)
    await p.locator('.reset-1').click(); await p.locator('.reset-2').click(); await p.locator('.reset-3').click()
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(800)
    assert.equal(await xpOf(p), 0, 'reset: no XP')
    await pickLevel(p, 1)
    await openSettings(p)
    await p.locator('#backup-paste').fill(code)
    await p.locator('.backup-check').click()
    if (!(await p.locator('.backup-restore').count())) throw new Error(`no restore button: ${await p.locator('.backup-box').innerText()}`)
    await p.locator('.backup-restore').click()
    await p.waitForTimeout(1500); await p.waitForLoadState('networkidle')
    assert.equal(await xpOf(p), xp, 'the XP came back from the code')
    // a broken code says why and changes nothing
    await openSettings(p)
    await p.locator('#backup-paste').fill(code.slice(0, 30))
    await p.locator('.backup-check').click()
    assert.ok(await p.locator('.backup-msg.bad').isVisible(), 'a broken code is refused')
    console.log(`✓ backup: code of ${code.length} characters → reset → restored ${xp} XP; a cut code is refused`)
    await ctx.close()
  })

  await section('chips', async () => {
    const { ctx, p } = await newPlayer()
    await firstLesson(p)
    await p.waitForTimeout(1500)
    const line = (await p.locator('[data-testid="end-chips"]').innerText({ timeout: 4000 })).trim()
    const m = line.match(/^\+(\d+) צ׳יפים(?: לחנות)? · (\d+) על XP(?: · (\d+) על [^·]+)*$/)
    assert.ok(m, `lesson-end chips line: "${line}"`)
    const parts = [...line.matchAll(/ · (\d+) על /g)].reduce((s, x) => s + +x[1], 0)
    assert.equal(parts, +m[1], `the parts add up to the total: ${line}`)
    console.log(`✓ chips: "${line}"`)
    await ctx.close()
  })

  await section('glue', async () => {
    const { ctx, p } = await newPlayer()
    const all = new Set()
    const scan = async tag => {
      for (const x of await p.evaluate(flatGlue)) all.add(`[${tag}] ${x}`)
      for (const x of await axBorderGlue(p)) all.add(`[${tag} ax] ${x}`)
    }
    await firstLesson(p)
    for (let k = 0; k < 6; k++) { await scan('lesson-end'); await p.waitForTimeout(400) } // toasts come and go
    await finishEnd(p); await scan('path')
    await p.locator('.hs-pill').first().click().catch(() => {}); await p.waitForTimeout(500); await scan('today')
    await home(p); await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(600); await scan('profile')
    await home(p); await sitAtTable(p)
    for (let k = 0; k < 50; k++) { await scan('table'); await tableStep(p); await p.waitForTimeout(120) }
    assert.deepEqual([...all], [], `glued text:\n${[...all].join('\n')}`)
    console.log('✓ glue: 0 glued places on today, profile, lesson end (with toasts), path and table — DOM and accessibility tree')
    await ctx.close()
  })

  await section('comma', async () => {
    const { ctx, p } = await newPlayer()
    await firstLesson(p); await finishEnd(p)
    const flat = (await p.locator('.friday-entry').innerText()).replace(/\s+/g, ' ')
    assert.ok(flat.includes('ערב שישי'), flat)
    assert.ok(!/ ,/.test(flat), `a space before a comma: "${flat}"`)
    const page = (await p.locator('body').innerText()).replace(/\s+/g, ' ')
    const bad = page.match(/.{0,20} ,.{0,20}/g) ?? []
    assert.deepEqual(bad, [], 'a space before a comma on the path')
    console.log(`✓ comma: "${flat.slice(0, 60)}…"`)
    await ctx.close()
  })

  await section('settled', async () => {
    const { ctx, p } = await newPlayer()
    await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(400)
    const before = (await p.locator('.day-card:not(.personal-drill) .s').allInnerTexts()).filter(s => /^יום \d/.test(s))
    assert.ok(before.length >= 3, 'the practice list')
    assert.ok(before.every(s => !/0% מהנקודות/.test(s) && /עוד אין נקודות יושבות/.test(s)), `new player:\n${before.join('\n')}`)
    await home(p); await firstLesson(p); await finishEnd(p)
    await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(400)
    const after = (await p.locator('.day-card:not(.personal-drill) .s').allInnerTexts()).filter(s => /^יום \d/.test(s))
    assert.ok(after.every(s => !/(^|\s)0%/.test(s)), `after a lesson:\n${after.join('\n')}`)
    const onWay = after.find(s => /בדרך/.test(s))
    if (onWay) assert.match(onWay, /עוד אין נקודות יושבות · (נקודה אחת|\d+ נקודות) בדרך/, onWay)
    console.log(`✓ settled: "${before[0]}" · after a lesson: "${onWay ?? after[0]}"`)
    await ctx.close()
  })

  await section('kicker', async () => {
    const { ctx, p } = await newPlayer()
    // about 1 deal in 5 has the same hand type on both sides: keep going until one is checked (80 tries ≈ never misses)
    let checked = 0, seen = 0
    for (let round = 0; round < 80 && checked < 1; round++) {
      await home(p)
      await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(300)
      await p.locator('.day-card:not(.personal-drill)', { hasText: /יום 1 ·/ }).first().click()
      const go = p.locator('.big-btn', { hasText: 'בוא נתאמן' })
      await Promise.race([go.waitFor().then(() => go.click()), p.locator('.ex-screen').waitFor()])
      await p.locator('.ex-screen').waitFor()
      for (let i = 0; i < 6; i++) {
        if (await exType(p) !== 'who-wins') { await step(p, true); continue }
        seen++
        const ex = await p.evaluate(() => window.__pbEx)
        await answer(p, true)
        await p.locator('.ex-main:not([disabled])').click()
        const sheet = (await p.locator('.ex-sheet').innerText()).replace(/\s+/g, ' ')
        const m = sheet.match(/דני: ([^.]+)\. אבי: ([^.]+)\./)
        assert.ok(m, `the explanation names both hands: ${sheet}`)
        if (ex.answer !== 'tie' && m[1] === m[2]) {
          checked++
          assert.match(sheet, /לשניהם [^.]+?, (הקלף הגבוה|הקלף הבא|גם הקלף הבא זהה, אבל הקלף שאחריו) של (דני|אבי) \([^)]+\) גבוה מזה של (דני|אבי) \([^)]+\)/, `same hand type, no deciding card: ${sheet}`)
          console.log(`  · ${sheet.slice(sheet.indexOf('דני:'), sheet.indexOf('דני:') + 150)}`)
        }
        break
      }
    }
    assert.ok(checked >= 1, `same-type deals checked: ${checked} (of ${seen} "מי מנצח?")`)
    console.log(`✓ kicker: ${checked} same-type deals of ${seen} "מי מנצח?" name the card that decides`)
    await ctx.close()
  })

  await section('skip', async () => {
    const r = {}
    for (const [lv, name] of [[0, 'new'], [1, 'some'], [2, 'regular']]) {
      const { ctx, p } = await newPlayer({ level: lv })
      r[name] = await p.locator('.skip-btn').count()
      if (lv) assert.equal(await p.locator('.skip-btn').innerText(), 'בדיקה קצרה ודילוג')
      await ctx.close()
    }
    assert.deepEqual(r, { new: 0, some: 1, regular: 1 }, 'the skip check: not for a first-time player (on purpose), there for the others')
    console.log(`✓ skip: "בדיקה קצרה ודילוג" — "אף פעם לא שיחקתי": hidden (on purpose); "שיחקתי כמה פעמים", "משחק באופן קבוע": shown`)
  })
} finally { await browser.close(); server.kill() }
if (failed.length) { console.log(`\nsmoke-r14: ${failed.length} failed: ${failed.join(', ')}`); process.exit(1) }
console.log('\nsmoke-r14: all sections passed')
