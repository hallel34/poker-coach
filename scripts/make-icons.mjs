// Builds POKIO's app icons and social image from the brand geometry (src/brand.ts).
// Writes public/icon.svg, icon-maskable.svg, icon-192.png, icon-512.png,
// icon-maskable-512.png, apple-touch-icon.png (180), favicon-32.png, og-image.jpg (1200×630).
// Run: node tests/compile-tests.mjs && PW_CORE=… CHROME=… node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
const { BRAND, SYMBOL_BODY, SYMBOL_STEM, SYMBOL_CHEVRON, SYMBOL_CHEVRON_WIDTH, WORDMARK, WORD_STROKE, WORD_W, WORD_H } = await import('/tmp/pokertest/brand.js')
const PUB = new URL('../public/', import.meta.url)
const symbol = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="${SYMBOL_BODY}" fill="${BRAND.ivory}"/><path d="${SYMBOL_STEM}" fill="${BRAND.ivory}"/><path d="${SYMBOL_CHEVRON}" fill="none" stroke="${BRAND.gold}" stroke-width="${SYMBOL_CHEVRON_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/></g>`
const tileBg = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B5040"/><stop offset="1" stop-color="${BRAND.green}"/></linearGradient></defs>`
// rounded tile (browsers, iOS adds its own mask but a tile reads better in tabs)
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${tileBg}<rect x="1" y="1" width="62" height="62" rx="14" fill="url(#g)" stroke="${BRAND.gold}" stroke-opacity=".6" stroke-width="1.5"/>${symbol(10, 8, 0.6875)}</svg>`
// maskable: full bleed, symbol inside the 80% safe zone
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${tileBg}<rect width="64" height="64" fill="url(#g)"/>${symbol(16, 14.5, 0.5)}</svg>`
writeFileSync(new URL('icon.svg', PUB), icon)
writeFileSync(new URL('icon-maskable.svg', PUB), maskable)
// loading screen in index.html (inside #root, replaced when the app mounts)
{
  const html = new URL('../index.html', import.meta.url)
  const tile = icon.replace('<svg ', '<svg width="64" height="64" aria-hidden="true" ')
  const word = `<svg width="${Math.round(30 * WORD_W / WORD_H)}" height="30" viewBox="0 0 ${WORD_W} ${WORD_H}" aria-hidden="true">${WORDMARK.map(l => `<path d="${l.d}" fill="none" stroke="${l.gold ? BRAND.gold : BRAND.ivory}" stroke-width="${WORD_STROKE}" stroke-linecap="${l.gold ? 'round' : 'butt'}"/>`).join('')}</svg>`
  const splash = `<!--splash--><div class="pk-splash" role="status" aria-label="POKIO נטען"><div class="pk-lock">${tile}${word}</div><div>PLAY SMART. THINK DEEP.</div><div class="pk-bar"><i></i></div></div><!--/splash-->`
  const src = (await import('node:fs')).readFileSync(html, 'utf8')
  writeFileSync(html, src.replace(/<!--splash-->[\s\S]*<!--\/splash-->/, splash))
}
const words = (x, y, h) => `<g transform="translate(${x} ${y}) scale(${h / WORD_H})">${WORDMARK.map(l => `<path d="${l.d}" fill="none" stroke="${l.gold ? BRAND.gold : BRAND.ivory}" stroke-width="${WORD_STROKE}" stroke-linecap="${l.gold ? 'round' : 'butt'}"/>`).join('')}</g>`
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A4535"/><stop offset=".6" stop-color="${BRAND.green}"/><stop offset="1" stop-color="#04231B"/></linearGradient>
<radialGradient id="l" cx=".5" cy="0" r=".8"><stop offset="0" stop-color="${BRAND.gold}" stop-opacity=".2"/><stop offset="1" stop-color="${BRAND.gold}" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="630" fill="url(#b)"/><rect width="1200" height="630" fill="url(#l)"/>
<rect x="28" y="28" width="1144" height="574" rx="36" fill="none" stroke="${BRAND.gold}" stroke-width="4"/>
${symbol(250, 160, 3.2)}${words(500, 215, 120 * WORD_H / WORD_H)}
<text x="${500 + (120 / WORD_H) * WORD_W / 2}" y="400" text-anchor="middle" font-family="Rubik, Heebo, sans-serif" font-weight="600" font-size="34" letter-spacing="8" fill="${BRAND.gold}">PLAY SMART. THINK DEEP.</text>
<text x="${500 + (120 / WORD_H) * WORD_W / 2}" y="455" text-anchor="middle" direction="rtl" font-family="Heebo, sans-serif" font-size="32" fill="#B7C4BC">לומדים פוקר בעברית · שיעורים קצרים · על כסף דמיוני</text>
</svg>`
const { chromium } = await import(process.env.PW_CORE)
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const p = await b.newPage()
const fonts = `@font-face{font-family:Rubik;font-weight:600;src:url(data:font/woff2;base64,${(await import('node:fs')).readFileSync(new URL('../src/fonts/rubik-600.woff2', import.meta.url)).toString('base64')})}@font-face{font-family:Heebo;font-weight:400;src:url(data:font/woff2;base64,${(await import('node:fs')).readFileSync(new URL('../src/fonts/heebo-400.woff2', import.meta.url)).toString('base64')})}`
async function png(svg, w, h, file, jpeg = false) {
  await p.setViewportSize({ width: w, height: h })
  await p.setContent(`<html><head><style>${fonts}html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${svg}</body></html>`)
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: new URL(file, PUB).pathname, ...(jpeg ? { type: 'jpeg', quality: 88 } : { omitBackground: true }), clip: { x: 0, y: 0, width: w, height: h } })
  console.log(file)
}
await png(icon, 192, 192, 'icon-192.png')
await png(icon, 512, 512, 'icon-512.png')
await png(maskable, 512, 512, 'icon-maskable-512.png')
await png(maskable, 180, 180, 'apple-touch-icon.png')
await png(icon, 32, 32, 'favicon-32.png')
await png(og, 1200, 630, 'og-image.jpg', true)
await b.close()
