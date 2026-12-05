// Round 4 / phase 1 + 4: nothing the player must read or tap hides under the bottom nav, and the
// tools pages load clean (no console errors, no raw icon glyphs), at 375x812 and 1280x800.
// Run: PW_CORE=... CHROME=... node tests/smoke-layout.mjs   (dist served on :8931)
import assert from 'node:assert'
const { chromium } = await import(process.env.PW_CORE)
const URL = process.env.APP_URL ?? 'http://localhost:8931/'
const b = await chromium.launch({ executablePath: process.env.CHROME })
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
let checks = 0

// The element, scrolled as far into view as the page allows, must end above the nav's top edge.
async function clearOfNav(p, loc, what) {
  await loc.first().waitFor({ state: 'visible', timeout: 8000 })
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await p.waitForTimeout(250)
  // an in-flow block higher up the page (the onboarding card under the first lesson) is brought into view
  if (await loc.first().evaluate(e => { const r = e.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight })) { await loc.first().evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150) }
  const el = await loc.first().boundingBox()
  const nav = await p.locator('.tabbar').boundingBox().catch(() => null)
  assert.ok(el, `${what}: visible`)
  const vh = await p.evaluate(() => innerHeight)
  // phone: the nav is at the bottom; desktop (≥768px): it is a bar at the top (Phase 3)
  if (nav && nav.y > vh / 2) assert.ok(el.y + el.height <= nav.y + 1, `${what}: ends at ${Math.round(el.y + el.height)}, the nav starts at ${Math.round(nav.y)}`)
  if (nav && nav.y <= vh / 2) assert.ok(el.y + el.height <= vh + 1 && el.y + el.height >= nav.y + nav.height, `${what}: ${Math.round(el.y)}..${Math.round(el.y + el.height)} vs the top nav ending at ${Math.round(nav.y + nav.height)}`)
  // and it is really on top at its centre (nothing drawn over it)
  const onTop = await loc.first().evaluate(e => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, Math.max(0, r.bottom - Math.min(r.height / 2, 10))); return !t ? `nothing at ${Math.round(r.top)}..${Math.round(r.bottom)} vh=${innerHeight} ${e.tagName}.${e.className} «${e.innerText.slice(0, 40)}»` : (e === t || e.contains(t) || t.contains(e)) ? '' : `${t.tagName.toLowerCase()}.${t.className} over ${e.tagName.toLowerCase()}.${e.className}` })
  assert.equal(onTop, '', `${what}: nothing covers it`)
  checks++
}
// the last visible, readable block at the bottom of the screen (a leaf-ish element with text)
async function lastBlock(p) {
  await p.evaluate(() => {
    document.querySelectorAll('[data-last-block]').forEach(e => e.removeAttribute('data-last-block'))
    const all = [...document.querySelectorAll('main *')].filter(e => !e.closest('.tabbar, header, [aria-hidden="true"], svg') && e.getBoundingClientRect().height > 0 && (e.innerText ?? '').trim() && e.children.length <= 3)
    let best = null, bottom = -Infinity
    for (const e of all) { const r = e.getBoundingClientRect(); if (r.bottom >= bottom) { bottom = r.bottom; best = e } }
    best?.setAttribute('data-last-block', '1')
  })
  return p.locator('[data-last-block]')
}
const noScrollX = async (p, what) => { const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(w <= 1, `${what}: no horizontal scroll (${w}px)`) }

