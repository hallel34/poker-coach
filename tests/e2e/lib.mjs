// The e2e harness (final round, stage 0): one phone (390×844, he-IL), a static server whose folder can be
// swapped (a deploy), a listener for page errors and console errors on every page (any one = a failure),
// "משהו השתבש" = a failure, and screenshots in tests/e2e/screenshots.
import http from 'node:http'
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = dirname(fileURLToPath(import.meta.url))
export const ROOT = join(HERE, '..', '..')
export const SHOTS = join(HERE, 'screenshots')
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
export const DIST = process.env.DIST_DIR ?? join(ROOT, 'dist')
export const PHONE = { viewport: { width: 390, height: 844 }, locale: 'he-IL', deviceScaleFactor: 1, hasTouch: false }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain' }
// a static server for `dir()` — the folder is read on every request, so a test can "deploy" another build
// missing(path): what the server sends for a file that is not in the folder (default: the folder's
// index.html, like a host's SPA fallback) — a test can send a cut script there (a deploy's old file)
export function serve(dir, port, { missing = null } = {}) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    let file = join(dir(), decodeURIComponent(url.pathname))
    const alt = missing && !existsSync(file) ? missing(url.pathname) : null
    if (alt) { res.writeHead(200, { 'content-type': alt.type, 'content-length': Buffer.byteLength(alt.body), 'cache-control': 'max-age=3600' }); res.end(alt.body); return }
    if (!existsSync(file) || statSync(file).isDirectory()) file = existsSync(join(file, 'index.html')) ? join(file, 'index.html') : join(dir(), 'index.html')
    if (!existsSync(file)) { res.writeHead(404); res.end(); return }
    const body = readFileSync(file)
    const cache = /\/(sw\.js|index\.html)$/.test(file) || file.endsWith('/') ? 'no-cache' : 'max-age=3600'
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': cache })
    res.end(body)
  })
  return new Promise(r => server.listen(port, () => r({ base: `http://localhost:${port}`, close: () => new Promise(c => server.close(c)) })))
}

let browser = null
export async function launch() {
  const { chromium } = await import(PW_CORE)
  browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
  return browser
}
export const closeBrowser = () => browser?.close()

// every error a page writes is collected here; a spec fails if any is left at the end
export const pageErrors = []
const BENIGN = [/Service Worker registration blocked/i]
export function watch(page, tag) {
  page.on('pageerror', e => pageErrors.push(`[${tag}] pageerror: ${String(e.message ?? e).split('\n')[0]}`))
  page.on('console', m => { if (m.type() === 'error' && !BENIGN.some(r => r.test(m.text()))) pageErrors.push(`[${tag}] console.error: ${m.text().slice(0, Number(process.env.ERR_LEN ?? 300))}`) })
  return page
}
// a fresh phone. init(localStorage) runs before the app on the first load only (a marker key keeps it once).
// quiet: errors are collected in page.__errors instead of failing the suite (a test that breaks a file on purpose)
// storageState: open a new context with a saved one (a new tab after the browser was closed)
export async function phone({ sw = false, init = null, tag = 'page', quiet = false, storageState } = {}) {
  const ctx = await browser.newContext({ ...PHONE, serviceWorkers: sw ? 'allow' : 'block', ...(storageState ? { storageState } : {}) })
  if (init) await ctx.addInitScript(([src]) => { if (localStorage.getItem('e2e-init')) return; localStorage.setItem('e2e-init', '1'); (0, eval)(src)() }, [`(${init})`])
  const raw = await ctx.newPage()
  if (quiet) { raw.__errors = []; raw.on('pageerror', e => raw.__errors.push(`pageerror: ${e.message}`)); raw.on('console', m => { if (m.type() === 'error') raw.__errors.push(`console: ${m.text().slice(0, 200)}`) }) }
  const page = quiet ? raw : watch(raw, tag)
  return { ctx, page }
}
// two builds of this code with different BUILD ids, made once per e2e run (PERSIST_BUILDS) — a deploy
export async function twoBuilds() {
  const { execFileSync } = await import('node:child_process')
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const base = process.env.PERSIST_BUILDS ?? mkdtempSync(join(tmpdir(), 'pb-builds-'))
  const A = join(base, 'a'), B = join(base, 'b')
  for (const [dir, id] of [[A, 'e2ebuilda'], [B, 'e2ebuildb']]) {
    if (existsSync(join(dir, 'index.html')) && process.env.PERSIST_BUILDS) continue
    execFileSync('npx', ['vite', 'build', '--outDir', dir, '--emptyOutDir'], { cwd: ROOT, env: { ...process.env, BUILD_ID: id }, stdio: 'ignore' })
  }
  return { A, B }
}
// a build's chunk file name for a screen ("SpeedRound" → "/assets/SpeedRound-xxxx-e2ebuilda.js")
export async function chunkOf(dir, name) {
  const { readdirSync } = await import('node:fs')
  const f = readdirSync(join(dir, 'assets')).find(x => x.startsWith(`${name}-`) && x.endsWith('.js'))
  return f ? `/assets/${f}` : null
}
// the debug panel ("התקלה האחרונה") and the build id, from הגדרות
export async function settingsPanel(page, base) {
  await home(page, base)
  await page.locator('.tab-btn', { hasText: 'כלים' }).click()
  await page.locator('.tool-btn', { hasText: 'הגדרות' }).click()
  const diag = await page.locator('[data-testid="storage-diag"]').innerText({ timeout: 8000 })
  const panel = await page.locator('.last-error').count() ? await page.locator('.last-error').innerText() : ''
  return { build: (diag.match(/BUILD (\S+)/) ?? [])[1], panel }
}
export async function noCrashScreen(page, where) {
  const n = await page.locator('text=משהו השתבש').count()
  if (n) throw new Error(`"משהו השתבש" on screen at ${where}`)
}
export async function shot(page, name) {
  mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: join(SHOTS, `${name}.png`) }).catch(() => {})
}

