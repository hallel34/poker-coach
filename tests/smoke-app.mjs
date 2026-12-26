// The store app's web part (dist-app, `npm run build:app`), in the browser at 360 px:
//  - nothing is sent anywhere: no request leaves the app on any main screen (the Data safety form says so)
//  - no account card, no friends' weekly table, no settle-up link, no service worker
//  - the privacy page opens from "כלים", fits the screen and leads back
//  - no friends' group (its links open in the browser), and shared results carry the public address
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const { chromium } = await import(PW_CORE)
const PORT = 8971, BASE = `http://localhost:${PORT}`
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', new URL('../dist-app', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] })
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } })
  await ctx.addInitScript(() => {
    if (localStorage.getItem('x')) return
    const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
    put('x', '1'); put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
    put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })
    put('poker-coach-game-v1', { xp: 620, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })
  })
  const p = await ctx.newPage(), out = [], errors = []
  p.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(BASE)) out.push(r.url()) }); p.on('pageerror', e => errors.push(e.message))
  const text = () => p.evaluate(() => document.body.innerText)
  const wide = async w => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `sideways scroll: ${w}`)
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  for (const tab of ['תרגול', 'שולחן', 'זירה', 'כלים', 'מסלול']) {
    await p.locator('.tab-btn', { hasText: tab }).click(); await p.waitForTimeout(500); await wide(tab)
    assert.equal(await p.locator('.account-card, .league-card, a[href*="pokernash"]').count(), 0, `${tab}: something of the website only`)
    assert.ok(!/החשבון שלי|כניסה עם Google/.test(await text()), `${tab}: account text`)
  }
  await p.locator('.friday-entry').click(); await p.locator('.fr-tile').first().waitFor()
  assert.equal(await p.locator('.fr-tile', { hasText: 'קבוצ' }).count(), 0, 'the friends group is on the website only')
  // shared results carry the public address
  const js = await p.evaluate(async () => (await Promise.all([...document.querySelectorAll('script[src], link[rel=modulepreload]')].map(x => fetch(x.src || x.href).then(r => r.text())))).join(''))
  assert.ok(js.includes('https://poker-coach-hallels-projects-79be8cfa.vercel.app'), 'the public address for shared results is missing')
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.locator('.tab-btn', { hasText: 'כלים' }).click()
  await p.locator('a[href="/privacy.html"]').click(); await p.locator('h1', { hasText: 'מדיניות פרטיות' }).waitFor(); await wide('privacy')
  await p.locator('.back').click(); await p.locator('.tab-btn').first().waitFor()
  assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0, 'a service worker')
  assert.deepEqual(out, [], 'requests that left the app'); assert.deepEqual(errors, [], 'page errors')
  console.log(`smoke-app: OK (0 outside requests)`)
} finally { await browser.close(); server.kill() }
