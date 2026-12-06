// Round 10 (P0): the deploy scenario, with the service worker ON (Chrome on localhost).
// Usage: OLD_DIR=<round-9 dist> NEW_DIR=<this dist> NEW2_DIR=<this code, another build id> node tests/deploy-sw.mjs
//
//  A. the bug, reproduced: an existing player on the old build (old sw.js, one 'pokerbear-v1' cache,
//     built files cache-first). A deploy where equity-*.js keeps its NAME but its export letters change
//     and Table / Lesson / RuleBox get new names ("does not provide an export named 'a'"). The old
//     worker serves the old equity next to the new Table: "משהו השתבש", and "לרענן" / a reload keep it.
//  B. the release: the same player, nothing cleared by hand, after this round's build is deployed:
//     the next visit opens שולחן אימון, אתגר היום and ידיים מלאות, 5 out of 5 each.
//  C. a deploy while the app is open (this round → another build of it): the open page goes on to
//     every screen without a crash, 5 out of 5.
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync, statSync, readdirSync, mkdirSync, writeFileSync, rmSync, cpSync } from 'node:fs'
import { join, extname } from 'node:path'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const { OLD_DIR, NEW_DIR, NEW2_DIR } = process.env
assert.ok(OLD_DIR && NEW_DIR && NEW2_DIR, 'OLD_DIR, NEW_DIR and NEW2_DIR are needed')

// ---- the "same name, new exports" deploy of the old build (what the player hit) ----
function makeOld2(src, out) {
  rmSync(out, { recursive: true, force: true }); cpSync(src, out, { recursive: true })
  const dir = join(out, 'assets'), files = readdirSync(dir)
  const eq = files.find(f => /^equity-[^-]+\.js$/.test(f)) ?? files.find(f => f.startsWith('equity-'))
  const swap = l => (l === 'a' ? 'z' : l) // a letter the old copy does not export
  let e = readFileSync(join(dir, eq), 'utf8')
  e = e.replace(/export\{([^}]*)\}/, (_, list) => `export{${list.split(',').map(x => x.replace(/ as (\w+)$/, (m, l) => ` as ${swap(l)}`)).join(',')}}`)
  writeFileSync(join(dir, eq), e) // same file name, other export letters
  const renamed = {}
  for (const f of files) {
    if (f === eq || !/\.(js|css)$/.test(f)) continue
    let t = readFileSync(join(dir, f), 'utf8')
    // every other file is new in this deploy (as in a real one); the importers of equity use the new letters
    if (t.includes(`./${eq}`)) t = t.replace(new RegExp(`import\\{([^}]*)\\}from"\\./${eq.replace('.', '\\.')}"`), (_, list) => `import{${list.split(',').map(x => { const [l, ...rest] = x.split(' as '); return rest.length ? `${swap(l)} as ${rest.join(' as ')}` : `${swap(l)} as ${l}` }).join(',')}}from"./${eq}"`)
    const nf = f.replace(/\.(js|css)$/, 'X.$1'); renamed[f] = nf
    writeFileSync(join(dir, nf), t); rmSync(join(dir, f))
  }
  const fix = p => { let t = readFileSync(p, 'utf8'); for (const [a, b] of Object.entries(renamed)) t = t.replaceAll(a, b); writeFileSync(p, t) }
  for (const f of readdirSync(dir)) if (f.endsWith('.js')) fix(join(dir, f))
  fix(join(out, 'index.html'))
  return { eq, renamed: Object.keys(renamed) }
}
const OLD2_DIR = OLD_DIR.replace(/\/?$/, '') + '-same-name'
const made = makeOld2(OLD_DIR, OLD2_DIR)
console.log(`old build → deploy with ${made.eq} kept (export 'a' renamed to 'z'), ${made.renamed.length} other files renamed`)

