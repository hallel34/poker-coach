// Brief task 1: share cards. Every kind renders a 1080×1080 PNG without errors
// (dev panel #debug), the lesson-complete "שתף" shares a PNG file through
// navigator.share, and without file sharing it downloads the image instead.
// PW_CORE / CHROME as smoke-v6; serves dist on 8955. Writes the 4 cards to $SHARE_OUT if set.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const server = spawn('python3', ['-m', 'http.server', '8955', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
try {
  // 1) every kind renders
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const errors = []; page.on('pageerror', e => errors.push(String(e)))
    await page.goto('http://localhost:8955/#debug', { waitUntil: 'networkidle' })
    await page.locator('.dbg-share-btn').click()
    await page.waitForFunction(() => document.querySelectorAll('.dbg-share img').length === 4 && [...document.querySelectorAll('.dbg-share img')].every(i => i.complete && i.naturalWidth > 0))
    const sizes = await page.$$eval('.dbg-share img', imgs => imgs.map(i => [i.naturalWidth, i.naturalHeight]))
    assert.deepEqual(sizes, [[1080, 1080], [1080, 1080], [1080, 1080], [1080, 1080]])
    if (process.env.SHARE_OUT) {
      const pngs = await page.$$eval('.dbg-share img', async imgs => Promise.all(imgs.map(async i => { const b = await (await fetch(i.src)).arrayBuffer(); return [...new Uint8Array(b)] })))
      pngs.forEach((bytes, k) => writeFileSync(`${process.env.SHARE_OUT}/share-${['lesson', 'streak', 'week', 'level'][k]}.png`, Buffer.from(bytes)))
    }
    assert.deepEqual(errors, [])
    console.log('✓ share card renders as a 1080×1080 PNG for lesson, streak, week and level')
    await page.close()
  }
  // 2) lesson complete → share (with file sharing) and → download (without)
  for (const mode of ['share', 'download']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
    await ctx.addInitScript(m => {
      window.__shared = []
      if (m === 'share') {
        navigator.canShare = d => !!d?.files?.length
        navigator.share = async d => { window.__shared.push({ name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, text: d.text }) }
      } else { navigator.share = undefined; navigator.canShare = undefined }
      localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'regular', autoSpeak: false, termsSeen: {}, showOdds: false }))
      localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: '50', dismissedSetup: true }))
    }, mode)
    const page = await ctx.newPage()
    await page.goto('http://localhost:8955/', { waitUntil: 'networkidle' })
    await page.locator('.continue-btn').click()
    for (let i = 0; i < 80 && !(await page.locator('.complete-screen').count()); i++) {
      const b = page.locator('.lesson-screen .big-btn:visible, .lesson-inner .big-btn:visible').first()
      if (await page.locator('.opt-btn:enabled').count()) await page.locator('.opt-btn:enabled').first().click()
      else if (await b.count()) await b.click().catch(() => {})
      await page.waitForTimeout(80)
    }
    await page.locator('.complete-screen').waitFor({ timeout: 5000 })
    if (mode === 'share') {
      await page.locator('.share-btn').click()
      await page.waitForFunction(() => window.__shared.length === 1)
      const s = (await page.evaluate(() => window.__shared))[0]
      assert.equal(s.type, 'image/png'); assert.ok(s.size > 20000, `png size ${s.size}`)
      assert.ok(/סיימתי את/.test(s.text) && s.text.includes('localhost:8955'), `share text: ${s.text}`)
      console.log(`✓ lesson complete → navigator.share with ${s.name} (${Math.round(s.size / 1024)} KB): "${s.text.slice(0, 60)}…"`)
    } else {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.share-btn').click()])
      assert.match(dl.suggestedFilename(), /^poker-coach-(lesson|level|streak)\.png$/)
      await page.getByText('התמונה נשמרה במכשיר').waitFor()
      console.log(`✓ no file sharing → the image downloads (${dl.suggestedFilename()}) and the screen says so`)
    }
    await ctx.close()
  }
  console.log('SMOKE SHARE OK')
} finally { await browser.close(); server.kill() }
