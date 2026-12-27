// Every tab opens at its top, whatever was scrolled before; back returns to the place the player left.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const { chromium } = await import(process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs')
const server = spawn('python3', ['-m', 'http.server', '8957', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 560 } }), errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.addInitScript(() => {
    if (localStorage.getItem('poker-coach-intro-v1')) return
    const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
    put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
    put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })
    put('poker-coach-game-v1', { xp: 620, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })
  })
  await page.goto('http://localhost:8957/', { waitUntil: 'networkidle' }); await page.locator('.pnode').first().waitFor()
  const y = () => page.evaluate(() => Math.round(scrollY)), settle = () => page.waitForTimeout(500)
  const down = async n => { await page.evaluate(v => window.scrollTo(0, v), n); await settle(); return y() }
  const open = { 'מסלול': '.pnode', 'תרגול מהיר': 'h1.page', 'שולחן': '.pro-entry', 'זירה': '.ar-hero', 'כלים': '.tool-list' }
  const go = async t => { await page.locator('.tab-btn', { hasText: t }).click(); await page.locator(open[t]).first().waitFor(); await settle() }
  const bad = []
  // the path is the longest screen, so every other tab is opened from it
  for (const t of ['תרגול מהיר', 'שולחן', 'זירה', 'כלים']) {
    await go('מסלול'); assert.ok(await down(900) > 600, 'the path scrolls'); await go(t); if (await y() !== 0) bad.push(`${t} opened at ${await y()}`)
  }
  await go('זירה'); assert.ok(await down(300) > 100); await go('כלים'); if (await y() !== 0) bad.push(`tools after the arena at ${await y()}`)
  // an inner screen opens at its top, and back (the phone's button) returns to the same place in the list
  const at = await down(200); assert.ok(at > 50, 'the tools list scrolls')
  await page.locator('button.tool-btn').nth(4).click(); await page.waitForFunction(() => !document.querySelector('.tool-list')); await settle()
  if (await y() !== 0) bad.push(`inner screen opened at ${await y()}`)
  await page.goBack(); await page.locator('.tool-list').waitFor(); await settle(); if (Math.abs(await y() - at) > 2) bad.push(`back to ${await y()} instead of ${at}`)
  // a tab from inside an inner screen: the history steps back, the browser must not bring the old scroll with it
  await go('מסלול'); await down(900); await page.locator('header button').first().scrollIntoViewIfNeeded(); await down(900)
  await page.evaluate(() => document.querySelector('.friday-entry').click()); await page.waitForFunction(() => !document.querySelector('.pnode')); await settle()
  if (await y() !== 0) bad.push(`friday opened at ${await y()}`)
  await go('כלים'); if (await y() !== 0) bad.push(`a tab from an inner screen at ${await y()}`)
  assert.deepEqual(bad, []); assert.deepEqual(errors, []); console.log('smoke-scroll: OK')
} finally { await browser.close(); server.kill() }
