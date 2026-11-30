// PokerBear icons, social image and loading screen, from the owner's sources in
// design/source/bear/: the app icon tile (app-icon.jpg), the head cutout
// (head-cutout.png, made by scripts/make-brand-assets.py) and the outlined
// wordmark (src/wordmark.ts).
// Writes public/: favicon-32.png, icon-192.png, icon-512.png, icon-maskable-512.png,
// apple-touch-icon.png, og-image.jpg, brand/emblem.webp — and the loading screen in index.html.
// Run: node tests/compile-tests.mjs && PW_CORE=… CHROME=… node scripts/make-icons.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'
const { BRAND, WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } = await import('/tmp/pokertest/brand.js')
const ROOT = new URL('../', import.meta.url)
const PUB = new URL('public/', ROOT)
mkdirSync(new URL('brand/', PUB), { recursive: true })
copyFileSync(new URL('src/assets/emblem@2x.webp', ROOT), new URL('brand/emblem.webp', PUB))
rmSync(new URL('icon.svg', PUB), { force: true })
const b64 = (f, t) => `data:${t};base64,` + readFileSync(new URL(f, ROOT)).toString('base64')
const head = b64('design/source/bear/head-cutout.png', 'image/png')
const tile = b64('design/source/bear/app-icon.jpg', 'image/jpeg')
const font = (f, w) => `@font-face{font-family:${f.split('-')[0]};font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(new URL(`src/fonts/${f}-${w}.woff2`, ROOT)).toString('base64')})}`
const fonts = font('outfit', 700) + font('outfit', 800) + font('heebo', 400)
const B = WORDMARK_BOX
const word = (h, fill = BRAND.ivory) => `<svg height="${h}" width="${Math.round(h * B.w / B.h)}" viewBox="${B.x} ${B.y} ${B.w} ${B.h}" aria-hidden="true"><path d="${WORDMARK_D}" fill="${fill}"/><path d="${WORDMARK_ACCENT_D}" fill="${fill}"/></svg>`

// loading screen inside index.html (replaced when the app mounts)
{
  const html = new URL('index.html', ROOT)
  const splash = `<!--splash--><div class="pk-splash" role="status" aria-label="PokerBear נטען"><img class="pk-emblem" src="/brand/emblem.webp" width="128" height="134" alt=""><div class="pk-word">${word(24)}</div><div class="pk-tag">PLAY SMART. THINK DEEP.</div><div class="pk-bar"><i></i></div></div><!--/splash-->`
  writeFileSync(html, readFileSync(html, 'utf8').replace(/<!--splash-->[\s\S]*<!--\/splash-->/, splash))
}

// the owner's tile, its white corners made transparent (rounded mask), any size
const tileHtml = px => `<div style="width:${px}px;height:${px}px;border-radius:${px * 0.2}px;overflow:hidden;background:${BRAND.green}"><img src="${tile}" style="display:block;width:${px * 1.012}px;height:${px * 1.012}px;margin:${-px * 0.006}px"></div>`
// maskable / Apple: full bleed, the head inside the safe zone
const bleedHtml = px => `<div style="width:${px}px;height:${px}px;display:grid;place-items:center;background:radial-gradient(70% 60% at 50% 30%,#0E5A45,${BRAND.green} 60%,#04231B)"><img src="${head}" style="display:block;height:${Math.round(px * 0.56)}px;width:auto;filter:drop-shadow(0 ${px / 40}px ${px / 25}px rgba(0,0,0,.55))"></div>`
const og = `<div style="width:1200px;height:630px;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:56px;background:radial-gradient(60% 70% at 25% 20%,rgba(43,178,122,.18),transparent 60%),radial-gradient(80% 80% at 50% 30%,#0E5A45,${BRAND.green} 55%,#03201A)">
<div style="position:absolute;inset:26px;border:3px solid ${BRAND.gold};border-radius:34px;opacity:.85"></div>
<img src="${head}" style="height:400px;filter:drop-shadow(0 24px 40px rgba(0,0,0,.6))">
<div style="display:flex;flex-direction:column;align-items:flex-start;gap:18px">${word(74)}<div style="width:100%;height:3px;background:linear-gradient(90deg,${BRAND.gold},transparent)"></div>
<div style="font:700 30px Outfit;letter-spacing:.2em;color:${BRAND.gold}">PLAY SMART. THINK DEEP.</div><div style="font:700 26px Outfit;color:#B7C4BC">Learn Poker. Level Up.</div>
<div dir="rtl" style="font:400 26px Heebo;color:#B7C4BC">לומדים פוקר בעברית · על כסף דמיוני</div></div></div>`

const { chromium } = await import(process.env.PW_CORE)
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const p = await b.newPage()
async function shot(body, w, h, file, jpeg = false) {
  await p.setViewportSize({ width: w, height: h })
  await p.setContent(`<html><head><style>${fonts}html,body{margin:0;background:transparent}svg{display:block}</style></head><body>${body}</body></html>`)
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(100)
  await p.screenshot({ path: new URL(file, PUB).pathname, ...(jpeg ? { type: 'jpeg', quality: 88 } : { omitBackground: true }), clip: { x: 0, y: 0, width: w, height: h } })
  console.log(file)
}
await shot(tileHtml(32), 32, 32, 'favicon-32.png')
await shot(tileHtml(192), 192, 192, 'icon-192.png')
await shot(tileHtml(512), 512, 512, 'icon-512.png')
await shot(bleedHtml(512), 512, 512, 'icon-maskable-512.png')
await shot(bleedHtml(180), 180, 180, 'apple-touch-icon.png')
await shot(og, 1200, 630, 'og-image.jpg', true)
await b.close()
