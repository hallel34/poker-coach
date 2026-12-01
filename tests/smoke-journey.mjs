// Journey smoke (2026-11-29): the progression layer end to end — a perfect
// lesson fills quests and unlocks achievements (once), XP and the journey
// persist across a reload, an upgrading user is seeded from old data,
// malformed journey storage is recovered, the profile renders, the
// adaptive review opens the drill, and the practice table has a sound
// toggle. Run after `npm run build` and `node tests/compile-tests.mjs`.
// Paths: PW_CORE / CHROME env vars, as smoke-v6.
import { spawn } from 'node:child_process'
import assert from 'node:assert'
import { mkdirSync } from 'node:fs'

const ROOT = new URL('..', import.meta.url).pathname
const PW_CORE = process.env.PW_CORE ?? '/home/hatch/workspace/pwtest-v5/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell'
const { chromium } = await import(PW_CORE)
const PORT = 8939
const BASE = `http://localhost:${PORT}/`
mkdirSync(`${ROOT}qa-shots`, { recursive: true })
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', 'dist'], { cwd: ROOT, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const errors = []
const { ALL_HANDS: SCRIPTED } = await import('/tmp/pokertest/hands.js')

async function newPage(label, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', m => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`${label}: ${String(e)}`))
  await page.goto(BASE, { waitUntil: 'load' })
  await page.waitForSelector('.pnode')
  return { ctx, page }
}
const ls = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), key)
async function playPerfectLesson(page) {
  await page.locator('.pnode.current').evaluate(el => el.click())
  await page.getByText('התחל שיעור').click()
  let flashSeen = false
  for (let i = 0; i < 80; i++) {
    if (await page.getByText('השיעור הושלם').isVisible().catch(() => false)) return flashSeen
    if (await page.locator('.review-item').count() > 0) { await page.locator('.action-dock .big-btn').click(); await page.waitForTimeout(80); continue }
    const title = await page.locator('.hand-title').innerText()
    const sit = (await page.locator('.situation-card .q-text').innerText()).trim()
    const d = SCRIPTED.find(h => h.title === title)?.decisions.find(x => x.situation.trim() === sit)
    assert.ok(d, `decision not found: ${title}`)
    const a = d.actions.find(x => x.correct)
    await page.locator('.opt-btn', { hasText: a.label }).first().click()
    if (!a.end && await page.locator('.decision-flash').count()) flashSeen = true
    await page.waitForTimeout(80)
  }
  throw new Error('lesson never completed')
}

