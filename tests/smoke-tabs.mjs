// Every tab and every tool screen opens (they load lazily), no console errors,
// no horizontal scroll at 320 px. PW_CORE / CHROME as smoke-v6; serves dist on 8952.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const server = spawn('python3', ['-m', 'http.server', '8952', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 } })
  const errors = []
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }); page.on('pageerror', e => errors.push(String(e)))
  await page.goto('http://localhost:8952/', { waitUntil: 'networkidle' })
  const noScroll = async where => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal scroll on ${where}`)
  for (const [tab, sel] of [['תרגול מהיר', 'h1.page'], ['שולחן', 'text=שב לשולחן'], ['כלים', '.tool-list']]) {
    await page.locator('.tab-btn', { hasText: tab }).click(); await page.locator(sel).first().waitFor({ timeout: 8000 }); await noScroll(tab)
  }
  const tools = await page.locator('button.tool-btn').allInnerTexts()
  for (const name of tools) {
    await page.locator('.tab-btn', { hasText: 'כלים' }).click(); await page.locator('.tool-list').waitFor()
    await page.locator('button.tool-btn', { hasText: name.split('\n')[0] }).click()
    await page.waitForFunction(() => !document.querySelector('.screen-loading') && !document.querySelector('.tool-list'), null, { timeout: 8000 })
    await noScroll(name.split('\n')[0])
  }
  // PokerNash card (brief task 6): opens in a new tab, the app stays where it was
  await page.locator('.tab-btn', { hasText: 'כלים' }).click(); await page.locator('.tool-list').waitFor()
  const nash = page.locator('a.tool-ext')
  assert.equal(await nash.getAttribute('href'), 'https://pokernash.surge.sh')
  assert.equal(await nash.getAttribute('target'), '_blank'); assert.match(await nash.getAttribute('rel'), /noopener/)
  await page.context().route('https://pokernash.surge.sh/**', r => r.fulfill({ status: 200, body: 'ok' }))
  const [popup] = await Promise.all([page.waitForEvent('popup'), nash.click()])
  await popup.close()
  assert.ok(await page.locator('.tool-list').isVisible(), 'the app stays on the tools screen')
  console.log('✓ PokerNash link opens in a new tab; the app keeps its state')
  await page.locator('.tab-btn', { hasText: 'מסלול' }).click(); await page.locator('.pnode').first().waitFor()
  assert.deepEqual(errors, [], 'no console errors')
  console.log(`✓ 4 tabs + ${tools.length} tool screens open at 320 px, no console errors, no horizontal scroll`)
  console.log('SMOKE TABS OK')
} finally { await browser.close(); server.kill() }
