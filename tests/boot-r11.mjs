// Round 11 (P0): the app never stays on the splash.
// Usage: R9_DIR=<round-9 dist> R10_DIR=<round-10 dist> NEW_DIR=<this dist> node tests/boot-r11.mjs
//  1. faults, each on this build: the main file does not load (404) / throws while loading / waits for
//     ever (a top-level await that never ends) → within 8 s (+ margin) the start-up error screen shows,
//     with the last step, the last error and "לנסות שוב" / "לנקות ולרענן"; "לנקות ולרענן" on a fixed
//     site brings the app back with the progress kept and the caches gone.
//  2. a save from an older version that cannot be read (bad JSON, wrong types) → the app opens, the old
//     value is kept in '<key>.backup'.
//  3. a screen file that keeps failing: ONE automatic reload, then an error screen — never a wait.
//  4. the three builds in a row, service worker on: round 9 (a NEW player does 2 lessons) → round 10 →
//     this build. Every step: the app is up within 8 s, the progress is kept.
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync, statSync, readdirSync, writeFileSync, rmSync, cpSync } from 'node:fs'
import { join, extname } from 'node:path'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium, devices } = await import(PW_CORE)
const { playLesson, finishEnd } = await import(new URL('./ex-driver.mjs', import.meta.url))
const { R9_DIR, R10_DIR, NEW_DIR } = process.env
assert.ok(R9_DIR && R10_DIR && NEW_DIR, 'R9_DIR, R10_DIR and NEW_DIR are needed')

// ---- broken copies of this build ----
const mainOf = dir => readFileSync(join(dir, 'index.html'), 'utf8').match(/src="\/assets\/(index-[^"]+\.js)"/)[1]
function variant(name, edit) {
  const out = NEW_DIR.replace(/\/?$/, '') + '-' + name
  rmSync(out, { recursive: true, force: true }); cpSync(NEW_DIR, out, { recursive: true })
  edit(out, join(out, 'assets', mainOf(out))); return out
}
const MISSING = variant('missing', (_, main) => rmSync(main))
const THROWS = variant('throws', (_, main) => writeFileSync(main, 'throw new Error("boom at load");\n' + readFileSync(main, 'utf8')))
const HANGS = variant('hangs', (_, main) => writeFileSync(main, 'await new Promise(() => {});\n' + readFileSync(main, 'utf8')))
const TABLE_GONE = variant('table-gone', out => { for (const f of readdirSync(join(out, 'assets'))) if (/^Table-/.test(f)) rmSync(join(out, 'assets', f)) })

