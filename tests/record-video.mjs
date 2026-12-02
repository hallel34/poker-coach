// Records a ~60 s screen video of a full exercise lesson at 390×844 (acceptance): the swipe
// decision, the cards, the sheets, a deliberate miss and its retry, the combo, the lesson end,
// and the path with the next lesson opening. Output: docs/interactive/lesson-60s.webm
// PW_CORE / CHROME as smoke-v6; serves dist on 8964.
import { spawn } from 'node:child_process'
import { renameSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
const { chromium } = await import(process.env.PW_CORE)
const { answer } = await import(new URL('./ex-driver.mjs', import.meta.url))
const ROOT = new URL('..', import.meta.url).pathname
const TMP = '/tmp/pb-video'; rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true })
const server = spawn('python3', ['-m', 'http.server', '8964', '-d', `${ROOT}dist`], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const b = await chromium.launch({ executablePath: process.env.CHROME })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, recordVideo: { dir: TMP, size: { width: 390, height: 844 } } })
await ctx.addInitScript(() => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's50', dismissedSetup: true })); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })) })
const p = await ctx.newPage()
const t0 = Date.now()
await p.goto('http://localhost:8964/', { waitUntil: 'networkidle' })
await p.waitForTimeout(1200)
await p.locator('.continue-btn').click()
await p.locator('.ex-screen').waitFor()
for (let i = 0; i < 40 && !(await p.locator('.ex-screen.end').count()); i++) {
  await p.waitForTimeout(900)
  await answer(p, i !== 1) // the second card is a deliberate miss: it comes back at the end
  await p.waitForTimeout(400)
  await p.locator('.ex-main').click()
  await p.waitForTimeout(i === 1 ? 2200 : 1300)
  if (i === 1) { await p.locator('.ex-why-btn').click().catch(() => {}); await p.waitForTimeout(1200) }
  await p.locator('.ex-main').click()
}
await p.waitForTimeout(2600)
await p.locator('.end-actions .big-btn').click(); await p.waitForTimeout(2000)
await p.locator('.end-actions .big-btn').click(); await p.waitForTimeout(2200)
await p.locator('.end-actions .big-btn').first().click()
await p.waitForTimeout(3500)
const secs = Math.round((Date.now() - t0) / 1000)
await ctx.close(); await b.close(); server.kill()
const f = readdirSync(TMP).find(x => x.endsWith('.webm'))
mkdirSync(`${ROOT}docs/interactive`, { recursive: true })
renameSync(`${TMP}/${f}`, `${ROOT}docs/interactive/lesson-60s.webm`)
console.log(`video: docs/interactive/lesson-60s.webm (${secs} s)`)
