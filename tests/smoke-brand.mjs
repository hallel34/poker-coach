// PokerBear brand: page metadata, icons, manifest, the logo's accessible name, the
// loading screen, and no old product name on any screen. PW_CORE / CHROME as
// smoke-v6; serves dist on 8956.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8956'
const server = spawn('python3', ['-m', 'http.server', '8956', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  // the loading screen is in the HTML itself (before any script runs)
  const raw = await (await page.request.get(`${BASE}/`)).text()
  assert.ok(raw.includes('pk-splash') && raw.includes('PokerBear · משחקים חכם'), 'loading screen in index.html (Hebrew)')
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  assert.equal(await page.locator('.pk-splash').count(), 0, 'loading screen replaced by the app')
  assert.equal(await page.title(), 'PokerBear — Play Smart. Think Deep.')
  const meta = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[name], meta[property]')].map(m => [m.getAttribute('name') ?? m.getAttribute('property'), m.content])))
  assert.ok(meta.description?.startsWith('PokerBear'), 'meta description')
  assert.equal(meta['theme-color'], '#073B2E'); assert.equal(meta['og:title'], 'PokerBear — Play Smart. Think Deep.'); assert.equal(meta['og:image'], '/og-image.jpg')
  // icons + manifest are served and have the right sizes
  const links = await page.$$eval('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]', ls => ls.map(l => l.getAttribute('href')))
  const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json()
  assert.equal(manifest.short_name, 'PokerBear'); assert.equal(manifest.theme_color, '#073B2E')
  for (const src of [...links, ...manifest.icons.map(i => i.src), '/og-image.jpg']) assert.equal((await page.request.get(BASE + src)).status(), 200, `${src} served`)
  const dims = await page.evaluate(async srcs => Promise.all(srcs.map(s => new Promise(r => { const i = new Image(); i.onload = () => r([s, i.naturalWidth, i.naturalHeight]); i.onerror = () => r([s, 0, 0]); i.src = s }))), ['/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon-32.png', '/og-image.jpg'])
  assert.equal((await page.request.get(`${BASE}/icon.svg`)).status(), 404, 'the old spade SVG icon is gone')
  assert.deepEqual(dims.map(d => d.slice(1)), [[192, 192], [512, 512], [512, 512], [180, 180], [32, 32], [1200, 630]])
  console.log(`✓ title, description, Open Graph, theme colour; ${links.length} icon links + ${manifest.icons.length} manifest icons served at the right sizes; loading screen`)
  // the logo is the SVG lockup with an accessible name (no glyph logo)
  assert.equal(await page.locator('.topbar [role="img"][aria-label="PokerBear"] svg').count(), 1, 'header: wordmark as SVG outlines')
  assert.ok(await page.locator('.topbar [role="img"][aria-label="PokerBear"] img.pokio-mark').evaluate(i => i.complete && i.naturalWidth > 0), 'header: the bear-head mark loads')
  // no old product name on any screen
  const seen = []
  const check = async where => { const t = await page.locator('body').innerText(); assert.ok(!/מאמן הפוקר|Poker Coach|POKIO/i.test(t), `old name on ${where}`); seen.push(where) }
  await check('home')
  for (const tab of ['תרגול מהיר', 'שולחן', 'כלים']) { await page.locator('.tab-btn', { hasText: tab }).click(); await page.waitForTimeout(600); await check(tab) }
  for (const tool of await page.locator('button.tool-btn').allInnerTexts()) {
    await page.locator('.tab-btn', { hasText: 'כלים' }).click(); await page.locator('button.tool-btn', { hasText: tool.split('\n')[0] }).click(); await page.waitForTimeout(500); await check(tool.split('\n')[0])
  }
  await page.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await page.waitForTimeout(400); await check('profile')
  // brand guide v2: League and Hall of Fame are reserved until those features exist; Player Card awaits confirmation
  for (const h of ['Player Card', 'PokerBear League', 'Hall of Fame']) assert.equal(await page.getByText(h, { exact: true }).count(), 0, `reserved name ${h} not shown`)
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await check('home (minimal)')
  await page.locator('.level-opt', { hasText: 'שיחקתי כמה פעמים' }).click(); await page.locator('.setup-later').click() // finish onboarding → "today"
  await page.locator('.today-btn').click(); await page.locator('.today').waitFor(); await check('today')
  for (const h of ['משימות יומיות', 'אתגרי פוקר', 'המאמן של PokerBear']) assert.ok(await page.getByText(h, { exact: true }).count() > 0, `"today" shows ${h}`)
  for (const h of ['Player Card', 'PokerBear League', 'Hall of Fame']) assert.equal(await page.getByText(h, { exact: true }).count(), 0, `reserved name ${h} not on "today"`)
  console.log(`✓ PokerBear naming on ${seen.length} screens, no old name; branded sections present, reserved names absent`)
  // bear renders load (decoded, transparent WebP) where they are used; the header mark is the head render
  const spades = await page.$$eval('img.mascot-char', ims => ims.map(i => [i.complete && i.naturalWidth > 0, i.getAttribute('src')]))
  assert.ok(spades.length > 0 && spades.every(([ok]) => ok), `bear images: ${JSON.stringify(spades)}`)
  assert.equal(await page.locator('.topbar .pokio-mark').count(), 1)
  // first-launch intro: plays on #intro, skippable, then the app
  await page.goto(`${BASE}/#intro`); await page.reload({ waitUntil: 'networkidle' }) // a hash change alone does not reload
  await page.locator('.mo-intro').waitFor()
  assert.ok(await page.locator('.mo-intro .pokio-emblem').isVisible() && (await page.locator('.mo-intro').innerText()).includes('משחקים חכם') && !(await page.locator('.mo-intro').innerText()).includes('PokerBear ·') && (await page.locator('.mo-intro').getAttribute('aria-label')) === 'PokerBear · משחקים חכם')
  assert.equal(await page.locator('.mo-skip').count(), 0, 'no "דלג" on the splash (round 3) — a tap still ends it')
  await page.locator('.mo-intro').click()
  await page.locator('.mo-intro').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => localStorage.getItem('poker-coach-intro-v1')), 'seen')
  console.log(`✓ bear renders (${spades.length} on screen), head mark in the header, intro plays and skips`)
  assert.deepEqual(errors, [])
  console.log('SMOKE BRAND OK')
} finally { await browser.close(); server.kill() }
