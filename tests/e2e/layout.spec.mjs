// Table phone round, stage 0: the practice table on three phone sizes (360×780, 390×844, 412×915).
// 40 hands each — all-ins (3 players, side pots), showdowns, preflop folds, decisions facing a raise —
// and on every state: no label (pot banner, winner / hand badge, action bubble, chip stack, a player's
// cards, the odds box, the coach card, the result line, a seat plate) overlaps the text of another,
// and nothing leaves the screen. A failure saves a screenshot (tests/e2e/screenshots/layout-fail-*).
import assert from 'node:assert/strict'
import { serve, launch, closeBrowser, watch, suite, noCrashScreen, shot, DIST } from './lib.mjs'

const S = suite('layout')
const srv = await serve(() => DIST, Number(process.env.LAYOUT_PORT ?? 9106))
const browser = await launch()
const SIZES = [{ width: 360, height: 780 }, { width: 390, height: 844 }, { width: 412, height: 915 }].filter(v => !process.env.LAYOUT_WIDTHS || process.env.LAYOUT_WIDTHS.split(',').includes(String(v.width)))
const HANDS = Number(process.env.LAYOUT_HANDS ?? 40)
const SIDE_POT_SEED = Number(process.env.LAYOUT_SEED ?? 6) // seed 6: a side pot at the 4th hand of paying before the flop and going all-in after it

// in the page: every label's box, and the problems between them
// a picture for the PR: a passing toast (an achievement) is closed first, so it covers nothing
async function cleanShot(p, name) {
  const x = p.locator('.cel-x')
  for (let k = 0; k < 3 && await x.count(); k++) { await x.first().click().catch(() => {}); await p.waitForTimeout(300) }
  await shot(p, name)
}
function measure() {
  const vw = document.documentElement.clientWidth
  const KINDS = [
    ['pot', '.gt-center .pot-line'], ['badge', '.gt-badge'], ['bet', '.gt-bet'], ['cards', '.gt-oppcards .pcard'],
    ['hero-cards', '.gt-hero-cards .pcard'], ['board', '.board .pcard'], ['odds', '.gt-odds-tag'], ['plate', '.gt-plate'],
    ['coach', '.gt-coach'], ['result', '.result-banner'], ['dealer', '.gt-dealer'], ['showdown', '.gt-showdown'],
    ['chips', '.hero-stacks'],
  ]
  // what the eye sees: a box inside a scroll area (.gt-info) that is scrolled past the area's edge is clipped —
  // only the part inside every clipping ancestor counts (a result line scrolled up under the table is hidden)
  const clipOf = el => {
    let c = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 }
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a)
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
      const q = a.getBoundingClientRect()
      c = { left: Math.max(c.left, q.left), top: Math.max(c.top, q.top), right: Math.min(c.right, q.right), bottom: Math.min(c.bottom, q.bottom) }
    }
    return c
  }
  const clip = (q, c) => { const left = Math.max(q.left, c.left), top = Math.max(q.top, c.top), right = Math.min(q.right, c.right), bottom = Math.min(q.bottom, c.bottom)
    return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) } }
  const els = []
  for (const [kind, sel] of KINDS) for (const el of document.querySelectorAll(sel)) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const raw = el.getBoundingClientRect(), cl = clipOf(el)
    const r = clip(raw, cl)
    if (r.width < 2 || r.height < 2) continue
    // the TEXT of the element: the boxes of its text lines (a face-down card or a chip pile has none —
    // its own box is what can cover someone else's text)
    const tr = []
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.textContent.trim() || t.parentElement.closest('.sr-only, [aria-hidden="true"]:not(.gt-bet)')) continue
      const rg = document.createRange(); rg.selectNodeContents(t)
      for (const q0 of rg.getClientRects()) { const q = clip(q0, cl); if (q.width > 1 && q.height > 1) tr.push(q) }
    }
    els.push({ kind, el, r, raw, tr, text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40) })
  }
  const cut = (a, b) => [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)]
  const out = []
  const TOL = 2
  // item 1.2: every hand code on the table screen ("(J-J, 8-8)", "(6-6-6)") sits in <bdi dir="ltr">
  const CODE = /\((?:10|[2-9AKQJT])(?:-(?:10|[2-9AKQJT]))+(?:, ?(?:10|[2-9AKQJT])(?:-(?:10|[2-9AKQJT]))+)*\)/
  const tw0 = document.createTreeWalker(document.querySelector('.game-screen') ?? document.body, NodeFilter.SHOW_TEXT)
  for (let t = tw0.nextNode(); t; t = tw0.nextNode()) {
    const m = CODE.exec(t.textContent)
    if (m && !t.parentElement.closest('bdi[dir="ltr"], .sr-only') && t.parentElement.checkVisibility()) out.push(`the hand code «${m[0]}» is not isolated (bdi) in «${t.textContent.trim().slice(0, 50)}»`)
  }
  // a plate's word never breaks across lines ("את|ה"), and its text stays inside the plate
  for (const a of els) if (a.kind === 'plate' || a.kind === 'badge') {
    const tw = document.createTreeWalker(a.el, NodeFilter.SHOW_TEXT)
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (t.parentElement.closest('.sr-only, [aria-hidden="true"]')) continue
      for (const m of t.textContent.matchAll(/\S+/g)) {
        const rg = document.createRange(); rg.setStart(t, m.index); rg.setEnd(t, m.index + m[0].length)
        const lines = new Set([...rg.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top)))
        if (lines.size > 1) out.push(`${a.kind} «${a.text}»: the word «${m[0]}» breaks across lines`)
      }
    }
    for (const q of a.tr) if (q.left < a.r.left - TOL || q.right > a.r.right + TOL) { out.push(`${a.kind} «${a.text}»: text runs out of its box`); break }
  }
  for (const a of els) {
    if (a.raw.left < -1 || a.raw.right > vw + 1) out.push(`${a.kind} «${a.text}» leaves the screen (${Math.round(a.raw.left)}..${Math.round(a.raw.right)} of ${vw})`)
  }
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j]
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue
    if (a.kind === b.kind && (a.kind === 'cards' || a.kind === 'board' || a.kind === 'hero-cards')) continue // a hand's two cards may tuck
    if (a.kind === 'dealer' && b.kind === 'dealer') continue
    // a's box over b's text, or b's box over a's text
    let worst = null
    for (const [x, y] of [[a, b], [b, a]]) for (const q of y.tr) { const [w, h] = cut(x.r, q); if (w > TOL && h > TOL && (!worst || w * h > worst[0] * worst[1])) worst = [w, h] }
    if (worst) out.push(`${a.kind} «${a.text}» × ${b.kind} «${b.text}» (${Math.round(worst[0])}×${Math.round(worst[1])}px)`)
  }
  return out
}

