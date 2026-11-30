// Stage א — PokerBear chips end to end: a lesson earns chips (1 per XP + 1 per right
// answer), the header chip shows the balance and opens the shop, buying spends chips and
// unlocks the look (wearable at once), a held freeze covers a missed day on open, and
// everything survives a reload. PW_CORE / CHROME as smoke-v6; serves dist on 8958.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8958'
const server = spawn('python3', ['-m', 'http.server', '8958', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const key = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const errors = []
const ls = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), k)
try {
  // 1) a lesson earns chips; the header shows them
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await ctx.addInitScript(() => { if (localStorage.getItem('poker-coach-prefs-v1')) return; localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true })); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: '50', dismissedSetup: true })) })
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)))
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    assert.equal((await p.locator('.coin-chip b').innerText()).trim(), '0')
    await p.locator('.continue-btn').click()
    for (let i = 0; i < 120 && !(await p.locator('.complete-screen').count()); i++) {
      if (await p.locator('.opt-btn:enabled').count()) await p.locator('.opt-btn:enabled').first().click().catch(() => {})
      else await p.locator('.lesson-screen .big-btn:visible, .action-dock .big-btn:visible').first().click({ timeout: 800 }).catch(() => {})
      await p.waitForTimeout(60)
    }
    await p.waitForTimeout(800)
    const g = await ls(p, 'poker-coach-game-v1'), j = await ls(p, 'poker-coach-journey-v1')
    assert.ok(j.wallet.coins >= g.xp && j.wallet.coins === j.wallet.earned, `chips ${j.wallet.coins} for ${g.xp} XP (+ right answers)`)
    assert.ok(j.wallet.coins - g.xp === j.counters.ok, `1 per right answer: ${j.wallet.coins} - ${g.xp} vs ${j.counters.ok}`)
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    assert.equal(Number((await p.locator('.coin-chip b').innerText()).trim()), j.wallet.coins, 'the header shows the balance after a reload')
    console.log(`✓ a lesson earned ${j.wallet.coins} chips (${g.xp} XP + ${j.counters.ok} right answers); header shows them`)
    await ctx.close()
  }
  // 2) shop: buy, spend, wear; 3) a freeze covers a missed day
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await ctx.addInitScript(([a, b]) => {
      if (localStorage.getItem('poker-coach-game-v1')) return
      localStorage.setItem('poker-coach-intro-v1', 'seen')
      localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 300, hearts: 5, heartsDay: a, doneNodes: ['select-1'], lessonDays: [a, b], reinforce: {} }))
      localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true }))
      localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: '50', dismissedSetup: true }))
      localStorage.setItem('poker-coach-journey-v1', JSON.stringify({ v: 1, wallet: { coins: 260, earned: 400, items: [], freezes: 1 } }))
    }, [key(2), key(3)])
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)))
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await p.waitForTimeout(600)
    const g0 = await ls(p, 'poker-coach-game-v1'), j0 = await ls(p, 'poker-coach-journey-v1')
    assert.deepEqual(g0.frozenDays, [key(1)], 'yesterday was frozen'); assert.equal(j0.wallet.freezes, 0)
    assert.equal((await p.locator('.streak-btn b').innerText()).trim(), '3', 'the streak survives (2 lesson days + 1 frozen)')
    console.log('✓ a held freeze covered yesterday; the streak stayed at 3')
    await p.locator('.coin-chip').click()
    await p.locator('.shop').waitFor()
    const navy = p.locator('.shop-item', { hasText: 'שולחן כחול' })
    const before = (await ls(p, 'poker-coach-journey-v1')).wallet // achievements unlocked on open may have added chips
    await navy.locator('.shop-btn').click()
    const j1 = await ls(p, 'poker-coach-journey-v1')
    assert.equal(j1.wallet.coins, before.coins - 200); assert.deepEqual(j1.wallet.items, ['felt:navy']); assert.equal(j1.wallet.earned, before.earned, 'spending never lowers lifetime')
    await navy.getByRole('button', { name: 'ללבוש' }).click()
    assert.equal((await ls(p, 'poker-coach-journey-v1')).look.felt, 'navy')
    assert.ok(await p.locator('.shop-item', { hasText: 'גב קלפים זהב' }).locator('.shop-btn').isDisabled(), 'not enough chips → disabled')
    await p.reload({ waitUntil: 'networkidle' })
    assert.equal(Number((await p.locator('.coin-chip b').innerText()).trim()), j1.wallet.coins)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll')
    console.log(`✓ shop: bought the navy table for 200 (${before.coins} → ${j1.wallet.coins}), wore it, gold disabled, kept after reload`)
    await ctx.close()
  }
  assert.deepEqual(errors, [])
  console.log('SMOKE COINS OK')
} finally { await browser.close(); server.kill() }
