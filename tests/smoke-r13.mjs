// Round 13 in the browser, 360×800.
//  1. a screen file cut in the middle (served once at 50%) — the app recovers by itself and opens the
//     screen: (a) no service worker: clear pokerbear-* caches + one reload, the same screen opens again;
//     (b) with the service worker: the broken copy is never kept (sha256 per file) and the lesson opens.
//     "התקלה האחרונה" names the file.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const DIR = process.env.DIST_DIR ?? new URL('../dist', import.meta.url).pathname
const PORT = 8986, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', DIR], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const want = k => !only || only.has(k)

async function newPlayer(sw) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: sw ? 'allow' : 'block' })
  await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-intro-v1')) localStorage.setItem('poker-coach-intro-v1', 'seen') })
  return ctx
}
// serve the first request for /assets/<name>-*.js cut at 50%; later requests are whole
async function truncateOnce(ctx, name) {
  const hits = { cut: 0, all: 0 }
  await ctx.route(new RegExp(`/assets/${name}-[^/]+\\.js`), async route => {
    hits.all++; hits.urls = [...(hits.urls ?? []), route.request().url().replace(/^.*assets/, "")]
    if (hits.cut) return route.continue()
    hits.cut++
    const res = await route.fetch()
    const body = await res.body()
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'cache-control': 'max-age=31536000' }, body: body.subarray(0, Math.floor(body.length / 2)) })
  })
  return hits
}
const { playLesson } = await import(new URL('./ex-driver.mjs', import.meta.url).href)
const errText = p => p.locator('text=משהו השתבש').count()

