// PokerBear icons, social image and loading screen (brand guide v2), from the brand
// sources: the emblem render (design/source/emblem-cutout.png, made by
// scripts/make-brand-assets.py) for large sizes, the simplified mark (src/brand.ts)
// for the favicon and the SVG icon, the outlined wordmark (src/wordmark.ts).
// Writes public/: icon.svg, favicon-32.png, icon-192.png, icon-512.png,
// icon-maskable-512.png, apple-touch-icon.png, og-image.jpg, brand/emblem.webp —
// and the loading screen inside index.html.
// Run: node tests/compile-tests.mjs && PW_CORE=… CHROME=… node scripts/make-icons.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
const { BRAND, MARK_BODY, MARK_STEM, MARK_GEM, MARK_GLOSS, MARK_RIM, WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } = await import('/tmp/pokertest/brand.js')
const ROOT = new URL('../', import.meta.url)
const PUB = new URL('public/', ROOT)
mkdirSync(new URL('brand/', PUB), { recursive: true })
copyFileSync(new URL('src/assets/emblem@2x.webp', ROOT), new URL('brand/emblem.webp', PUB))
const emblemPng = 'data:image/png;base64,' + readFileSync(new URL('design/source/emblem-cutout.png', ROOT)).toString('base64')
const font = (f, w) => `@font-face{font-family:${f.split('-')[0]};font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(new URL(`src/fonts/${f}-${w}.woff2`, ROOT)).toString('base64')})}`
const fonts = font('outfit', 700) + font('outfit', 800) + font('heebo', 400)

const markDefs = `<defs><linearGradient id="mb" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#3A4040"/><stop offset=".45" stop-color="#121515"/><stop offset="1" stop-color="#050606"/></linearGradient><linearGradient id="mr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6DE9A"/><stop offset=".5" stop-color="${BRAND.gold}"/><stop offset="1" stop-color="#9C7428"/></linearGradient><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7BF0BE"/><stop offset=".5" stop-color="${BRAND.emerald}"/><stop offset="1" stop-color="#0E6B45"/></linearGradient><linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B5040"/><stop offset="1" stop-color="${BRAND.green}"/></linearGradient></defs>`
const mark = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="${MARK_STEM}" fill="url(#mb)" stroke="url(#mr)" stroke-width="${MARK_RIM}" stroke-linejoin="round"/><path d="${MARK_BODY}" fill="url(#mb)" stroke="url(#mr)" stroke-width="${MARK_RIM}" stroke-linejoin="round"/><path d="${MARK_GLOSS}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2.2" stroke-linecap="round"/><path d="${MARK_GEM}" fill="url(#mg)" stroke="url(#mr)" stroke-width="1.5" stroke-linejoin="round"/></g>`
// favicon / SVG icon: the simplified mark on a Poker Green tile
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${markDefs}<rect x="1" y="1" width="62" height="62" rx="14" fill="url(#tile)" stroke="${BRAND.gold}" stroke-opacity=".55" stroke-width="1.5"/>${mark(8, 6, 0.75)}</svg>`
writeFileSync(new URL('icon.svg', PUB), icon)
const B = WORDMARK_BOX
const word = (h, fill = BRAND.ivory) => `<svg height="${h}" width="${Math.round(h * B.w / B.h)}" viewBox="${B.x} ${B.y} ${B.w} ${B.h}" aria-hidden="true"><path d="${WORDMARK_D}" fill="${fill}"/><path d="${WORDMARK_ACCENT_D}" fill="${BRAND.gold}"/></svg>`

// loading screen inside index.html (replaced when the app mounts)
{
  const html = new URL('index.html', ROOT)
  const splash = `<!--splash--><div class="pk-splash" role="status" aria-label="PokerBear נטען"><img class="pk-emblem" src="/brand/emblem.webp" width="112" height="135" alt=""><div class="pk-word">${word(24)}</div><div class="pk-tag">PLAY SMART. THINK DEEP.</div><div class="pk-bar"><i></i></div></div><!--/splash-->`
  writeFileSync(html, readFileSync(html, 'utf8').replace(/<!--splash-->[\s\S]*<!--\/splash-->/, splash))
}

// raster icons: the emblem render on a green tile
const tileHtml = (px, maskable) => `<div style="width:${px}px;height:${px}px;display:grid;place-items:center;border-radius:${maskable ? 0 : px * 0.22}px;background:radial-gradient(70% 60% at 50% 30%,#0E5A45,${BRAND.green} 60%,#04231B);box-shadow:inset 0 0 0 ${Math.max(1, px / 128)}px rgba(217,173,85,${maskable ? 0 : .55})"><img src="${emblemPng}" style="display:block;height:${Math.round(px * (maskable ? 0.54 : 0.68))}px;width:auto;filter:drop-shadow(0 ${px / 40}px ${px / 25}px rgba(0,0,0,.55))"></div>`
const og = `<div style="width:1200px;height:630px;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:56px;background:radial-gradient(60% 70% at 30% 20%,rgba(217,173,85,.18),transparent 60%),radial-gradient(80% 80% at 50% 30%,#0E5A45,${BRAND.green} 55%,#03201A)">
<div style="position:absolute;inset:26px;border:3px solid ${BRAND.gold};border-radius:34px;opacity:.85"></div>
<img src="${emblemPng}" style="height:420px;filter:drop-shadow(0 24px 40px rgba(0,0,0,.6))">
<div style="display:flex;flex-direction:column;align-items:flex-start;gap:18px">${word(72)}<div style="width:100%;height:3px;background:linear-gradient(90deg,${BRAND.gold},transparent)"></div>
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
await shot(icon.replace('<svg ', '<svg width="32" height="32" '), 32, 32, 'favicon-32.png')
await shot(tileHtml(192, false), 192, 192, 'icon-192.png')
await shot(tileHtml(512, false), 512, 512, 'icon-512.png')
await shot(tileHtml(512, true), 512, 512, 'icon-maskable-512.png')
await shot(tileHtml(180, true), 180, 180, 'apple-touch-icon.png')
await shot(og, 1200, 630, 'og-image.jpg', true)
await b.close()