// a spec file: named steps, each one a pass or a failure with its message; errors from pages fail the spec
export function suite(name) {
  const results = []
  return {
    async step(label, fn) {
      const t0 = Date.now()
      try { await fn(); results.push({ label, ok: true }); console.log(`  ✓ ${label} (${((Date.now() - t0) / 1000).toFixed(1)}s)`) } catch (e) {
        results.push({ label, ok: false }); console.log(`  ✗ ${label}: ${String(e.message ?? e).split('\n').slice(0, 12).join('\n    ')}`)
      }
    },
    done() {
      if (pageErrors.length) { results.push({ label: 'no page errors', ok: false }); console.log(`  ✗ no-crash: ${pageErrors.length} page/console errors:\n    ${[...new Set(pageErrors)].slice(0, 15).join('\n    ')}`) }
      const bad = results.filter(r => !r.ok)
      console.log(`${bad.length ? '✗' : '✓'} ${name}: ${results.length - bad.length}/${results.length} passed`)
      return bad.length ? 1 : 0
    },
  }
}

// onboarding: the level card ("אף פעם לא שיחקתי" = 0, "שיחקתי כמה פעמים" = 1, "משחק באופן קבוע" = 2),
// then the stake card (₪50 / ₪100 / ₪200, or "אחר כך")
export async function onboard(page, { level = 1, stake = null } = {}) {
  await page.locator('.level-opt').nth(level).click()
  await page.waitForTimeout(300)
  if (stake) {
    await page.locator('.setup-card .stake-opt', { hasText: `₪${stake}` }).first().click()
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(600)
  } else if (await page.locator('.setup-card .setup-later').count()) {
    await page.locator('.setup-card .setup-later').click(); await page.waitForTimeout(300)
  }
}
// a deploy swaps the service worker and the app reloads itself once (round 11: one automatic reload per
// build). When that reload lands during goto, Chrome reports the first navigation as ERR_ABORTED: that is
// the app's own reload, not a failure — wait until the reloaded page settles (anything else still throws)
export const home = async (page, base) => {
  try { await page.goto(base + '/', { waitUntil: 'networkidle' }) } catch (e) {
    if (!/ERR_ABORTED|interrupted by another navigation|frame was detached/i.test(String(e?.message))) throw e
    await page.waitForLoadState('networkidle')
  }
  await page.waitForTimeout(400)
}
export const ls = (page, k) => page.evaluate(k => localStorage.getItem(k), k)
export const game = async page => JSON.parse((await ls(page, 'poker-coach-game-v1')) ?? '{}')