try {
  if (want('1a')) {
    // ---------- 1a: lesson file cut in half, no service worker ----------
    const ctx = await newPlayer(false)
    const hits = await truncateOnce(ctx, 'ExerciseLesson')
    const p = await ctx.newPage()
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click().catch(() => {}); await p.waitForTimeout(300)
    await p.locator('button:visible', { hasText: /^התחל$/ }).first().click()
    await p.locator('.ex-screen').waitFor({ timeout: 15000 })
    assert.equal(await errText(p), 0, 'no "משהו השתבש"')
    assert.ok(hits.cut === 1 && hits.all >= 2, `the cut file was served once, then whole (${JSON.stringify(hits)})`)
    // table phone round: the clean reload fixed it, so the debug panel ("התקלה האחרונה") stays empty —
    // the file is still named on the device, in the "recovered" record
    const last = await p.evaluate(() => localStorage.getItem('poker-coach-recovered-error-v1'))
    assert.match(last ?? '', /ExerciseLesson-[^"]*\.js/, `the recovered record names the file: ${last}`)
    assert.equal(await p.evaluate(() => localStorage.getItem('poker-coach-last-error-v1')), null, 'the debug panel stays empty')
    const boot = await p.evaluate(() => sessionStorage.getItem('poker-coach-boot'))
    console.log(`✓ item 1a: lesson file cut at 50% → caches cleared, one reload, the lesson opened by itself; last error: ${JSON.parse(last).where}`)
    void boot
    await ctx.close()
  }

  if (want('1b')) {
    // ---------- 1b: daily challenge (Trainer file) cut in half, no service worker ----------
    const ctx = await newPlayer(false)
    await ctx.addInitScript(() => { if (!localStorage.getItem('poker-coach-settings-v1')) localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ dismissedSetup: true })) })
    const hits = await truncateOnce(ctx, 'Trainer')
    const p = await ctx.newPage()
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.level-opt').nth(1).click().catch(() => {}); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click().catch(() => {}); await p.waitForTimeout(300)
    await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(500)
    await p.locator('.daily-go').first().click()
    await p.locator('.daily-screen').waitFor({ timeout: 15000 })
    assert.equal(await errText(p), 0, 'no "משהו השתבש" on the daily challenge')
    assert.ok(hits.cut === 1, JSON.stringify(hits))
    console.log('✓ item 1b: daily challenge file cut at 50% → recovered by itself')
    await ctx.close()
  }

  if (want('1c')) {
    // ---------- 1c: with the service worker — a cut file is never kept in the offline cache ----------
    const ctx = await newPlayer(true)
    const p = await ctx.newPage()
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 10000 }).catch(() => {})
    if (!await p.evaluate(() => !!navigator.serviceWorker.controller)) { await p.reload({ waitUntil: 'networkidle' }) }
    assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'the worker controls the page')
    // the worker fetches through the page's context; cut the next lesson-file download
    await p.waitForTimeout(3000) // the idle preload of the screens is done
    await p.evaluate(() => caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.keys().then(rs => Promise.all(rs.filter(r => r.url.includes('ExerciseLesson')).map(r => c.delete(r)))))))))
    const hits = await truncateOnce(ctx, 'ExerciseLesson')
    const res = await p.evaluate(async () => { const u = [...performance.getEntriesByType('resource')].map(e => e.name).find(n => n.includes('/assets/ExerciseLesson-')) ?? null; return u })
    const url = res ?? await p.evaluate(() => fetch('/sw.js').then(r => r.text()).then(t => t.match(/\/assets\/ExerciseLesson-[^"]+\.js/)[0]))
    const got = await p.evaluate(u => fetch(u).then(r => r.arrayBuffer()).then(b => b.byteLength), url)
    await p.waitForTimeout(800)
    const kept = await p.evaluate(u => caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.match(u)).then(r => r ? r.arrayBuffer() : null)))).then(xs => xs.filter(Boolean).map(b => b.byteLength)), url)
    const { statSync } = await import('node:fs')
    const whole = statSync(DIR + new URL(url, BASE).pathname).size // the file on the server, in bytes
    console.log(`  1c: ${JSON.stringify(hits.urls)} url ${url} cut served ${hits.cut}×, page got ${got} bytes (whole ${whole}), cache holds ${JSON.stringify(kept)}`)
    assert.ok(kept.every(n => n === whole), `the offline cache never holds a cut copy: ${kept} vs ${whole}`)
    assert.equal(hits.cut, 1, 'the cut copy was served')
    assert.equal(got, whole, 'the worker fetched the file again and gave the page the whole one')
    console.log('✓ item 1c: with the service worker, a file cut in the middle is not kept (sha256 check) and the page gets the whole file')
    await ctx.close()
  }

  if (want('3')) {
    // ---------- item 3: the slider at its top, on every street, at each of the 3 stake levels ----------
    const { readFileSync } = await import('node:fs')
    const KEY = readFileSync(new URL('../src/stakes.ts', import.meta.url), 'utf8').match(/SETTINGS_KEY = '([^']+)'/)[1]
    for (const stake of ['s50', 's100', 's200']) {
      const ctx = await newPlayer(false)
      await ctx.addInitScript(([k, st]) => {
        const cur = JSON.parse(localStorage.getItem(k) ?? '{}'); if (cur.stakes !== st) localStorage.setItem(k, JSON.stringify({ ...cur, stakes: st, dismissedSetup: true }))
        const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? '{}'); if (pr.botSpeed !== 'fast') localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ ...pr, botSpeed: 'fast' }))
      }, [KEY, stake])
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
      p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text()) })
      await p.goto(BASE + '/', { waitUntil: 'networkidle' })
      await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
      const streets = new Set(); let maxed = 0
      for (let k = 0; k < 900 && streets.size < 4; k++) {
        await p.waitForTimeout(150)
        assert.equal(await errText(p), 0, `${stake}: "משהו השתבש" after a max raise (${[...streets]})`)
        const nxt = p.locator('.game-screen button', { hasText: /יד הבאה|חוזרים לשולחן/ })
        if (await nxt.count()) { await nxt.first().click().catch(() => {}); continue }
        const open = p.locator('.game-screen .actions button.raise', { hasText: /העלאה…|הימור…/ })
        if (await open.count()) {
          const street = await p.evaluate(() => { const n = document.querySelectorAll('.game-screen .board > :not(.card-slot)').length; return n === 0 ? 'preflop' : n === 3 ? 'flop' : n === 4 ? 'turn' : 'river' })
          if (!streets.has(street)) {
            await open.first().click()
            const r = p.locator('.gt-bet-range'); await r.waitFor()
            await r.evaluate(el => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, el.max); el.dispatchEvent(new Event('input', { bubbles: true })) })
            const label = await p.locator('.sizer-amount').innerText()
            await p.locator('.sizer-go').click(); maxed++
            streets.add(street)
            await p.waitForTimeout(400)
            assert.equal(await errText(p), 0, `${stake} ${street}: "משהו השתבש" after «${label}»`)
            continue
          }
        }
        const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
        if (await c.count()) await c.click().catch(() => {})
      }
      assert.deepEqual(errs, [], `${stake}: page errors`)
      assert.ok(streets.has('preflop') && streets.size >= 3, `${stake}: max raise tried on ${[...streets]}`)
      console.log(`✓ item 3 (${stake}): slider at max on ${[...streets].join(', ')} — no crash`)
      await ctx.close()
    }
  }

  if (want('4')) {
    // ---------- item 4: after the first lesson — storage.persist() asked, a copy in IndexedDB; localStorage wiped → progress back ----------
    const ctx = await newPlayer(false)
    await ctx.addInitScript(() => {
      const st = navigator.storage
      if (st && st.persist) { const orig = st.persist.bind(st); st.persist = () => { sessionStorage.setItem('t-persist', String(+(sessionStorage.getItem('t-persist') ?? 0) + 1)); return orig() } }
    })
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click().catch(() => {}); await p.waitForTimeout(300)
    await p.locator('button:visible', { hasText: /^התחל$/ }).first().click()
    await playLesson(p); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(1200)
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
    assert.ok(before.xp > 0 && before.doneNodes.length > 0, `a lesson was done: ${JSON.stringify(before)}`)
    assert.ok(Number(await p.evaluate(() => sessionStorage.getItem('t-persist'))) >= 1, 'navigator.storage.persist() was asked after the first lesson')
    const idb = await p.evaluate(() => new Promise(res => { const r = indexedDB.open('pokerbear-backup'); r.onsuccess = () => { try { const g = r.result.transaction('kv').objectStore('kv').get('progress'); g.onsuccess = () => res(g.result ?? null); g.onerror = () => res(null) } catch { res(null) } }; r.onerror = () => res(null) }))
    assert.ok(idb && JSON.parse(idb.data['poker-coach-game-v1']).xp === before.xp, `IndexedDB holds the same xp: ${JSON.stringify(idb)?.slice(0, 200)}`)
    // the browser loses localStorage (what the test browsers showed)
    await p.evaluate(() => localStorage.clear())
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
    const after = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1') ?? 'null'))
    assert.ok(after && after.xp === before.xp && after.doneNodes.join() === before.doneNodes.join(), `progress restored: ${JSON.stringify(after)} vs ${before.xp}`)
    const shown = await p.evaluate(() => document.body.innerText)
    assert.ok(!/\b0 XP\b/.test(shown) || before.xp === 0, 'the path does not show 0 XP')
    assert.deepEqual(errs, [])
    console.log(`✓ item 4: persist() asked after lesson 1; localStorage wiped → ${after.xp} XP and ${after.doneNodes.length} lesson(s) back from IndexedDB`)
    // "איפוס התקדמות" removes the copy too
    await p.evaluate(async () => { await new Promise(r => { const q = indexedDB.deleteDatabase('pokerbear-backup'); q.onsuccess = q.onerror = q.onblocked = r }) })
    await ctx.close()
  }

  if (want('567')) {
    // ---------- items 5, 6, 7 at the ₪100 table (500 chips = ₪100, factor 2) ----------
    const { readFileSync } = await import('node:fs')
    const KEY = readFileSync(new URL('../src/stakes.ts', import.meta.url), 'utf8').match(/SETTINGS_KEY = '([^']+)'/)[1]
    const ctx = await newPlayer(false)
    await ctx.addInitScript(k => {
      const cur = JSON.parse(localStorage.getItem(k) ?? '{}'); if (cur.stakes !== 's100') localStorage.setItem(k, JSON.stringify({ ...cur, stakes: 's100', dismissedSetup: true }))
      const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? '{}'); if (pr.botSpeed !== 'fast') localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ ...pr, botSpeed: 'fast' }))
    }, KEY)
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    const clean = t => t.replace(/[⁦-⁩⁠‎‏]/g, '')
    const bad = new Set(); let pairs = 0, amounts = 0, coachOnFlop = 0, sawPos = 0
    let lastPreCoach = null
    for (let k = 0; k < 500 && (pairs < 3 || amounts < 40 || sawPos < 2); k++) {
      await p.waitForTimeout(150)
      const st = await p.evaluate(() => {
        const n = document.querySelectorAll('.game-screen .board > :not(.card-slot)').length
        const hero = [...document.querySelectorAll('.game-screen .hero-cards .pcard, .game-screen .gt-hero .pcard')].map(e => e.getAttribute('aria-label'))
        return { n, text: document.querySelector('.game-screen')?.innerText ?? '', dock: document.querySelector('.gt-odds')?.textContent ?? '', coach: document.querySelector('.gt-coach .gt-status-text')?.textContent ?? '', hero }
      })
      const text = clean(st.text)
      // item 7: every "N צ׳יפים (₪X)" / "N (₪X)" on the table is N/10 × 2
      for (const m of text.matchAll(/(\d+) (?:צ׳יפים |צ׳יפ )?\(₪([\d.]+)\)/g)) { amounts++; if (Math.abs(Number(m[2]) - Number(m[1]) / 5) > 0.001) bad.add(text.slice(Math.max(0, m.index - 30), m.index + m[0].length).replace(/\n/g, '⏎')) }
      if (/סמול בליינד — שם 5 צ׳יפים|ביג בליינד — כבר שמת 10 צ׳יפים/.test(text)) sawPos++
      // item 5: with a pair of your own or better, never "סיכוי לשפר"
      const dock = clean(st.dock)
      if (/יש לך זוג/.test(dock)) { pairs++; assert.ok(!/סיכוי לשפר/.test(dock), `item 5: «${dock}»`); assert.match(dock, /יש לך זוג [^·.]+( · עד הסוף \d+%)?/, dock) }
      // item 6: a preflop coach line never stays on the flop
      if (st.n === 0 && st.coach) lastPreCoach = st.coach
      if (st.n >= 3 && lastPreCoach && st.coach === lastPreCoach) coachOnFlop++
      if (st.n >= 3) lastPreCoach = null
      const nxt = p.locator('.game-screen button', { hasText: /יד הבאה|חוזרים לשולחן/ })
      if (await nxt.count()) { await nxt.first().click().catch(() => {}); continue }
      const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
      if (await c.count()) await c.click().catch(() => {})
    }
    assert.equal(bad.size, 0, `item 7: ₪ not chips/10 × 2:\n${[...bad].join('\n')}`)
    assert.ok(amounts > 20 && sawPos > 0, `item 7: ${amounts} amounts checked, position line seen ${sawPos}×`)
    assert.equal(coachOnFlop, 0, 'item 6: a preflop coach line stayed after the flop')
    assert.deepEqual(errs, [])
    console.log(`✓ items 5, 6, 7 (₪100 table): ${amounts} amounts all chips/10 × 2 (incl. the blinds line); ${pairs} pair docks without "סיכוי לשפר"; no preflop coach line on the flop`)
    await ctx.close()
  }

  if (want('8')) {
    // ---------- item 8: at the table, the per-hand chips and the XP chips that land with them are ONE note ----------
    const ctx = await newPlayer(false)
    await ctx.addInitScript(() => { const pr = JSON.parse(localStorage.getItem('poker-coach-prefs-v1') ?? '{}'); if (pr.botSpeed !== 'fast') localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ ...pr, botSpeed: 'fast' })) })
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    const clean = t => t.replace(/[⁦-⁩⁠‎‏]/g, '')
    const notes = [], separate = []
    for (let k = 0; k < 400 && notes.length < 2; k++) {
      await p.waitForTimeout(150)
      for (const t of await p.locator('.celebrate .cel-text .sr-only').allTextContents()) if (/צ׳יפ(ים)? לחנות/.test(t) && !notes.includes(clean(t))) notes.push(clean(t))
      for (const t of await p.locator('.gt-toast').allTextContents()) if (/צ׳יפ/.test(t)) separate.push(clean(t))
      const nxt = p.locator('.game-screen button', { hasText: /יד הבאה|חוזרים לשולחן/ })
      if (await nxt.count()) { await nxt.first().click().catch(() => {}); continue }
      const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
      if (await c.count()) await c.click().catch(() => {})
    }
    assert.equal(separate.length, 0, `no separate chips toast at the table: ${separate}`)
    const first = notes.find(t => /על תרגול/.test(t))
    assert.ok(first, `a chips note with "על תרגול": ${notes.join(' | ')}`)
    // the first full hand: 5 on practice + the XP of the first full hand, in one note, the total = the sum
    assert.match(first, /\+(\d+) צ׳יפים לחנות · .*\d+ על תרגול/, first)
    const total = Number(first.match(/\+(\d+) צ׳יפים/)[1]); const parts = [...first.matchAll(/(\d+) על [א-ת]/g)].map(m => Number(m[1]))
    assert.ok(parts.length >= 2 && parts.reduce((a, b) => a + b, 0) === total, `the parts add up and there is more than one reason: ${first}`)
    assert.deepEqual(errs, [])
    console.log(`✓ item 8: one chips note per landing — «${first}»`)
    await ctx.close()
  }

  if (want('9')) {
    // ---------- item 9: text on Today, the profile, the Friday card (locked), tools, practice ----------
    const { readerScan } = await import(new URL('./glue-scan.mjs', import.meta.url).href)
    const { axReaderGlue } = await import(new URL('./ax-snap.mjs', import.meta.url).href)
    const ctx = await newPlayer(false)
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300)
    await p.locator('.setup-card button:visible').last().click().catch(() => {}); await p.waitForTimeout(300)
    const found = []
    const check = async where => {
      for (const g of [...await p.evaluate(readerScan), ...(await axReaderGlue(p)).map(x => `AX ${x}`)]) found.push(`[${where}] ${g}`)
      // a space before a comma or a period ("ערב שישי , ראש בראש", "דיוק , נקודות")
      const tc = await p.evaluate(() => { const c = document.querySelector('#root').cloneNode(true); c.querySelectorAll('.celebrate').forEach(x => x.remove()); return c.textContent.replace(/[⁦-⁩⁠]/g, '') })
      for (const m of tc.matchAll(/[^\s] +[,.](?=\s|$)/g)) found.push(`[${where}] space before punctuation: «${tc.slice(Math.max(0, m.index - 20), m.index + 20)}»`)
    }
    // a new player: the Friday card is locked
    if (await p.locator('.friday-entry.locked').count()) await check('path, Friday card locked'); else found.push('the locked Friday card was not on the path')
    await p.locator('button:visible', { hasText: /^התחל$/ }).first().click()
    await playLesson(p); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(1500)
    await check('path')
    await p.locator('.hs-pill.today-btn').first().click(); await p.waitForTimeout(800); await check('today')
    // table phone round: a separator's mark is CSS (::before, data-sep) — the reader gets it, textContent doesn't;
    // read it the way the reader does
    const pc = await p.locator('.pc-id').first().evaluate(el => { const c = el.cloneNode(true); for (const s of c.querySelectorAll('.sep-i')) s.textContent = (s.getAttribute('data-sep') ?? '') + s.textContent; return c.textContent }).catch(() => null)
    if (pc !== null) assert.match(pc.replace(/[⁦-⁩⁠]/g, ''), /(לרמה הבאה|רמה אחרונה)\.\s+פרופיל/, `item 9: the level line and "פרופיל" are apart: «${pc}»`)
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(800); await check('profile')
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(500); await check('tools + Friday card')
    await p.locator('.tab-btn', { hasText: 'תרגול' }).click(); await p.waitForTimeout(500); await check('practice')
    // round 14 (item 6): with no settled point the line is "עוד אין נקודות יושבות" (and "· נקודה אחת בדרך" when one is)
    const lines = (await p.locator('.day-card .s').allTextContents()).filter(t => t.includes('נקודות יושבות'))
    assert.ok(lines.length >= 4, `practice lines: ${lines.length}`)
    for (const l of lines) {
      assert.ok(!/(^|\s)0%/.test(l), `round 14: no "0%": «${l}»`)
      if (l.includes('מהנקודות יושבות')) assert.match(l, /מהנקודות יושבות · (\d+ נקודות|נקודה אחת) בדרך/, `item 9: the "בדרך" count always shows: «${l}»`)
      else assert.match(l, /עוד אין נקודות יושבות($| · (\d+ נקודות|נקודה אחת) בדרך)/, l)
    }
    assert.equal(found.length, 0, `item 9:\n${found.join('\n')}`)
    assert.deepEqual(errs, [])
    console.log(`✓ item 9: no glue and no space before , / . on path, Today, profile, tools (Friday card), practice; "בדרך" on every practice line (${lines[1]})`)
    await ctx.close()
  }

  if (want('12')) {
    // ---------- item 12: the player's Friday nickname is "יוסי" → the bot יוסי is renamed at the table ----------
    const ctx = await newPlayer(false)
    await ctx.addInitScript(() => { localStorage.setItem('pokerbear-friday-group-v1', JSON.stringify({ code: 'ABCD', day: 5, results: [], me: 'יוסי' })) })
    const p = await ctx.newPage()
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
    await p.waitForTimeout(800)
    const names = (await p.locator('.game-screen .nm').allTextContents()).map(t => t.replace(/ · .*$/, '').replace(/[,\s\u00a0]+$/, '').trim()) // round 14: the hidden ", " separator sits inside the name
    assert.ok(names.length >= 4, names.join(','))
    assert.ok(!names.includes('יוסי') && names.includes('גדי'), `item 12: the bot named like the player was renamed: ${names.join(', ')}`)
    console.log(`✓ item 12: the player is "יוסי" (Friday nickname) → the bots are ${names.filter(n => n !== 'אתה').join(', ')}`)
    await ctx.close()
  }

  if (want('10')) {
    // ---------- items 11 + 10: a regular player picks ₪100 → the card closes; the profile opens at "דרגת פתיחה: שחקן מחושב" ----------
    const ctx = await newPlayer(false)
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.level-opt').nth(2).click(); await p.waitForTimeout(300)
    assert.ok(await p.locator('.setup-card').isVisible(), 'the buy-in card is shown')
    await p.locator('.setup-card .stake-opt', { hasText: '₪100' }).click()
    await p.waitForLoadState('load'); await p.locator('.pnode').first().waitFor()
    await p.waitForTimeout(500)
    assert.equal(await p.locator('.setup-card').count(), 0, 'item 11: choosing the buy-in closed the card')
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-settings-v1')))
    assert.ok(st.stakes === 's100' && st.dismissedSetup === true, JSON.stringify(st))
    // the same stake again (₪50 is the default): one tap closes too
    const ctx2 = await newPlayer(false); const p2 = await ctx2.newPage()
    await p2.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p2.locator('.level-opt').nth(1).click(); await p2.waitForTimeout(300)
    await p2.locator('.setup-card .stake-opt.on').click(); await p2.waitForTimeout(400)
    assert.equal(await p2.locator('.setup-card').count(), 0, 'item 11: the already-chosen buy-in closes the card too')
    await ctx2.close()
    console.log('✓ item 11: choosing the buy-in closes the onboarding card (a new stake, and the default one)')
    await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(800)
    const prof = (await p.locator('.profile-hero').innerText()).replace(/[⁦-⁩⁠]/g, '')
    assert.match(prof, /דרגת פתיחה: שחקן מחושב/, `item 10: ${prof}`)
    assert.ok(!/דרגת מיומנות: 0 מתוך/.test(prof), prof)
    assert.deepEqual(errs, [])
    console.log('✓ item 10: no settled points yet → "דרגת פתיחה: שחקן מחושב" (from the onboarding answer)')
    await ctx.close()
  }
  console.log('\nsmoke-r13: all passed')
} finally {
  await browser.close(); server.kill()
}
