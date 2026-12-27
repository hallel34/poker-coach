// A new player's first look at the table and the arena: the four players and the three cups are shown, the
// button is above the tabs, the seat tags are readable (12px) and nothing is cut. Run after `npx vite build`.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const server = spawn('python3', ['-m', 'http.server', '8971', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
try {
  for (const [w, h] of [[360, 640], [390, 844], [1280, 800]]) {
    const tag = `${w}x${h}`, ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }), p = await ctx.newPage()
    await ctx.addInitScript(() => localStorage.setItem('poker-coach-intro-v1', 'seen'))
    await p.goto('http://localhost:8971/', { waitUntil: 'networkidle' })
    const flat = async what => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag} ${what}: no horizontal scroll`)
    await p.locator('.tab-btn', { hasText: 'זירה' }).click(); await p.locator('.ar-locked').waitFor()
    assert.equal(await p.locator('.ar-locked .ar-cup.soon').count(), 3, `${tag}: the three cups are shown before the first lesson`); await flat('arena')
    await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.locator('.lobby-table').waitFor()
    assert.equal(await p.locator('.lb-seat img').evaluateAll(l => l.filter(i => i.complete && i.naturalWidth > 0).length), 4, `${tag}: four faces at the table`)
    const sit = await p.getByRole('button', { name: 'שב לשולחן' }).boundingBox(), nav = await p.locator('.tabbar').boundingBox()
    assert.ok(nav.y < h / 2 || sit.y + sit.height <= nav.y, `${tag}: the button is above the tabs (${Math.round(sit.y + sit.height)} / ${Math.round(nav.y)})`); await flat('lobby')
    await p.getByRole('button', { name: 'שב לשולחן' }).click(); await p.locator('.gt-pos').first().waitFor()
    const bad = await p.locator('.gt-pos, .gt-hud').evaluateAll(l => l.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth || e.scrollWidth > e.clientWidth + 1 || (e.matches('.gt-pos') && parseFloat(getComputedStyle(e).fontSize) < 12)) }).map(e => e.textContent))
    assert.deepEqual(bad, [], `${tag}: seat tags are 12px and not cut`); await ctx.close()
  }
  console.log('smoke-lobby: OK (360x640, 390x844, 1280x800)')
} finally { await b.close(); server.kill() }
