// The real Android app on an emulator (Android 16). Needs a running device in adb and the debug APK.
// CI: .github/workflows/android.yml. Pictures go to $OUT (default android-shots/).
//  - it starts, with no network at all, and draws between the system bars
//  - the back button goes one level up; on a main tab it leaves the app running in the background
//  - progress is still there after the app was killed
//  - sharing opens Android's own sheet, with text and with a picture; closing it is not an error
//  - the daily reminder is really scheduled by Android, and "off" removes it
//  - no crash, no page error, no request that leaves the phone
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { connect } from './cdp.mjs'
const PKG = 'com.pokerbear.trainer', OUT = `android-shots/${process.env.MODE ?? 'one'}`
mkdirSync(OUT, { recursive: true })
const run = a => execFileSync('adb', a, { maxBuffer: 1 << 28, timeout: 120000 })
// the emulator's adb sometimes drops for a moment on a busy server: wait for it and try once more
const adb = (...a) => { try { return run(a) } catch (e) { if (!/closed|offline|not found|no devices/.test(`${e.stderr}`)) throw e; console.log('    (adb dropped, waiting for it)'); execFileSync('adb', ['wait-for-device'], { timeout: 90000 }); return run(a) } }
const sh = c => adb('shell', c).toString().trim()
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (what, f, ms = 40000) => { const t = Date.now(); for (;;) { const x = await f(); if (x) return x; if (Date.now() - t > ms) throw new Error(`timeout: ${what}`); await wait(400) } }
const shot = n => writeFileSync(`${OUT}/${n}.png`, adb('exec-out', 'screencap', '-p'))
const top = () => sh('dumpsys activity activities | grep -m1 topResumedActivity || true') // empty for a moment while screens change
// one run tells about every step, not only the first that fails
const failed = []
const step = async (name, f) => { try { await f(); console.log(`ok  ${name}`) } catch (e) { failed.push(name); console.log(`FAILED  ${name}: ${e.message}`); try { shot(`failed-${failed.length}`) } catch { /* the device is gone */ } if (!p) throw e } }
// software graphics draw seconds after the page is ready: wait for frames, then until the picture is a new one
let last = null
const fresh = async (pg, n) => {
  await pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  const end = Date.now() + 20000
  await wait(4000)
  for (;;) { await wait(3000); const b = adb('exec-out', 'screencap', '-p'); if (!last || !b.equals(last)) { last = b; writeFileSync(`${OUT}/${n}.png`, b); return } if (Date.now() > end) throw new Error(`the screen did not change: ${n}`) }
}