for (const [w, h] of [[375, 812], [1280, 800]]) {
  const tag = `${w}x${h}`
  // ---- a brand-new player: onboarding steps 1 and 2 ----
  {
    const ctx = await b.newContext({ viewport: { width: w, height: h } })
    await ctx.addInitScript(() => { if (sessionStorage.getItem('x')) return; sessionStorage.setItem('x', '1'); localStorage.clear(); localStorage.setItem('poker-coach-intro-v1', 'seen') })
    const p = await ctx.newPage()
    await p.goto(URL, { waitUntil: 'networkidle' })
    await clearOfNav(p, p.locator('.zz-onboarding .level-opt').last(), `${tag} onboarding 1, last choice`)
    // the sheet never covers the first lesson node's own button
    const card = await p.locator('.zz-onboarding').boundingBox()
    const node = await p.locator('.zz-node.current .pnode').boundingBox()
    if (card && node) assert.ok(node.y + node.height <= card.y + 1 || node.y >= card.y + card.height, `${tag}: onboarding sheet does not sit on the lesson node`)
    await p.locator('.zz-onboarding .level-opt').first().click(); await p.waitForTimeout(400)
    const cta = p.locator('.zz-onboarding button.big-btn, .zz-onboarding .setup-card button').last()
    await clearOfNav(p, cta, `${tag} onboarding 2, its button`)
    await noScrollX(p, `${tag} onboarding`)
    await ctx.close()
  }
  // ---- a returning player ----
  const ctx = await b.newContext({ viewport: { width: w, height: h } })
  await ctx.addInitScript(t => { if (localStorage.getItem('x')) return; localStorage.setItem('x', '1'); localStorage.setItem('poker-coach-intro-v1', 'seen'); localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's200', dismissedSetup: true })); localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 140, hearts: 4, heartsDay: t, doneNodes: ['select-1', 'select-2'], lessonDays: [t], reinforce: {} })) }, today)
  const p = await ctx.newPage()
  const errors = []
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', e => errors.push(String(e)))
  await p.goto(URL, { waitUntil: 'networkidle' })
  for (let k = 0; k < 6 && await p.locator('.mo-ach').count(); k++) { await p.locator('.mo-ach').click(); await p.waitForTimeout(400) }
  // the path: the last unit's last node
  await clearOfNav(p, p.locator('.zz-section').last().locator('.pnode').last(), `${tag} path, last node`)
  await noScrollX(p, `${tag} path`)
  // היום שלי: the last quest / challenge
  await p.locator('.today-btn').click(); await p.waitForTimeout(500)
  await p.evaluate(() => window.scrollTo(0, 1e6)); await clearOfNav(p, await lastBlock(p), `${tag} today, last item`)
  await noScrollX(p, `${tag} today`)
  // the profile: "דיוק לפי רעיון" and the very last block
  await p.locator('.tabbar button').first().click(); await p.waitForTimeout(300)
  await p.locator('.icon-btn[aria-label="הפרופיל שלי"]').click(); await p.waitForTimeout(500)
  assert.ok((await p.locator('main').innerText()).includes('דיוק לפי רעיון'), `${tag}: profile shows "דיוק לפי רעיון"`)
  await p.evaluate(() => window.scrollTo(0, 1e6)); await clearOfNav(p, await lastBlock(p), `${tag} profile, bottom`)
  // רעיון א: the quick-drill trainer's start button
  await p.locator('.tab-btn', { hasText: 'תרגול מהיר' }).click()
  await p.locator('.day-card').first().click()
  await clearOfNav(p, p.getByRole('button', { name: 'בוא נתאמן' }), `${tag} idea 1, "בוא נתאמן"`)
  // tools pages: load, no console errors, no raw glyph icons, nothing hidden at the bottom
  for (const name of ['מילון', 'דף עזר', 'צ׳קליסט', 'השיעורים המלאים', 'ידיים מלאות', 'טבלת טווחים']) {
    await p.locator('.tab-btn', { hasText: 'כלים' }).click(); await p.waitForTimeout(300)
    await p.locator('main').getByText(name, { exact: false }).first().click(); await p.waitForTimeout(600)
    const txt = await p.locator('main').innerText()
    assert.ok(txt.length > 200, `${tag} ${name}: has content`)
    assert.ok(!/[✕▲▼↗↻▯�]/.test(txt), `${tag} ${name}: no raw icon glyph or broken character`)
    assert.ok(!/undefined|NaN/.test(txt), `${tag} ${name}: no undefined/NaN`)
    await p.evaluate(() => window.scrollTo(0, 1e6)); await clearOfNav(p, await lastBlock(p), `${tag} ${name}, bottom`)
    await noScrollX(p, `${tag} ${name}`)
  }
  // the table: its exit control is an SVG icon, never a glyph
  await p.locator('.tab-btn', { hasText: 'שולחן' }).click(); await p.waitForTimeout(400)
  const sit = p.getByRole('button', { name: /לשבת|לשולחן|התחל/ }).first()
  if (await sit.count()) { await sit.click(); await p.waitForTimeout(600) }
  const x = p.locator('.x-btn[aria-label="יציאה מהשולחן"]')
  if (await x.count()) { assert.equal(await x.locator('svg').count(), 1, `${tag}: table exit is an SVG icon`); assert.equal((await x.innerText()).trim(), '', `${tag}: table exit has no glyph text`); checks++ }
  assert.deepEqual(errors.filter(e => !/favicon|net::ERR/.test(e)), [], `${tag}: no console errors`)
  await ctx.close()
}
await b.close()
console.log(`layout: ${checks} checks passed`)