// ---- a server whose site can be swapped (a deploy), never HTTP-cached ----
let root = OLD_DIR
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webp': 'image/webp' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let f = join(root, p)
  if (!existsSync(f) || statSync(f).isDirectory()) {
    if (p.startsWith('/assets/')) { res.writeHead(404, { 'content-type': 'text/html' }); res.end('<!doctype html>not found'); return }
    f = join(root, 'index.html')
  }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  res.end(readFileSync(f))
}).listen(8976)
const BASE = 'http://localhost:8976'
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
async function player() {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'allow' })
  await ctx.addInitScript(t => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 99, heartsDay: t, doneNodes: ['select-1', 'select-2'], lessonDays: [t], reinforce: {} })) }, today)
  const p = await ctx.newPage()
  return { ctx, p }
}
const settle = async p => { await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(700) }
const errShown = p => p.locator('.err-screen').count()
// one screen from the path; true = it opened, false = "משהו השתבש"
async function open(p, which, { reload = true } = {}) {
  if (reload) { await p.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {}); await settle(p) }
  else { await p.locator('.tab-btn', { hasText: 'מסלול' }).first().click().catch(() => {}); await p.waitForTimeout(300) }
  const ok = { table: '.game-screen', hands: 'text=התחל שיעור', daily: 'text=/אתגר היום ·/' }[which]
  const go = async () => {
    if (which === 'table') { await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.getByText(/שב לשולחן|חזור לשולחן/).first().click({ timeout: 6000 }) }
    if (which === 'hands') { await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.locator('.tool-btn', { hasText: 'ידיים מלאות' }).click({ timeout: 6000 }); await p.locator('.hands-node').first().click({ timeout: 6000 }) }
    if (which === 'daily') { await p.locator('.hs-pill.today-btn').first().click(); await p.locator('.daily-go').click({ timeout: 6000 }) }
  }
  try { await go() } catch { /* a reload in the middle (the recovery) — try once more */ await settle(p); if (!(await errShown(p))) await go().catch(() => {}) }
  // the recovery may reload the page by itself once: give it time, then look again
  for (let k = 0; k < 20; k++) {
    if (await p.locator(ok).count()) return true
    if (await errShown(p)) { await p.waitForTimeout(1500); if (await errShown(p)) return false }
    await p.waitForTimeout(300)
    if (k === 10 && !(await p.locator(ok).count()) && !(await errShown(p))) { await settle(p); await go().catch(() => {}) }
  }
  return !!(await p.locator(ok).count())
}
const SCREENS = ['table', 'daily', 'hands']
try {
  // ---------- A. the old build + the same-name deploy: stuck ----------
  const { ctx, p } = await player()
  root = OLD_DIR
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload({ waitUntil: 'networkidle' }); await settle(p)
  assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'the old worker controls the page')
  for (const s of SCREENS) assert.ok(await open(p, s), `old build: ${s} opens`)
  assert.ok((await p.evaluate(() => caches.keys())).includes('pokerbear-v1'), 'old cache in use')
  root = OLD2_DIR
  let stuck = 0
  for (const s of SCREENS) if (!(await open(p, s))) stuck++
  const msg = await p.evaluate(() => localStorage.getItem('poker-coach-last-error-v1') ?? '')
  // "לרענן" on the old error screen, then a reload: still the error
  if (await errShown(p)) { await p.locator('.err-screen button', { hasText: 'לרענן' }).click().catch(() => {}); await settle(p) }
  const stillStuck = !(await open(p, 'table'))
  console.log(`A. old build, same-name deploy: ${stuck}/3 screens crashed${/does not provide an export/.test(msg) ? ' ("does not provide an export named …")' : ''}; after "לרענן" + reload still stuck: ${stillStuck ? 'yes' : 'no'}`)
  assert.ok(stuck > 0 && stillStuck, 'the bug is reproduced (otherwise this test proves nothing)')

  // ---------- B. this round is deployed: the stuck player comes back, nothing cleared by hand ----------
  root = NEW_DIR
  const results = {}
  for (const s of SCREENS) {
    results[s] = 0
    for (let i = 0; i < 5; i++) if (await open(p, s)) results[s]++
  }
  const keys = await p.evaluate(() => caches.keys())
  console.log(`B. after this build is deployed (same player, nothing cleared): ${SCREENS.map(s => `${s} ${results[s]}/5`).join(', ')}; caches now: ${keys.join(', ') || '(none)'}`)
  for (const s of SCREENS) assert.equal(results[s], 5, `${s} opens 5/5 after the fix is deployed`)
  assert.ok(!keys.includes('pokerbear-v1'), 'the old cache is gone')
  const g = await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')))
  assert.deepEqual(g.doneNodes.slice(0, 2), ['select-1', 'select-2'], 'progress kept')
  await ctx.close()

  // ---------- C. a deploy while the app is open (this build → another build of it) ----------
  {
    const { ctx, p } = await player()
    root = NEW_DIR
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload({ waitUntil: 'networkidle' }); await settle(p)
    for (const s of SCREENS) assert.ok(await open(p, s), `new build: ${s} opens`)
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p)
    root = NEW2_DIR // deployed while the page is open: the open page's file names are gone now
    const r = {}
    for (const s of SCREENS) { r[s] = 0; for (let i = 0; i < 5; i++) { if (await open(p, s, { reload: !(s === SCREENS[0] && i === 0) })) r[s]++; else console.log(`  C miss: ${s} #${i + 1}, error screen: ${await errShown(p)}, url ${p.url()}, last error: ${(await p.evaluate(() => localStorage.getItem('poker-coach-last-error-v1')))?.slice(0, 160)}`) } }
    console.log(`C. deploy while the app is open: ${SCREENS.map(s => `${s} ${r[s]}/5`).join(', ')}`)
    for (const s of SCREENS) assert.equal(r[s], 5, `${s} 5/5 after a deploy under an open page`)
    await ctx.close()
  }
  console.log('\ndeploy-sw: all passed')
} finally {
  await browser.close(); server.close()
}
