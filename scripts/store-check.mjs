// Is the store package ready? Run after `npm run build:app`: node scripts/store-check.mjs [--draft]
// --draft (CI): what only Hallel can fill (the contact address) is reported, not failed.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8')
const draft = process.argv.includes('--draft'), bad = [], waiting = []
const need = (ok, msg) => { if (!ok) bad.push(msg) }
// 1. the app's files: no keys, no account server, no link to the money tool
const js = readdirSync(new URL('dist-app/assets/', root)).filter(f => f.endsWith('.js')).map(f => [f, read(`dist-app/assets/${f}`)])
const env = Object.fromEntries(read('.env.production').split('\n').filter(l => /^VITE_\w+=./.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
for (const [f, s] of js) {
  for (const [k, v] of Object.entries(env)) need(v.length < 12 || !s.includes(v), `${f} contains the value of ${k}`)
  need(!s.includes('pokernash'), `${f} links to the settle-up tool (real money)`)
}
// 2. Android
const vars = read('android/variables.gradle'), manifest = read('android/app/src/main/AndroidManifest.xml')
need(Number(/targetSdkVersion = (\d+)/.exec(vars)?.[1]) >= 36, 'targetSdkVersion must be 36 or more (Play, from 31.8.2026)')
need(/SCHEDULE_EXACT_ALARM" tools:node="remove"/.test(manifest), 'the exact alarm permission is back')
need(JSON.parse(read('capacitor.config.json')).appId === /applicationId "([^"]+)"/.exec(read('android/app/build.gradle'))?.[1], 'two different app ids')
// 3. store texts (Play limits)
for (const [f, max] of [['title', 30], ['short', 80], ['full', 4000]]) { const n = [...read(`docs/store/listing/${f}.txt`).trim()].length; need(n > 0 && n <= max, `listing/${f}.txt: ${n} characters, the limit is ${max}`) }
// 4. pictures: width, height, colour type (6 = with alpha, 2 = without)
const png = (p, w, h, type) => {
  if (!existsSync(new URL(p, root))) return bad.push(`${p} is missing`)
  const b = readFileSync(new URL(p, root)), got = [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]
  need(got[0] === w && got[1] === h && got[2] === type, `${p}: ${got.join('x')}, expected ${w}x${h}x${type}`)
}
png('docs/store/icon-512.png', 512, 512, 6); png('docs/store/feature-1024x500.png', 1024, 500, 2)
for (let i = 1; i <= 8; i++) png(`docs/store/shot-${i}.png`, 1080, 1920, 2)
// 5. the privacy page
if (read('public/privacy.html').includes('[[')) waiting.push('public/privacy.html: the contact address is not filled in')
for (const w of waiting) console.log(`WAITING FOR HALLEL: ${w}`)
if (bad.length) { console.error(bad.map(b => `FAIL: ${b}`).join('\n')); process.exit(1) }
if (waiting.length && !draft) process.exit(1)
console.log(waiting.length ? 'store-check: everything else OK' : 'store-check: READY')
