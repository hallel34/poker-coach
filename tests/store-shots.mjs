// 8 store screenshots (1080×1920) and the 1024×500 feature graphic, for Google Play (docs/store/listing.md).
// Every picture is a real screen of the STORE app: run after `npm run build:app`. Writes docs/store/.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8966'
const OUT = new URL('../docs/store/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const server = spawn('python3', ['-m', 'http.server', '8966', '-d', new URL('../dist-app', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const seed = () => {
  const real = window.setTimeout; window.setTimeout = (f, ms = 0, ...a) => real(f, ms > 40 ? ms / 6 : ms, ...a) // the bots think 6 times faster
  if (localStorage.getItem('x')) return
  const day = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
  put('x', '1'); put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
  put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular', botSpeed: 'fast' })
  put('poker-coach-game-v1', { xp: 620, hearts: 5, heartsDay: day(0), doneNodes: ['select-1', 'select-2'], lessonDays: [day(2), day(1), day(0)], reinforce: {} })
  put('poker-coach-journey-v1', { v: 1, days: { [day(0)]: { dec: 9, ok: 8, lessons: 2, hands: 0, xp: 610 } }, wallet: { coins: 210, earned: 400, items: [], freezes: 0 }, trophies: [1, 0, 2], unlocked: {} })
  put('pokerbear-friday-ladder-v1', { dani: { best: 90, tries: 1, beatAt: new Date(Date.now() - 3 * 864e5).toISOString() } })
}
// [headline, paper strip], by screen. ORDER is the order in the store: the table first, it is what people look at.
const ORDER = [1, 2, 0, 4, 5, 3, 6, 7]
const SHOTS = [
  ['לומדים פוקר צעד אחר צעד', 'מסלול של שיעורים קצרים בעברית'],
  ['משחקים ידיים שלמות', 'מול בוטים, כל אחד עם סגנון משלו'],
  ['מה הייתה ההחלטה הנכונה?', 'מנתחים כל החלטה ביד ששיחקת'],
  ['רעיון אחד בכל פעם', 'הסבר קצר, ואז מתרגלים'],
  ['זירה, גביעים ועונה', 'טורנירים מול בוטים על צ׳יפים של משחק'],
  ['שישה יריבים, שישה כללים', 'לומדים מה עובד מול כל אחד'],
  ['יד אחת ביום', 'ניסיון אחד, וציון על ההחלטות'],
  ['כל הכללים במקום אחד', 'מילון, טבלאות ותרגול'],
]
const ctx = await browser.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 3, reducedMotion: 'reduce' })
await ctx.addInitScript(seed)
const p = await ctx.newPage()
const shots = []
const snap = async i => { await p.waitForTimeout(600); shots[i] = await p.screenshot() }
const home = async tab => { await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(400); if (tab) await p.locator('.tab-btn', { hasText: tab }).click(); await p.waitForTimeout(500); if (tab) await p.evaluate(() => scrollTo(0, 0)) }
try {
  // a picture starts at the top of a block, never in the middle of one
  const top = (sel, gap = 14) => p.locator(sel).first().evaluate((e, g) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - g), gap)
  await home(); await top('.zz-section:has(.zz-node.current) .zz-banner'); await snap(0)
  await home('תרגול'); await p.locator('button', { hasText: 'לא כל יד משחקים' }).first().click(); await p.waitForTimeout(900); await snap(3)
  await home('זירה'); await p.locator('.ar-hero').waitFor(); await snap(4)
  await home('כלים'); await snap(7)
  await home(); await p.locator('.friday-entry').click(); await p.locator('h2.fr-h2').scrollIntoViewIfNeeded(); await top('h2.fr-h2'); await snap(5)
  await home(); await p.locator('.friday-entry').click(); await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click(); await snap(6)
  await home('שולחן'); await p.locator('.big-btn', { hasText: 'שולחן' }).first().click()
  // the picture shows a hand worth playing: a pair, or two cards from ten up
  const strong = () => p.locator('.gt-hero-cards').innerText().then(t => { const r = t.match(/10|[2-9AKQJ]/g) ?? []; return r.length >= 2 && (r[0] === r[r.length - 1] || r.every(c => /10|[AKQJ]/.test(c))) }).catch(() => false)
  for (let k = 0; k < 2400 && !(shots[1] && shots[2]); k++) {
    await p.waitForTimeout(50)
    const b = p.locator('.gt-dock .actions button'), x = await b.allInnerTexts().catch(() => [])
    if (!x.length) continue
    if (!shots[1] && /· (פלופ|טרן)$/.test(await p.locator('.gt-title').innerText().catch(() => '')) && x.length > 1 && await strong()) { await snap(1); continue }
    if (x.some(z => /יד הבאה|חוזרים לשולחן/.test(z))) {
      if (!shots[2] && await p.locator('.review-btn').count() && await p.locator('.gt-hero.folded').count() === 0) { await p.locator('.review-btn').click(); await p.locator('.pro-dec').first().waitFor({ timeout: 25000 }); await snap(2); await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
      await b.filter({ hasText: /יד הבאה|חוזרים/ }).first().click(); continue
    }
    const c = p.locator('.gt-dock .actions button.call, .gt-dock .actions button.check').first(); if (await c.count()) await c.click().catch(() => {})
  }
  for (let i = 0; i < SHOTS.length; i++) if (!shots[i]) throw new Error(`screen ${i + 1} was not reached`)
  // compose: headline + paper strip + the screen in a phone frame
  const font = readFileSync(new URL('../src/fonts/heebo-800.woff2', import.meta.url)).toString('base64')
  const frame = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 })
  for (let i = 0; i < SHOTS.length; i++) {
    const n = ORDER[i], [h, sub] = SHOTS[n]
    await frame.setContent(`<!doctype html><html dir="rtl"><head><style>
      @font-face { font-family: H; src: url(data:font/woff2;base64,${font}); font-weight: 800; }
      html,body{margin:0;height:100%;background:radial-gradient(120% 80% at 50% 0%,#146e54,#052E24 70%);font-family:H,sans-serif;overflow:hidden}
      h1{color:#f4ecd9;font-size:30px;line-height:1.15;text-align:center;margin:34px 22px 10px;font-weight:800;text-wrap:balance}
      .strip{margin:0 auto;width:max-content;max-width:300px;background:#f6ecd2;color:#2b2214;font-size:15px;font-weight:800;padding:7px 14px;transform:rotate(-1.5deg);box-shadow:0 6px 14px rgba(0,0,0,.45);text-align:center}
      .phone{position:absolute;left:50%;top:170px;transform:translateX(-50%);width:270px;height:540px;border-radius:30px;border:7px solid #1b1b1b;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,.6)}
      .phone img{width:100%;display:block}
      </style></head><body><h1>${h}</h1><div class="strip">${sub}</div><div class="phone"><img src="data:image/png;base64,${shots[n].toString('base64')}"></div></body></html>`)
    await frame.waitForTimeout(150)
    await frame.screenshot({ path: `${OUT}shot-${i + 1}.png` })
  }
  // Play asks not to repeat the app icon here, so: the bear standing, and two real screens
  const bear = readFileSync(new URL('../src/assets/bear/wave-320.webp', import.meta.url)).toString('base64')
  const fg = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 })
  const phone = (i, css) => `<div class="phone" style="${css}"><img src="data:image/png;base64,${shots[i].toString('base64')}"></div>`
  await fg.setContent(`<!doctype html><html dir="rtl"><head><style>
    @font-face { font-family: H; src: url(data:font/woff2;base64,${font}); font-weight: 800; }
    html,body{margin:0;height:100%;font-family:H,sans-serif;font-weight:800;background:radial-gradient(80% 120% at 30% 40%,#146e54,#052E24 78%);overflow:hidden}
    .phone{position:absolute;width:212px;height:424px;border-radius:26px;border:6px solid #141414;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,.55)} .phone img{width:100%;display:block}
    .bear{position:absolute;left:392px;bottom:34px;height:270px;filter:drop-shadow(0 14px 22px rgba(0,0,0,.5))}
    p{position:absolute;right:64px;top:128px;width:360px;margin:0;font-size:54px;line-height:1.12;color:#f4ecd9;text-wrap:balance} p span{display:block;margin-top:18px;font-size:28px;color:#E3BC6A}
    </style></head><body>${phone(4, 'left:216px;top:66px;transform:rotate(5deg)')}${phone(1, 'left:58px;top:38px;transform:rotate(-5deg)')}<img class="bear" src="data:image/webp;base64,${bear}"><p>לומדים פוקר צעד אחר צעד<span>בעברית, על כסף דמיוני</span></p></body></html>`)
  await fg.waitForTimeout(200); await fg.screenshot({ path: `${OUT}feature-1024x500.png` })
  console.log('store-shots: 8 pictures and the feature graphic written to docs/store')
} finally { await browser.close(); server.kill() }
