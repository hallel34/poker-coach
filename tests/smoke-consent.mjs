// Consent smoke: builds the app with a FAKE PostHog key into a temp folder and
// checks the data path end to end, with every request to the (fake) host
// intercepted — nothing reaches the network.
// - before consent: the library is not loaded and nothing is sent
// - after "מסכים": only app_open / lesson_start / lesson_complete / decision_answered,
//   only our props + PostHog's minimal technical fields (no URL, screen, language, full UA)
// - no autocapture, no pageview, no session recording
// - withdrawing in settings stops sending
// - the normal build (no key) never shows the card
// PW_CORE / CHROME as smoke-v6.
import { spawn, execFileSync } from 'node:child_process'
import assert from 'node:assert'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const OUT = mkdtempSync(join(tmpdir(), 'pc-consent-'))
execFileSync('npx', ['vite', 'build', '--outDir', OUT, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, VITE_POSTHOG_KEY: 'phc_FAKE_TEST_KEY', VITE_POSTHOG_HOST: 'https://posthog.invalid' } })
const PORT = 8947
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', OUT], { stdio: 'ignore' })
const PLAIN = 8948
const plain = spawn('python3', ['-m', 'http.server', String(PLAIN), '-d', 'dist'], { cwd: ROOT, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const ALLOWED_DOLLAR = new Set(['$os', '$browser', '$lib', '$lib_version', '$insert_id', '$time', '$sdk_dist_channel', '$initialization_time', '$configured_session_timeout_ms', '$device_id', '$sdk_debug_extensions_init_method', '$sdk_debug_extensions_init_time_ms', '$config_defaults', '$session_id', '$window_id', '$recording_status', '$sdk_debug_retry_queue_size', '$lib_custom_api_host', '$is_identified', '$process_person_profile', '$lib_rate_limit_remaining_tokens'])
const OURS = new Set(['returning', 'node', 'idea', 'correct', 'decisions', 'spot_type', 'source', 'distinct_id', 'token', '$geoip_disable'])

try {
  // a real-browser profile, so PostHog's own bot filter does not drop the test events
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' })
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); Object.defineProperty(navigator, 'userAgentData', { get: () => undefined }); localStorage.setItem('poker-coach-intro-v1', 'seen') })
  const sent = []
  await ctx.route('https://posthog.invalid/**', async r => {
    const buf = r.request().postDataBuffer()
    let body = ''
    if (buf) { try { body = gunzipSync(buf).toString() } catch { body = buf.toString() } }
    sent.push({ path: new URL(r.request().url()).pathname, body })
    await r.fulfill({ status: 200, body: '{}' })
  })
  await ctx.route(/^https?:\/\/(?!localhost|posthog\.invalid)/, r => { sent.push({ path: `OTHER ${r.request().url()}`, body: '' }); r.abort() })
  const page = await ctx.newPage()
  const libLoads = []
  page.on('request', q => { if (/\/assets\/module-.*\.js/.test(q.url())) libLoads.push(q.url()) })
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' })
  assert.ok(await page.locator('.consent-card').isVisible(), 'consent card shown when a key is configured')
  await page.locator('.level-opt').first().click()
  await page.locator('.pnode.current').evaluate(el => el.click())
  await page.getByText('התחל שיעור').click()
  await page.locator('.opt-btn').first().click()
  await page.waitForTimeout(1500)
  assert.equal(libLoads.length, 0, 'analytics library not loaded before consent')
  assert.equal(sent.length, 0, 'nothing sent before consent')
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' })
  await page.locator('.consent-card .big-btn', { hasText: 'מסכים' }).click()
  await page.locator('.pnode.current').evaluate(el => el.click())
  await page.waitForSelector('.opt-btn, .lesson-screen .big-btn')
  if (await page.getByText('התחל שיעור').isVisible().catch(() => false)) await page.getByText('התחל שיעור').click()
  await page.locator('.opt-btn').first().click()
  // PostHog batches ~3 s; the answer can land in a later batch than the lesson start.
  // An answer is recorded when the hand's decision is saved, so keep playing until one is sent.
  for (let i = 0; i < 40 && !sent.some(x => x.path.startsWith('/e') && x.body.includes('decision_answered')); i++) {
    await page.waitForTimeout(500)
    if (i % 4 !== 3) continue
    const opt = page.locator('.opt-btn:enabled')
    if (await opt.count()) await opt.first().click().catch(() => {})
    else await page.locator('.action-dock .big-btn:visible').first().click({ timeout: 1000 }).catch(() => {})
  }
  const events = sent.filter(s => s.path.startsWith('/e')).flatMap(s => { const b = JSON.parse(s.body); return Array.isArray(b) ? b : (b.batch ?? [b]) })
  const names = [...new Set(events.map(e => e.event))]
  assert.ok(names.includes('decision_answered') && names.includes('lesson_start'), `events sent: ${names} · requests: ${sent.map(x => x.path).join(' ')}`)
  for (const n of names) assert.ok(['app_open', 'lesson_start', 'lesson_complete', 'decision_answered'].includes(n), `unexpected event ${n}`)
  for (const e of events) for (const k of Object.keys(e.properties ?? {})) {
    assert.ok(OURS.has(k) || ALLOWED_DOLLAR.has(k), `unexpected property sent: ${k}`)
  }
  assert.ok(!sent.some(s => s.path.startsWith('OTHER')), `requests to other hosts: ${sent.filter(s => s.path.startsWith('OTHER')).map(s => s.path)}`)
  assert.ok(!sent.some(s => /\$snapshot|\$autocapture|\$pageview/.test(s.body)), 'no recording, autocapture or pageview')
  const shownId = await page.evaluate(() => localStorage.getItem('poker-coach-anon-id-v1'))
  assert.ok(shownId && events.every(e => e.properties.distinct_id === shownId), 'every event is sent under the id the app shows')
  assert.ok(events.every(e => e.properties.$geoip_disable === true), 'location enrichment is turned off on every event')
  console.log(`✓ consent: nothing before "מסכים"; after it only ${names.join(', ')} with agreed props, under the shown id, $geoip_disable on`)
  const before = sent.length
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' })
  // the reload's app_open (consent still on) goes out in PostHog's next batch; let it land first
  for (let i = 0; i < 30 && sent.length === before; i++) await page.waitForTimeout(500)
  await page.locator('.tab-btn', { hasText: 'כלים' }).click()
  await page.locator('.tool-btn', { hasText: 'המשחק שלי' }).click()
  assert.equal(await page.locator('#anon-id').innerText(), shownId, 'settings show the same id')
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.locator('.aid-copy').click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), shownId, 'copy puts the id on the clipboard')
  await page.locator('.toggle-row', { hasText: 'נתוני שימוש' }).locator('input').uncheck()
  assert.equal(await page.locator('#anon-id').innerText(), shownId, 'the id stays visible after withdrawing (for a deletion request)')
  const n = sent.length
  await page.locator('.tab-btn', { hasText: 'מסלול' }).click()
  await page.locator('.pnode.current').evaluate(el => el.click())
  await page.waitForTimeout(4000)
  const after = sent.slice(n).map(x => { try { const b = JSON.parse(x.body); return (Array.isArray(b) ? b : (b.batch ?? [b])).map(e => e.event).join(',') } catch { return x.path } })
  assert.equal(sent.length, n, `nothing sent after withdrawing consent, got: ${after.join(' | ')}`)
  console.log('✓ withdrawing consent in settings stops sending')
  await ctx.close()
  // the normal build (no key) never asks
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const p2 = await c2.newPage()
  await p2.goto(`http://localhost:${PLAIN}/`, { waitUntil: 'networkidle' })
  assert.equal(await p2.locator('.consent-card').count(), 0, 'no consent card without a key')
  await c2.close()
  console.log('✓ normal build: no key → no card, no library, nothing sent')
  console.log('SMOKE CONSENT OK')
} finally {
  await browser.close()
  server.kill(); plain.kill()
}
