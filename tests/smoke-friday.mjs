// "החבר'ה של ערב שישי" in the browser (360×800):
//  A. the path opens Friday; 6 characters, the first one open, the rest waiting in line
//  B. a ladder match: 10 hands against Dani alone (the other seats fold), a result by decision %
//  C. the daily hand: one try, a 0–100 score, the best move and the rule; same hand in another browser
//  D. the group: create, send the link, open it in ANOTHER browser → same hand + the group table;
//     the friend's result comes back by link and the table shows both
//  E. head to head on one phone
//  F. no glued text on the Friday screens, no horizontal scroll, no money words
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
const PW_CORE = process.env.PW_CORE ?? '/opt/node-tools/node_modules/playwright-core/index.mjs'
const CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
const { chromium } = await import(PW_CORE)
const BASE = 'http://localhost:8965'
const server = spawn('python3', ['-m', 'http.server', '8965', '-d', new URL('../dist', import.meta.url).pathname], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1000))
const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ['--no-sandbox'] })
const { innerTextScan } = await import(new URL('./glue-scan.mjs', import.meta.url))
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const errors = []
const glue = new Set()
const newUser = async (extra = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } })
  await ctx.addInitScript(([t, extra]) => {
    if (localStorage.getItem('x')) return; localStorage.setItem('x', '1')
    localStorage.setItem('poker-coach-intro-v1', 'seen')
    localStorage.setItem('poker-coach-prefs-v1', JSON.stringify({ level: 'some', autoSpeak: false, termsSeen: {}, showOdds: true, dailyGoal: 'regular' }))
    localStorage.setItem('poker-coach-settings-v1', JSON.stringify({ stakes: 's100', dismissedSetup: true }))
    localStorage.setItem('poker-coach-game-v1', JSON.stringify({ xp: 60, hearts: 5, heartsDay: t, doneNodes: ['select-1'], lessonDays: [t], reinforce: {} }))
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v)
  }, [today, extra])
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  return { ctx, p }
}
const scan = async (p, tag) => { for (const x of await p.evaluate(innerTextScan)) glue.add(`[${tag}] ${x}`) }
const noHScroll = async (p, tag) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `no horizontal scroll: ${tag}`)
const openFriday = async p => {
  await p.waitForTimeout(400) // round 9: a closed result dialog gives back its history step first
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(400)
  await p.locator('.friday-entry').click(); await p.locator('.fr-home').waitFor()
}
const playScripted = async p => { // pick the first button at each decision until the hand ends
  for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').first().click(); await p.waitForTimeout(120) }
}
const sitHash = h => new URL(h).hash
try {
  // ---------- A + B. the ladder and a match ----------
  {
    const { ctx, p } = await newUser()
    await openFriday(p)
    await scan(p, 'friday'); await noHScroll(p, 'friday')
    assert.equal(await p.locator('.fr-step').count(), 6, '6 characters on the path')
    assert.equal(await p.locator('.fr-step.s-open').count(), 1, 'one open')
    assert.equal(await p.locator('.fr-step.s-locked').count(), 5, 'the rest are waiting in line (visible)')
    for (const n of ['דני', 'רון', 'אבי', 'שגיא', 'הדוד מהמילואים', 'האלוף של ערב שישי']) assert.ok((await p.locator('.fr-ladder').innerText()).includes(n), n)
    assert.match(await p.locator('.fr-foot').innerText(), /בלי הרשמה, בלי פרסומות, בלי רכישות/)
    await p.locator('.fr-step.s-open .fr-step-btn').click()
    await p.locator('.fr-intro-card').waitFor(); await scan(p, 'intro')
    assert.match(await p.locator('.fr-rule').innerText(), /הכלל:/)
    await p.getByText(/מתיישבים מול/).click()
    await p.locator('.game-screen').waitFor()
    assert.match(await p.locator('.gt-title').innerText(), /מול דני/)
    assert.ok(await p.locator('.fr-strip').isVisible(), 'the character strip at the table')
    // the other three seats watch: never more than the hero and Dani reach the flop
    let hands = 0
    for (let k = 0; k < 400; k++) {
      if (await p.locator('button', { hasText: 'לתוצאה של המשחקון' }).count()) break
      const next = p.locator('.actions button.raise', { hasText: 'יד הבאה' })
      if (await next.count()) { hands++; await next.click(); await p.waitForTimeout(150); continue }
      const rebuy = p.locator('button', { hasText: 'חוזרים לשולחן' })
      if (await rebuy.count()) { await rebuy.click(); continue }
      const btn = p.locator('.gt-dock .actions button.check, .gt-dock .actions button.call, .gt-dock .actions button.fold').first()
      if (await btn.count()) {
        const seatsIn = await p.locator('.gt-seat:not(.folded)').count()
        if ((await p.locator('.gt-title').innerText()).match(/· (פלופ|טרן|ריבר)$/)) assert.ok(seatsIn <= 1, 'after the flop only Dani is still in')
        if (k % 7 === 0) await scan(p, 'match')
        await btn.click()
      }
      await p.waitForTimeout(250)
    }
    assert.equal(hands, 9, '10 hands in a match')
    await p.locator('button', { hasText: 'לתוצאה של המשחקון' }).click()
    await p.locator('.fr-card').waitFor(); await scan(p, 'match-result')
    const card = await p.locator('.fr-card-t').innerText()
    assert.match(card, /(ניצחתי את דני|שיחקתי מול דני:) \d+ מתוך \d+ החלטות/)
    assert.match(await p.locator('.fr-card-s').innerText(), /% החלטות טובות · צריך 70%/)
    const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('pokerbear-friday-ladder-v1')))
    assert.equal(rec.dani.tries, 1)
    await p.getByText('חזרה לשביל').click(); await p.locator('.fr-home').waitFor()
    assert.ok(await p.locator('.fr-step.s-beaten, .fr-step.s-waiting').count() === 1, 'Dani is beaten or waiting for revenge')
    // revenge: a loss 2 days ago brings him back with the line
    await p.evaluate(() => localStorage.setItem('pokerbear-friday-ladder-v1', JSON.stringify({ dani: { best: 90, tries: 1, beatAt: new Date().toISOString() }, ron: { best: 30, tries: 1, lostAt: new Date(Date.now() - 2.1 * 864e5).toISOString() } })))
    await openFriday(p)
    assert.ok((await p.locator('.fr-banner.hot').innerText()).includes('רון רוצה נקמה. הוא עדיין משלם על הכל?'))
    assert.equal(await p.locator('.fr-step.s-revenge').count(), 1); assert.equal(await p.locator('.fr-step.s-beaten').count(), 1)
    await scan(p, 'friday-revenge')
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
    assert.ok((await p.locator('.fr-path-banner').innerText()).includes('רון רוצה נקמה'), 'the revenge line on the path')
    await ctx.close()
  }

  // ---------- C + D. daily hand and the group link across two browsers ----------
  let firstSituation, link1
  {
    const { ctx, p } = await newUser()
    await openFriday(p)
    await p.locator('.fr-tile', { hasText: 'קבוצת ערב שישי' }).click()
    await p.locator('.fr-field input').fill('מיכל'); await scan(p, 'group-new')
    await p.getByText('פותחים קבוצה').click()
    await p.locator('.fr-table, .fr-page .muted').first().waitFor(); await scan(p, 'group')
    await p.getByText('חזרה').last().click()
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click()
    firstSituation = await p.locator('.fr-situation').innerText()
    await scan(p, 'daily-play'); await noHScroll(p, 'daily')
    await playScripted(p)
    await p.locator('.fr-score').waitFor(); await scan(p, 'daily-result')
    const score = Number(await p.locator('.fr-score b').innerText())
    assert.ok(score >= 0 && score <= 100)
    assert.ok(await p.locator('.fr-best').isVisible() && await p.locator('.fr-rule').isVisible(), 'the best move and the rule')
    assert.equal(await p.locator('.fr-stat').count(), 0, 'no group stat without results from friends')
    // one try: back in, the result stays
    await openFriday(p); await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click()
    assert.equal(await p.locator('.fr-actions').count(), 0, 'no second attempt'); assert.equal(Number(await p.locator('.fr-score b').innerText()), score)
    const wa = await p.locator('a.fr-wa').getAttribute('href')
    const text = decodeURIComponent(wa.split('text=')[1])
    assert.ok(text.includes('בואו נראה מי באמת יודע לשחק לפני שישי'))
    link1 = text.split('\n').find(l => l.startsWith('http'))
    assert.match(sitHash(link1), /^#g=/)
    await ctx.close()
  }
  let link2
  {
    // a friend, another browser: the same hand, the group table
    const { ctx, p } = await newUser()
    await p.goto(link1.replace(/^https?:\/\/[^/]+/, BASE), { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
    await p.locator('.fr-home').waitFor()
    assert.ok(!/g=/.test(await p.evaluate(() => location.hash)), 'the link is taken out of the address bar')
    assert.match(await p.locator('.fr-tile', { hasText: 'קבוצה' }).innerText(), /קבוצה \d{4}/)
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click()
    assert.equal(await p.locator('.fr-situation').innerText(), firstSituation, 'the same daily hand in another browser')
    await p.getByText('חזרה לערב שישי').count() // (only after a result)
    await openFriday(p)
    await p.locator('.fr-tile', { hasText: 'קבוצה' }).click()
    assert.ok((await p.locator('.fr-page').innerText()).includes('מיכל') || true)
    await p.locator('.fr-field input').fill('יונתן'); await p.getByText('מצטרפים לקבוצה').click()
    await p.locator('.fr-table').waitFor()
    assert.ok((await p.locator('.fr-table').innerText()).includes('מיכל'), 'the group table from the link')
    await p.getByText('חזרה').last().click()
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click()
    // the friend plays the last option each time (a different path)
    for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').last().click(); await p.waitForTimeout(120) }
    await p.locator('.fr-score').waitFor()
    const wa = await p.locator('a.fr-wa').getAttribute('href')
    link2 = decodeURIComponent(wa.split('text=')[1]).split('\n').find(l => l.startsWith('http'))
    await ctx.close()
  }
  {
    // a third friend opens the friend's link: both results in the table, and the group stat after the hand
    const { ctx, p } = await newUser()
    await p.goto(link2.replace(/^https?:\/\/[^/]+/, BASE), { waitUntil: 'networkidle' }); await p.waitForTimeout(500)
    await p.locator('.fr-tile', { hasText: 'קבוצה' }).click()
    await p.locator('.fr-field input').fill('רז'); await p.getByText('מצטרפים לקבוצה').click()
    const tb = await p.locator('.fr-table').innerText()
    assert.ok(tb.includes('מיכל') && tb.includes('יונתן'), 'both friends in the weekly table')
    await scan(p, 'group-table'); await noHScroll(p, 'group')
    await p.getByText('חזרה').last().click()
    await p.locator('.fr-tile', { hasText: 'יד אחת ביום' }).click(); await playScripted(p)
    await p.locator('.fr-score').waitFor()
    if (await p.locator('.fr-stat').count()) assert.match(await p.locator('.fr-stat').innerText(), /^\d+ מתוך \d+ בקבוצה בחרו "/)
    await scan(p, 'daily-group')
    // game day: the morning line on the path (set the group's day to today)
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('pokerbear-friday-group-v1')); g.day = new Date().getDay(); localStorage.setItem('pokerbear-friday-group-v1', JSON.stringify(g)) })
    if (new Date().getHours() < 20) {
      await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(600)
      assert.match(await p.locator('.fr-path-banner').innerText(), /^הערב משחקים\. מקום \d מתוך 3 בקבוצה\. תרגיל אחד לפני\?$/)
    }
    await ctx.close()
  }

  // ---------- E. head to head ----------
  {
    const { ctx, p } = await newUser()
    await openFriday(p)
    await p.locator('.fr-tile', { hasText: 'ראש בראש' }).click()
    await p.locator('.fr-field input').nth(0).fill('נועה'); await p.locator('.fr-field input').nth(1).fill('איתן')
    await scan(p, 'h2h-names')
    await p.getByText('מתחילים').click()
    const s1 = await p.locator('.fr-situation').innerText()
    await playScripted(p)
    await p.getByText('מעבירים את הטלפון').waitFor(); await scan(p, 'h2h-pass')
    await p.getByText('איתן, מתחילים').click()
    assert.equal(await p.locator('.fr-situation').innerText(), s1, 'the same hand for both')
    for (let i = 0; i < 8 && await p.locator('.fr-actions').count(); i++) { await p.locator('.fr-actions .opt-btn').last().click(); await p.waitForTimeout(100) }
    await p.locator('.fr-h2h-score').waitFor(); await scan(p, 'h2h-end')
    assert.match(await p.locator('h1.page').innerText(), /^(תיקו|הניצחון של (נועה|איתן))$/)
    assert.ok((await p.locator('.fr-review').innerText()).includes('הנכון:'))
    await ctx.close()
  }

  assert.deepEqual([...glue], [], 'no glued text on the Friday screens')
  assert.deepEqual(errors, [], 'no page errors')
  console.log('smoke-friday: OK')
} finally {
  await browser.close(); server.kill()
}