let root = NEW_DIR
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webp': 'image/webp' }
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let f = join(root, p)
  if (!existsSync(f) || statSync(f).isDirectory()) {
    if (p.startsWith('/assets/')) { res.writeHead(404, { 'content-type': 'text/html' }); res.end('<!doctype html>not found'); return }
    f = join(root, 'index.html')
  }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  res.end(readFileSync(f))
}).listen(8981)
const BASE = 'http://localhost:8981'
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
async function player({ sw = 'block', seed = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: sw })
  if (seed) await ctx.addInitScript(t => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 99, heartsDay: t, doneNodes: ['select-1', 'select-2'], lessonDays: [t], reinforce: {} })) }, today)
  const p = await ctx.newPage()
  return { ctx, p }
}
// ms until the app (the tab bar) or the start-up error screen is on screen; null = neither in 12 s
async function upIn(p, nav) {
  const t = Date.now()
  await nav().catch(() => {})
  for (;;) {
    if (await p.locator('.tab-btn').count().catch(() => 0)) return { ms: Date.now() - t, what: 'app' }
    if (await p.locator('#boot-fail').count().catch(() => 0)) return { ms: Date.now() - t, what: 'error' }
    if (Date.now() - t > 12_000) return { ms: null, what: 'splash' }
    await p.waitForTimeout(200)
  }
}
const visit = p => () => p.goto(BASE + '/', { waitUntil: 'commit' })
try {
  // ---------- 1. faults → the start-up error screen within 8 s ----------
  for (const [name, dir, expect] of [['main file missing (404)', MISSING, /לא נטען/], ['main file throws', THROWS, /boom at load/], ['waits for ever', HANGS, null]]) {
    root = dir
    const { ctx, p } = await player()
    const r = await upIn(p, visit(p))
    assert.equal(r.what, 'error', `${name}: the error screen shows (got ${r.what})`)
    assert.ok(r.ms <= 9000, `${name}: within 8 s (+1 s margin): ${r.ms} ms`)
    const txt = await p.locator('#boot-fail').innerText()
    assert.match(txt, /לנסות שוב/); assert.match(txt, /לנקות ולרענן/); assert.match(txt, /last step: /)
    if (expect) assert.match(txt, expect)
    const lastStep = txt.match(/last step: ([^\n]*)/)[1]
    console.log(`✓ ${name}: the start-up error screen after ${(r.ms / 1000).toFixed(1)} s; last step "${lastStep}"${expect ? `; error "${txt.match(/error: ([^\n]*)/)[1].slice(0, 60)}"` : ''}`)
    if (dir === HANGS) {
      // the site is fixed; "לנקות ולרענן" → the app, progress kept
      root = NEW_DIR
      const r2 = await upIn(p, () => p.locator('#boot-fail button', { hasText: 'לנקות ולרענן' }).click())
      assert.equal(r2.what, 'app', '"לנקות ולרענן" brings the app back')
      const g = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
      assert.deepEqual(g.doneNodes, ['select-1', 'select-2'], 'progress kept')
      console.log('✓ "לנקות ולרענן" (site fixed): the app opens, the progress is kept')
    }
    await ctx.close()
  }
  // ---------- 2. an unreadable save from an older version ----------
  {
    root = NEW_DIR
    const { ctx, p } = await player({ seed: false })
    await ctx.addInitScript(() => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-game-v1', '{"xp":"lots","doneNodes":5,"lessonDays":null,"hearts":3}'); localStorage.setItem('poker-coach-journey-v1', '[1,2'); localStorage.setItem('poker-coach-prefs-v1', '{"level":"some","termsSeen":7}') })
    const r = await upIn(p, visit(p))
    assert.equal(r.what, 'app', `old save: the app opens (got ${r.what})`)
    const st = await p.evaluate(() => ({ g: localStorage.getItem('poker-coach-game-v1.backup'), j: localStorage.getItem('poker-coach-journey-v1.backup'), pr: localStorage.getItem('poker-coach-prefs-v1.backup'), hearts: JSON.parse(localStorage.getItem('poker-coach-game-v1')).hearts }))
    assert.ok(st.g && st.j && st.pr, 'backups kept'); assert.equal(st.hearts, 3, 'the readable part is kept')
    console.log(`✓ unreadable save (bad JSON, wrong types): the app opens in ${(r.ms / 1000).toFixed(1)} s; the old values are in '.backup', the readable part kept`)
    await ctx.close()
  }
  // ---------- 3. a screen file that keeps failing: one reload, then an error screen ----------
  {
    root = TABLE_GONE
    const { ctx, p } = await player()
    let loads = 0; p.on('load', () => loads++)
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn').first().waitFor()
    loads = 0
    const t = Date.now()
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await p.getByText(/שב לשולחן|חזור לשולחן/).first().click({ timeout: 4000 }).catch(() => {})
    for (let k = 0; k < 60 && !(await p.locator('.err-screen, #boot-fail').count()); k++) {
      await p.waitForTimeout(300)
      if (loads && !(await p.locator('.err-screen, #boot-fail').count())) { await p.locator('.tab-btn', { hasText: 'שולחן' }).click().catch(() => {}); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click({ timeout: 1500 }).catch(() => {}) }
    }
    const ms = Date.now() - t
    assert.ok(await p.locator('.err-screen, #boot-fail').count(), 'an error screen, not a wait')
    assert.ok(loads <= 1, `at most one automatic reload (${loads})`)
    assert.ok(await p.locator('.err-screen button', { hasText: 'חזרה למסלול' }).count(), 'a way back')
    console.log(`✓ a screen file that keeps failing: ${loads} automatic reload, then "משהו השתבש" after ${(ms / 1000).toFixed(1)} s (never a wait)`)
    await ctx.close()
  }
  // ---------- 4. round 9 → round 10 → this build, a NEW player, service worker on ----------
  // twice: a 360×800 window, and Chrome on Android as Playwright emulates it (Pixel 7: phone user agent,
  // touch, screen size and pixel ratio). An emulation, not a physical phone.
  for (const [label, opts] of [['360×800', { viewport: { width: 360, height: 800 } }], ['Android (Pixel 7 emulation)', { ...devices['Pixel 7'] }]]) {
    console.log(`— ${label}`)
    root = R9_DIR
    const ctx = await browser.newContext({ ...opts, serviceWorkers: 'allow' })
    await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen') })
    const p = await ctx.newPage()
    const errors = []; p.on('pageerror', e => errors.push(e.message))
    let r = await upIn(p, () => p.goto(BASE + '/', { waitUntil: 'networkidle' }))
    assert.equal(r.what, 'app')
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click(); await p.waitForTimeout(300)
    for (let L = 0; L < 2; L++) {
      await p.locator('button:visible', { hasText: /^התחל$|^המשך$/ }).first().click()
      await p.waitForTimeout(300)
      await playLesson(p); await finishEnd(p); await p.waitForTimeout(600)
      for (let i = 0; i < 6 && await p.locator('.mo-ach').count(); i++) { await p.locator('.mo-ach').click().catch(() => {}); await p.waitForTimeout(400) }
    }
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
    assert.deepEqual(before.doneNodes, ['select-1', 'select-2'], 'two lessons done on round 9')
    assert.deepEqual(await p.evaluate(() => caches.keys()), ['pokerbear-v1'], 'the old worker cache (pokerbear-v1)')
    console.log(`✓ round 9: a new player did 2 lessons (${before.xp} XP); the old service worker and 'pokerbear-v1' in use`)
    for (const [name, dir] of [['round 10', R10_DIR], ['this build', NEW_DIR]]) {
      root = dir
      const times = []
      for (const how of ['visit', 'visit again', 'reload']) {
        r = await upIn(p, how === 'reload' ? () => p.reload({ waitUntil: 'commit' }) : visit(p))
        assert.equal(r.what, 'app', `${name}, ${how}: the app is up (got ${r.what})`)
        assert.ok(r.ms <= 8000, `${name}, ${how}: within 8 s (${r.ms} ms)`)
        await p.waitForTimeout(1500) // a new worker may take over and reload once
        assert.ok(await p.locator('.tab-btn').count(), `${name}, ${how}: still up after the worker update`)
        times.push(`${how} ${(r.ms / 1000).toFixed(1)} s`)
      }
      const g = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
      assert.deepEqual(g.doneNodes.slice(0, 2), ['select-1', 'select-2'], `${name}: progress kept`)
      const ok = await p.evaluate(() => { const b = document.querySelector('.hs-pill.xp'); return b?.textContent ?? '' })
      console.log(`✓ ${name}: up ${times.join(', ')}; caches ${(await p.evaluate(() => caches.keys())).join(', ')}; progress kept (${ok.trim()})`)
    }
    // and the screens open
    for (const [s, go, sel] of [['table', async () => { await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click() }, '.game-screen'], ['daily', async () => { await p.locator('.tab-btn', { hasText: 'מסלול' }).click(); await p.locator('.hs-pill.today-btn').first().click(); await p.locator('.daily-go').click() }, 'text=/אתגר היום ·/']]) {
      await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn').first().waitFor()
      await go(); await p.locator(sel).first().waitFor({ timeout: 8000 })
      console.log(`  ✓ this build: ${s} opens`)
    }
    assert.deepEqual(errors.filter(e => !/ResizeObserver/.test(e)), [], 'no page errors')
    await ctx.close()
  }
  // ---------- 5. round 12 (P0 item 2): a real round-10 save, every value carried over ----------
  {
    root = R10_DIR
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'allow' })
    await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen') })
    const p = await ctx.newPage()
    const errors = []; p.on('pageerror', e => errors.push(e.message))
    assert.equal((await upIn(p, () => p.goto(BASE + '/', { waitUntil: 'networkidle' }))).what, 'app')
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click(); await p.waitForTimeout(300)
    for (let L = 0; L < 2; L++) {
      await p.locator('button:visible', { hasText: /^התחל$|^המשך$/ }).first().click(); await p.waitForTimeout(300)
      await playLesson(p); await finishEnd(p); await p.waitForTimeout(600)
      for (let i = 0; i < 6 && await p.locator('.mo-ach').count(); i++) { await p.locator('.mo-ach').click().catch(() => {}); await p.waitForTimeout(400) }
    }
    const keys = ['poker-coach-game-v1', 'poker-coach-journey-v1', 'poker-coach-trainer-v1', 'poker-coach-prefs-v1', 'poker-coach-settings-v1']
    const snap = () => p.evaluate(ks => Object.fromEntries(ks.map(k => [k, JSON.parse(localStorage.getItem(k) ?? 'null')])), keys)
    const pills = () => p.evaluate(() => [...document.querySelectorAll('.hs-pill')].map(e => e.textContent.trim()).join(' | '))
    const before = await snap(), pillsBefore = await pills()
    const g0 = before['poker-coach-game-v1'], j0 = before['poker-coach-journey-v1']
    assert.ok(g0.xp > 0 && g0.doneNodes.length === 2 && g0.lessonDays.length >= 1, `a real round-10 save: ${JSON.stringify(g0).slice(0, 160)}`)
    assert.ok(j0 && j0.wallet, 'the round-10 save has a wallet')
    root = NEW_DIR
    for (const how of ['visit', 'reload']) {
      const r = await upIn(p, how === 'reload' ? () => p.reload({ waitUntil: 'commit' }) : visit(p))
      assert.equal(r.what, 'app', `this build, ${how}`); await p.waitForTimeout(1500)
    }
    const after = await snap()
    const g1 = after['poker-coach-game-v1'], j1 = after['poker-coach-journey-v1']
    for (const k of ['xp', 'doneNodes', 'lessonDays', 'hearts', 'frozenDays']) assert.deepEqual(g1[k], g0[k], `game.${k} kept`)
    for (const k of ['wallet', 'counters', 'look']) assert.deepEqual(j1[k], j0[k], `journey.${k} kept`)
    assert.deepEqual(after['poker-coach-trainer-v1'], before['poker-coach-trainer-v1'], 'trainer progress kept')
    assert.equal(await pills(), pillsBefore, 'XP, streak and chips in the header are the same')
    const extra = await p.evaluate(() => ({ backups: Object.keys(localStorage).filter(k => k.endsWith('.backup')), log: sessionStorage.getItem('poker-coach-boot') ?? '', seen: localStorage.getItem('poker-coach-keys-seen') }))
    assert.deepEqual(extra.backups, [], 'nothing needed repair'); assert.doesNotMatch(extra.log, /storage-missing/)
    assert.match(extra.seen, /poker-coach-game-v1/)
    console.log(`✓ a real round-10 save → this build: xp ${g1.xp}, doneNodes, lessonDays, hearts, wallet ${JSON.stringify(j1.wallet).slice(0, 40)}…, counters, trainer — all the same; header "${pillsBefore}"`)
    // a progress key removed behind the app's back is written to the start-up log and the error log
    await p.evaluate(() => localStorage.removeItem('poker-coach-journey-v1'))
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
    const after2 = await p.evaluate(() => ({ log: sessionStorage.getItem('poker-coach-boot') ?? '', err: localStorage.getItem('poker-coach-last-error-v1') ?? '' }))
    assert.match(after2.log, /storage-missing[^]*poker-coach-journey-v1/, 'the start-up log names the missing key')
    assert.match(after2.err, /poker-coach-journey-v1/, 'the error log too')
    console.log('✓ a progress key removed outside the app: the start-up log and the error log name it ("storage-missing")')
    assert.deepEqual(errors.filter(e => !/ResizeObserver/.test(e)), [], 'no page errors')
    await ctx.close()
  }
  console.log('\nboot-r11: all passed')
} finally {
  await browser.close(); server.close()
}