// in the page: the cards under the table (each child of .gt-info) — no two rectangles overlap, none lies
// under the action row: scrolled into view, each one is wholly inside the scroll area, and the scroll area
// ends above the dock
function underTable() {
  const info = document.querySelector('.gt-info'), dock = document.querySelector('.gt-dock')
  if (!info) return []
  const out = [], vw = document.documentElement.clientWidth
  const kids = [...info.children].filter(el => el.checkVisibility() && el.getBoundingClientRect().height > 1)
  const name = el => `${el.className.split(' ')[0] || el.tagName}«${(el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 28)}»`
  const ir = info.getBoundingClientRect(), dr = dock?.getBoundingClientRect()
  if (dr && dr.height > 0 && ir.bottom > dr.top + 1) out.push(`the scroll area runs under the action row (${Math.round(ir.bottom)} > ${Math.round(dr.top)})`)
  for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
    const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect()
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    if (w > 1 && h > 1) out.push(`${name(kids[i])} × ${name(kids[j])} overlap (${Math.round(w)}×${Math.round(h)}px)`)
  }
  // inside a card too: its parts never overlap (the odds line, the coach's button / words)
  for (const card of info.querySelectorAll('.gt-coachcard, .gt-statusbar, .rule-bubble')) {
    const parts = [...card.children].filter(el => el.checkVisibility() && el.getBoundingClientRect().height > 1)
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i].getBoundingClientRect(), b = parts[j].getBoundingClientRect()
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (w > 1 && h > 1) out.push(`in ${name(card)}: ${name(parts[i])} × ${name(parts[j])} (${Math.round(w)}×${Math.round(h)}px)`)
    }
  }
  for (const el of kids) {
    el.scrollIntoView({ block: 'nearest' })
    const r = el.getBoundingClientRect(), ir2 = info.getBoundingClientRect()
    if (r.left < -1 || r.right > vw + 1) out.push(`${name(el)} leaves the screen`)
    // the area keeps scroll-padding at its ends: a card fits only if it fits inside them
    const cs = getComputedStyle(info), pad = (parseFloat(cs.scrollPaddingTop) || 0) + (parseFloat(cs.scrollPaddingBottom) || 0)
    const fits = r.height <= ir2.height - pad
    if (fits && (r.top < ir2.top - 1 || r.bottom > ir2.bottom + 1)) out.push(`${name(el)} cannot be read whole (${Math.round(r.top)}..${Math.round(r.bottom)} in ${Math.round(ir2.top)}..${Math.round(ir2.bottom)})`)
    // a card taller than the area: its end can be scrolled into view, above the action row
    if (!fits) {
      el.scrollIntoView({ block: 'start' }); const s0 = el.getBoundingClientRect(), i2 = info.getBoundingClientRect(); if (s0.top < i2.top - 1) out.push(`${name(el)}: its start cannot be scrolled into view`)
      el.scrollIntoView({ block: 'end' }); const e = el.getBoundingClientRect(), i3 = info.getBoundingClientRect(); if (e.bottom > i3.bottom + 1) out.push(`${name(el)}: its end cannot be scrolled into view`)
    }
    // what shows of it (the scroll area clips the rest) never lies under the action row
    const shown = { top: Math.max(r.top, ir2.top), bottom: Math.min(r.bottom, ir2.bottom) }
    if (dr && dr.height > 0 && shown.bottom > dr.top + 1 && shown.top < dr.bottom) out.push(`${name(el)} lies under the action row`)
  }
  info.scrollTop = 0
  return out
}

