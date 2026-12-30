// The bugs from three phone pictures (2026-12-30), at 360, 390 and 412:
//  - daily challenge: every answer can be scrolled fully above the tab bar, and nothing shows through the bar
//  - zero hearts: the bear does not touch the "get a heart back" bar or the question's text
//  - a disabled "check" button has no gold edge
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const { chromium } = await import(process.env.PW_CORE ?? 'playwright-core')
const { dailySpot } = await import('/tmp/pokertest/daily.js')
const PORT = process.env.PORT ?? '8971'
const srv = spawn('python3', ['-m', 'http.server', PORT, '-d', 'dist'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 900))
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
let day = new Date(); day.setHours(12, 0, 0, 0)
for (let i = 0; i < 3000 && dailySpot(key(day)).id !== 'e20'; i++) day = new Date(day.getTime() + 864e5)
assert.equal(dailySpot(key(day)).id, 'e20')
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const open = async (width, hearts, when) => {
  const c = await b.newContext({ viewport: { width, height: 719 }, serviceWorkers: 'block' }), p = await c.newPage()
  p.setDefaultTimeout(8000)
  if (when) await p.clock.setFixedTime(when)
  const t = key(when ?? new Date())
  await c.addInitScript(([h, t]) => {
    const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
    put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's50', dismissedSetup: true })
    put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })
    put('poker-coach-game-v1', { xp: 620, hearts: h, heartsDay: t, heartsAt: Date.now(), doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })
  }, [hearts, t])
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await p.locator('.pnode').first().waitFor(); await p.waitForTimeout(500)
  for (let i = 0; i < 4 && await p.locator('.celebrate, .cel-card, [role=dialog]').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(350) }
  return p
}
const hit = (a, b) => a && b && a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1
const one = async w => {
  const p = await open(w, 5, day)
  const stake = await p.locator('.topbar .logo-stake').boundingBox()
  assert.ok(stake.height < 40, `${w}: the stake line is ${stake.height}px high, more than two lines`)
  await p.locator('.today-btn').click(); await p.locator('button', { hasText: 'לאתגר של היום' }).click()
  const answers = p.locator('button', { hasText: /^(קיפול|קריאה — ₪3\.50|העלאה ל־₪12)$/ })
  await answers.first().waitFor(); assert.equal(await answers.count(), 3)
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(300)
  const bar = await p.locator('.tabbar').boundingBox(), last = await answers.last().boundingBox()
  assert.ok(last.y + last.height <= bar.y, `${w}: the last answer ends at ${last.y + last.height}, the tab bar starts at ${bar.y}`)
  assert.match(await p.locator('.tabbar').evaluate(e => getComputedStyle(e).backgroundColor), /^rgb\(/, 'the tab bar is see-through')
  await p.context().close()
  const q = await open(w, 0)
  await q.locator('.continue-btn').first().click(); await q.locator('.ex-mode-bar').waitFor(); await q.waitForTimeout(500)
  const box = s => q.locator(s).first().boundingBox(), bear = await box('.ex-mascot')
  assert.ok(bear, 'no bear')
  assert.ok(!hit(bear, await box('.ex-mode-bar')), `${w}: the bear is on the heart bar`)
  const lines = await q.evaluate(() => ['.ex-kind', '.ex-prompt'].flatMap(s => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return [...r.getClientRects()].map(x => ({ x: x.x, y: x.y, width: x.width, height: x.height })) }))
  assert.ok(lines.length && !lines.some(l => hit(bear, l)), `${w}: the bear is on the question's text`)
  const shadow = () => q.locator('.ex-main').evaluate(e => getComputedStyle(e).boxShadow)
  if (await q.locator('.ex-main[disabled]').count()) assert.doesNotMatch(await shadow(), /111, 79, 28|217, 173, 85, 0\.55/, 'gold edge on a disabled button')
  else throw new Error('the check button should start disabled')
  await q.context().close()
  console.log(`ok  ${w}: answers above the bar, bear clear of the text, plain disabled button`)
}
let code = 0
try { await Promise.all([360, 390, 412].map(one)) } catch (e) { console.error(e); code = 1 } finally { await b.close(); srv.kill() }
process.exit(code)
