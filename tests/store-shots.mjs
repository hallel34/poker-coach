// 8 store screenshots (1080×1920): a big question headline and a subtitle on a paper strip,
// over a real screen of the app. Writes docs/store/shot-1.png … shot-8.png. Run after a build.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8966'
const OUT = new URL('../docs/store/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const server = spawn('python3', ['-m', 'http.server', '8966', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const ago = d => new Date(Date.now() - d * 864e5).toISOString()
const SHOTS = [
  ['מי באמת מנצח בערב שישי?', 'שישה חבר׳ה, וכלל אחד נגד כל אחד מהם'],
  ['רון משלם על הכל. מה עושים?', 'לא מבלפים אותו. מהמרים בעצמך עם יד טובה'],
  ['עשר ידיים מול רון', 'מנצחים בהחלטות נכונות, לא בצ׳יפים'],
  ['יד אחת ביום, מול כל הקבוצה', 'אותם קלפים לכולם, ניסיון אחד'],
  ['מה היה המהלך הכי טוב?', 'ציון החלטות מ־0 עד 100, והכלל מהשיעור'],
  ['שולחים קישור לחבר׳ה', 'טבלה שבועית לקבוצה. בלי הרשמה ובלי שרת'],
  ['מי צדק? ראש בראש', 'שניים על טלפון אחד, אותה יד, בלי להציץ'],
  ['כלל אחד בכל פעם', 'בלי הרשמה, בלי פרסומות, בלי רכישות'],
]
const group = { code: '4821', day: 5, me: 'מיכל', results: [['מיכל', 92], ['יונתן', 75], ['רז', 67], ['נועה', 58], ['איתי', 50], ['דנה', 33]].map(([n, s], i) => ({ n, d: today, s, c: [0] })) }
const seed = {
  'poker-coach-intro-v1': 'seen',
  'poker-coach-prefs-v1': JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' }),
  'poker-coach-settings-v1': JSON.stringify({ stakes: 's100', dismissedSetup: true }),
  'poker-coach-game-v1': JSON.stringify({ xp: 260, hearts: 5, heartsDay: today, doneNodes: ['select-1', 'select-2'], lessonDays: [today], reinforce: {} }),
  'pokerbear-friday-ladder-v1': JSON.stringify({ dani: { best: 90, tries: 1, beatAt: ago(3) } }),
  'pokerbear-friday-group-v1': JSON.stringify(group),
}
const ctx = await browser.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 3 })
await ctx.addInitScript(s => { if (sessionStorage.getItem('x')) return; sessionStorage.setItem('x', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) }, seed)
const p = await ctx.newPage()
const shots = []
const snap = async () => { await p.waitForTimeout(500); shots.push(await p.screenshot()) }
const friday = async () => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(400); await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor() }
try {
  await friday(); await p.locator('h2.fr-h2').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, -60)); await snap() // 1 the path
  await p.locator('.fr-step.s-open .fr-step-btn').click(); await p.locator('.fr-intro-card').waitFor(); await snap() // 2 Ron
  await p.getByText(/מתיישבים מול/).click(); await p.locator('.game-screen').waitFor()
  for (let k = 0; k < 40; k++) { // 3 a flop at the table
    if (/· (פלופ|טרן)$/.test(await p.locator('.gt-title').innerText()) && await p.locator('.gt-dock .actions button').count()) break
    const next = p.locator('.actions button.raise', { hasText: 'יד הבאה' }); if (await next.count()) { await next.click(); continue }
    const b = p.locator('.gt-dock .actions button.call, .gt-dock .actions button.check').first(); if (await b.count()) await b.click()
    await p.waitForTimeout(400)
  }
  await snap()
  await friday(); await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click(); await snap() // 4 the daily hand
  for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').nth(1).click(); await p.waitForTimeout(150) }
  await p.locator('.fr-score').waitFor(); await snap() // 5 its result
  await friday(); await p.locator('.fr-tile', { hasText: 'קבוצה' }).click(); await p.locator('.fr-table').waitFor(); await snap() // 6 the group
  await friday(); await p.locator('.fr-tile', { hasText: 'ראש בראש' }).click()
  await p.locator('.fr-field input').nth(0).fill('נועה'); await p.locator('.fr-field input').nth(1).fill('איתן'); await p.getByText('מתחילים').click()
  for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').first().click(); await p.waitForTimeout(100) }
  await p.getByText('איתן, מתחילים').click()
  for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').last().click(); await p.waitForTimeout(100) }
  await p.locator('.fr-h2h-score').waitFor(); await snap() // 7 head to head
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(600); await snap() // 8 the path
  // compose: headline + paper strip + the screen in a phone frame
  const font = readFileSync(new URL('../src/fonts/heebo-800.woff2', import.meta.url)).toString('base64')
  const frame = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 })
  for (let i = 0; i < SHOTS.length; i++) {
    const [h, sub] = SHOTS[i]
    await frame.setContent(`<!doctype html><html dir="rtl"><head><style>
      @font-face { font-family: H; src: url(data:font/woff2;base64,${font}); font-weight: 800; }
      html,body{margin:0;height:100%;background:radial-gradient(120% 80% at 50% 0%,#1d3a2c,#0a0c0b 70%);font-family:H,sans-serif;overflow:hidden}
      h1{color:#f4ecd9;font-size:30px;line-height:1.15;text-align:center;margin:34px 22px 10px;font-weight:800}
      .strip{margin:0 auto;width:max-content;max-width:300px;background:#f6ecd2;color:#2b2214;font-size:15px;font-weight:800;padding:7px 14px;transform:rotate(-1.5deg);box-shadow:0 6px 14px rgba(0,0,0,.45);text-align:center}
      .phone{position:absolute;left:50%;top:170px;transform:translateX(-50%);width:270px;height:540px;border-radius:30px;border:7px solid #1b1b1b;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,.6)}
      .phone img{width:100%;display:block}
      </style></head><body><h1>${h}</h1><div class="strip">${sub}</div><div class="phone"><img src="data:image/png;base64,${shots[i].toString('base64')}"></div></body></html>`)
    await frame.waitForTimeout(150)
    await frame.screenshot({ path: `${OUT}shot-${i + 1}.png` })
  }
  console.log('store-shots: 8 written to docs/store')
} finally { await browser.close(); server.kill() }