for (const vp of SIZES) {
  const tag = `${vp.width}x${vp.height}`
  await S.step(`${tag}: ${HANDS} hands, no overlaps, nothing off screen`, async () => {
    // a fresh player at the table; with a seed, the deals and the bots' choices follow a fixed random sequence
    // (the table's only randomness is Math.random: the shuffle and botDecide)
    const openTable = async (seed) => {
      const ctx = await browser.newContext({ viewport: vp, locale: 'he-IL', deviceScaleFactor: 1, serviceWorkers: 'block' })
      await ctx.addInitScript(() => { if (!localStorage.getItem('e2e-init')) { localStorage.setItem('e2e-init', '1'); localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ botSpeed: 'fast', level: 'some' })) } })
      if (seed != null) await ctx.addInitScript(s => { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }, seed)
      const p = watch(await ctx.newPage(), `layout-${tag}${seed != null ? '-seeded' : ''}`)
      await p.goto(srv.base + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
      if (await p.locator('.level-opt').count()) { await p.locator('.level-opt').nth(1).click(); await p.waitForTimeout(300) }
      if (await p.locator('.setup-card .setup-later').count()) await p.locator('.setup-card .setup-later').click()
      await p.waitForTimeout(300)
      await p.locator('.tab-btn', { hasText: 'שולחן' }).click()
      await p.getByText(/שב לשולחן|חזור לשולחן/).first().click(); await p.locator('.game-screen').waitFor()
      return { ctx, p }
    }
    let { ctx, p } = await openTable(null)
    let hunt = false
    try {
      const problems = new Map()
      let twoPair = false, underChecks = 0, hands = 0, allins = 0, sidePots = 0, showdowns = 0, folds = 0, facingRaise = 0, states = 0, lastSig = ''
      const t0 = Date.now()
      const check = async where => {
        states++
        for (const f of await p.evaluate(measure)) if (!problems.has(f)) {
          problems.set(f, where)
          if (problems.size <= 6) await shot(p, `layout-fail-${tag}-${problems.size}`)
        }
      }
      // the round asks for a side pot among the hands: past HANDS, play on (calling every bet) until one shows
      // A side pot is rare in random play (about 1 hand in 100), so past HANDS without one, a second player sits
      // down at a seeded table (SIDE_POT_SEED) , pays before the flop and goes all-in after it until a short stack's all-in splits the pot.
      while ((hands < HANDS || (sidePots === 0 && hands < HANDS * 3)) && Date.now() - t0 < 900000) {
        if (hands >= HANDS && sidePots === 0 && !hunt) {
          hunt = true; await ctx.close(); ({ ctx, p } = await openTable(SIDE_POT_SEED)); lastSig = ''
          console.log(`    ${tag}: no side pot in ${hands} hands — a seeded table (seed ${SIDE_POT_SEED}) plays on`)
        }
        await p.waitForTimeout(120)
        await noCrashScreen(p, `${tag} hand ${hands}`)
        const sig = await p.locator('.game-screen').innerText().catch(() => '')
        if (sig !== lastSig) { lastSig = sig; await p.waitForTimeout(260); await check(`hand ${hands + 1}`) }
        const rebuy = p.locator('.game-screen .rebuy-btn')
        if (await rebuy.count()) { await rebuy.click(); continue }
        const nxt = p.locator('.game-screen button', { hasText: 'יד הבאה' })
        if (await nxt.count()) {
          // the hand just ended: read the screen again (sig may be from the state before the result line)
          const end = await p.locator('.game-screen').innerText().catch(() => '')
          if (end !== lastSig) { lastSig = end; await p.waitForTimeout(260); await check(`hand ${hands + 1} result`) }
          if (/קופת צד/.test(end)) { sidePots++; if (sidePots === 1) await cleanShot(p, `layout-${tag}-side-pot`) }
          if (await p.locator('.gt-oppcards .pcard:not(.back)').count()) showdowns++
          if (!twoPair && /שני זוגות/.test(await p.locator('.gt-grid').innerText().catch(() => ''))) { twoPair = true; await cleanShot(p, `layout-${tag}-two-pair`) }
          await nxt.click(); hands++; continue
        }
        const acts = p.locator('.game-screen .actions')
        if (!(await acts.count())) continue
        const facing = await p.locator('.game-screen .actions button.call').count()
        if (facing && !hunt) { // (the seeded table only plays: opening the coach draws from Math.random too, which would move the deal)
          facingRaise++
          const flag = async (step) => { for (const f of await p.evaluate(underTable)) if (!problems.has(`under the table (${step}): ${f}`)) { problems.set(`under the table (${step}): ${f}`, `hand ${hands + 1}`); if (problems.size <= 6) await shot(p, `layout-fail-${tag}-${problems.size}`) } }
          await flag('decision')
          const hintBtn = p.locator('.gt-info .hint-btn:not(.nums-btn)')
          if (await hintBtn.count()) { await hintBtn.click(); await p.waitForTimeout(150); await flag('the coach opened'); underChecks++; if (underChecks === 2) { await cleanShot(p, `layout-${tag}-facing-raise`) } }
          for (const more of ['.gt-info .status-line', '.gt-info .gt-coach', '.gt-info .rb-why-btn']) {
            const b = p.locator(more)
            if (await b.count() && await b.first().getAttribute('aria-expanded') === 'false') { await b.first().click(); await p.waitForTimeout(150); await flag(`${more.split(' ')[1]} opened`) }
          }
          for (const more of ['.gt-info .status-line', '.gt-info .gt-coach', '.gt-info .rb-why-btn']) {
            const b = p.locator(more)
            if (await b.count() && await b.first().getAttribute('aria-expanded') === 'true') await b.first().click().catch(() => {})
          }
        }
        // past HANDS: pay before the flop and go all-in after it (several players with unequal stacks)
        const plan = hunt || hands >= HANDS ? (await p.locator('.game-screen .board .pcard:not(.back)').count() ? 0 : 2) : hands % 4
        if (plan === 0) { // all-in
          const open = p.locator('.game-screen .actions button.raise', { hasText: /העלאה…|הימור…/ })
          if (await open.count()) {
            await open.first().click(); await p.locator('.gt-bet-range').waitFor()
            await p.locator('.gt-bet-range').evaluate(el => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, el.max); el.dispatchEvent(new Event('input', { bubbles: true })) })
            await check(`hand ${hands + 1} sizer`)
            await p.locator('.sizer-go').click(); allins++; continue
          }
          const shove = p.locator('.game-screen .actions button.allin')
          if (await shove.count()) { await shove.click(); allins++; continue }
        }
        if (plan === 1) { const f = p.locator('.game-screen .actions button.fold'); if (await f.count()) { await f.click(); folds++; continue } }
        const c = p.locator('.game-screen .actions button.call, .game-screen .actions button.check').first()
        if (await c.count()) await c.click().catch(() => {})
      }
      console.log(`    ${tag}: ${hands} hands, ${states} states, ${underChecks} coach cards opened facing a bet, ${allins} all-ins, ${sidePots} side pots, ${showdowns} showdowns, ${folds} folds, ${facingRaise} decisions facing a bet`)
      assert.ok(hands >= HANDS, `hands played: ${hands}`)
      assert.ok(allins > 0 && showdowns > 0 && folds > 0 && facingRaise > 0, 'every kind of hand was played')
      assert.ok(underChecks > 0, 'the coach card was opened at a decision facing a raise')
      const kinds = {}
      for (const f of problems.keys()) { const k = f.replace(/«[^»]*»/g, '').replace(/\(.*\)/, '').replace(/\s+/g, ' ').trim(); kinds[k] = (kinds[k] ?? 0) + 1 }
      assert.equal(problems.size, 0, `${problems.size} layout problems — ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(' | ')}\n${[...problems].slice(0, 25).map(([f, w]) => `[${w}] ${f}`).join('\n')}`)
      assert.ok(sidePots > 0, 'an all-in with unequal stacks made a side pot')
    } catch (e) {
      await shot(p, `layout-stuck-${tag}`)
      throw new Error(`${String(e.message).split('\n').slice(0, 6).join(' | ')}`)
    } finally { await ctx.close() }
  })
}
await closeBrowser(); await srv.close()
process.exit(S.done())