try {
  // ---------- A. perfect lesson → quests, achievements, XP, persistence ----------
  {
    const { ctx, page } = await newPage('A')
    assert.ok(await page.locator('.home-stats-row').isVisible(), 'stats row on home')
    await page.evaluate(() => localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: '50', dismissedSetup: true })))
    await page.evaluate(() => localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true })))
    await page.reload({ waitUntil: 'load' })
    await page.locator('.today-btn').click()
    assert.ok(await page.locator('.player-card').isVisible(), 'player header on "today"')
    assert.equal(await page.locator('.quest').count(), 3, 'three daily quests')
    await page.locator('.tab-btn', { hasText: 'מסלול' }).click(); await page.waitForSelector('.pnode.current')
    const flash = await playPerfectLesson(page)
    assert.ok(flash, 'a right decision that continues the hand shows the flash')
    await page.waitForTimeout(400)
    const j = await ls(page, 'poker-coach-journey-v1'), g = await ls(page, 'poker-coach-game-v1')
    assert.equal(j.counters.lessons, 1); assert.equal(j.counters.perfect, 1)
    assert.ok(j.unlocked['first-lesson'] && j.unlocked.perfect, `achievements unlocked: ${Object.keys(j.unlocked)}`)
    assert.ok(j.counters.dec >= 3 && j.counters.ok === j.counters.dec, 'every decision counted, all right')
    assert.ok(Object.keys(j.skills).length >= 2, 'review memory per spot-type')
    const xpAfter = g.xp
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.pnode.done'); await page.waitForTimeout(400)
    const g2 = await ls(page, 'poker-coach-game-v1'), j2 = await ls(page, 'poker-coach-journey-v1')
    assert.equal(g2.xp, xpAfter, 'no reward is granted twice after a reload')
    assert.deepEqual(Object.keys(j2.unlocked).sort(), Object.keys(j.unlocked).sort())
    assert.ok((await page.locator('body').innerText()).includes(`${g2.xp} XP`), 'XP shown on home')
    // the third daily quest rotates by date (hand / review / perfect): only on a "perfect" day does
    // one perfect lesson finish a quest; every day it moves the "correct" quest (4 of 5)
    const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
    const { questsFor } = await import('/tmp/pokertest/journey.js')
    const perfectDay = questsFor(new Date(today + 'T12:00:00')).some(q => q.id === 'perfect')
    if (perfectDay) { await page.locator('.today-btn').click(); assert.ok(await page.locator('.quest.done').count() >= 1, 'the perfect-lesson quest shows as done'); await page.locator('.tab-btn', { hasText: 'מסלול' }).click() }
    assert.ok((j2.days[today]?.mok ?? 0) >= 3, `the "correct" quest moved: ${j2.days[today]?.mok}`)
    await page.screenshot({ path: `${ROOT}qa-shots/journey-home.png` })
    // profile (the header's profile button)
    await page.locator('.icon-btn[aria-label="הפרופיל שלי"]').click()
    await page.waitForSelector('.profile')
    assert.equal(await page.locator('.ach.got').count(), Object.keys(j2.unlocked).length, 'profile lists the unlocked achievements')
    assert.ok(!(await page.locator('.look-opt.cb.cb-ruby').isDisabled()), 'perfect lesson unlocked the ruby card back')
    await page.locator('.look-opt.cb.cb-ruby').click()
    assert.equal(await page.evaluate(() => document.documentElement.dataset.cardback), 'ruby')
    await page.screenshot({ path: `${ROOT}qa-shots/journey-profile.png`, fullPage: true })
    console.log(`✓ A: perfect lesson → ${Object.keys(j.unlocked).length} achievements, quests, ${xpAfter} XP; nothing granted twice after reload; profile + cosmetics`)
    await ctx.close()
  }

  // ---------- B. upgrading user + malformed storage ----------
  {
    const { ctx, page } = await newPage('B')
    await page.evaluate(() => {
      localStorage.setItem('poker-coach-trainer-v1', JSON.stringify({ select: { 'fold-junk-first': { streak: 2, attempts: 4, correct: 3, mastered: true } } }))
      localStorage.removeItem('poker-coach-journey-v1')
    })
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.pnode')
    const j = await ls(page, 'poker-coach-journey-v1')
    assert.equal(j.counters.dec, 4); assert.equal(j.counters.ok, 3)
    await page.evaluate(() => localStorage.setItem('poker-coach-journey-v1', '{not json'))
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.pnode')
    assert.equal((await ls(page, 'poker-coach-journey-v1')).v, 1, 'malformed journey is rebuilt')
    console.log('✓ B: upgrading user seeded from mastery; malformed journey storage recovered')
    await ctx.close()
  }

  // ---------- C. adaptive review opens the drill on the due spot-types ----------
  {
    const { ctx, page } = await newPage('C')
    const real = (await import('/tmp/pokertest/scenarios.js')).spotTypesOfIdea('draws')[0]
    await page.evaluate(t => {
      const old = Date.now() - 20 * 864e5
      localStorage.setItem('poker-coach-journey-v1', JSON.stringify({ v: 1, skills: { [`draws/${t}`]: { last: old, box: 0, seen: 3, ok: 1, wrong: 2 } } }))
    }, real)
    await page.reload({ waitUntil: 'load' }); await page.locator('.today-btn').click(); await page.waitForSelector('.coach-go')
    await page.locator('.coach-go').click()
    await page.waitForSelector('.opt-btn')
    assert.equal(await page.locator('.tab-btn.on').innerText(), 'תרגול מהיר')
    console.log('✓ C: adaptive review → quick drill opens straight on the due spot-types')
    await ctx.close()
  }

  // ---------- D. table sound toggle + layouts without horizontal scroll ----------
  {
    const { ctx, page } = await newPage('D')
    await page.locator('.tab-btn', { hasText: 'שולחן' }).click()
    await page.getByText('שב לשולחן').click()
    await page.waitForSelector('.gt-sound')
    const before = (await ls(page, 'poker-coach-journey-v1')).sound
    await page.locator('.gt-sound').click()
    assert.equal((await ls(page, 'poker-coach-journey-v1')).sound, !before, 'sound preference persists')
    await ctx.close()
    for (const [w, h] of [[360, 740], [390, 844], [430, 932], [1280, 800], [1440, 900]]) {
      const { ctx: c2, page: p2 } = await newPage(`D${w}`, { width: w, height: h })
      for (const go of [null, '.icon-btn[aria-label="הפרופיל שלי"]']) {
        if (go) { await p2.locator(go).click(); await p2.waitForSelector('.profile') }
        const sw = await p2.evaluate(() => document.documentElement.scrollWidth)
        assert.ok(sw <= w, `${w}x${h} ${go ? 'profile' : 'home'}: horizontal scroll (${sw})`)
      }
      await c2.close()
    }
    console.log('✓ D: table sound toggle persists; home + profile without horizontal scroll at 360/390/430/1280/1440')
  }

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`)
  console.log('SMOKE JOURNEY OK')
} finally {
  await browser.close()
  server.kill()
}