adb('install', '-r', process.env.APK ?? 'android/app/build/outputs/apk/debug/app-debug.apk')
sh(`pm clear ${PKG}; pm grant ${PKG} android.permission.POST_NOTIFICATIONS; logcat -c`)
// no network for this app (airplane mode would cut adb too)
sh(`cmd connectivity set-chain3-enabled true; cmd connectivity set-package-networking-enabled false ${PKG}`)
assert.match(sh(`cmd connectivity get-package-networking-enabled ${PKG}`), /deny/, 'the network block did not take')
const pages = []
let p
const open = async () => {
  sh(`am start -W -n ${PKG}/.MainActivity`)
  const pid = await until('the app process', () => { try { return sh(`pidof ${PKG}`) } catch { return '' } })
  await until('the WebView', () => sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`))
  const join = () => { adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`); return connect('http://127.0.0.1:9333', u => u.startsWith('https://localhost')) }
  const p = await join(); pages.push(p); p.rejoin = join
  await p.waitFor(() => document.querySelector('#root')?.childElementCount > 0 && window.__pbOk)
  return p
}
const seed = () => {
  const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const put = (n, v) => localStorage.setItem(n, typeof v === 'string' ? v : JSON.stringify(v))
  put('poker-coach-intro-v1', 'seen'); put('poker-coach-settings-v1', { stakes: 's100', dismissedSetup: true })
  put('poker-coach-prefs-v1', { level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' })
  put('poker-coach-game-v1', { xp: 620, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} })
}
const tab = (p, t) => p.evaluate(x => [...document.querySelectorAll('.tab-btn')].find(b => b.textContent.includes(x)).click(), t)
try {
  await step('first start with no network', async () => { p = await open(); await wait(2500); shot('1-first-start') })
  await step('the page is between the system bars', async () => {
    const [w, h] = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number)
    const v = await p.evaluate(() => ({ w: innerWidth * devicePixelRatio, h: innerHeight * devicePixelRatio }))
    assert.ok(Math.abs(v.w - w) < 4, `width ${v.w} of ${w}`); assert.ok(v.h < h - 60 && v.h > h * 0.85, `height ${v.h} of ${h}`)
  })
  await step('the bars are the app\'s dark green, also with three buttons', async () => {
    sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton'); await wait(6000)
    const [w, h] = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number)
    const raw = adb('exec-out', 'screencap'), head = raw.length - w * h * 4 // RGBA after a short header
    const at = (x, y) => [...raw.subarray(head + (y * w + x) * 4, head + (y * w + x) * 4 + 3)]
    shot('1b-three-buttons')
    for (const [n, x, y] of [['navigation bar', 6, h - 6], ['navigation bar', w - 6, h - 40], ['status bar', w >> 2, 4]]) { const c = at(x, y); assert.ok(Math.max(...c) < 100, `${n} at ${x},${y}: rgb ${c}`) }
  })
  await p.evaluate(seed); await p.reload(); await wait(1500); await p.has('.friday-entry')
  await step('the main tabs', async () => { for (const [t, n, sel] of [['מסלול', '2-path', '.friday-entry'], ['זירה', '3-arena', '.ar-hero'], ['שולחן', '4-table', '.pro-entry'], ['כלים', '5-tools', 'a[href="/privacy.html"]']]) { await tab(p, t); await p.has(sel); await fresh(p, n) } })
  await step('back: from the privacy page to the app', async () => {
    await p.click('a[href="/privacy.html"]'); await p.waitFor(() => document.querySelector('h1')?.textContent === 'מדיניות פרטיות'); shot('6-privacy')
    sh('input keyevent BACK'); await p.has('.tab-btn')
  })
  await step('back: from an inner screen one level up', async () => {
    await tab(p, 'כלים'); await p.click('.tool-btn'); await until('inner screen', () => p.evaluate(() => !document.querySelector('a[href="/privacy.html"]')))
    sh('input keyevent BACK'); await p.has('a[href="/privacy.html"]')
  })
  await step('sharing text opens the Android sheet; closing it is a quiet cancel', async () => {
    await p.evaluate(() => { window.__s = 'open'; navigator.share({ text: 'בדיקה' }).then(() => { window.__s = 'done' }, e => { window.__s = e.name }) })
    await until('share sheet', () => /chooser|resolver|intentresolver/i.test(top())); await wait(1500); shot('7-share')
    sh('input keyevent BACK'); await until('back in the app', () => top().includes(PKG))
    assert.equal(await until('an answer', () => p.evaluate(() => window.__s !== 'open' && window.__s)), 'AbortError')
  })
  await step('sharing a picture opens the Android sheet', async () => {
    await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64); const b = await new Promise(r => c.toBlob(r)); window.__s = 'open'; navigator.share({ text: 'בדיקה', files: [new File([b], 'card.png', { type: 'image/png' })] }).then(() => { window.__s = 'done' }, e => { window.__s = `${e.name}: ${e.message}` }) })
    await until('share sheet', async () => { const s = await p.evaluate(() => window.__s).catch(() => 'open'); if (s !== 'open') throw new Error(s); return /chooser|resolver|intentresolver/i.test(top()) }); await wait(1500); shot('8-share-picture')
    sh('input keyevent BACK'); await until('back in the app', () => top().includes(PKG))
  })
  await step('the daily reminder is scheduled by Android, and removed', async () => {
    // through the app's own code: the setting is saved, the app starts again and schedules it
    const set = async v => { await p.evaluate(x => { const k = 'poker-coach-prefs-v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), reminder: x })) }, v); await p.reload(); await wait(1500); await p.has('.friday-entry') }
    const pending = () => p.evaluate(async () => (await window.Capacitor.Plugins.LocalNotifications.getPending()).notifications.length)
    await set('19:30'); await until('the reminder', async () => (await pending()) === 1); await wait(2000)
    assert.ok(top().includes(PKG), 'the reminder left the app: ' + top()); assert.notEqual(sh(`dumpsys alarm | grep -c ${PKG} || true`), '0', 'no alarm in Android')
    await set(null); await until('no reminder', async () => (await pending()) === 0)
  })
  await step('back on a main tab: the app goes to the background, alive', async () => {
    await tab(p, 'מסלול'); await wait(800); sh('input keyevent BACK'); await until('background', () => !top().includes(PKG)); assert.ok(sh(`pidof ${PKG}`), 'the app was closed')
  })
  await step('killed and opened again: progress is there, still with no network', async () => {
    await wait(1500); p.close(); sh(`am force-stop ${PKG}`); p = await open(); await p.has('.tab-btn')
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('poker-coach-game-v1')).xp), 620); await wait(1500); shot('9-again')
  })
  assert.deepEqual(pages.flatMap(x => x.errors), [], 'page errors')
  assert.deepEqual(pages.flatMap(x => x.requests).filter(u => /^https?:/.test(u) && !u.startsWith('https://localhost/')), [], 'requests that left the phone')
  assert.ok(!sh('logcat -d -b crash').includes(PKG), 'a crash in the log')
  assert.deepEqual(failed, [], 'failed steps')
  console.log('android-app: OK')
} catch (e) {
  try { shot('failed'); writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-t', '3000')) } catch { /* the device is gone */ }
  throw e
} finally { for (const x of pages) x.close() }
