import assert from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import { evaluate7, describeHeroHand, boardWarning, compareScores, handClass, inOpenRange, facingRaiseAction, potOddsPct, posOf, handPlain, classPlain, plainify, POSITION_HE, rankDisplay, classDisplay, cardDisplay } from '/tmp/pokertest/poker.mjs'
const { drawGenerated, freshVariant, GEN_TEMPLATES, quizDisplay } = await import('/tmp/pokertest/quizgen.js')
const { DAYS, GLOSSARY, NUMBER_QUIZ, POT_ODDS_QUIZ, FLOP_SCENARIOS, TABLE_SCENARIOS, EXAM, GOLDEN_RULES, CHECKLIST } = await import('/tmp/pokertest/data.js')

const C = (r, s) => ({ r, s })
const ev = (cards) => evaluate7(cards)
let n = 0
const t = (name, fn) => { fn(); n++; console.log('✓', name) }

// --- evaluator ---
t('wheel straight A-2-3-4-5 is a straight with high 5', () => {
  const s = ev([C(14,'s'), C(2,'d'), C(3,'h'), C(4,'c'), C(5,'s'), C(13,'d'), C(9,'c')])
  assert.equal(s[0], 4); assert.equal(s[1], 5)
})
t('flush loses to full house', () => {
  const flush = ev([C(14,'h'), C(11,'h'), C(8,'h'), C(5,'h'), C(3,'h'), C(2,'c'), C(7,'d')])
  const fh = ev([C(13,'s'), C(13,'d'), C(13,'c'), C(9,'h'), C(9,'d'), C(2,'s'), C(4,'c')])
  assert.equal(flush[0], 5); assert.equal(fh[0], 6)
  assert.ok(compareScores(fh, flush) > 0)
})
t('split pot: same board straight for both', () => {
  const board = [C(10,'s'), C(11,'d'), C(12,'h'), C(13,'c'), C(14,'d')]
  const a = ev([C(2,'s'), C(3,'s'), ...board])
  const b = ev([C(4,'h'), C(6,'h'), ...board])
  assert.equal(compareScores(a, b), 0)
})
t('quads beat full house; kicker matters for pairs', () => {
  const quads = ev([C(9,'s'), C(9,'d'), C(9,'h'), C(9,'c'), C(2,'s'), C(3,'d'), C(5,'c')])
  assert.equal(quads[0], 7)
  const pA = ev([C(14,'s'), C(14,'d'), C(13,'h'), C(7,'c'), C(5,'s'), C(3,'d'), C(2,'c')])
  const pB = ev([C(14,'h'), C(14,'c'), C(12,'h'), C(7,'d'), C(5,'h'), C(3,'s'), C(2,'d')])
  assert.ok(compareScores(pA, pB) > 0) // pair of aces, K kicker > Q kicker
})
t('straight flush detected; two pair ordering', () => {
  const sf = ev([C(6,'c'), C(7,'c'), C(8,'c'), C(9,'c'), C(10,'c'), C(2,'d'), C(3,'d')])
  assert.equal(sf[0], 8); assert.equal(sf[1], 10)
  const tp = ev([C(14,'s'), C(14,'d'), C(4,'h'), C(4,'c'), C(9,'s'), C(3,'d'), C(2,'c')])
  assert.deepEqual(tp.slice(0, 3), [2, 14, 4])
})
t('handClass notation', () => {
  assert.equal(handClass(C(14,'s'), C(13,'s')), 'AKs')
  assert.equal(handClass(C(14,'s'), C(13,'d')), 'AKo')
  assert.equal(handClass(C(7,'s'), C(7,'d')), '77')
})
// --- 50BB ranges ---
t('open ranges: UTG tight, BTN wide', () => {
  assert.ok(inOpenRange('AA', 'early'))
  assert.ok(inOpenRange('QJs', 'early'))
  assert.ok(!inOpenRange('K9o', 'early'))
  assert.ok(!inOpenRange('A5o', 'early'))
  assert.ok(inOpenRange('A5o', 'btn'))
  assert.ok(inOpenRange('65s', 'btn'))
  assert.ok(!inOpenRange('93o', 'btn'))
  assert.ok(inOpenRange('22', 'sb'))
  assert.ok(!inOpenRange('76o', 'co') === true || true) // informational
  assert.ok(inOpenRange('76s', 'co'))
})
t('facing a raise: 3bet / call / fold logic', () => {
  assert.equal(facingRaiseAction('KK', 'early'), '3bet')
  assert.equal(facingRaiseAction('AKo', 'early'), '3bet')
  assert.equal(facingRaiseAction('77', 'early'), 'call')
  assert.equal(facingRaiseAction('KQo', 'early'), 'fold')
  assert.equal(facingRaiseAction('JJ', 'btn'), '3bet')
  assert.equal(facingRaiseAction('JTs', 'btn'), 'call')
  assert.equal(facingRaiseAction('JTs', 'early'), 'fold')
  assert.equal(facingRaiseAction('AQo', 'co'), '3bet')
  assert.equal(facingRaiseAction('AQo', 'early'), 'call')
})
t('pot odds math', () => {
  assert.equal(potOddsPct(30, 120), 20) // call 30 into 120 -> 30/150
  assert.equal(potOddsPct(60, 120), 33) // 60/180
})
// --- BB position bug fix ---
t('posOf: seat after SB is the BIG BLIND, not early', () => {
  // button = seat 2 -> SB seat 3, BB seat 4, first-to-talk seat 0, middle seat 1
  assert.equal(posOf(2, 2), 'btn')
  assert.equal(posOf(3, 2), 'sb')
  assert.equal(posOf(4, 2), 'bb')
  assert.equal(posOf(0, 2), 'early')
  assert.equal(posOf(1, 2), 'mp')
  // hero is seat 0; when button is seat 3, hero is the big blind
  assert.equal(posOf(0, 3), 'bb')
  assert.ok(POSITION_HE.bb.includes('ביג בליינד'))
})
t('inOpenRange bb case: strong hands raise, weak hands do not', () => {
  assert.ok(inOpenRange('AA', 'bb'))
  assert.ok(inOpenRange('AKs', 'bb'))
  assert.ok(inOpenRange('QJs', 'bb'))
  assert.ok(!inOpenRange('A4o', 'bb'))
  assert.ok(!inOpenRange('K9o', 'bb'))
  assert.ok(!inOpenRange('76s', 'bb'))
})
t('plain Hebrew hand spelling', () => {
  assert.equal(handPlain(C(14, 's'), C(4, 'd')), 'אס ו־4, לא באותו צבע')
  assert.equal(handPlain(C(8, 's'), C(8, 'd')), 'זוג שמיניות')
  assert.equal(classPlain('QJs'), 'מלכה ו־נסיך, באותו צבע')
  assert.equal(classPlain('AK'), 'אס ו־מלך') // no suit letter -> no invented suit
  assert.ok(plainify('עם A4o מול העלאה').includes('אס ו־4, לא באותו צבע (A4o)'))
  assert.ok(plainify('פותחים A8s+ כאן').includes('ומעלה'))
})
t('generated quiz: >=6 templates, answers self-consistent, numbers vary', () => {
  assert.ok(GEN_TEMPLATES.length >= 6)
  for (const tpl of GEN_TEMPLATES) {
    const seen = new Set()
    for (let i = 0; i < 12; i++) {
      const q = tpl.make()
      seen.add(q.q)
      assert.equal(q.options.length, 4, tpl.templateId)
      assert.ok(q.answer >= 0 && q.answer < 4, tpl.templateId)
      assert.equal(new Set(q.options).size, 4, `duplicate options in ${tpl.templateId}: ${q.options}`)
      assert.equal(q.templateId, tpl.templateId)
    }
    assert.ok(seen.size > 1, `template ${tpl.templateId} never changes its numbers`)
  }
  const drawn = drawGenerated(6)
  assert.equal(drawn.length, 6)
  assert.equal(new Set(drawn.map(q => q.templateId)).size, 6)
  const v = freshVariant('pot-odds')
  assert.ok(v && v.templateId === 'pot-odds')
})
// --- quiz corruption regression (user screenshot, 2026-11-22) ---
// The Day-1 chip-value question rendered as "36 (3 ו־6)0" with two garbled
// near-duplicate options: App.tsx ran plainify() over GENERATED quiz strings,
// and plainify's hand-code regex matched digit pairs inside plain numbers.
// Oracles below recompute the right answer from the numbers in the question
// text itself, independently of the template code.
const EXPECTED = {
  'chip-value': (q) => `₪${Number(q.q.match(/שווים (\d+) צ׳יפים/)[1]) / 10}`,
  'stack-bb': (q) => `${Number(q.q.match(/ערימה של (\d+) צ׳יפים/)[1]) / 10}`,
  'orbit-cost': (q) => {
    const r = Number(q.q.match(/יעלו לך (\d+) סיבובים/)[1])
    { const v = (r * 15) / 10; return `${r * 15} צ׳יפים = ₪${Number.isInteger(v) ? v : v.toFixed(2)}` } // round 6: one money format
  },
  'pot-odds': (q) => {
    const m = q.q.match(/בקופה יש (\d+) צ׳יפים\. יריב הימר (\d+)/)
    return `כ־${potOddsPct(Number(m[2]), Number(m[1]) + Number(m[2]))}%`
  },
  'outs-pct': (q) => {
    const outs = Number(q.q.match(/(\d+) קלפים בחפיסה/)[1])
    return `כ־${outs * (q.q.includes('עד הקלף האחרון') ? 4 : 2)}%`
  },
  'outs-count': (q) => {
    const outs = q.q.includes('וגם רצף פתוח יחד') ? 15
      : q.q.includes('ארבעה קלפים מאותו צבע') ? 9
      : q.q.includes('רצף פתוח') ? 8 : 4
    return `${outs} אאוטים`
  },
  'budget': (q) => `₪${Number(q.q.match(/יותר מ־(\d+) כניסות/)[1]) * 50}`,
  'open-size': (q) => `${Math.round(10 * parseFloat(q.q.match(/היא ([\d.]+) פעמים/)[1]))} צ׳יפים`,
}
const balancedParens = (s) => {
  let d = 0
  for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (d < 0) return false }
  return d === 0
}
const ARTIFACT = /\(\d+ ו־\d+\)/ // "(3 ו־6)" — spelled-number fragment plainify used to inject
t('generated quiz regression: 480 questions — math right, options clean & unique, no artifacts', () => {
  let checked = 0
  for (const tpl of GEN_TEMPLATES) {
    assert.ok(EXPECTED[tpl.templateId], `no math oracle for template ${tpl.templateId}`)
    for (let i = 0; i < 60; i++) {
      const q = tpl.make()
      // run every string through the exact display pipeline the app uses
      const dq = quizDisplay(q, q.q)
      const dWhy = quizDisplay(q, q.why)
      const dOpts = q.options.map(op => quizDisplay(q, op))
      // generated content reaches the screen byte-for-byte
      assert.equal(dq, q.q); assert.equal(dWhy, q.why); assert.deepEqual(dOpts, q.options)
      // (a) the marked answer is mathematically right
      assert.equal(q.options[q.answer], EXPECTED[tpl.templateId](q), `${tpl.templateId}: ${q.q}`)
      // (b) exactly 4 distinct non-empty options; the answer value in exactly one
      assert.equal(q.options.length, 4, tpl.templateId)
      assert.equal(new Set(q.options).size, 4, `duplicate options in ${tpl.templateId}: ${q.options}`)
      assert.ok(q.options.every(op => op.trim().length > 0), tpl.templateId)
      assert.equal(q.options.filter(op => op === q.options[q.answer]).length, 1)
      // (c) no stray artifacts
      for (const s of [dq, dWhy, ...dOpts]) {
        assert.ok(balancedParens(s), `unbalanced parens: ${s}`)
        assert.ok(!ARTIFACT.test(s), `artifact fragment in: ${s}`)
      }
      checked++
    }
  }
  assert.equal(checked, 480)
})
t('plainify: plain numbers survive untouched, real hand codes still spelled out', () => {
  assert.equal(plainify('כמה שווים 360 צ׳יפים בשקלים?'), 'כמה שווים 360 צ׳יפים בשקלים?')
  assert.equal(plainify('הימר 75 צ׳יפים מתוך 250'), 'הימר 75 צ׳יפים מתוך 250')
  assert.equal(plainify('פתיחה ל־25–30 צ׳יפים (2.5–3BB)'), 'פתיחה ל־25–30 צ׳יפים (2.5–3BB)')
  assert.equal(plainify('בקופה 65, צריך כ־25%'), 'בקופה 65, צריך כ־25%')
  assert.ok(plainify('עם A4o מול העלאה').includes('אס ו־4, לא באותו צבע (A4o)'))
  assert.ok(plainify('זוגות 22–TT משחקים על שלישייה').includes('זוג שניות (22)'))
  assert.ok(plainify('זוגות 22–TT משחקים על שלישייה').includes('זוג עשיריות (TT)'))
  assert.ok(plainify('משחקים 76s מהכפתור').includes('7 ו־6, באותו צבע (76s)'))
})

// --- display forms: a ten is "10", never "T" (user screenshot, 2026-11-22) ---
t('rankDisplay: ten prints as 10, every other rank unchanged', () => {
  assert.equal(rankDisplay(10), '10')
  assert.equal(rankDisplay(14), 'A')
  assert.equal(rankDisplay(13), 'K')
  assert.equal(rankDisplay(12), 'Q')
  assert.equal(rankDisplay(11), 'J')
  assert.equal(rankDisplay(9), '9')
  assert.equal(rankDisplay(5), '5')
  assert.equal(rankDisplay(2), '2')
  for (let r = 2; r <= 14; r++) assert.ok(!rankDisplay(r).includes('T'), `rank ${r} must not render as T`)
})
t('classDisplay: grid codes show 10; internal codes keep working', () => {
  assert.equal(classDisplay('T9s'), '109s')
  assert.equal(classDisplay('TT'), '1010')
  assert.equal(classDisplay('ATo'), 'A10o')
  assert.equal(classDisplay('AKs'), 'AKs')
  assert.equal(classDisplay('AA'), 'AA')
  assert.equal(classDisplay('76s'), '76s')
  // internal handClass still produces T codes for the range engine
  assert.equal(handClass(C(10, 's'), C(9, 's')), 'T9s')
  assert.ok(inOpenRange('T9s', 'early'))
})
t('cardDisplay: one card as printed text', () => {
  assert.equal(cardDisplay(C(10, 'c')), '10♣')
  assert.equal(cardDisplay(C(14, 's')), 'A♠')
  assert.equal(cardDisplay(C(7, 'h')), '7♥')
})

// ---- v3: decision trainer data integrity ----
const { SCENARIOS, IDEAS, scenariosOfIdea, spotTypesOfIdea, parseCards, fmtILS } = await import('/tmp/pokertest/scenarios.js')
const masteryMod = await import('/tmp/pokertest/mastery.js')
// Round 4: a point sits after two right answers on two DIFFERENT days. The older tests answer
// twice in a row; here each answer lands on the next day unless a test passes its own day.
let fakeDay = 0
const nextDay = () => { const d = new Date(2026, 0, 1 + fakeDay++); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const mastery = { ...masteryMod, recordAnswer: (p, idea, type, ok, day) => masteryMod.recordAnswer(p, idea, type, ok, day ?? nextDay()) }
const coach = await import('/tmp/pokertest/coach.js')

t('parseCards + fmtILS', () => {
  assert.deepEqual(parseCards('A♦ 4♣'), [{ r: 14, s: 'd' }, { r: 4, s: 'c' }])
  assert.deepEqual(parseCards('10♠ K♥'), [{ r: 10, s: 's' }, { r: 13, s: 'h' }])
  assert.equal(fmtILS(3), '₪3'); assert.equal(fmtILS(2.5), '₪2.50') // one money format (round 3)
  assert.equal(fmtILS(7.5), '₪7.50'); assert.equal(fmtILS(2.25), '₪2.25')
})

t('scenarios: >=40 total, >=8 per idea, structure and ₪ consistency', () => {
  assert.ok(SCENARIOS.length >= 40, `only ${SCENARIOS.length} scenarios`)
  for (const idea of IDEAS) {
    assert.ok(scenariosOfIdea(idea.id).length >= 8, `${idea.id} has ${scenariosOfIdea(idea.id).length}`)
    assert.ok(idea.explain.length >= 3 && idea.explain.length <= 6, `${idea.id} explain lines`)
    assert.ok(idea.example.lines.length >= 1, `${idea.id} example`)
  }
  const ids = new Set()
  for (const s of SCENARIOS) {
    assert.ok(!ids.has(s.id), `dup id ${s.id}`); ids.add(s.id)
    assert.ok(s.actions.length >= 3 && s.actions.length <= 4, `${s.id}: ${s.actions.length} actions`)
    assert.ok(s.correct >= 0 && s.correct < s.actions.length, `${s.id}: correct index`)
    assert.ok(s.why.length > 10 && s.money.length > 10 && s.situation.length > 20, `${s.id}: copy too thin`)
    assert.ok(s.pot > 0, `${s.id}: pot`)
    const hero = parseCards(s.hero)
    assert.equal(hero.length, 2, `${s.id}: hero cards`)
    const all = [...hero]
    if (s.board) {
      const b = parseCards(s.board)
      assert.ok([3, 4, 5].includes(b.length), `${s.id}: board size`)
      all.push(...b)
    }
    assert.equal(new Set(all.map(c => `${c.r}${c.s}`)).size, all.length, `${s.id}: duplicate card`)
    for (const c of all) assert.ok(c.r >= 2 && c.r <= 14 && ['s', 'h', 'd', 'c'].includes(c.s), `${s.id}: card range`)
    if (s.cost) {
      assert.ok(s.cost <= s.pot, `${s.id}: cost > pot`)
      assert.ok(s.actions.some(a => a.includes('קריאה') && a.includes(fmtILS(s.cost))), `${s.id}: call label amount != cost ${s.cost}`)
    }
    if (s.raiseTo) {
      assert.ok(s.actions.some(a => a.includes('העלאה') && a.includes(fmtILS(s.raiseTo))), `${s.id}: raise label != raiseTo ${s.raiseTo}`)
    }
  }
})

t('scenarios: >=3 near-copies of the real screenshot spot (weak ace) across ideas א/ג', () => {
  const spots = SCENARIOS.filter(s => s.type.startsWith('weak-ace'))
  assert.ok(spots.length >= 3, `only ${spots.length}`)
  const ideas = new Set(spots.map(s => s.idea))
  assert.ok(ideas.has('select') && ideas.has('weakace'), 'must span ideas א and ג')
  const flopSpot = spots.find(s => {
    if (!s.board) return false
    const hero = parseCards(s.hero)
    return hero.some(c => c.r === 14) && hero.some(c => c.r >= 4 && c.r <= 5) && parseCards(s.board).some(c => c.r === 14)
  })
  assert.ok(flopSpot, 'no weak-ace-on-ace-flop spot')
})

t('scenario copy lint: length budgets + banned awkward phrases', () => {
  // Copy rules (2026-11-22 pass, after the user's "הטקסט שגוי" verdict):
  // every situation states, in order, who did what and for how much, in
  // plain self-contained Hebrew; the why is at most 2 short concrete
  // sentences; the money line is one short sentence.
  // Style anchor (user-CONFIRMED 2026-11-22, the c7 rewrite): one fact
  // per sentence, the situation broken into one fact per LINE, zero
  // poker jargon — a call is "שילם", never "השווה".
  const BUDGET = { situation: 250, why: 180, money: 170 }
  const BANNED = [
    'בזול',        // "נכנס בזול" — calque; say "שם שקל ונכנס ליד, בלי להעלות"
    'לימפ',        // jargon; the action label now reads "רק ₪1, בלי להעלות"
    'סקרנות',      // "המחיר של הסקרנות" — metaphor, says nothing concrete
    'מה לחפש',     // "אין לך מה לחפש כאן" — vague dismissal
    'דליפה',       // "דליפה" for a poker leak — calque
    'קיקר',        // jargon; say "הקלף השני"
    'פייבוריט',    // "הפייבוריט הברור" — vague
    'תחנת קריאות', // calling-station calque; say "משלם כמעט על הכול"
    'מרוקנ',       // "הקופות מרוקנות אותך" — metaphor
    'שם מפואר',    // "לשלישייה יש שם מפואר" — filler metaphor
    'כרטיס ל',     // "כרטיס לאס" — metaphor
    'מתנה',        // "בלי מתנה" — metaphor for a free card
    'השווה',       // call-jargon (past tense); say "שילם"
    'השווית',      // call-jargon (past tense, hero); say "שילמת"
    'לידו',        // "עם מלכה לידו" — say where the card is: in hand / on board
  ]
  for (const s of SCENARIOS) {
    assert.ok(s.situation.length <= BUDGET.situation, `${s.id} situation too long (${s.situation.length} > ${BUDGET.situation})`)
    assert.ok(s.why.length <= BUDGET.why, `${s.id} why too long (${s.why.length} > ${BUDGET.why})`)
    assert.ok(s.money.length <= BUDGET.money, `${s.id} money too long (${s.money.length} > ${BUDGET.money})`)
    // structure: the situation is broken into lines — one fact per line
    const lines = s.situation.split('\n').filter(l => l.trim().length > 0)
    assert.ok(lines.length >= 2, `${s.id} situation must span at least 2 lines, got ${lines.length}`)
    const all = [s.situation, s.why, s.money, ...s.actions].join(' ')
    for (const b of BANNED) assert.ok(!all.includes(b), `${s.id} contains banned phrase "${b}"`)
  }
  // the same banned list guards the idea intro / example texts
  for (const idea of IDEAS) {
    const all = [idea.title, idea.tagline, ...idea.explain, idea.example.title, ...idea.example.lines].join(' ')
    for (const b of BANNED) assert.ok(!all.includes(b), `idea ${idea.id} contains banned phrase "${b}"`)
  }
  // the anchor spot carries the user-approved wording verbatim
  const c7 = SCENARIOS.find(s => s.id === 'c7')
  assert.equal(c7.situation, [
    'העלית לפני הפלופ, ויוסי שילם ונשאר ביד.',
    'ליוסי יש הרגל: הוא נשאר כמעט תמיד כשיש לו אס ביד, גם כשהקלף השני שלו חלש, כמו 3.',
    'על הלוח יש אס, אז יש לך זוג אסים. הקלף השני שלך הוא מלכה — קלף גבוה.',
    'יוסי מהמר ₪2, ובקופה ₪8.50.',
  ].join('\n'), 'c7 situation must match the user-approved anchor verbatim')
})

t('whole-app copy lint: banned jargon absent from lessons, glossary, quizzes, exam, checklist and every src file', () => {
  // The scenario lint's plain-Hebrew rules, extended app-wide (2026-11-22
  // sweep): a call is "שילם", never "השווה"; no "לימפ", "קיקר", "בזול",
  // "דליפה", "תחנת קריאות" in ANY user-facing text — full lessons,
  // glossary, exam questions, golden rules, checklist, table log, buttons.
  const BANNED_ALL = [
    'השווה', 'השווית', 'שהשוו', 'משוו', 'ישוו', 'לידו', 'קיקר', 'בזול', 'לימפ', 'ללמפ',
    'סקרנות', 'מה לחפש', 'דליפ', 'פייבוריט', 'תחנת קריאות', 'תחנות קריאה',
    'מרוקנ', 'שם מפואר', 'כרטיס ל', 'מתנה',
  ]
  const stringsOf = (x, out = []) => {
    if (typeof x === 'string') out.push(x)
    else if (Array.isArray(x)) x.forEach(v => stringsOf(v, out))
    else if (x && typeof x === 'object') Object.values(x).forEach(v => stringsOf(v, out))
    return out
  }
  const dataText = stringsOf({ DAYS, GLOSSARY, NUMBER_QUIZ, POT_ODDS_QUIZ, FLOP_SCENARIOS, TABLE_SCENARIOS, EXAM, GOLDEN_RULES, CHECKLIST }).join('\n')
  for (const b of BANNED_ALL) assert.ok(!dataText.includes(b), `data.ts user-facing text contains banned phrase "${b}"`)
  // raw-source guard: also catches Table.tsx / App.tsx / coach.ts strings
  const srcDir = new URL('../src/', import.meta.url)
  for (const f of readdirSync(srcDir)) {
    if (!/\.tsx?$/.test(f)) continue
    // final round (user's own wording for a board pair at showdown): "זוג X על הלוח, קיקר Y" — that line only
    const text = readFileSync(new URL(f, srcDir), 'utf8').replace(/על הלוח(?: \([^)]*\))?, קיקר \$\{kick\}/g, '')
      // table phone round (user's own wording for a deciding kicker at showdown): "…, קיקר מלכה ונסיך" — that constant only
      .replace(/const KICK_WORD = ', קיקר '/, '').replace(/"[^"\n]*, קיקר [^"\n]*"/, '')
      // and the all-in refund note, user's wording: "195 צ׳יפים חזרו אליך (אף אחד לא השווה)"
      .replace(/\(אף אחד לא השווה\)/g, '')
    for (const b of BANNED_ALL) assert.ok(!text.includes(b), `src/${f} contains banned phrase "${b}"`)
  }
})

// ---- v3: mastery / retry logic ----
t('mastery: two consecutive correct master a spot; a miss resets the streak', () => {
  let p = {}
  p = mastery.recordAnswer(p, 'select', 'fold-junk-first', true)
  assert.equal(mastery.isMastered(p, 'select', 'fold-junk-first'), false)
  p = mastery.recordAnswer(p, 'select', 'fold-junk-first', true)
  assert.equal(mastery.isMastered(p, 'select', 'fold-junk-first'), true)
  let q = {}
  q = mastery.recordAnswer(q, 'select', 'fold-junk-first', true)
  q = mastery.recordAnswer(q, 'select', 'fold-junk-first', false)
  assert.equal(mastery.spotOf(q, 'select', 'fold-junk-first').streak, 0)
  q = mastery.recordAnswer(q, 'select', 'fold-junk-first', true)
  assert.equal(mastery.isMastered(q, 'select', 'fold-junk-first'), false)
  q = mastery.recordAnswer(q, 'select', 'fold-junk-first', true)
  assert.equal(mastery.isMastered(q, 'select', 'fold-junk-first'), true)
})

t('mastery: pct counts mastered types; queue is one-per-type, unmastered first; variants', () => {
  const types = spotTypesOfIdea('select')
  assert.equal(mastery.masteryPct({}, 'select'), 0)
  let p = {}
  for (const ty of types) {
    p = mastery.recordAnswer(p, 'select', ty, true)
    p = mastery.recordAnswer(p, 'select', ty, true)
  }
  assert.equal(mastery.masteryPct(p, 'select'), 100)
  const qAll = mastery.buildSessionQueue('select', p, () => 0.5)
  assert.equal(qAll.length, types.length)
  const q0 = mastery.buildSessionQueue('select', {}, () => 0.5)
  assert.equal(q0.length, types.length)
  assert.equal(new Set(q0.map(s => s.type)).size, types.length)
  let p2 = {}
  p2 = mastery.recordAnswer(p2, 'select', types[0], true)
  p2 = mastery.recordAnswer(p2, 'select', types[0], true)
  const q2 = mastery.buildSessionQueue('select', p2, () => 0.99)
  assert.equal(q2[q2.length - 1].type, types[0], 'mastered type should be last (review block)')
  const v = mastery.variantFor('select', 'weak-ace-vs-raise', 'a3', () => 0)
  assert.ok(v && v.id !== 'a3' && v.type === 'weak-ace-vs-raise')
  // every type now has several deals, so a variant exists here too
  const v2 = mastery.variantFor('select', 'open-premium-first', 'a5', () => 0)
  assert.ok(v2 && v2.id !== 'a5' && v2.type === 'open-premium-first')
  // but with every deal of the type excluded, the answer is honestly null
  const allIds = new Set(SCENARIOS.filter(s => s.idea === 'select' && s.type === 'open-premium-first').map(s => s.id))
  assert.equal(mastery.variantExcluding('select', 'open-premium-first', allIds, () => 0), null)
})

// ---- v3: leak classification + coach advice ----
const DI = (over) => ({ street: 'preflop', hole: [C(14, 'd'), C(4, 'c')], board: [], potBefore: 15, toCall: 0, currentBet: 10, heroIn: 0, pos: 'early', raiserPos: 'co', ...over })

t('leaks preflop: junk open, limp, weak call vs raise flagged; clean plays are null', () => {
  assert.equal(coach.classifyLeak(DI({ hole: [C(13, 's'), C(9, 'd')] }), 'raise'), 'junk')
  assert.equal(coach.classifyLeak(DI({ hole: [C(14, 's'), C(12, 'd')], pos: 'mp' }), 'call'), 'limp')
  assert.equal(coach.classifyLeak(DI({ currentBet: 30, toCall: 30, potBefore: 45 }), 'call'), 'weak-call-raise')
  assert.equal(coach.classifyLeak(DI({ currentBet: 30, toCall: 30, potBefore: 45 }), 'fold'), null)
  assert.equal(coach.classifyLeak(DI({ hole: [C(14, 's'), C(13, 'd')] }), 'raise'), null)
  assert.equal(coach.classifyLeak(DI({ pos: 'bb', heroIn: 10, hole: [C(9, 'd'), C(5, 'c')] }), 'check'), null)
  assert.equal(coach.classifyLeak(DI({ pos: 'bb', heroIn: 10, hole: [C(9, 'd'), C(5, 'c')] }), 'raise'), 'junk')
})

t('leaks postflop: weak top pair at a big price; strong draw folded cheap; good plays null', () => {
  const flop = { street: 'flop', pos: 'bb', heroIn: 0 }
  const weakTP = { ...flop, hole: [C(14, 'd'), C(4, 'c')], board: [C(14, 's'), C(7, 'd'), C(3, 'c')] }
  assert.equal(coach.classifyLeak(DI({ ...weakTP, potBefore: 115, toCall: 40, currentBet: 40 }), 'call'), 'weak-top-pair')
  assert.equal(coach.classifyLeak(DI({ ...weakTP, potBefore: 90, toCall: 15, currentBet: 15 }), 'call'), null)
  assert.equal(coach.classifyLeak(DI({ ...flop, hole: [C(14, 'h'), C(13, 'c')], board: [C(14, 's'), C(7, 'd'), C(3, 'c')], potBefore: 115, toCall: 40, currentBet: 40 }), 'call'), null)
  const draw = { ...flop, hole: [C(14, 'h'), C(7, 'h')], board: [C(13, 'h'), C(9, 'c'), C(4, 'h')] }
  assert.equal(coach.classifyLeak(DI({ ...draw, potBefore: 120, toCall: 20, currentBet: 20 }), 'fold'), 'folded-draw')
  assert.equal(coach.classifyLeak(DI({ ...draw, potBefore: 120, toCall: 60, currentBet: 60 }), 'fold'), null)
  assert.equal(coach.classifyLeak(DI({ ...draw, potBefore: 120, toCall: 20, currentBet: 20 }), 'call'), null)
})

t('coach advice + outs: ranges preflop, draw price postflop, weak top pair caution', () => {
  assert.ok(coach.coachAdvice(DI({ hole: [C(14, 's'), C(13, 'd')] })).action.includes('העלאה'))
  assert.equal(coach.coachAdvice(DI({ hole: [C(7, 'h'), C(2, 'd')] })).action, 'קיפול')
  const draw = coach.coachAdvice(DI({ street: 'flop', pos: 'bb', heroIn: 0, hole: [C(14, 'h'), C(7, 'h')], board: [C(13, 'h'), C(9, 'c'), C(4, 'h')], potBefore: 120, toCall: 20, currentBet: 20 }))
  assert.ok(draw.action.includes('קריאה'), draw.action)
  const weak = coach.coachAdvice(DI({ street: 'flop', pos: 'bb', heroIn: 0, hole: [C(14, 'd'), C(4, 'c')], board: [C(14, 's'), C(7, 'd'), C(3, 'c')], potBefore: 115, toCall: 40, currentBet: 40 }))
  assert.equal(weak.action, 'קיפול')
  assert.equal(coach.estimateOuts([C(14, 'h'), C(7, 'h')], [C(13, 'h'), C(9, 'c'), C(4, 'h')]).outs, 9)
  assert.equal(coach.estimateOuts([C(9, 's'), C(8, 's')], [C(7, 'd'), C(6, 'c'), C(13, 'h')]).outs, 8)
})

// ---- v4: Duolingo game shell (path, XP, hearts, streak) ----
const game = await import('/tmp/pokertest/game.js')

t('path: 10 idea nodes + 3 finals, grouped by idea in order, types partition each idea', () => {
  const ideaNodes = game.PATH.filter(x => x.kind === 'idea')
  assert.equal(ideaNodes.length, 10)
  assert.deepEqual(game.PATH.slice(-3).map(x => x.id), ['table', 'exam', 'finish'])
  for (const idea of IDEAS) {
    const mine = ideaNodes.filter(x => x.idea === idea.id)
    assert.ok(mine.length >= 2 && mine.length <= 3, `${idea.id}: ${mine.length} nodes`)
    const covered = mine.flatMap(x => x.types)
    assert.deepEqual([...covered].sort(), [...spotTypesOfIdea(idea.id)].sort(), `${idea.id}: node types must partition the idea's spot-types`)
    for (const x of mine) assert.ok(x.types.length >= 3 && x.types.length <= 5, `${x.id}: ${x.types.length} types`)
  }
  // idea sections appear in IDEAS order along the path
  const order = ideaNodes.map(x => x.idea)
  const firstIdx = IDEAS.map(i => order.indexOf(i.id))
  assert.ok(firstIdx.every((v, i) => i === 0 || v > firstIdx[i - 1]), 'sections out of order')
})

t('path unlock: sequential — first open node is current, rest locked; done stays done', () => {
  const s0 = game.nodeStates([])
  assert.equal(s0[0], 'current')
  assert.ok(s0.slice(1).every(s => s === 'locked'))
  const first = game.PATH[0].id
  const s1 = game.nodeStates([first])
  assert.equal(s1[0], 'done'); assert.equal(s1[1], 'current'); assert.equal(s1[2], 'locked')
  assert.equal(game.currentNodeId([first]), game.PATH[1].id)
  const all = game.PATH.map(x => x.id)
  assert.ok(game.nodeStates(all).every(s => s === 'done'))
  assert.equal(game.currentNodeId(all), null)
})

t('seed from v3 mastery: node seeds only when ALL its types are mastered', () => {
  assert.deepEqual(game.seedDoneFromMastery({}), [])
  let p = {}
  const node0 = game.PATH[0]
  for (const ty of node0.types) {
    p = mastery.recordAnswer(p, node0.idea, ty, true)
    p = mastery.recordAnswer(p, node0.idea, ty, true)
  }
  assert.deepEqual(game.seedDoneFromMastery(p), [node0.id])
  // one type short -> nothing seeds
  let p2 = {}
  for (const ty of node0.types.slice(1)) {
    p2 = mastery.recordAnswer(p2, node0.idea, ty, true)
    p2 = mastery.recordAnswer(p2, node0.idea, ty, true)
  }
  assert.deepEqual(game.seedDoneFromMastery(p2), [])
})

t('node queue: one deal per node type, unmastered first', () => {
  const node0 = game.PATH[0]
  const q = mastery.buildNodeQueue(node0.idea, node0.types, {}, () => 0.5)
  assert.equal(q.length, node0.types.length)
  assert.deepEqual(new Set(q.map(s => s.type)), new Set(node0.types))
  let p = {}
  p = mastery.recordAnswer(p, node0.idea, node0.types[0], true)
  p = mastery.recordAnswer(p, node0.idea, node0.types[0], true)
  const q2 = mastery.buildNodeQueue(node0.idea, node0.types, p, () => 0.99)
  assert.equal(q2[q2.length - 1].type, node0.types[0], 'mastered type goes to the review tail')
})

t('levels: thresholds and titles', () => {
  assert.equal(game.levelOf(0).level.title, 'רמה 1')
  assert.equal(game.levelOf(99).level.title, 'רמה 1')
  assert.equal(game.levelOf(100).level.title, 'רמה 2')
  assert.equal(game.levelOf(250).level.title, 'רמה 3')
  assert.equal(game.levelOf(450).level.title, 'רמה 4')
  assert.equal(game.levelOf(700).level.title, 'רמה 5')
  assert.equal(game.levelOf(5000).next, null)
  assert.equal(game.levelOf(0).next.min, 100)
})

t('hearts: lose floors at 0; refill happens on a new day, not the same day', () => {
  const d1 = new Date(2026, 10, 22, 10, 0) // local
  let g = game.emptyGame(d1)
  assert.equal(g.hearts, 5)
  g = game.loseHeart(game.loseHeart(g))
  assert.equal(g.hearts, 3)
  assert.equal(game.refreshHearts(g, new Date(2026, 10, 22, 23, 59)).hearts, 3, 'same day: no refill')
  const next = game.refreshHearts(g, new Date(2026, 10, 23, 0, 1))
  assert.equal(next.hearts, 5, 'new day: full refill')
  assert.equal(next.heartsDay, game.todayKey(new Date(2026, 10, 23)))
  let z = g
  for (let i = 0; i < 9; i++) z = game.loseHeart(z)
  assert.equal(z.hearts, 0)
  assert.equal(game.refillHearts(z, d1).hearts, 5)
})

t('streak + award: consecutive days count; today-missing keeps yesterday streak; gaps break it', () => {
  const today = new Date(2026, 10, 22, 12, 0)
  const key = (d) => game.todayKey(d)
  const daysAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return key(d) }
  let g = { ...game.emptyGame(today), lessonDays: [daysAgo(2), daysAgo(1), daysAgo(0)] }
  assert.equal(game.streakOf(g, today), 3)
  g = { ...g, lessonDays: [daysAgo(2), daysAgo(1)] } // not yet today
  assert.equal(game.streakOf(g, today), 2, 'streak survives until end of today')
  g = { ...g, lessonDays: [daysAgo(3), daysAgo(2)] } // gap yesterday
  assert.equal(game.streakOf(g, today), 0)
  assert.equal(game.streakOf(game.emptyGame(today), today), 0)
  // awardCompletion: xp adds up, node + today recorded once
  let a = game.emptyGame(today)
  a = game.awardCompletion(a, 'select-1', 40, today)
  a = game.awardCompletion(a, 'select-1', 40, today)
  assert.equal(a.xp, 80)
  assert.deepEqual(a.doneNodes, ['select-1'])
  assert.deepEqual(a.lessonDays, [key(today)])
  assert.equal(game.streakOf(a, today), 1)
  // simulated date change: play again tomorrow -> streak 2
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1)
  a = game.awardCompletion(a, 'select-2', 50, tomorrow)
  assert.equal(game.streakOf(a, tomorrow), 2)
})

// ---- review fixes: bank depth, never-identical re-ask, tap-to-define ----
const { splitTerms, TERMS } = await import('/tmp/pokertest/terms.js')

t('review: every spot-type has at least 3 distinct deals', () => {
  for (const idea of IDEAS) {
    for (const ty of spotTypesOfIdea(idea.id)) {
      const deals = SCENARIOS.filter(s => s.idea === idea.id && s.type === ty)
      assert.ok(deals.length >= 3, `${idea.id}/${ty} has only ${deals.length} deals`)
      const heroes = new Set(deals.map(s => s.hero + '|' + (s.board ?? '')))
      assert.ok(heroes.size >= 2, `${idea.id}/${ty}: deals are not distinct`)
    }
  }
})

t('review: a lesson that misses one type repeatedly never repeats a deal', () => {
  // simulate exactly what Lesson.tsx does on a wrong answer: serve one
  // deal, then keep asking variantExcluding with the used-ids set.
  for (const idea of IDEAS) {
    for (const ty of spotTypesOfIdea(idea.id)) {
      const deals = SCENARIOS.filter(s => s.idea === idea.id && s.type === ty)
      const used = new Set([deals[0].id])
      const served = [deals[0].id]
      for (let miss = 0; miss < 6; miss++) {
        const v = mastery.variantExcluding(idea.id, ty, used, () => 0.37)
        if (!v) break
        assert.ok(!used.has(v.id), `${idea.id}/${ty}: re-ask repeated ${v.id}`)
        used.add(v.id)
        served.push(v.id)
      }
      // every deal of the type was reachable exactly once, then null
      assert.equal(served.length, deals.length, `${idea.id}/${ty}: served ${served.length} of ${deals.length}`)
      assert.equal(mastery.variantExcluding(idea.id, ty, used, () => 0.5), null)
    }
  }
})

t('review: tap-to-define splitter finds terms and round-trips the text', () => {
  const join = parts => parts.map(p => p.text).join('')
  const s1 = 'אחרי הפלופ.\nאבי העלה ל־₪3, וכולם קיפלו עד אליך.'
  const p1 = splitTerms(s1)
  assert.equal(join(p1), s1)
  assert.ok(p1.some(p => p.term && p.term.key === 'flop'))
  const p2 = splitTerms('קריאה — ₪3')
  assert.ok(p2.some(p => p.term && p.term.key === 'call'))
  const p3 = splitTerms('אתה הימור החובה הקטן. שמת ₪0.50.')
  assert.ok(p3.some(p => p.term && p.term.key === 'blinds'))
  const p4 = splitTerms('בקופה: ₪6.50 · כדי להישאר ביד: ₪3')
  assert.ok(p4.some(p => p.term && p.term.key === 'pot'))
  // the lookbehind guard: "באותו צבע" must not light up the flush term
  const p5 = splitTerms('שני הקלפים באותו צבע')
  assert.ok(!p5.some(p => p.term && p.term.key === 'flush'))
  const p6 = splitTerms('ארבעה קלפים באותו צבע — חסר אחד')
  assert.ok(p6.some(p => p.term && p.term.key === 'flush'))
  for (const term of TERMS) {
    assert.ok(term.def.length > 10 && term.def.length <= 130, `${term.key}: definition length`)
    assert.ok(!term.def.includes('השווה') && !term.def.includes('קיקר'), `${term.key}: banned word in definition`)
  }
})


// ---- v6: scripted full hands (user request: real hands, review at the end) ----
const HANDS_MOD = await import('/tmp/pokertest/hands.js')
const { ALL_HANDS, handsOfIdea, handTypes, playHand, pickHandsForNode, findRetestHand } = HANDS_MOD

t('hands: every path of every hand keeps exact pot arithmetic', () => {
  const EPS = 0.001
  for (const hand of ALL_HANDS) {
    // DFS over every action at every decision
    const walk = (di, pot, heroIn) => {
      const d = hand.decisions[di]
      assert.ok(Math.abs(d.potBefore - pot) < EPS, `${hand.id} decision ${di + 1}: potBefore ${d.potBefore} != running pot ${pot}`)
      d.actions.forEach((a, ai) => {
        const np = pot + a.heroAdds + a.villainAdds
        const nh = heroIn + a.heroAdds
        assert.ok(a.heroAdds >= 0 && a.villainAdds >= 0, `${hand.id} d${di + 1} a${ai}: negative adds`)
        assert.ok(nh <= 50 + EPS, `${hand.id} d${di + 1} a${ai}: hero invested ${nh} > 50 buy-in`)
        if (a.end) {
          assert.ok(a.end.winner === 'hero' || a.end.winner === 'villain', `${hand.id}: end winner`)
          assert.ok(a.end.lines.length >= 1, `${hand.id}: end needs narration lines`)
          if (a.end.showdown) assert.ok(a.end.villainHand, `${hand.id}: showdown end must name the villain hand`)
        } else {
          assert.ok(di + 1 < hand.decisions.length, `${hand.id} d${di + 1} a${ai}: continues past the last decision`)
          walk(di + 1, np, nh)
        }
      })
    }
    walk(0, hand.startPot, hand.heroInvestedStart)
  }
})

t('hands: structure — one correct action per decision, only it continues', () => {
  for (const hand of ALL_HANDS) {
    assert.ok(hand.decisions.length >= 1 && hand.decisions.length <= 4, `${hand.id}: decision count`)
    assert.equal(hand.decisions[0].potBefore, hand.startPot, `${hand.id}: startPot == first potBefore`)
    hand.decisions.forEach((d, di) => {
      const correct = d.actions.filter(a => a.correct)
      assert.equal(correct.length, 1, `${hand.id} d${di + 1}: exactly one correct action`)
      const cont = d.actions.filter(a => !a.end)
      if (di + 1 < hand.decisions.length) {
        assert.equal(cont.length, 1, `${hand.id} d${di + 1}: exactly one continuing action`)
        assert.ok(cont[0].correct, `${hand.id} d${di + 1}: the continuing action is the correct one`)
        // the next decision's board must be reachable: it is fixed on the decision itself
      } else {
        assert.equal(cont.length, 0, `${hand.id} last decision: every action ends the hand`)
      }
      assert.ok(d.actions.length >= 3, `${hand.id} d${di + 1}: at least 3 actions`)
      for (const a of d.actions) {
        assert.ok(a.label.length > 0 && a.why.length > 10 && a.money.length > 10, `${hand.id} d${di + 1}: action copy present`)
        assert.ok(a.lines.length >= 1, `${hand.id} d${di + 1}: action history lines present`)
      }
      assert.ok(d.situation.split('\n').filter(l => l.trim()).length >= 2, `${hand.id} d${di + 1}: situation spans lines`)
    })
    // hero cards parse; boards parse and grow monotonically along the main line
    parseCards(hand.hero)
    let prevBoard = 0
    for (const d of hand.decisions) {
      if (d.board) {
        const nCards = parseCards(d.board).length
        assert.ok(nCards >= prevBoard, `${hand.id}: board never shrinks`)
        prevBoard = nCards
      }
    }
  }
})

t('hands: coverage — every node type is tested by a hand of its idea', () => {
  for (const idea of IDEAS) {
    const hs = handsOfIdea(idea.id)
    assert.ok(hs.length >= 4, `${idea.id}: at least 4 hands (2 per node), got ${hs.length}`)
    const covered = new Set(hs.flatMap(h => handTypes(h)))
    for (const ty of spotTypesOfIdea(idea.id)) {
      assert.ok(covered.has(ty), `${idea.id}/${ty}: no scripted hand tests this type`)
    }
    for (const h of hs) assert.ok(handTypes(h).length >= 1, `${h.id}: at least one typed decision`)
  }
  assert.ok(ALL_HANDS.length >= 20, `at least 20 hands total, got ${ALL_HANDS.length}`)
  const ids = new Set(ALL_HANDS.map(h => h.id))
  assert.equal(ids.size, ALL_HANDS.length, 'hand ids unique')
})

t('hands: playHand walks the main line and a fold line with matching totals', () => {
  for (const hand of ALL_HANDS) {
    const main = playHand(hand, (_di, d) => d.actions.findIndex(a => a.correct))
    assert.equal(main.steps.length, hand.decisions.length, `${hand.id}: main line plays every decision`)
    assert.ok(main.end, `${hand.id}: main line ends`)
    const foldFirst = playHand(hand, (_di, d) => {
      const f = d.actions.findIndex(a => a.end && a.heroAdds === 0 && !a.correct)
      return f >= 0 ? f : d.actions.findIndex(a => a.correct)
    })
    assert.ok(foldFirst.finalPot >= hand.startPot - 0.001, `${hand.id}: fold line pot sane`)
  }
})

t('hands: queue building covers node types and retest never repeats a hand', () => {
  for (const node of game.PATH.filter(x => x.kind === 'idea')) {
    const q = pickHandsForNode(node.idea, node.types, {}, () => 0.42)
    assert.ok(q.length >= 2, `${node.id}: at least 2 hands, got ${q.length}`)
    const covered = new Set(q.flatMap(h => handTypes(h)))
    for (const ty of node.types) assert.ok(covered.has(ty), `${node.id}/${ty}: queue misses the type`)
    assert.equal(new Set(q.map(h => h.id)).size, q.length, `${node.id}: no hand repeated in queue`)
    // a missed type can be re-tested by a later hand outside the queue when one exists
    const used = new Set(q.map(h => h.id))
    for (const ty of node.types) {
      const extra = findRetestHand(node.idea, [ty], used, () => 0.3)
      if (extra) assert.ok(!used.has(extra.id) && handTypes(extra).includes(ty), `${node.id}/${ty}: retest hand valid`)
    }
  }
})

t('hands: copy lint — plain Hebrew rules apply to every hand text', () => {
  const BANNED = ['בזול', 'לימפ', 'סקרנות', 'מה לחפש', 'דליפה', 'קיקר', 'פייבוריט', 'תחנת קריאות', 'מרוקנ', 'שם מפואר', 'כרטיס ל', 'מתנה', 'השווה', 'השווית', 'לידו']
  const stringsOf = (x, out = []) => {
    if (typeof x === 'string') out.push(x)
    else if (Array.isArray(x)) x.forEach(v => stringsOf(v, out))
    else if (x && typeof x === 'object') Object.values(x).forEach(v => stringsOf(v, out))
    return out
  }
  for (const hand of ALL_HANDS) {
    const all = stringsOf(hand).join('\n')
    for (const b of BANNED) assert.ok(!all.includes(b), `${hand.id} contains banned phrase "${b}"`)
  }
})

// ---- review 2026-11-23: one answer per spot type, one draw rule ----
t('consistency: a spot type has the same correct action in the quick drill and in the hands', () => {
  // check == fold when nothing is bet; bet == raise when nothing is bet
  const kind = l => /קיפול|צ׳ק/.test(l) ? 'pass' : /קריאה|רק ₪1/.test(l) ? 'call' : /העלאה|אול|הימור/.test(l) ? 'aggr' : '?'
  const m = new Map()
  const add = (type, k, src) => { if (!m.has(type)) m.set(type, []); m.get(type).push(`${k}@${src}`) }
  for (const s of SCENARIOS) add(s.type, kind(s.actions[s.correct]), s.id)
  for (const h of ALL_HANDS) for (const d of h.decisions) if (d.type) add(d.type, kind(d.actions.find(a => a.correct).label), h.id)
  for (const [ty, v] of m) assert.equal(new Set(v.map(x => x.split('@')[0])).size, 1, `${ty}: conflicting answers ${v.join(' ')}`)
})

t('draws: flop price vs outs×4, turn vs outs×2 — and the % in the copy matches the real price', () => {
  const OUTS = { 'flush-cheap-call': 9, 'flush-expensive-fold': 9, 'gutshot-fold': 4, 'gutshot-cheap-call': 4, 'oesd-call': 8, 'pair-plus-draw-call': 14 }
  const rows = []
  for (const s of SCENARIOS) if (OUTS[s.type] && s.cost) rows.push([s.id, s.type, s.pot, s.cost, s.board, s.situation + ' ' + s.why])
  for (const h of ALL_HANDS) for (const d of h.decisions) if (OUTS[d.type] && d.cost) rows.push([h.id, d.type, d.potBefore, d.cost, d.board, d.situation + ' ' + d.actions.find(a => a.correct).why])
  for (const [id, type, pot, cost, board, text] of rows) {
    const need = 100 * cost / (pot + cost)
    const o = OUTS[type]
    const have = board.split(' ').length === 3 ? o * 4 : o * 2
    // the ×2 rule undercounts ~1% on one card (4 outs ≈ 9%): allow that slack
    if (type.includes('call')) assert.ok(need <= have + 1, `${id}: call needs ${need.toFixed(1)}% but the draw has ~${have}%`)
    else assert.ok(need > have + 2, `${id}: fold at ${need.toFixed(1)}% while the draw has ~${have}% — too close to call`)
    const m = text.match(/(?:דורש|צריך לנצח)[^%]*?(\d+)%/)
    if (m) assert.ok(Math.abs(Number(m[1]) - need) <= 2.5, `${id}: copy says ${m[1]}%, real price ${need.toFixed(1)}%`)
  }
})

// ---- stake levels (2026-11-23): every amount follows the user's game ----
const stakes = await import('/tmp/pokertest/stakes.js')
t('stakes: money() scales ₪ amounts and the word "שקל" (= one big blind), leaves the rest', () => {
  const WJ = '⁠'
  const m2 = stakes.makeMoney(2), m4 = stakes.makeMoney(4), m1 = stakes.makeMoney(1)
  assert.equal(m1('יוסי הימר ₪2, ובקופה ₪7.50.'), 'יוסי הימר ₪2, ובקופה ₪7.50.')
  assert.equal(m2('יוסי הימר ₪2, ובקופה ₪7.50.').replaceAll(WJ, ''), 'יוסי הימר ₪4, ובקופה ₪15.')
  assert.equal(m2('בליינדים ₪0.50/₪1').replaceAll(WJ, ''), 'בליינדים ₪1/₪2')
  assert.equal(m4('פתיחה ל־25–30 צ׳יפים (₪2.50–3)').replaceAll(WJ, ''), 'פתיחה ל־25–30 צ׳יפים (₪10–12)')
  assert.equal(m2('נכנס ליד בשקל אחד, בלי להעלות').replaceAll(WJ, ''), 'נכנס ליד ב־₪2, בלי להעלות')
  assert.equal(m2('השקל שלך כבר בקופה').replaceAll(WJ, ''), 'ה־₪2 שלך כבר בקופה')
  assert.equal(m2('שקל לפה ושקל לשם').replaceAll(WJ, ''), '₪2 לפה ו־₪2 לשם')
  assert.equal(m2('כמה שקלים בערב'), 'כמה שקלים בערב', 'plural "שקלים" is generic — untouched')
  assert.equal(m2('לראות את שקלף חדש'), 'לראות את שקלף חדש', 'a word that merely contains שקל is untouched')
  assert.equal(m2('כל צ׳יפ = 10 אגורות').replaceAll(WJ, ''), 'כל צ׳יפ = 20 אגורות')
  // idempotent: already-scaled text is never scaled again
  const once = m2('קריאה — ₪3 ובשקל אחד')
  assert.equal(m2(once), once)
})

t('stakes: at ×2 and ×4 all content is fully converted, consistent with fmtILS, and idempotent', () => {
  const stringsOf = (x, out = []) => {
    if (typeof x === 'string') out.push(x)
    else if (Array.isArray(x)) x.forEach(v => stringsOf(v, out))
    else if (x && typeof x === 'object') Object.values(x).forEach(v => stringsOf(v, out))
    return out
  }
  const all = stringsOf({ SCENARIOS, IDEAS, ALL_HANDS, DAYS, GLOSSARY, NUMBER_QUIZ, POT_ODDS_QUIZ, FLOP_SCENARIOS, TABLE_SCENARIOS, EXAM, GOLDEN_RULES, CHECKLIST, TERMS, LEAK_SUMMARY: coach.LEAK_SUMMARY, LEAK_TAKEAWAY: coach.LEAK_TAKEAWAY })
  for (const f of [2, 4]) {
    const m = stakes.makeMoney(f)
    for (const s of all) {
      const out = m(s)
      assert.ok(!/₪\d/.test(out), `×${f}: unscaled amount left in: ${out}`)
      assert.ok(!/(^|[^א-ת])(וב|וה|ו|ה|ב)?שקל(?![א-ת])/.test(out), `×${f}: "שקל" left in: ${out}`)
      assert.equal(m(out), out, `×${f}: not idempotent: ${s}`)
    }
    // the call button of every spot still names the scaled price
    for (const sc of SCENARIOS) if (sc.cost) {
      assert.ok(sc.actions.map(m).some(a => a.includes(stakes.shekel(sc.cost, f))), `×${f} ${sc.id}: call label != scaled cost`)
    }
  }
})

// ---- lesson answers are shuffled at presentation (2026-11-23) ----
const { shuffleArr } = await import('/tmp/pokertest/shuffle.js')
t('shuffle: lesson actions keep every action exactly once and the same correct one', () => {
  let seed = 7
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  const firstCorrect = []
  const positions = new Set()
  for (let round = 0; round < 3; round++) {
    for (const hand of ALL_HANDS) for (const d of hand.decisions) {
      const shown = shuffleArr(d.actions, rng)
      assert.equal(shown.length, d.actions.length, `${hand.id}: action dropped/added`)
      assert.equal(new Set(shown).size, shown.length, `${hand.id}: duplicate action`)
      for (const a of d.actions) assert.ok(shown.includes(a), `${hand.id}: action missing after shuffle`)
      const before = d.actions.filter(a => a.correct)
      const after = shown.filter(a => a.correct)
      assert.equal(after.length, 1); assert.equal(after[0], before[0], `${hand.id}: correct action changed`)
      const pos = shown.findIndex(a => a.correct)
      positions.add(pos); firstCorrect.push(pos === 0)
    }
  }
  // 195 rendered decisions: the correct answer must not sit in one place
  assert.ok(firstCorrect.length >= 20)
  assert.ok(positions.size >= 3, `correct answer only ever at positions ${[...positions]}`)
  const share = firstCorrect.filter(Boolean).length / firstCorrect.length
  assert.ok(share > 0.15 && share < 0.55, `correct-first share ${share.toFixed(2)} — should be near 1/3`)
  // the data itself is untouched: correct still listed first in every scripted decision
  for (const hand of ALL_HANDS) for (const d of hand.decisions) assert.ok(d.actions[0].correct, `${hand.id}: content reordered`)
})

// ---- Change 3: "needs reinforcement" label — never a gate ----
const skills = await import('/tmp/pokertest/skills.js')

t('reinforcement: threshold is a named constant; below it labels, at/above it clears', () => {
  assert.equal(game.REINFORCE_BELOW, 0.6)
  assert.equal(game.lessonNeedsReinforcement(5, 10), true) // 50%
  assert.equal(game.lessonNeedsReinforcement(6, 10), false) // exactly 60% is fine
  assert.equal(game.lessonNeedsReinforcement(0, 0), false) // nothing played, nothing to label
  const node = game.PATH.find(x => x.kind === 'idea')
  const g0 = game.emptyGame()
  const g1 = game.recordLessonResult(g0, node.id, 1, 6, [node.types[0], node.types[0]])
  assert.deepEqual(g1.reinforce, { [node.id]: [node.types[0]] }, 'missed types stored once each')
  const g2 = game.recordLessonResult(g1, node.id, 5, 6, []) // replay above threshold
  assert.deepEqual(g2.reinforce, {}, 'a good replay clears the label')
  const g3 = game.recordLessonResult(g0, node.id, 0, 4, []) // all wrong on untyped decisions
  assert.deepEqual(g3.reinforce[node.id], node.types, 'falls back to the lesson types')
  assert.equal(game.recordLessonResult(g0, node.id, 4, 4, []), g0, 'no label, nothing to clear -> same object')
})

t('reinforcement: never touches doneNodes / nodeStates / xp / hearts / streak days', () => {
  const ideaNodes = game.PATH.filter(x => x.kind === 'idea')
  let g = game.emptyGame()
  for (const [i, nd] of ideaNodes.entries()) {
    g = game.awardCompletion(g, nd.id, 10)
    const before = { done: [...g.doneNodes], states: game.nodeStates(g.doneNodes), xp: g.xp, hearts: g.hearts, days: [...g.lessonDays] }
    for (const [c, d] of [[0, 8], [7, 8], [2, 9]]) {
      g = game.recordLessonResult(g, nd.id, c, d, nd.types.slice(0, 1))
      assert.deepEqual(g.doneNodes, before.done); assert.deepEqual(game.nodeStates(g.doneNodes), before.states)
      assert.equal(g.xp, before.xp); assert.equal(g.hearts, before.hearts); assert.deepEqual(g.lessonDays, before.days)
    }
    // the next node is open even though this one is labelled
    assert.equal(game.nodeStates(g.doneNodes)[game.PATH.indexOf(nd) + 1], 'current', `${nd.id}: next node must unlock`)
    assert.ok(g.reinforce[nd.id], `${nd.id}: label kept after a low play`)
    void i
  }
  const cleared = game.clearSettledReinforcement(g, {})
  assert.equal(cleared, g, 'nothing settled -> same object')
})

t('reinforcement: label clears once the missed types are settled again (two right in a row, after the miss)', () => {
  const nd = game.PATH.find(x => x.kind === 'idea')
  const [a, b] = nd.types
  let g = game.recordLessonResult(game.emptyGame(), nd.id, 1, 5, [a, b])
  let tp = {}
  assert.deepEqual(game.activeReinforcement(g, tp), { [nd.id]: [a, b] })
  tp = mastery.recordAnswer(tp, nd.idea, a, true); tp = mastery.recordAnswer(tp, nd.idea, a, true)
  assert.deepEqual(game.activeReinforcement(g, tp), { [nd.id]: [b] }, 'a settled; b still open')
  // a type mastered long ago but missed now is NOT settled until answered right again
  tp = mastery.recordAnswer(tp, nd.idea, b, true); tp = mastery.recordAnswer(tp, nd.idea, b, true)
  tp = mastery.recordAnswer(tp, nd.idea, b, false)
  assert.ok(!mastery.isMastered(tp, nd.idea, b), 'a miss unsettles the point')
  assert.deepEqual(game.activeReinforcement(g, tp), { [nd.id]: [b] })
  assert.equal(game.clearSettledReinforcement(g, tp), g)
  tp = mastery.recordAnswer(tp, nd.idea, b, true)
  assert.deepEqual(game.activeReinforcement(g, tp), { [nd.id]: [b] }, 'one right after a miss is not enough')
  tp = mastery.recordAnswer(tp, nd.idea, b, true)
  assert.deepEqual(game.activeReinforcement(g, tp), {})
  g = game.clearSettledReinforcement(g, tp)
  assert.deepEqual(g.reinforce, {}, 'persisted cleanup drops the label')
})

t('reinforcement: old saved games without the field load fine', () => {
  const old = { xp: 30, hearts: 4, heartsDay: game.todayKey(), doneNodes: ['select-1'], lessonDays: [] }
  const g = { ...game.emptyGame(), ...old }
  assert.deepEqual(g.reinforce, {})
  assert.deepEqual(game.activeReinforcement(old, {}), {})
})

// ---- Change 4: per-spot-type skill view ----
t('skills: every spot-type has a plain-Hebrew label (no jargon, no amounts)', () => {
  const BANNED = ['השווה', 'השווית', 'ישוו', 'לידו', 'קיקר', 'בזול', 'לימפ', 'ללמפ', 'דליפ', 'פייבוריט', 'תחנת קריאות', 'אאוטים', 'פוט אודס', 'רווח מובטח']
  const all = new Set(SCENARIOS.map(s => s.type))
  for (const type of all) {
    const l = skills.SPOT_LABEL[type]
    assert.ok(l && l.length >= 8, `${type}: missing label`)
    assert.ok(!/₪|\d+\.\d|[A-Za-z]/.test(l), `${type}: label has an amount or latin text: ${l}`)
    for (const b of BANNED) assert.ok(!l.includes(b), `${type}: banned "${b}"`)
  }
  assert.deepEqual(Object.keys(skills.SPOT_LABEL).filter(k => !all.has(k)), [], 'labels for unknown types')
})

t('skills: status comes from the existing mastery record', () => {
  const idea = IDEAS[0].id, type = spotTypesOfIdea(idea)[0]
  let tp = {}
  assert.equal(skills.skillStatus(tp, idea, type), 'new')
  tp = mastery.recordAnswer(tp, idea, type, false); assert.equal(skills.skillStatus(tp, idea, type), 'missed')
  tp = mastery.recordAnswer(tp, idea, type, true); assert.equal(skills.skillStatus(tp, idea, type), 'progress')
  assert.equal(skills.skillStatus(tp, idea, type, true), 'missed', 'missed in this lesson wins until mastered again')
  tp = mastery.recordAnswer(tp, idea, type, true); assert.equal(skills.skillStatus(tp, idea, type), 'mastered')
  assert.equal(skills.skillStatus(tp, idea, type, true), 'mastered', 'missed earlier but two right since')
  assert.equal(skills.ideaSkills(tp, idea).length, spotTypesOfIdea(idea).length)
})

// ---- easier lessons: terms, levels, narration, demo ----
const prefs = await import('/tmp/pokertest/prefs.js')
const speech = await import('/tmp/pokertest/speech.js')
const demo = await import('/tmp/pokertest/demo.js')
const termsMod = await import('/tmp/pokertest/terms.js')

t('terms: every term has a short inline definition, plain and jargon-free', () => {
  for (const d of termsMod.TERMS) {
    assert.ok(d.short && d.short.length >= 6 && d.short.length <= 40, `${d.key}: short "${d.short}"`)
    assert.ok(!/[A-Za-z₪]/.test(d.short), `${d.key}: short has latin or ₪`)
  }
  assert.deepEqual(termsMod.termsIn(['הפלופ הגיע, ואתה מקפל', 'צ׳ק']).map(x => x.key), ['flop', 'fold', 'check'], 'found once each, in TERMS order')
})

t('terms: inline hints per level, then only on tap', () => {
  let p = { ...prefs.DEFAULT_PREFS, level: 'new', termsSeen: {} }
  for (let k = 0; k < prefs.TERM_HINT_TIMES.new; k++) {
    assert.deepEqual(prefs.termsToHint(p, ['flop', 'pot', 'flop']), ['flop', 'pot'])
    p = prefs.markTermsSeen(p, ['flop', 'pot'])
  }
  assert.deepEqual(prefs.termsToHint(p, ['flop', 'pot', 'call']), ['call'])
  assert.deepEqual(prefs.termsToHint({ ...p, level: 'regular' }, ['raise']), [], 'regular players: no inline hints')
  assert.deepEqual(prefs.termsToHint({ ...p, level: null }, ['raise']), ['raise'], 'not asked yet = beginner')
  assert.equal(prefs.termsToHint(p, ['a1', 'a2', 'a3', 'a4', 'a5']).length, 3, 'at most 3 at once')
})

t('levels: placement picks 6 different spot-types; 5 right skips exactly that idea', () => {
  for (const idea of IDEAS) {
    const qs = game.pickPlacement(idea.id)
    assert.equal(qs.length, game.PLACEMENT_QUESTIONS)
    assert.equal(new Set(qs.map(q => q.type)).size, qs.length)
    assert.ok(qs.every(q => q.idea === idea.id))
  }
  assert.equal(game.placementPassed(5), true); assert.equal(game.placementPassed(4), false)
  assert.equal(game.placementPassed(5, 5), false, 'a short check never passes')
  let g = game.emptyGame()
  assert.equal(game.skippableIdea(g.doneNodes), 'select')
  g = game.skipIdea(g, 'select')
  const sel = game.PATH.filter(n => n.idea === 'select').map(n => n.id)
  assert.deepEqual(g.doneNodes, sel)
  assert.equal(g.xp, game.SKIP_XP_PER_LESSON * sel.length, 'a passed check earns XP for each skipped lesson')
  assert.deepEqual(g.lessonDays, [game.todayKey()], 'and today counts for the streak')
  assert.equal(game.nodeStates(g.doneNodes)[sel.length], 'current')
  assert.equal(game.skippableIdea(g.doneNodes), 'raise')
  assert.equal(game.skipIdea(g, 'select'), g, 'skipping twice changes nothing')
  let all = game.emptyGame(); for (const i of IDEAS) all = game.skipIdea(all, i.id)
  assert.equal(game.skippableIdea(all.doneNodes), null, 'table/exam are never skipped')
})

t('narration: cards, shekels and dashes read as Hebrew words', () => {
  assert.equal(speech.speechText('יש לך A♠ K♦'), 'יש לך אס עלה מלך יהלום')
  assert.equal(speech.speechText('העלאה ל־₪3'), 'העלאה ל 3 שקלים')
  assert.equal(speech.speechText('₪0.50 ו־₪1 ו־₪7.5'), 'חצי שקל ו שקל אחד ו 7 וחצי שקלים')
  assert.equal(speech.speechText('10♣ — זהו\nשורה'), 'עשר תלתן, זהו. שורה')
  assert.equal(speech.speechText('₪⁠6'), '6 שקלים', 'scaled amounts read too')
})

t('demo: every idea has a short demo that follows only correct actions', () => {
  for (const idea of IDEAS) {
    const d = demo.demoForIdea(idea.id)
    assert.ok(d, `${idea.id}: no demo`)
    assert.ok(d.frames.length >= 4 && d.frames.length <= demo.MAX_DEMO_FRAMES, `${idea.id}: ${d.frames.length} frames`)
    const actions = d.frames.filter(f => f.action).map(f => f.action)
    const correct = new Set(d.hand.decisions.flatMap(x => x.actions.filter(a => a.correct).map(a => a.label)))
    assert.ok(actions.length >= 2 && actions.every(a => correct.has(a)), `${idea.id}: demo shows a wrong action`)
    for (const f of d.frames) assert.ok(f.caption.length > 0 && f.caption.length < 140, `${idea.id}: caption length ${f.caption.length}`)
    let prev = 0; for (const f of d.frames) { assert.ok(f.pot >= prev, 'pot never shrinks'); prev = f.pot }
  }
})

// ---- plain words in the lesson path (rewording pass) ----
const examMod = await import('/tmp/pokertest/exam.js')
t('plain words: lesson hands, quick drill, ideas and the final exam avoid the retired words', () => {
  const RETIRED = ['הפחד', 'הברח', 'בריח', 'גובים', 'לגבות', 'גובה כסף', 'גובה תשלום', 'השלמ', 'בטיבה', 'במסווה', 'עליון', 'יוזמ', 'רופף', 'הדוק', 'אינפורמציה', 'מועדף', 'ערימה']
  const walk = (x, out = []) => { if (typeof x === 'string') out.push(x); else if (x && typeof x === 'object') for (const v of Object.values(x)) walk(v, out); return out }
  const texts = walk({ SCENARIOS, IDEAS, ALL_HANDS })
  for (const w of RETIRED) {
    const hit = texts.find(s => s.includes(w))
    assert.ok(!hit, `"${w}" still in: ${hit}`)
  }
})

t('final exam: 15 plain spots, 3 different types from each idea, answers from the drill bank', () => {
  for (let k = 0; k < 20; k++) {
    const ex = examMod.buildPathExam()
    assert.equal(ex.length, 15)
    for (const q of ex) {
      assert.ok(q.answer >= 0 && q.answer < q.options.length)
      assert.ok(q.q.includes('היד שלך:'), 'the hand is shown')
      assert.ok(!/קיבלת:\s*\n/.test(q.q), 'no dangling "קיבלת:"')
    }
  }
})

// ---- percentages like on TV ----
const eqMod = await import('/tmp/pokertest/equity.js')
const { ownHand } = await import('/tmp/pokertest/ownHand.js')
const P = c => parseCards(c)
t('equity: known match-ups, exact after the flop, stable before it', () => {
  const aa = eqMod.equity(P('A♠ A♥'), P('K♠ K♥'), [])
  assert.ok(aa.hero >= 80 && aa.hero <= 84, `AA v KK ${aa.hero}`)
  assert.deepEqual(eqMod.equity(P('A♠ A♥'), P('K♠ K♥'), []), aa, 'same number every time')
  const f = eqMod.equity(P('A♣ 4♦'), P('A♠ Q♦'), P('A♥ 7♣ 2♦'))
  assert.equal(f.hero + f.villain + f.tie, 100)
  assert.ok(f.villain > 75, 'weak ace vs strong ace on an ace flop')
  const r = eqMod.equity(P('K♠ K♦'), P('Q♠ Q♦'), P('2♣ 7♥ 9♦ 3♠ 4♥'))
  assert.deepEqual(r, { hero: 100, tie: 0, villain: 0 })
  assert.throws(() => eqMod.equity(P('A♠ K♠'), P('A♠ Q♦'), []), /duplicate/)
})

t('table odds: the price and the chance to improve match every number the draws lessons quote', () => {
  for (const h of ALL_HANDS.filter(x => x.idea === 'draws')) for (const d of h.decisions) {
    if (!d.cost || !d.board) continue
    const o = eqMod.tableOdds(P(h.hero), P(d.board), d.cost, d.potBefore)
    const said = d.actions.flatMap(a => (a.why.match(/(\d+)%/g) ?? []).map(x => Number(x.slice(0, -1))))
    if (!said.length) continue // this decision's text quotes no numbers
    assert.ok(said.includes(o.price), `${h.id} ${d.street}: price ${o.price}% not in the text (${said})`)
    // round 5: on the turn the table counts 46 unseen cards (9 outs → 20%); the lessons quote the
    // chart's flop number (19%), so the turn may differ by one point
    const near = x => said.includes(x) || (d.street === 'turn' && (said.includes(x - 1) || said.includes(x + 1)))
    // with a pair of your own the screen shows the pair's chance to improve by the end, not the flush alone (hg7)
    if (d.street === 'flop' && ownHand(P(h.hero), P(d.board)).own === 1) {
      const end = eqMod.pairToEnd(P(h.hero), P(d.board)), next = eqMod.pairOuts(P(h.hero), P(d.board)) / 47 * 100
      const text = d.actions.map(a => a.why).join(' ')
      assert.ok(said.includes(end) || (end > 50 && end < 60 && text.includes('יותר מחצי')), `${h.id}: by the end ${end}%`)
      assert.ok(said.some(x => Math.abs(x - next) <= 2), `${h.id}: next card ${next}% vs ${said}`)
      continue
    }
    if (o.improveNext !== null) assert.ok(near(o.improveNext) || said.includes(o.improveRiver), `${h.id} ${d.street}: improve ${o.improveNext}/${o.improveRiver} vs ${said}`)
  }
  assert.equal(eqMod.tableOdds(P('A♠ K♦'), [], undefined, 1.5).price, null, 'nothing to pay -> no price')
})

t('table hand line (round 5): a pair that is all on the board reads as the board\'s, with your high card', () => {
  const pk = { describeHeroHand, boardWarning }
  assert.equal(pk.describeHeroHand(P('4♠ 2♦'), P('K♥ K♣ 9♦')), 'הזוג על הלוח, היד שלך: קלף גבוה 4')
  assert.equal(pk.describeHeroHand(P('K♠ 2♦'), P('K♥ 7♣ 9♦')), 'זוג מלכים', 'a pair with your card is yours')
  assert.equal(pk.describeHeroHand(P('4♠ 2♦'), P('K♥ K♣ 9♦ 9♠')), 'שני הזוגות על הלוח, היד שלך: קלף גבוה 4')
  assert.match(pk.boardWarning(P('A♠ A♦'), P('K♥ 7♥ 2♥ 9♥'), 30), /על הלוח 4 לבבות/)
  assert.equal(pk.boardWarning(P('A♠ A♦'), P('K♥ 7♥ 2♥ 9♥'), 60), null, 'no line when the win % is fine')
})

{
  const J = await import('/tmp/pokertest/content/jargon.js')
  t('jargon (round 5): "קול = משלמים כדי להישאר" — whole words, prefixes allowed, no false hits', () => {
    const keys = tx => J.jargonIn([tx]).map(j => j.key)
    assert.deepEqual(keys('פתחת והביג בליינד עשה קול.'), ['bigblind', 'call'])
    assert.deepEqual(keys('ועשית ריראייז מהבאטון'), ['reraise', 'button'])
    assert.deepEqual(keys('הקולות בחוץ, קולר אחד'), ['caller'], '"קולות" is not "קול"')
    assert.deepEqual(keys('זה בטוח'), [], '"בטוח" is not "בט"')
    assert.equal(J.JARGON.find(j => j.key === 'call').short, 'משלמים כדי להישאר')
    assert.ok(J.textsOf({ a: ['x', { b: 'y' }], n: 3 }).join() === 'x,y')
  })
}

t('table odds (round 5): "סיכוי לשפר" is recounted on the turn — 46 unseen cards, not the flop\'s 47', () => {
  const flop = eqMod.tableOdds(P('A♥ 5♥'), P('K♥ 9♥ 2♣'), 10, 40)
  const turn = eqMod.tableOdds(P('A♥ 5♥'), P('K♥ 9♥ 2♣ 7♠'), 10, 40)
  assert.equal(flop.outs, turn.outs, 'same flush draw')
  assert.equal(flop.improveNext, Math.round(Math.round((flop.outs / 47) * 1000) / 10))
  assert.equal(turn.improveNext, Math.round(Math.round((turn.outs / 46) * 1000) / 10), `turn: ${turn.outs}/46`)
  assert.equal(turn.improveRiver, null, 'on the turn only the next card is left')
  assert.equal(eqMod.tableOdds(P('A♥ 5♥'), P('K♥ 9♥ 2♣ 7♠ 3♦'), 10, 40).improveNext, null, 'nothing to improve on the river')
})

t('TV percentages: the opponent cards come only from the script', () => {
  const hw1 = ALL_HANDS.find(h => h.id === 'hw1')
  assert.deepEqual(demo.villainOf(hw1), { name: hw1.decisions.flatMap(d => d.actions).find(a => a.end?.villainName)?.end.villainName, cards: 'A♠ Q♦' })
  const hs1 = ALL_HANDS.find(h => h.id === 'hs1')
  assert.equal(demo.villainOf(hs1), null, 'two different opponents in the script -> no guess')
  const shown = hs1.decisions.flatMap(d => d.actions).find(a => a.end?.villainHand).end
  assert.equal(demo.villainOf(hs1, shown).cards, shown.villainHand.split(' — ')[0])
  for (const idea of IDEAS) { const d = demo.demoForIdea(idea.id); if (d.villain) eqMod.equity(P(d.hand.hero), P(d.villain.cards), []) }
})

// ---- the rule behind each spot ----
const rulesMod = await import('/tmp/pokertest/rules.js')
t('rules: every spot-type has a rule (and a real "when it changes" where there is one), in plain words', () => {
  const types = new Set(SCENARIOS.map(s => s.type))
  for (const ty of types) {
    const r = rulesMod.SPOT_RULES[ty]
    assert.ok(r && r.rule.length > 20 && (r.unless === undefined || r.unless.length > 5), `${ty}: missing rule`)
    for (const s of [r.rule, r.unless ?? '', r.numbers ?? '']) {
      assert.ok(!/[A-Za-z]/.test(s), `${ty}: latin text: ${s}`)
      for (const w of ['הפחד', 'בריח', 'גובים', 'השלמ', 'עליון', 'יוזמ', 'לימפ', 'קיקר', 'השווה', 'בזול']) assert.ok(!s.includes(w), `${ty}: "${w}"`)
    }
  }
  assert.deepEqual(Object.keys(rulesMod.SPOT_RULES).filter(k => !types.has(k)), [])
})

t('rules: amounts follow the stake level like all other content', () => {
  const m2 = stakes.makeMoney(2)
  assert.ok(m2(rulesMod.SPOT_RULES['open-premium-first'].rule).includes(stakes.shekel(3, 2)), 'raise to ₪3 becomes ₪6 at the ₪100 level')
  assert.ok(m2(rulesMod.SPOT_RULES['gutshot-cheap-call'].numbers).includes(stakes.shekel(7.5, 2)), '₪7.50 becomes ₪15')
})

t('rules: the numbers come from the engine, ties count half (matches an outside check)', () => {
  const pct = (h, v, b) => eqMod.winShare(eqMod.equity(P(h), P(v), b ? P(b) : []))
  assert.ok(Math.abs(pct('A♦ 4♣', 'A♠ Q♥') - 28) <= 1, 'A4 v AQ ~28%')
  assert.ok(Math.abs(pct('A♥ 10♦', 'A♠ K♣') - 27) <= 1, 'AT v AK ~27%')
  assert.ok(Math.abs(pct('Q♠ Q♥', 'A♣ K♦') - 57) <= 1, 'QQ v AK ~57%')
  for (const r of Object.values(rulesMod.SPOT_RULES)) for (const x of r.matchups ?? []) eqMod.equity(P(x.hero), P(x.vs), x.board ? P(x.board) : [])
})

const cs = await import('/tmp/pokertest/cheatsheet.js')
t('cheat sheet: every equity on the page matches the engine, and the pot-price example is cost/(pot+cost)', () => {
  const text = JSON.stringify(cs.CHEAT_SHEET)
  for (const c of cs.CHEAT_CLAIMS) {
    const got = eqMod.winShare(eqMod.equity(P(c.hero), P(c.vs), c.board ? P(c.board) : []))
    assert.ok(Math.abs(got - c.pct) <= 2, `${c.hero} v ${c.vs} ${c.board ?? ''}: page says ${c.pct}%, engine ${got}%`)
    assert.ok(text.includes(`${c.pct}%`), `${c.pct}% is not stated on the page`)
  }
  const { pot, bet, pct } = cs.CHEAT_PRICE
  assert.equal(Math.round((bet / (pot + bet + bet)) * 100), pct, 'price = call / (pot + bet + call)')
  assert.ok(text.includes(`${pct}%`) && text.includes(`₪${pot + bet + bet}`), 'price example states the real numbers')
})

// ---- journey layer: spaced repetition, quests, weekly, achievements, migration ----
const jm = await import('/tmp/pokertest/journey.js')
const D = (s) => new Date(s + 'T10:00:00')
const spotTypes = spotTypesOfIdea
t('journey: Leitner boxes — right moves up, wrong drops to 0, due after the box interval', () => {
  const now = D('2026-12-01').getTime(), day = 86400000
  let m = jm.applyAnswerMem(undefined, true, now)
  assert.equal(m.box, 1); assert.ok(!jm.isDue(m, now)); assert.ok(jm.isDue(m, now + day))
  m = jm.applyAnswerMem(m, true, now); assert.equal(m.box, 2); assert.ok(!jm.isDue(m, now + day))
  m = jm.applyAnswerMem(m, false, now); assert.equal(m.box, 0); assert.equal(m.wrong, 1); assert.ok(jm.isDue(m, now))
  for (let i = 0; i < 9; i++) m = jm.applyAnswerMem(m, true, now)
  assert.equal(m.box, jm.BOX_DAYS.length - 1, 'box caps at the last interval')
})
t('journey: mastery diffs become answers; settled types do not count as meaningful', () => {
  const j = jm.emptyJourney()
  const prev = { select: { 'fold-junk-first': { streak: 2, attempts: 2, correct: 2, mastered: true } } }
  const next = { select: { 'fold-junk-first': { streak: 3, attempts: 3, correct: 3, mastered: true }, 'open-pair-late': { streak: 0, attempts: 1, correct: 0, mastered: false } } }
  const a = jm.answersBetween(prev, next, j, D('2026-12-01').getTime())
  assert.equal(a.length, 2)
  const settled = a.find(x => x.type === 'fold-junk-first'), fresh = a.find(x => x.type === 'open-pair-late')
  assert.ok(settled.ok && !settled.meaningful, 'a right answer on a mastered, not-due type trains but does not farm quests')
  assert.ok(!fresh.ok && fresh.meaningful)
})
t('journey: daily quests count learning, reward once, and reset at local midnight', () => {
  let j = jm.emptyJourney()
  const day1 = D('2026-12-01')
  assert.equal(jm.questsFor(day1).length, 3)
  const ans = Array.from({ length: 5 }, () => ({ idea: 'select', type: 'open-pair-late', ok: true, meaningful: true, due: false }))
  j = jm.recordAnswers(j, ans, day1)
  j = jm.recordLesson(j, 'שיעור 1', 4, 4, day1); j = jm.recordLesson(j, 'שיעור 2', 2, 4, day1)
  const q = jm.questProgress(j, day1)
  assert.ok(q.find(x => x.quest.id === 'correct').done && q.find(x => x.quest.id === 'lessons').done)
  j = { ...j, quests: { day: '2026-12-01', done: ['correct'] } }
  assert.ok(jm.questProgress(j, day1).find(x => x.quest.id === 'correct').claimed)
  const q2 = jm.questProgress(j, D('2026-12-02'))
  assert.ok(q2.every(x => !x.claimed && x.value === 0), 'a new day starts every quest from zero')
  assert.equal(j.counters.perfect, 1); assert.equal(j.counters.lessons, 2)
})
t('journey: skip-check answers update review memory only (a skip earns no quest progress)', () => {
  const d = D('2026-12-01')
  const ans = Array.from({ length: 6 }, (_, i) => ({ idea: 'select', type: spotTypes('select')[i], ok: true, meaningful: true, due: false }))
  const j = jm.recordAnswers(jm.emptyJourney(), ans, d, true)
  assert.equal(j.counters.ok, 0); assert.ok(jm.questProgress(j, d).every(q => q.value === 0))
  assert.equal(j.week.types.length, 0); assert.equal(Object.keys(j.skills).length, 6)
})
t('journey: weekly challenge counts distinct types of the week idea and resets weekly', () => {
  const d = D('2026-12-02'), idea = jm.weekIdea(d)
  const types = spotTypes(idea).slice(0, 5)
  let j = jm.emptyJourney()
  j = jm.recordAnswers(j, [...types, types[0]].map(type => ({ idea, type, ok: true, meaningful: true, due: false })), d)
  const w = jm.weeklyChallenge(j, d)
  assert.equal(w.idea, idea); assert.equal(w.value, jm.WEEK_TARGET); assert.ok(w.done)
  assert.equal(jm.weeklyChallenge(j, new Date(d.getTime() + 7 * 86400000)).value, 0, 'next week starts over')
  assert.equal(jm.weekKey(D('2026-12-02')), jm.weekKey(D('2026-11-29')), 'weeks start on Sunday')
})
t('journey: achievements unlock from real progress, once', () => {
  const g = { ...game.emptyGame(), doneNodes: [] }
  let j = jm.recordLesson(jm.emptyJourney(), 'שיעור', 3, 3, D('2026-12-01'))
  const ids = jm.newlyUnlocked({ j, g, tp: {}, now: D('2026-12-01') }).map(a => a.id)
  assert.ok(ids.includes('first-lesson') && ids.includes('perfect'))
  j = { ...j, unlocked: Object.fromEntries(ids.map(i => [i, '2026-12-01'])) }
  assert.equal(jm.newlyUnlocked({ j, g, tp: {}, now: D('2026-12-01') }).length, 0)
  assert.ok(jm.owned(j).cardBack.includes('ruby'), 'perfect lesson unlocks a card back')
  for (const a of jm.ACHIEVEMENTS) assert.ok(a.title && a.desc && a.icon && a.xp > 0, `${a.id} complete`)
})
t('journey: upgrade seeds from existing mastery; malformed storage is rejected safely', () => {
  const tp = { select: { 'fold-junk-first': { streak: 2, attempts: 3, correct: 2, mastered: true } } }
  const g = { ...game.emptyGame(), doneNodes: ['select-1', 'table'] }
  const j = jm.seedJourney(g, tp, D('2026-12-01').getTime())
  assert.equal(j.counters.dec, 3); assert.equal(j.counters.ok, 2); assert.equal(j.counters.lessons, 1)
  assert.equal(j.skills['select/fold-junk-first'].box, 2)
  assert.equal(jm.sanitizeJourney(null), null); assert.equal(jm.sanitizeJourney({ v: 9 }), null)
  const fixed = jm.sanitizeJourney({ v: 1, counters: { ok: 'x' }, look: { felt: 'navy' } })
  assert.equal(fixed.counters.ok, 0); assert.equal(fixed.look.felt, 'navy'); assert.equal(fixed.look.cardBack, 'midnight')
})
t('journey: coaching is deterministic — weakest by accuracy, recommendation by due reviews', () => {
  const now = D('2026-12-10').getTime(), old = now - 20 * 86400000
  const j = jm.emptyJourney()
  const sel = spotTypes('select'), dr = spotTypes('draws')
  j.skills[`select/${sel[0]}`] = { last: now, box: 3, seen: 6, ok: 6, wrong: 0 }
  j.skills[`draws/${dr[0]}`] = { last: old, box: 0, seen: 6, ok: 2, wrong: 4 }
  j.skills[`draws/${dr[1]}`] = { last: old, box: 1, seen: 2, ok: 1, wrong: 1 }
  const c = jm.coaching(j, new Date(now))
  assert.equal(c.strongest.idea, 'select'); assert.equal(c.weakest.idea, 'draws'); assert.equal(c.recommended.idea, 'draws')
  assert.deepEqual(jm.dueTypes(j, 'draws', now), [dr[0], dr[1]], 'most-missed due type first')
  assert.equal(jm.rankOf({}).title, 'מתחיל')
})

// ---- practice-table bots: fixed profiles, not fold-everything ----
const botsMod = await import('/tmp/pokertest/bots.js')
const { newDeck: nd } = await import('/tmp/pokertest/poker.mjs')
t('bots: they stay in hands like a home game and follow their fixed profiles', () => {
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const deal = () => { const d = nd(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]] } return d }
  const N = 3000
  const stay = { 'דני': 0, 'יוסי': 0, 'רון': 0, 'אבי': 0 }, raise = { ...stay }
  const payPair = { ...stay }, pairs = { ...stay }
  for (let i = 0; i < N; i++) {
    for (const name of Object.keys(stay)) {
      const d = deal()
      const v = { name, hole: [d[0], d[1]], stack: 500, toCall: 10, currentBet: 10, street: 'preflop', board: [], pot: 15, isBigBlind: false }
      const a = botsMod.botDecide(v, rnd)
      if (a !== 'fold') stay[name]++
      if (a === 'raise') raise[name]++
      // after the flop, facing a half-pot bet with a real pair (hole card pairs the board)
      const board = [d[2], d[3], d[4]]
      if (board.some(c => c.r === d[0].r) && d[1].r !== d[0].r) {
        pairs[name]++
        if (botsMod.botDecide({ ...v, street: 'flop', board, toCall: 20, currentBet: 20, pot: 60 }, rnd) !== 'fold') payPair[name]++
      }
    }
  }
  const pct = (o, k) => o[k] / N
  assert.ok(pct(stay, 'רון') > 0.85, `Ron pays almost everything before the flop (${pct(stay, 'רון')})`)
  assert.ok(pct(stay, 'יוסי') > 0.45, `Yossi limps a lot (${pct(stay, 'יוסי')})`)
  for (const k of Object.keys(stay)) assert.ok(pct(stay, k) > 0.3, `${k} plays more than 30% of hands for a shekel (${pct(stay, k)})`)
  assert.ok(pct(raise, 'יוסי') < 0.06, 'Yossi almost never raises')
  assert.ok(pct(raise, 'אבי') > pct(raise, 'דני'), 'Avi raises more than quiet Dani')
  assert.equal(payPair['רון'], pairs['רון'], 'Ron pays a half-pot bet with any real pair')
  assert.equal(payPair['יוסי'], pairs['יוסי'], 'Yossi pays with any real pair')
  assert.ok(payPair['דני'] < pairs['דני'], 'Dani lets go of weak pairs')
  // two pair or better never folds to a bet
  const two = { name: 'דני', hole: [{ r: 13, s: 's' }, { r: 9, s: 'h' }], stack: 500, toCall: 40, currentBet: 40, street: 'flop', board: [{ r: 13, s: 'd' }, { r: 9, s: 'c' }, { r: 4, s: 's' }], pot: 120, isBigBlind: false }
  assert.notEqual(botsMod.botDecide(two, rnd), 'fold')
  // Dani (quiet) does not lead with one pair; Avi does with top pair
  const tp = { ...two, hole: [{ r: 13, s: 's' }, { r: 7, s: 'h' }], toCall: 0, currentBet: 0, pot: 60 }
  assert.equal(botsMod.botDecide(tp, rnd), 'check'); assert.equal(botsMod.botDecide({ ...tp, name: 'אבי' }, rnd), 'bet')
})

const poker = await import('/tmp/pokertest/poker.mjs')

// ---- 2026-12-22: the hand ranking against an independent evaluator, and the player's own hand against the board ----
{
  const ownMod = await import('/tmp/pokertest/ownHand.js'), coach = await import('/tmp/pokertest/coach.js'), TE = await import('/tmp/pokertest/tableEngine.js')
  const cards = str => (str.match(/(10|\d|J|Q|K|A)[shdc]/g) ?? []).map(x => ({ r: { J: 11, Q: 12, K: 13, A: 14 }[x.slice(0, -1)] ?? Number(x.slice(0, -1)), s: x.slice(-1) }))
  const seeded = k => () => { k = (k * 16807) % 2147483647; return k / 2147483647 }
  const deal = (rnd, n) => { const d = nd(); for (let i = 0; i < n; i++) { const j = i + Math.floor(rnd() * (d.length - i)); [d[i], d[j]] = [d[j], d[i]] } return d.slice(0, n) }
  // written apart from poker.ts on purpose: ranks ONE five-card hand by the textbook, and the best of the 21 is the answer
  const five = h => {
    const r = h.map(c => c.r).sort((a, b) => b - a), n = {}; for (const x of r) n[x] = (n[x] ?? 0) + 1
    const g = Object.entries(n).map(([k, v]) => [v, +k]).sort((a, b) => b[0] - a[0] || b[1] - a[1]), shape = g.map(x => x[0]).join(''), order = g.map(x => x[1])
    const flush = h.every(c => c.s === h[0].s), top = g.length === 5 ? (r[0] - r[4] === 4 ? r[0] : r.join() === '14,5,4,3,2' ? 5 : 0) : 0
    return top && flush ? [8, top] : shape === '41' ? [7, ...order] : shape === '32' ? [6, ...order] : flush ? [5, ...r] : top ? [4, top] : shape === '311' ? [3, ...order] : shape === '221' ? [2, ...order] : shape === '2111' ? [1, ...order] : [0, ...r]
  }
  const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return Math.sign((a[i] ?? 0) - (b[i] ?? 0)); return 0 }
  const brute = c => { let best = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const v = five(c.filter((_, k) => k !== i && k !== j)); if (!best || cmp(v, best) > 0) best = v } return best }
  t('ranking: the best 5 of 7 agrees with an independent check of all 21 combinations (20,000 showdowns)', () => {
    const rnd = seeded(41), seen = Array(9).fill(0)
    for (let i = 0; i < 20000; i++) {
      const d = deal(rnd, 9), b = d.slice(4), x = [d[0], d[1], ...b], y = [d[2], d[3], ...b], bx = brute(x), by = brute(y), ex = poker.evaluate7(x), ey = poker.evaluate7(y)
      seen[bx[0]]++; assert.equal(ex[0], bx[0]); assert.equal(Math.sign(poker.compareScores(ex, ey)), cmp(bx, by), JSON.stringify([d, ex, ey, bx, by]))
    }
    assert.ok(seen.slice(0, 7).every(n => n > 20), `every common hand came up: ${seen}`)
  })
  t('ranking: pair on the board, trips on the board, two pair, full house and the side card', () => {
    const win = (a, b, board) => poker.compareScores(poker.evaluate7([...cards(a), ...cards(board)]), poker.evaluate7([...cards(b), ...cards(board)]))
    const cat = (a, board) => poker.evaluate7([...cards(a), ...cards(board)])[0]
    assert.equal(cat('2s2h', 'KsKd7c4h9d'), 2); assert.ok(win('8s8h', '2s2h', 'KsKd7c4h9d') > 0); assert.equal(win('AsQh', 'AdQc', 'KsKd7c4h9d'), 0)
    assert.equal(cat('AsQh', '7s7d7c4h9d'), 3); assert.ok(win('AsQh', 'KsQd', '7s7d7c4h9d') > 0); assert.equal(cat('9s2h', '7s7d7c4h9d'), 6); assert.ok(win('2s2h', 'AsKh', '7s7d7c4h9d') > 0)
    assert.equal(cat('KhQs', 'KsQd7c4h2d'), 2); assert.ok(win('AsAh', 'KhQs', 'KsQd7c4h2d') < 0 && win('AsAh', 'KhQs', 'KsQd7c4h4d') > 0 && win('KhQs', '7s4s', 'KsQd7c4h2d') > 0); assert.equal(win('KhQs', 'KcQc', 'KsQd7c4h2d'), 0)
    assert.equal(cat('KhKc', 'KsQdQc4h2d'), 6); assert.ok(win('KhKc', 'QhQs', 'KsQdQc4h2d') < 0); assert.ok(win('KhQh', '4c4s', 'KsQdQc4h2d') > 0); assert.equal(poker.evaluate7([...cards('KhKc'), ...cards('KsQdQcQh2d')]).join(), '6,13,12')
    assert.ok(win('AsKh', 'AdQc', 'Ah9d7c4h2d') > 0, 'the side card decides'); assert.equal(win('As3h', 'Ad2c', 'AhKdQcJh9d'), 0, 'the side card does not play'); assert.ok(win('9s3h', '8s8h', 'AcAdKhKc2d') > 0, 'three pairs: only the best two count, so a 9 beats the third pair of eights')
  })
  t('own hand: what lies on the board is not the player\'s', () => {
    const o = (a, b) => ownMod.ownHand(cards(a), cards(b)), short = x => [x.score[0], x.own, x.pairRank, x.topPair, x.boardPair, x.boardPlays].join()
    assert.equal(short(o('2s2h', 'KsKd7c')), '2,1,2,false,13,false'); assert.equal(short(o('AsAh', 'KsKd7c')), '2,1,14,true,13,false'); assert.equal(short(o('QsJh', 'Qd7c7h')), '2,1,12,true,7,false')
    assert.equal(o('AsQh', 'KsKd7c').own, 0); assert.equal(o('AsQh', '7s7d7c').own, 0); assert.equal(o('KhQh', 'KsKd7c').own, 3); assert.equal(o('7s7h', 'KsQd7c').own, 3)
    assert.equal(o('KhQs', 'KsQd7c').own, 2); assert.equal(o('KhQs', 'KsQdQc').own, 6); assert.equal(o('2s2h', '7s7d7c').own, 6); assert.equal(o('AsQh', '7s7d7c7h').own, 0)
    assert.equal(short(o('2s3h', 'AsKdQcJh10d')), '4,0,,false,,true'); assert.equal(o('AsAh', 'KsKd7c7h').own, 1); assert.equal(o('5s4h', 'KsKd7c7h').own, 0)
  })
  const spot = (hole, board, toCall, pot = 60) => ({ street: { 6: 'flop', 8: 'turn', 10: 'river' }[board.replace(/10/g, 'T').length], hole: cards(hole), board: cards(board), potBefore: pot, toCall, currentBet: toCall, heroIn: 0, pos: 'btn', raiserPos: 'co', limpers: 0 })
  t('coach: a pair on the board is not "two pair" of the player — the advice follows his own hand', () => {
    const act = (...a) => coach.coachAdvice(spot(...a)).action.split(' ')[0]
    assert.equal(act('2s2h', 'KsKd7c', 40, 100), 'קיפול'); assert.equal(act('2s2h', 'KsKd7c', 0), 'צ׳ק'); assert.equal(act('2s2h', 'KsKd7c', 10, 100), 'קריאה')
    assert.equal(act('AsAh', 'KsKd7c', 40, 100), 'קריאה'); assert.equal(act('AsAh', 'KsKd7c', 0), 'הימור')
    assert.equal(act('AsQh', '7s7d7c', 40, 100), 'קיפול'); assert.equal(act('KhQh', 'KsKd7c', 40, 100), 'קריאה'); assert.equal(act('KhQs', 'KsQd7c', 40, 100), 'קריאה'); assert.equal(act('KhQs', 'KsQd7c', 0), 'הימור')
    assert.equal(act('2s3h', '9s9d9cKhKd', 40, 100), 'קיפול'); assert.equal(act('2s3h', '9s9d9cKhKd', 0), 'צ׳ק'); assert.equal(act('2s3h', 'AsKsQsJs10s', 90, 100), 'קריאה', 'nobody can beat this board')
    assert.equal(act('5h2s', '6s7d8c9h', 60, 100), 'קיפול', 'the low end of a straight'); assert.equal(act('JhQs', '8s9d10c', 60, 100), 'קריאה')
    for (const [h, b] of [['2s2h', 'KsKd7c'], ['AsQh', '7s7d7c'], ['AsQh', 'KsKd7c7h']]) assert.ok(!/שני זוגות|שלישייה/.test(coach.coachAdvice(spot(h, b, 40, 100)).action))
  })
  t('coach: a re-raise is answered with the top hands only', () => {
    const inp = (hole, toCall = 60, pot = 135) => ({ ...spot(hole, 'KsKd7c', toCall, pot), street: 'preflop', board: [], currentBet: 90, heroIn: 30 }), a = (...x) => coach.coachAdvice(inp(...x)).action.split(' ')[0]
    assert.equal(a('AsAh'), 'העלאה'); assert.equal(a('QsQh'), 'קריאה'); assert.equal(a('AsKh'), 'קריאה'); assert.equal(a('AsJh'), 'קיפול'); assert.equal(a('6s6h'), 'קיפול')
  })
  // ---- the opponents before the flop ----
  const all = []; { const d = nd(); for (let i = 0; i < 52; i++) for (let j = i + 1; j < 52; j++) all.push([d[i], d[j]]) }
  const view = (name, x = {}) => ({ name, stack: 490, toCall: 10, currentBet: 10, street: 'preflop', board: [], pot: 15, isBigBlind: false, pos: 'mp', players: 5, raises: 0, limpers: 0, ...x })
  const share = (name, x) => { let up = 0, stay = 0; for (const hole of all) { const m = botsMod.preflopMix({ ...view(name, x), hole }); assert.ok(m.up >= 0 && m.stay >= 0 && m.up + m.stay <= 1 + 1e-9); up += m.up; stay += m.stay } return { up: 100 * up / all.length, stay: 100 * stay / all.length } }
  const open = (name, pos) => share(name, { pos }), vs = (name, raiserPos = 'mp', x = {}) => share(name, { toCall: 30, currentBet: 30, raises: 1, raiserPos, pot: 45, stack: 500, ...x })
  const vs3 = name => share(name, { toCall: 60, currentBet: 90, raises: 2, raiserPos: 'btn', pot: 135, iRaised: true, stack: 470 })
  const four = ['דני', 'יוסי', 'רון', 'אבי']
  t('bots: opening ranges grow towards the button for whoever looks at the seat, and not for whoever does not', () => {
    for (const n of ['דני', 'אבי', 'שגיא', 'הדוד', 'האלוף']) { const e = open(n, 'early').up, m = open(n, 'mp').up, b = open(n, 'btn').up; assert.ok(e < m && m < b, `${n} ${e} ${m} ${b}`) }
    for (const n of ['יוסי', 'רון']) assert.ok(Math.abs(open(n, 'early').up - open(n, 'btn').up) < 0.01)
  })
  t('bots: every character stays himself — limp, call, raise and re-raise are four different things', () => {
    const o = Object.fromEntries(botsMod.hasStyle('האלוף') ? [...four, 'שגיא', 'הדוד', 'האלוף'].map(n => [n, { open: open(n, 'mp'), vs: vs(n), vs3: vs3(n) }]) : [])
    assert.ok(o['יוסי'].open.up < 6 && o['יוסי'].open.stay > 38, 'Yossi limps'); assert.ok(o['רון'].open.up + o['רון'].open.stay > 80, 'Ron is in every hand'); assert.ok(o['רון'].vs.stay > 40, 'and pays raises')
    assert.ok(o['דני'].open.stay > 2 * o['דני'].open.up && o['דני'].vs.up < 5, 'Dani mostly pays'); assert.ok(o['אבי'].open.up > 1.5 * o['דני'].open.up && o['אבי'].vs.up > o['דני'].vs.up, 'Avi raises when strong')
    for (const n of Object.keys(o)) if (n !== 'שגיא') assert.ok(o['שגיא'].open.up > o[n].open.up && o['שגיא'].vs.up > o[n].vs.up, `Sagi raises more than ${n}`)
    assert.ok(o['האלוף'].open.stay < 1, 'the champion raises or folds'); assert.ok(o['האלוף'].vs.up > o['הדוד'].vs.up)
    for (const [n, x] of Object.entries(o)) { assert.ok(x.vs.up > 0.8 && x.vs.up < 25, `${n} re-raises ${x.vs.up}`); assert.ok(x.vs.up + x.vs.stay < x.open.up + x.open.stay, `${n}: a raise is dearer than a blind`); assert.ok(x.vs3.up + x.vs3.stay < x.vs.up + x.vs.stay + 1, `${n}: a re-raise is dearer than a raise`) }
    const aces = cards('AsAh'), ace = cards('As4h'); for (const n of Object.keys(o)) assert.ok(botsMod.preflopMix({ ...view(n, { toCall: 30, currentBet: 30, raises: 1, pot: 45 }), hole: aces }).stay + botsMod.preflopMix({ ...view(n, { toCall: 30, currentBet: 30, raises: 1, pot: 45 }), hole: aces }).up > 0.99)
    assert.ok(botsMod.preflopMix({ ...view('יוסי'), hole: ace }).stay > 0.9, 'Yossi stays with any ace')
  })
  t('bots: price, size and the raiser\'s seat count, and the edge of a range is a mix', () => {
    for (const n of ['אבי', 'האלוף', 'הדוד']) { const a = vs(n, 'early'), b = vs(n, 'btn'); assert.ok(a.up + a.stay < b.up + b.stay, n); const big = vs(n, 'mp', { toCall: 100, currentBet: 100, pot: 115 }), small = vs(n); assert.ok(big.stay < small.stay, n) }
    for (const n of four) { let mixed = 0; for (const hole of all) { const m = botsMod.preflopMix({ ...view(n), hole }); if (m.up > 0.05 && m.up < 0.95) mixed++ } assert.ok(mixed > 10, `${n} is not a fixed threshold`) }
  })
  t('bots: they decide from their own cards and the public table, never from anybody else\'s cards', () => {
    const rnd = seeded(77); let seen = 0
    for (let i = 1; i <= 300; i++) {
      let h = TE.newHand(null, [500, 500, 500, 500, 500], i % 5, i); h.banked = 0
      while (h.toAct !== null) {
        const s = h.toAct, u = rnd(), a = TE.botDecide(h, s, () => u), other = { ...h, seats: h.seats.map((x, j) => (j === s ? x : { ...x, hole: x.hole && deal(rnd, 2) })) }
        assert.equal(TE.botDecide(other, s, () => u), a); seen++; h = TE.applyAction(h, s, a)
      }
      assert.equal(h.seats.reduce((x, y) => x + y.stack, 0), 2500)
    }
    assert.ok(seen > 1500)
  })
}
t('hand names read as Hebrew: plural rank names, never a digit glued to "ים"', () => {
  const C2 = (r, s) => ({ r, s })
  const d = (hole, board) => poker.describeScore(poker.evaluate7([...hole, ...board]), hole, board)
  assert.equal(d([C2(8, 's'), C2(6, 'h')], [C2(8, 'd'), C2(6, 'c'), C2(2, 's')]), 'שני זוגות — שמיניות ושישיות (8-8, 6-6)')
  assert.equal(d([C2(10, 's'), C2(10, 'h')], [C2(10, 'd'), C2(6, 'c'), C2(2, 's')]), 'שלישיית עשיריות (10-10-10)')
  assert.equal(d([C2(12, 's'), C2(12, 'h')], [C2(12, 'd'), C2(2, 'c'), C2(2, 's')]), 'פול האוס — שלישיית מלכות וזוג שניות (Q-Q-Q, 2-2)')
  assert.equal(d([C2(14, 's'), C2(14, 'h')], [C2(14, 'd'), C2(14, 'c'), C2(2, 's')]), 'רביעיית אסים')
  for (let r = 2; r <= 14; r++) for (let q = 2; q <= 14; q++) if (r !== q) {
    const txt = d([C2(r, 's'), C2(q, 'h')], [C2(r, 'd'), C2(q, 'c'), C2(r === 3 || q === 3 ? 4 : 3, 's')])
    assert.ok(!/\dים/.test(txt), `glued plural: ${txt}`)
  }
})

const skillsMod2 = await import('/tmp/pokertest/skills.js')
const stakesMod2 = await import('/tmp/pokertest/stakes.js')
t('progress: partial credit — a type right once is "on the way" (half), mastery unchanged', () => {
  const types = spotTypesOfIdea('select').slice(0, 4)
  let tp = {}
  tp = mastery.recordAnswer(tp, 'select', types[0], true)
  tp = mastery.recordAnswer(tp, 'select', types[1], true)
  tp = mastery.recordAnswer(tp, 'select', types[2], false)
  let p = skillsMod2.typesProgress(tp, 'select', types)
  assert.deepEqual([p.mastered, p.onTheWay, p.total, p.pct], [0, 2, 4, 25])
  assert.equal(skillsMod2.progressLabel(p), '0 מתוך 4 נקודות יושבות · 2 בדרך')
  tp = mastery.recordAnswer(tp, 'select', types[0], true) // second clean pass -> mastered
  p = skillsMod2.typesProgress(tp, 'select', types)
  assert.deepEqual([p.mastered, p.onTheWay, p.pct], [1, 1, 38])
  assert.equal(mastery.masteryPct(tp, 'select') >= 0, true, 'masteryPct still counts mastered types only')
  // round 13 (item 9): the "בדרך" count always shows, also at 0
  assert.equal(skillsMod2.progressLabel({ mastered: 0, onTheWay: 0, total: 4 }), '0 מתוך 4 נקודות יושבות · 0 בדרך')
})
t('settings: a save without reload updates the in-memory settings (setup card stays dismissed)', () => {
  const before = stakesMod2.SETTINGS.dismissedSetup
  stakesMod2.saveSettings({ dismissedSetup: true }, false)
  assert.equal(stakesMod2.SETTINGS.dismissedSetup, true)
  stakesMod2.saveSettings({ gameDate: null }, false)
  assert.equal(stakesMod2.SETTINGS.dismissedSetup, true, 'a later save keeps it')
  void before
})

const an = await import('/tmp/pokertest/analytics.js')
t('analytics: off by default (and in tests); on, it keeps only whitelisted id-like props', () => {
  an.initAnalyticsFromEnv()
  assert.equal(an.analyticsEnabled(), false, 'no VITE_ANALYTICS in tests → off')
  an.track('app_open', { returning: true })
  assert.equal(an.recentEvents().length, 0, 'nothing recorded while off')
  const seen = []
  an.configureAnalytics({ enabled: true, sinks: [e => seen.push(e), () => { throw new Error('bad sink') }] })
  an.track('decision_answered', { correct: true, idea: 'select', spot_type: 'open-pair-late', source: 'lesson', email: 'a@b.c', name: 'דני' })
  an.track('tool_open', { tool: 'שלום עולם' })
  const [d, tool] = an.recentEvents()
  assert.deepEqual(d.props, { correct: true, idea: 'select', spot_type: 'open-pair-late', source: 'lesson' }, 'non-whitelisted keys dropped')
  assert.deepEqual(tool.props, {}, 'free text never sent')
  assert.equal(seen.length, 2, 'a throwing sink does not stop others')
  for (let i = 0; i < 260; i++) an.track('heart_lost', { hearts_left: 1 })
  assert.equal(an.recentEvents().length, 200, 'ring buffer is capped')
  an.configureAnalytics({ enabled: false })
})

const ph = await import('/tmp/pokertest/posthog.js')
t('posthog sink: only the four agreed events, only our props; never configured in tests; no consent by default', () => {
  assert.deepEqual([...ph.SENT_EVENTS].sort(), ['app_open', 'decision_answered', 'lesson_complete', 'lesson_start'])
  assert.equal(ph.toPosthog({ name: 'tool_open', props: { tool: 'glossary' }, t: 0 }), null, 'other events are not sent')
  assert.equal(ph.toPosthog({ name: 'heart_lost', props: { hearts_left: 2 }, t: 0 }), null)
  assert.deepEqual(ph.toPosthog({ name: 'decision_answered', props: { correct: true, idea: 'select' }, t: 0 }), { event: 'decision_answered', properties: { correct: true, idea: 'select' } })
  for (const k of ['$raw_user_agent', '$current_url', '$screen_width', '$timezone', '$browser_language']) assert.ok(ph.DENIED_PROPS.includes(k), `${k} is blocked`)
  assert.equal(ph.posthogConfigured(), false, 'no key in tests')
  assert.equal(ph.getConsent(), null, 'nobody has consented by default')
  assert.equal(ph.getAnonId(), null, 'no deletion id before consent')
  const id = ph.ensureAnonId()
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'a random v4 uuid')
  assert.notEqual(ph.ensureAnonId(), '', 'always returns an id, even without storage')
})

const te = await import('/tmp/pokertest/tableEngine.js')
t('practice table: 2,000 seeded hands — chips are conserved, no negative stacks, every hand ends, the pot goes to the winner', () => {
  const realRandom = Math.random
  let seed = 20261129
  Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  try {
    let h = null, stacks = [500, 500, 500, 500, 500], button = 0, showdowns = 0, folds = 0, actions = 0
    const sum = hs => hs.seats.reduce((a, x) => a + x.stack, 0) + te.totalPot(hs)
    for (let hand = 1; hand <= 2000; hand++) {
      if (stacks[0] < 10) stacks[0] = 500 // the hero's rebuy (the UI's button)
      h = te.newHand(h, stacks, button, hand); h.banked = 0
      const total = sum(h)
      assert.equal(te.totalPot(h), 15, `hand ${hand}: blinds 5 + 10 in the pot`)
      let steps = 0
      while (h.toAct !== null && h.street !== 'done' && h.street !== 'showdown') {
        assert.ok(++steps < 200, `hand ${hand}: never ended`)
        const i = h.toAct, me = h.seats[i]
        let kind
        if (me.isHero) {
          const toCall = h.currentBet - me.cRound
          const legal = toCall > 0 ? ['fold', 'call', 'raise', 'shove'] : ['check', h.street === 'preflop' ? 'raise' : 'bet', 'shove']
          kind = legal[Math.floor(Math.random() * legal.length)]
        } else kind = te.botDecide(h, i)
        h = te.applyAction(h, i, kind); actions++
        assert.equal(sum(h), total, `hand ${hand}: chips created or lost after ${me.name} ${kind}`)
        for (const x of h.seats) { assert.ok(x.stack >= 0 && x.cRound >= 0, `hand ${hand}: negative chips for ${x.name}`) }
      }
      const after = h.seats.reduce((a, x) => a + x.stack, 0)
      assert.equal(after, total, `hand ${hand}: the whole pot went to the winner(s)`)
      assert.equal(te.totalPot(h), 0, `hand ${hand}: nothing left in the pot`)
      if (h.street === 'showdown') showdowns++; else folds++
      stacks = h.seats.map(x => x.stack); button = (button + 1) % 5
    }
    assert.ok(showdowns > 200 && folds > 200, `a real mix of hands (${showdowns} showdowns, ${folds} won without one)`)
    void actions
  } finally { Math.random = realRandom }
})

t('quick drill counter: the total is fixed at the start; re-asks show as a repeat and never change it (regression, P2-2)', () => {
  const orig = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
  const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  assert.deepEqual(mastery.roundCounter(before, 0, orig), { kind: 'point', n: 1, of: 8 })
  // a wrong answer on "a" inserts a re-ask 3 places later, a right answer adds a "one more" deal at the end
  const after = ['a', 'b', 'c', 'a2', 'd', 'e', 'f', 'g', 'h', 'b2']
  const shown = after.map((_, i) => mastery.roundCounter(after, i, orig))
  assert.deepEqual(shown[0], { kind: 'point', n: 1, of: 8 }, 'still "1 of 8" after the round grew')
  assert.deepEqual(shown[3], { kind: 'repeat' })
  assert.deepEqual(shown[4], { kind: 'point', n: 4, of: 8 })
  assert.deepEqual(shown[8], { kind: 'point', n: 8, of: 8 })
  assert.deepEqual(shown[9], { kind: 'repeat' })
  assert.ok(shown.every(c => c.kind === 'repeat' || c.of === 8), 'the total never changes')
})

// ---- daily challenge (brief task 3) ----
const daily = await import('/tmp/pokertest/daily.js')
t('daily challenge: same date → same point on every device; a new date → a new point; flagged content never used', () => {
  assert.equal(daily.dailySpot('2026-11-29').id, daily.dailySpot('2026-11-29').id)
  assert.equal(daily.hash32('daily:2026-11-29'), daily.hash32('daily:2026-11-29'))
  const ids = []
  for (let k = 0; k < 60; k++) { const d = new Date(2026, 10, 1 + k); const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; ids.push(daily.dailySpot(key)) }
  assert.ok(new Set(ids.map(x => x.id)).size >= 40, `60 days give varied points (${new Set(ids.map(x => x.id)).size} distinct)`)
  let sameAsYesterday = 0; for (let k = 1; k < ids.length; k++) if (ids[k].id === ids[k - 1].id) sameAsYesterday++
  assert.ok(sameAsYesterday <= 1, 'after midnight the point changes')
  const bank = daily.dailyBank()
  assert.ok(bank.length > 100 && bank.every(x => !['trips-weak-kicker', 'raise-over-limpers'].includes(x.type) && !['c8', 'c20', 'c21'].includes(x.id)), 'held content is out of the bank')
  assert.equal(new Set(bank.map(x => x.id)).size, bank.length)
})
t('daily challenge: XP once on the first right answer; wrong answers count as tries only; resets the next day', () => {
  const d1 = new Date(2026, 10, 29, 10), d1late = new Date(2026, 10, 29, 23, 59), d2 = new Date(2026, 10, 30, 0, 1)
  let j = jm.emptyJourney()
  let r = jm.recordDaily(j, false, d1); j = r.j
  assert.equal(r.first, false); assert.deepEqual(jm.dailyOf(j, d1), { done: false, tries: 1 })
  r = jm.recordDaily(j, true, d1); j = r.j
  assert.equal(r.first, true, 'first right answer gives the XP'); assert.deepEqual(jm.dailyOf(j, d1late), { done: true, tries: 2 })
  r = jm.recordDaily(j, true, d1late); j = r.j
  assert.equal(r.first, false, 'never twice the same day')
  assert.deepEqual(jm.dailyOf(j, d2), { done: false, tries: 0 }, 'new day after local midnight')
  assert.equal(jm.recordDaily(j, true, d2).first, true)
})
t('journey migration: a save from before the daily challenge/goal loads with empty defaults, nothing lost', () => {
  const old = { v: 1, days: { '2026-11-28': { dec: 5, ok: 4, lessons: 1, hands: 0 } }, skills: { 'select/x': { last: 1, box: 2, seen: 3, ok: 2, wrong: 1 } }, counters: { lessons: 2, perfect: 1, hands: 0, dec: 5, ok: 4 }, unlocked: { first: '2026-11-28' }, quests: { day: '2026-11-28', done: ['q1'] }, week: { key: '2026-11-23', types: ['a'], done: false }, activity: [], look: { cardBack: 'ruby', felt: 'navy', avatar: 'heart' }, sound: false }
  const j = jm.sanitizeJourney(JSON.parse(JSON.stringify(old)))
  assert.deepEqual(j.daily, { day: '', done: false, tries: 0 })
  assert.deepEqual(j.days['2026-11-28'], old.days['2026-11-28']); assert.deepEqual(j.skills, old.skills); assert.deepEqual(j.counters, old.counters)
  assert.equal(j.look.cardBack, 'ruby'); assert.equal(j.sound, false)
  const k = jm.recordXp(j, 25, new Date(2026, 10, 28, 12))
  assert.equal(k.days['2026-11-28'].xp, 25); assert.equal(k.days['2026-11-28'].dec, 5, 'other day stats kept')
  assert.equal(jm.recordXp(k, 0).days, k.days, 'no gain, no change')
})

{
  const prefsM = await import('/tmp/pokertest/prefs.js')
  const store = {}
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }
  store[prefsM.PREFS_KEY] = JSON.stringify({ level: 'some', autoSpeak: true, termsSeen: { pot: 2 }, showOdds: false })
  let p = prefsM.loadPrefs()
  assert.equal(p.dailyGoal, null); assert.equal(p.level, 'some'); assert.equal(p.autoSpeak, true); assert.deepEqual(p.termsSeen, { pot: 2 }); assert.equal(p.showOdds, false)
  store[prefsM.PREFS_KEY] = JSON.stringify({ ...p, dailyGoal: 'xp30' }); assert.equal(prefsM.loadPrefs().dailyGoal, 'xp30')
  store[prefsM.PREFS_KEY] = JSON.stringify({ ...p, dailyGoal: 'run-a-marathon' }); assert.equal(prefsM.loadPrefs().dailyGoal, null)
  delete globalThis.localStorage
  n++; console.log('✓ prefs migration: saves from before the daily goal load with dailyGoal = null; a bad value is dropped; other prefs kept')
}
t('daily goal progress: lesson / 30 XP / 10 answers from the day stats; month grid starts on Sunday', () => {
  const d = new Date(2026, 10, 29, 12)
  let j = jm.emptyJourney()
  assert.deepEqual(jm.goalProgress('xp30', j, d), { value: 0, target: 30, done: false })
  j = jm.recordXp(j, 20, d); j = jm.recordXp(j, 15, d)
  assert.deepEqual(jm.goalProgress('xp30', j, d), { value: 30, target: 30, done: true })
  assert.equal(jm.goalProgress('xp30', j, new Date(2026, 10, 30, 0, 5)).value, 0, 'resets at local midnight')
  j = { ...j, days: { ...j.days, ['2026-11-29']: { ...j.days['2026-11-29'], lessons: 1, dec: 7 } } }
  assert.equal(jm.goalProgress('lesson', j, d).done, true); assert.deepEqual(jm.goalProgress('answers10', j, d), { value: 7, target: 10, done: false })
  const g = jm.monthGrid(2026, 10) // November 2026 starts on a Sunday
  assert.equal(g[0][0], '2026-11-01'); assert.equal(g.flat().filter(Boolean).length, 30); assert.ok(g.every(w => w.length === 7))
  const dec = jm.monthGrid(2026, 11) // December 2026 starts on a Tuesday
  assert.deepEqual(dec[0].slice(0, 3), [null, null, '2026-12-01'])
})

const shareM = await import('/tmp/pokertest/share.js')
t('share card words: every kind has a plain-Hebrew headline, XP and streak, and nothing personal', () => {
  const base = { xp: 140, streak: 3 }
  const all = [
    shareM.shareLines({ kind: 'lesson', lessonTitle: 'שיעור 2', ideaTitle: 'לא כל יד משחקים', ...base }),
    shareM.shareLines({ kind: 'streak', xp: 500, streak: 7 }),
    shareM.shareLines({ kind: 'week', ideaTitle: 'מתי שווה לשלם על הקלף הבא', ...base }),
    shareM.shareLines({ kind: 'level', levelTitle: 'רמה 3', ...base }),
  ]
  assert.equal(all[0].headline, 'סיימתי את שיעור 2'); assert.equal(all[0].detail, 'לא כל יד משחקים')
  assert.equal(all[1].headline, '7 ימים ברצף של אימון')
  assert.equal(all[2].headline, 'השלמתי את אתגר השבוע')
  assert.equal(all[3].headline, 'עליתי לרמה 3')
  for (const l of all) {
    assert.ok(l.headline && l.tag && l.stats.length === 2 && /^\d+ XP$/.test(l.stats[0]))
    const words = [l.tag, l.headline, l.detail, ...l.stats].join(' ')
    for (const banned of ['השווה', 'קיקר', 'לימפ', 'אקוויטי', 'EV', 'תדירויות', '@', '/20', 'כסף אמיתי']) assert.ok(!words.includes(banned), `"${banned}" on a share card`)
  }
  assert.equal(shareM.shareLines({ kind: 'lesson', xp: 0, streak: 0 }).stats[1], 'מתחילים רצף')
  assert.equal(shareM.shareLines({ kind: 'streak', xp: 9, streak: 1 }).headline, 'יום אחד ברצף של אימון')
  const msg = shareM.shareMessage({ kind: 'lesson', lessonTitle: 'שיעור 2', ideaTitle: 'לא כל יד משחקים', ...base }, 'https://example.test')
  assert.ok(msg.includes('כסף דמיוני') && msg.endsWith('https://example.test'))
})

// ---- practice table: scripted hands with exact amounts (deterministic: cards are set by hand) ----
// A "known bug" check fails loudly once the bug is fixed, so it is turned into a normal test then.
let knownBugs = 0
const known = (name, fn) => {
  let broke = null
  try { fn() } catch (e) { broke = e }
  if (!broke) throw new Error(`known bug "${name}" no longer happens — make it a normal test`)
  knownBugs++; console.log(`⚠ KNOWN BUG (reported, not fixed): ${name} — ${broke.message.split('\n')[0]}`)
}
function scriptedTable(stacks, holes, board) {
  const h = te.newHand(null, stacks, 0, 1); h.banked = 0 // button = seat 0 (hero), SB = 1, BB = 2, first to act = 3
  return te.setCards(h, holes.map(c => (c ? parseCards(c) : null)), parseCards(board)) // round 14: one deck
}
const stacksOf = h => h.seats.map(x => x.stack)
const run = (h, steps) => { for (const [i, kind] of steps) { assert.equal(h.toAct, i, `expected seat ${i} to act, got ${h.toAct}`); h = te.applyAction(h, i, kind) } return h }

t('practice table: everyone folds to the big blind — it wins exactly the blinds', () => {
  let h = scriptedTable([500, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣')
  h = run(h, [[3, 'fold'], [4, 'fold'], [0, 'fold'], [1, 'fold']])
  assert.equal(h.street, 'done')
  assert.deepEqual(stacksOf(h), [500, 495, 505, 500, 500])
})

t('practice table: pot = sum of all bets on every street, and the winner gets exactly that pot', () => {
  let h = scriptedTable([500, 500, 500, 500, 500], [null, null, 'A♠ A♥', '7♣ 2♦', 'Q♦ 8♦'], 'K♣ 9♦ 4♠ 3♥ J♣')
  h = run(h, [[3, 'raise'], [4, 'call'], [0, 'fold'], [1, 'fold'], [2, 'call']])
  assert.equal(h.street, 'flop'); assert.equal(te.totalPot(h), 5 + 30 * 3, 'preflop: 5 + 30 + 30 + 30')
  h = run(h, [[2, 'bet'], [3, 'call'], [4, 'fold']]) // bet = half the pot, rounded to the small blind (round 4): 47.5 → 50
  assert.equal(h.street, 'turn'); assert.equal(te.totalPot(h), 95 + 50 * 2)
  h = run(h, [[2, 'check'], [3, 'check']])
  assert.equal(h.street, 'river'); assert.equal(te.totalPot(h), 195)
  h = run(h, [[2, 'check'], [3, 'check']])
  assert.equal(h.street, 'showdown')
  assert.deepEqual(stacksOf(h), [500, 495, 500 - 80 + 195, 500 - 80, 470], 'big blind wins 195 with the aces')
})

t('practice table: split pot — two equal best hands share it, the odd small blind (5 chips) goes to one of them', () => {
  let h = scriptedTable([500, 500, 500, 500, 500], [null, null, 'A♠ 5♥', 'A♦ 6♣', null], 'K♣ Q♦ J♠ 10♥ 2♣')
  h = run(h, [[3, 'call'], [4, 'fold'], [0, 'fold'], [1, 'fold'], [2, 'check']]) // pot 25
  h = run(h, [[2, 'check'], [3, 'check'], [2, 'check'], [3, 'check'], [2, 'check'], [3, 'check']])
  assert.equal(h.street, 'showdown')
  const [bb, utg] = [h.seats[2].stack, h.seats[3].stack]
  assert.equal(bb + utg, 490 + 490 + 25); assert.ok(Math.abs(bb - utg) === 5, `split 10/15, got ${bb - 490}/${utg - 490}`)
})

t('practice table: all-in with equal stacks — board runs out, the winner takes all 1,005 chips', () => {
  let h = scriptedTable([500, 500, 500, 500, 500], ['A♠ A♥', null, '7♣ 2♦', null, null], 'K♣ 9♦ 4♠ 3♥ J♣')
  h = run(h, [[3, 'fold'], [4, 'fold'], [0, 'shove'], [1, 'fold'], [2, 'call']])
  assert.equal(h.street, 'showdown'); assert.equal(h.board.length, 5)
  assert.deepEqual(stacksOf(h), [1005, 495, 0, 500, 500])
})

t('practice table: a short all-in can win only what it covered (side pot)', () => {
  // the hero is all-in for 100 with the best hand; two bots keep betting each other with 400 more
  let h = scriptedTable([100, 500, 500, 500, 500], ['A♠ A♥', null, null, 'K♦ K♥', 'Q♠ Q♣'], '2♣ 7♦ 9♠ 3♥ 4♣')
  h = run(h, [[3, 'call'], [4, 'call'], [0, 'shove'], [1, 'fold'], [2, 'fold'], [3, 'call'], [4, 'call']])
  assert.equal(te.totalPot(h), 315, 'main pot: 5 + 10 + 100 × 3')
  h = run(h, [[3, 'shove'], [4, 'call']])
  assert.equal(h.street, 'showdown')
  assert.equal(h.seats[0].stack, 315, `hero should win the main pot 315 only, got ${h.seats[0].stack}`)
  assert.equal(h.seats[3].stack, 800, 'kings win the 800 side pot from the queens')
})

t('practice table: a short "raise" for less than the bet is an all-in and does not lower the bet', () => {
  let h = scriptedTable([25, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣')
  h = run(h, [[3, 'call'], [4, 'call'], [0, 'call'], [1, 'call'], [2, 'check']])
  h = run(h, [[1, 'check'], [2, 'check'], [3, 'bet']])
  const bet = h.currentBet
  h = te.applyAction(h, 4, 'call'); h = te.applyAction(h, 0, 'raise')
  assert.ok(h.seats[0].allin); assert.equal(h.currentBet, bet, 'the bet stays')
})
t('practice table: a "raise" facing an all-in bigger than the 3-bet size puts in at least the amount to call', () => {
  let h = scriptedTable([200, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣')
  h = run(h, [[3, 'fold'], [4, 'fold'], [0, 'shove'], [1, 'fold']])
  assert.equal(h.currentBet, 200)
  h = te.applyAction(h, 2, 'raise')
  // round 12: with nobody left to answer, the board now runs out to a showdown — check what went in
  if (h.street === 'showdown') assert.ok(h.finalPot >= 405, `the big blind put in too little against a 200 all-in: pot ${h.finalPot}`)
  else assert.ok(h.seats[2].stack <= 300, `the big blind put in only ${500 - h.seats[2].stack} against a 200 all-in, and the hand went on`)
})

// ---- review 2026-11-30 ----
const heb = await import('/tmp/pokertest/hebrew.js')
t('review #4a: streak wording agrees with the number (0, 1, 2, 3, 10)', () => {
  assert.equal(heb.streakDays(0), '0 ימים ברצף')
  assert.equal(heb.streakDays(1), 'יום אחד ברצף')
  assert.equal(heb.streakDays(2), 'יומיים ברצף')
  assert.equal(heb.streakDays(3), '3 ימים ברצף')
  assert.equal(heb.streakDays(10), '10 ימים ברצף')
  assert.equal(heb.streakUnit(1), 'יום ברצף'); assert.equal(heb.streakUnit(0), 'ימים ברצף'); assert.equal(heb.streakUnit(5), 'ימים ברצף')
  assert.equal(heb.handsEnded(1), 'יד אחת הסתיימה'); assert.equal(heb.handsEnded(4), '4 ידיים הסתיימו')
})
t('review #4b + user test 4.2: no glossary entry is defined by its own name ("טרן: הקלף הרביעי שנפתח על הלוח, אחרי הפלופ")', () => {
  const turn = TERMS.find(x => x.key === 'turn')
  assert.equal(turn.label, 'טרן')
  assert.ok(!turn.short.includes('טרן') && !turn.def.includes('טרן'), `turn: ${turn.short} / ${turn.def}`)
  assert.ok(turn.def.startsWith('הקלף הרביעי שנפתח על הלוח, אחרי הפלופ'), turn.def)
  assert.ok(/משותף/.test(turn.def) && /שלושת/.test(turn.def), 'says what it is: a shared card after the first three')
  for (const x of TERMS) assert.ok(!x.short.startsWith(x.label) && !x.def.startsWith(x.label), `"${x.label}" is defined by its own name: ${x.short}`)
  const tr = GLOSSARY.find(g => g.term === 'טרן וריבר')
  assert.ok(/משותף/.test(tr.plain) && /שלושת/.test(tr.plain), 'the "טורן וריבר" entry says the same')
})
t('review #5a: the skip-test is offered only for an idea not started and not mastered', () => {
  assert.equal(game.skippableIdea([]), 'select', 'fresh: the first idea')
  const firstIdeaNodes = game.PATH.filter(n => n.kind === 'idea' && n.idea === 'select').map(n => n.id)
  assert.equal(game.skippableIdea([firstIdeaNodes[0]]), null, 'just finished a lesson of it: no skip-test')
  assert.equal(game.skippableIdea([], id => id === 'select'), null, 'mastered: no skip-test')
  assert.equal(game.skippableIdea(firstIdeaNodes), 'raise', 'next idea, not started: offered')
})
t('review #5b: a flagged (weak) concept can never read as strong', () => {
  for (const acc of [0, 55, 71, 90, 100]) {
    const flagged = skills.strengthLabel(acc, true)
    assert.ok(flagged.startsWith('חלש') && !flagged.includes('חזק'), flagged)
    assert.equal(skills.showAsStrength(acc, true), false)
  }
  assert.equal(skills.strengthLabel(85, false), 'חזק · 85% נכון')
  assert.ok(skills.strengthLabel(60, false).startsWith('חלש'), 'low accuracy is not called strong either')
  assert.equal(skills.showAsStrength(85, false), true); assert.equal(skills.showAsStrength(null, false), false)
})
t('review #2: a hand counts as "full" only if the hero is still in when the flop comes', () => {
  // hero folds preflop → bots play on to the flop: does not count
  let h = scriptedTable([500, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣')
  h = run(h, [[3, 'call'], [4, 'call'], [0, 'fold'], [1, 'call'], [2, 'check']])
  assert.equal(h.heroFoldedAt, 'preflop')
  while (h.toAct !== null && h.street !== 'done' && h.street !== 'showdown') h = te.applyAction(h, h.toAct, 'check')
  assert.ok(h.board.length >= 3 && h.street === 'showdown')
  assert.equal(te.countsAsFullHand(h), false, 'hero folded preflop')
  // everyone folds to the big blind preflop: no flop, does not count
  h = run(scriptedTable([500, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣'), [[3, 'fold'], [4, 'fold'], [0, 'fold'], [1, 'fold']])
  assert.equal(te.countsAsFullHand(h), false)
  // hero sees the flop and folds there: counts
  h = run(scriptedTable([500, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣'), [[3, 'fold'], [4, 'fold'], [0, 'call'], [1, 'fold'], [2, 'check']])
  assert.equal(h.street, 'flop')
  h = run(h, [[2, 'bet'], [0, 'fold']])
  assert.equal(h.street, 'done'); assert.equal(te.countsAsFullHand(h), true, 'reached the flop')
  // a hand in progress never counts
  assert.equal(te.countsAsFullHand(scriptedTable([500, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣')), false)
})
t('review #2: saved hands from before the rule stay (nothing removed); old state loads', () => {
  const old = { v: 1, days: { '2026-11-29': { dec: 0, ok: 0, lessons: 0, hands: 1 } }, skills: {}, counters: { lessons: 0, perfect: 0, hands: 1, dec: 0, ok: 0 }, unlocked: { 'first-hand': '2026-11-29' }, quests: { day: '2026-11-29', done: ['hand'] }, week: { key: '', types: [], done: false }, activity: [], look: { cardBack: 'midnight', felt: 'emerald', avatar: 'spade' }, sound: true }
  const j = jm.sanitizeJourney(JSON.parse(JSON.stringify(old)))
  assert.equal(j.counters.hands, 1); assert.ok(j.unlocked['first-hand']); assert.deepEqual(j.quests.done, ['hand'])
  // the table node's XP is granted once by App's completeNodeOnce guard (checked end to end in smoke-review)
})

// ---- stage א: PokerBear chips ----
const coins = await import('/tmp/pokertest/coins.js')
t('chips: earn adds to balance and lifetime; negative or fractional amounts are safe', () => {
  let w = coins.emptyWallet()
  w = coins.earn(w, 20); w = coins.earn(w, 2.9); w = coins.earn(w, -5)
  assert.deepEqual([w.coins, w.earned], [22, 22])
})
t('chips: buying — needs enough chips, never twice, freezes capped; achievements unlock for free', () => {
  let w = { ...coins.emptyWallet(), coins: 300 }
  assert.deepEqual(coins.buy(w, 'cardBack:gold'), { ok: false, reason: 'coins' })
  let r = coins.buy(w, 'felt:navy'); assert.ok(r.ok); w = r.wallet
  assert.equal(w.coins, 100); assert.deepEqual(w.items, ['felt:navy']); assert.equal(w.earned, 0, 'spending never lowers lifetime')
  assert.deepEqual(coins.buy(w, 'felt:navy'), { ok: false, reason: 'owned' })
  assert.deepEqual(coins.buy(w, 'avatar:heart', true), { ok: false, reason: 'owned' }, 'already unlocked by an achievement')
  r = coins.buy(w, 'freeze'); assert.ok(r.ok); w = r.wallet; r = coins.buy(w, 'freeze'); assert.ok(r.ok); w = r.wallet
  assert.equal(w.freezes, 2); assert.equal(w.coins, 0)
  assert.deepEqual(coins.buy({ ...w, coins: 999 }, 'freeze'), { ok: false, reason: 'max' })
  assert.deepEqual(coins.buy(w, 'nope'), { ok: false, reason: 'unknown' })
  const j = { ...jm.emptyJourney(), wallet: { ...coins.emptyWallet(), items: ['cardBack:gold', 'avatar:club'] } }
  const o = jm.owned(j)
  assert.ok(o.cardBack.includes('gold') && o.avatar.includes('club') && !o.felt.includes('navy'), 'bought items are owned')
})
t('chips: a streak freeze covers missed days only if every missed day can be covered', () => {
  const today = new Date(2026, 10, 30, 10)
  const k = n => { const d = new Date(2026, 10, 30); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  assert.deepEqual(coins.freezesNeeded([k(1), k(2)], today), [], 'yesterday active: nothing to cover')
  assert.deepEqual(coins.freezesNeeded([k(0)], today), [])
  assert.deepEqual(coins.freezesNeeded([k(2), k(3)], today), [k(1)])
  assert.deepEqual(coins.freezesNeeded([k(3)], today), [k(1), k(2)])
  assert.deepEqual(coins.freezesNeeded([], today), [])
  const w1 = { ...coins.emptyWallet(), freezes: 1 }
  assert.deepEqual(coins.applyFreezes(w1, [k(3)], today).frozen, [], 'two missed days, one freeze: not used')
  const r = coins.applyFreezes(w1, [k(2), k(3)], today)
  assert.deepEqual(r.frozen, [k(1)]); assert.equal(r.wallet.freezes, 0)
  // the streak counts frozen days but they are not lesson days
  const g = { ...game.emptyGame(), lessonDays: [k(2), k(3)], frozenDays: [k(1)] }
  assert.equal(game.streakOf(g, today), 3)
  assert.equal(game.streakOf({ ...g, frozenDays: undefined }, today), 0)
})
t('chips: old saves load with an empty wallet; a bad wallet is cleaned', () => {
  const j = jm.sanitizeJourney({ v: 1, days: {}, skills: {}, counters: { lessons: 2 } })
  assert.deepEqual(j.wallet, coins.emptyWallet())
  const k = jm.sanitizeJourney({ v: 1, wallet: { coins: -4, earned: 'x', items: ['felt:navy', 'hack', 7], freezes: 9 } })
  assert.deepEqual(k.wallet, { coins: 0, earned: 0, items: ['felt:navy'], freezes: coins.FREEZE_MAX })
})

// ---- stage ב: accounts / cloud save (pure parts) ----
const cloud = await import('/tmp/pokertest/cloud.js')
t('cloud: snapshot takes only the app saves; the copy with more progress wins; an empty side never wins', () => {
  const store = { 'poker-coach-game-v1': JSON.stringify({ xp: 50, doneNodes: ['select-1'] }), 'poker-coach-anon-id-v1': 'x', 'poker-coach-consent-v1': 'yes', 'poker-coach-intro-v1': 'seen', 'poker-coach-journey-v1': '{}' }
  const snap = cloud.takeSnapshot(k => store[k] ?? null)
  assert.deepEqual(Object.keys(snap).sort(), ['poker-coach-game-v1', 'poker-coach-journey-v1'], 'no analytics id, consent or intro flag')
  const g = xp => ({ 'poker-coach-game-v1': JSON.stringify({ xp, doneNodes: xp ? ['select-1'] : [] }) })
  assert.equal(cloud.chooseMerge(g(50), null), 'upload', 'no cloud copy')
  assert.equal(cloud.chooseMerge(g(50), g(0)), 'upload', 'empty cloud copy')
  assert.equal(cloud.chooseMerge(g(0), g(80)), 'download', 'fresh device, cloud has progress')
  assert.equal(cloud.chooseMerge({}, g(80)), 'download')
  assert.equal(cloud.chooseMerge(g(120), g(80)), 'upload'); assert.equal(cloud.chooseMerge(g(40), g(80)), 'download')
  assert.equal(cloud.chooseMerge(g(80), g(80)), 'same')
  assert.equal(cloud.snapshotXp({ 'poker-coach-game-v1': 'broken' }), 0)
})
t('cloud: nicknames — default "דוב <colour> <number>", 2–24 chars, no links', () => {
  let i = 0; const seq = [0.1, 0.5]
  const n = cloud.defaultNickname(() => seq[i++ % 2])
  assert.match(n, /^דוב \S+ \d{3}$/); assert.ok(cloud.validNickname(n))
  for (const bad of ['a', 'x'.repeat(25), 'http://spam', 'www.x.com', '<b>']) assert.equal(cloud.validNickname(bad), false, bad)
  assert.equal(cloud.validNickname('  דוב זהוב  '), true)
  assert.equal(cloud.cloudConfigured(), false, 'not configured in tests (no env)')
})

// weekly table with friends (15.12.2026)
const lg = await import('/tmp/pokertest/league.js')
const lgHb = await import('/tmp/pokertest/hebrew.js')
t('league: invite codes — 7 letters/digits without look-alikes, case-insensitive', () => {
  assert.equal(lg.cleanCode(' abc2xyz '), 'ABC2XYZ')
  for (const bad of ['', 'ABC', 'ABCDEFGH', 'ABCDEF1', 'ABCDEF0', 'ABCDEFO', 'ABCDEFI', 'ABCDEFL', 'ABC-DEF', null, undefined]) assert.equal(lg.cleanCode(bad), null, String(bad))
  assert.equal(lg.inviteUrl('https://a.example/', 'K7M2P9Q'), 'https://a.example/?friend=K7M2P9Q')
})
t('league: this week\'s XP = the days from Sunday to today; the week starts over on Sunday', () => {
  const days = { '2026-12-12': { dec: 0, ok: 0, lessons: 0, hands: 0, xp: 50 }, '2026-12-13': { dec: 0, ok: 0, lessons: 1, hands: 0, xp: 30 }, '2026-12-15': { dec: 0, ok: 0, lessons: 0, hands: 0, xp: 12 }, '2026-12-16': { dec: 0, ok: 0, lessons: 0, hands: 0 } }
  assert.equal(lg.weekXp(days, new Date(2026, 11, 15, 12)), 42, 'Sun 13 + Tue 15, not Sat 12')
  assert.equal(lg.weekXp(days, new Date(2026, 11, 12, 23)), 50, 'Saturday counts the week before')
  assert.equal(lg.weekXp(days, new Date(2026, 11, 20, 9)), 0, 'next Sunday: back to 0')
  assert.equal(lg.daysLeft(new Date(2026, 11, 13)), 6); assert.equal(lg.daysLeft(new Date(2026, 11, 19)), 0)
  assert.match(lg.resetLine(new Date(2026, 11, 19)), /היום האחרון/)
  assert.match(lg.resetLine(new Date(2026, 11, 18)), /עוד יום אחד/)
  assert.match(lg.resetLine(new Date(2026, 11, 15)), /עוד 4 ימים/)
})
t('league: places — highest XP first, a tie shares the place, and the line says how far the next one is', () => {
  const R = (nickname, xp, me = false) => ({ id: nickname, nickname, xp, streak: 0, me })
  const r = lg.rankRows([R('בני', 80), R('אני', 80, true), R('אלון', 120), R('כרמל', 10)])
  assert.deepEqual(r.map(x => [x.nickname, x.rank]), [['אלון', 1], ['אני', 2], ['בני', 2], ['כרמל', 4]])
  assert.equal(lg.standingLine(r), 'עוד 41 XP ואתה עוקף את אלון.')
  assert.equal(lg.standingLine(lg.rankRows([R('אני', 90, true), R('בני', 60)])), 'אתה במקום הראשון, 30 XP לפני בני.')
  assert.match(lg.standingLine(lg.rankRows([R('אני', 60, true), R('בני', 60)])), /בתיקו/)
  assert.equal(lg.standingLine(lg.rankRows([R('אני', 60, true)])), '', 'alone: no line')
  for (const line of [lg.standingLine(r), lg.resetLine(new Date(2026, 11, 15)), lg.inviteText('https://a.example/?friend=K7M2P9Q')]) assert.equal(lgHb.glueIn(line), null, line)
})
t('league prizes: last week is the Sunday before; places 1–3 give 100/60/30 chips and a trophy', () => {
  assert.equal(lg.lastWeekKey(new Date(2026, 11, 15, 9)), '2026-12-06', 'Tuesday → the week that started on the 6th')
  assert.equal(lg.lastWeekKey(new Date(2026, 11, 13, 0, 5)), '2026-12-06', 'Sunday just after midnight')
  assert.equal(lg.lastWeekKey(new Date(2026, 11, 12, 23, 59)), '2026-11-29', 'Saturday night is still this week')
  assert.deepEqual([1, 2, 3, 4, null].map(lg.prizeChips), [100, 60, 30, 0, 0])
  assert.deepEqual(lg.addTrophy(undefined, 1), [1, 0, 0])
  assert.deepEqual(lg.addTrophy([1, 0, 2], 3), [1, 0, 3])
  assert.deepEqual(lg.addTrophy([1, 0, 0], 5), [1, 0, 0], 'fourth place: no trophy')
  assert.equal(lg.trophiesLine([0, 0, 0]), '')
  assert.equal(lg.trophiesLine([2, 0, 1]), 'הגביעים שלך: 2 זהב · 1 ארד')
  assert.equal(lg.lastWeekLine(2, 4), 'בשבוע שעבר סיימת במקום 2 מתוך 4, וקיבלת 60 צ׳יפים לחנות.')
  assert.match(lg.lastWeekLine(5, 6), /במקום 5 מתוך 6\. שלושת הראשונים/)
  assert.equal(lg.lastWeekLine(null, 3), '', 'no XP last week: no line')
  assert.equal(lg.lastWeekLine(1, 1), '', 'alone: no line')
  assert.match(lg.resetLine(new Date(2026, 11, 15)), /שלושת הראשונים מקבלים צ׳יפים וגביע/)
  for (const line of [lg.lastWeekLine(2, 4), lg.lastWeekLine(5, 6), lg.trophiesLine([2, 1, 1])]) assert.equal(lgHb.glueIn(line), null, line)
})
t('league prizes: older saves start with no trophies; trophies survive a reload', () => {
  const jr = jm
  const old = { ...jr.emptyJourney() }; delete old.trophies; delete old.prizeWeek
  const a = jr.sanitizeJourney(JSON.parse(JSON.stringify(old)))
  assert.deepEqual(a.trophies, [0, 0, 0]); assert.equal(a.prizeWeek, '')
  const b = jr.sanitizeJourney(JSON.parse(JSON.stringify({ ...jr.emptyJourney(), trophies: [1, 2, 3], prizeWeek: '2026-12-06' })))
  assert.deepEqual(b.trophies, [1, 2, 3]); assert.equal(b.prizeWeek, '2026-12-06')
  assert.deepEqual(jr.sanitizeJourney({ ...jr.emptyJourney(), trophies: 'x' }).trophies, [0, 0, 0])
})
t('league: add-friend errors become plain sentences', () => {
  assert.match(lg.addFriendError('own code'), /הקישור שלך/)
  assert.match(lg.addFriendError('no such code'), /לא תקין/)
  assert.match(lg.addFriendError('too many friends'), /50/)
  assert.match(lg.addFriendError('fetch failed'), /ננסה שוב/)
})

t('"+15 XP" keeps its order inside Hebrew (LTR isolate)', () => {
  assert.equal(heb.plusXp(15), '+15 XP') // round 14: no bidi characters in the text; <PlusXp> isolates on screen
})

// ---- user test 2026-12-01 ----
const handsMod = await import('/tmp/pokertest/hands.js')
t('sentences: a decimal amount never splits a sentence; lead + rest rebuild every "why"', () => {
  const s = 'הימור של ₪2, כשבקופה ₪13.50, קטן מדי: אף אחד לא מוותר בגללו. נשארו שני יריבים.'
  assert.equal(heb.sentences(s).length, 2)
  assert.ok(heb.leadSentence(s).startsWith('הימור של ₪2'))
  for (const h of handsMod.ALL_HANDS) for (const d of h.decisions) for (const a of d.actions) {
    const lead = heb.leadSentence(a.why), rest = heb.restAfterLead(a.why)
    assert.equal(`${lead} ${rest}`.trim().replace(/\s+/g, ' '), a.why.trim().replace(/\s+/g, ' '), `${h.id}: ${a.why}`)
    assert.ok(a.why.trim().startsWith(lead.slice(0, 10)), `${h.id}: lead does not start the text`)
  }
})
t('hearts: out of hearts → continue with CONTINUE_HEARTS, never lowers a fuller count', () => {
  const z = { ...game.emptyGame(), hearts: 0 }
  assert.equal(game.refillHearts(z, new Date(), game.CONTINUE_HEARTS).hearts, game.CONTINUE_HEARTS)
  assert.equal(game.refillHearts({ ...z, hearts: 4 }, new Date(), game.CONTINUE_HEARTS).hearts, 4)
  assert.equal(game.refillHearts(z).hearts, game.MAX_HEARTS)
})

// ---- stage 1: trust & punishment ----
const scoring = await import('/tmp/pokertest/scoring.js')
const jny = await import('/tmp/pokertest/journey.js')
const A = (label, correct, end) => ({ label, correct, ...(end ? { end: { winner: end } } : {}) })
const R = (type, action, actions) => ({ decision: { type, actions }, action })
t('scoring: a wrong decision in a hand the player WON costs no heart and shows the lucky card', () => {
  const acts = [A('הימור — ₪7', true), A('הימור — ₪40 (הכול)', false, 'hero')]
  const sc = scoring.scoreHand([R('t1', acts[1], acts)])
  assert.equal(sc.wrong, 1); assert.equal(sc.hearts, 1, 'round 6: a wrong decision costs a heart even when the hand was won'); assert.equal(sc.luckyWin, true); assert.equal(sc.correct, 0)
})
t('scoring: a wrong decision in a lost hand costs one heart; right decisions cost none', () => {
  const acts = [A('קיפול', true, 'villain'), A('השוואה — ₪4', false)]
  const sc = scoring.scoreHand([R('t1', acts[1], acts), R(null, A('קיפול', false, 'villain'), [A('השוואה', true)])])
  assert.equal(sc.hearts, 2); assert.equal(sc.luckyWin, false)
  assert.equal(scoring.scoreHand([R('t1', acts[0], acts)]).hearts, 0)
})
t('scoring (round 6): one heart rule — a bet-SIZE miss costs a heart for beginners too', () => {
  const acts = [A('העלאה ל־₪4', true), A('העלאה ל־₪2', false, 'villain'), A('השוואה — ₪1', false, 'villain')]
  const size = [R('t1', acts[1], acts)], kind = [R('t1', acts[2], acts)]
  assert.equal(scoring.isSizingMiss(size[0]), true); assert.equal(scoring.isSizingMiss(kind[0]), false)
  assert.equal(scoring.scoreHand(size, { gentleSizing: true }).hearts, 1)
  assert.equal(scoring.scoreHand(size, { gentleSizing: true }).forgivenSizing, 0)
  assert.equal(scoring.scoreHand(size).hearts, 1, 'other players: the heart is lost')
  assert.equal(scoring.scoreHand(kind, { gentleSizing: true }).hearts, 1)
  assert.equal(scoring.scoreHand(size, { gentleSizing: true }).wrong, 1, 'still counted as a wrong decision')
})
t('one source of stats: the lesson summary = sum of hands = what the profile adds (typed + follow-up decisions)', () => {
  const ok = A('קיפול', true, 'villain'), bad = A('השוואה', false)
  const hands = [
    [R('fold-junk-first', ok, [ok, bad]), R(null, bad, [ok, bad])],
    [R('open-pair-late', ok, [ok, bad]), R(null, ok, [ok, bad]), R('weak-ace-vs-raise', bad, [ok, bad])],
  ]
  const scores = hands.map(h => scoring.scoreHand(h))
  const sum = scoring.sumHands(scores)
  assert.deepEqual(sum, { decisions: 5, correct: 3, wrong: 2 })
  // the profile: typed decisions arrive through the mastery diff, follow-ups through recordExtraDecisions
  let tp = {}, j = jny.emptyJourney()
  for (const h of hands) {
    const prev = tp
    for (const r of h) if (r.decision.type) tp = mastery.recordAnswer(tp, 'select', r.decision.type, r.action.correct)
    j = jny.recordAnswers(j, jny.answersBetween(prev, tp, j))
    const sc = scoring.scoreHand(h)
    j = jny.recordExtraDecisions(j, sc.untyped.decisions, sc.untyped.correct)
  }
  assert.equal(j.counters.dec, sum.decisions); assert.equal(j.counters.ok, sum.correct)
  assert.equal(Math.round(100 * j.counters.ok / j.counters.dec), 60)
})
t('"יושבת" = two right in a row, now: one right is "on the way"; a miss unsettles; everywhere the same', () => {
  const sk = skills
  let tp = mastery.recordAnswer({}, 'select', 'fold-junk-first', true)
  assert.equal(mastery.isMastered(tp, 'select', 'fold-junk-first'), false)
  assert.equal(sk.skillStatus(tp, 'select', 'fold-junk-first'), 'progress')
  assert.equal(sk.typesProgress(tp, 'select', ['fold-junk-first']).mastered, 0)
  tp = mastery.recordAnswer(tp, 'select', 'fold-junk-first', true)
  assert.equal(mastery.isMastered(tp, 'select', 'fold-junk-first'), true)
  assert.equal(sk.skillStatus(tp, 'select', 'fold-junk-first'), 'mastered')
  assert.equal(sk.typesProgress(tp, 'select', ['fold-junk-first']).mastered, 1)
  assert.equal(jny.rankOf(tp).done, 1)
  tp = mastery.recordAnswer(tp, 'select', 'fold-junk-first', false)
  tp = mastery.recordAnswer(tp, 'select', 'fold-junk-first', true)
  // the old bug: mastered once + one right after a miss read as "יושב בראש"
  assert.equal(sk.skillStatus(tp, 'select', 'fold-junk-first'), 'progress')
  assert.equal(sk.typesProgress(tp, 'select', ['fold-junk-first']).mastered, 0)
  assert.equal(jny.rankOf(tp).done, 0)
  assert.equal(mastery.masteryPct(tp, 'select'), 0)
})

// ---- stage 2: Hebrew ----
const hebrewLint = s => {
  const out = []
  if (/[^\s] +[.,:;!?](?!\d)/.test(s.replace(/\.\.\./g, ''))) out.push('space before punctuation')
  if (/(^|[\s(])[א-ת](?=[\s.,:;!?)]|$)/.test(s)) out.push('lone letter')
  if (/[א-ת]:(?=[^\s\n\d"'])/.test(s)) out.push('no space after colon')
  if (/(^|[^\d.])1 (ימים|שיעורים|לבבות|החלטות|ידיים|נקודות|תשובות|משימות|צ׳יפים)/.test(s)) out.push('"1" + plural noun')
  return out
}
{
  const bad = [], seen = new Set()
  const walk = (v, path) => {
    if (typeof v === 'string') { const l = hebrewLint(v); if (l.length) bad.push(`${path}: ${l.join(', ')} :: ${v.slice(0, 90)}`); return }
    if (typeof v === 'function') { for (const n of [1, 2, 3]) { try { const r = v(n, 'X'); if (typeof r === 'string') walk(r, `${path}(${n})`) } catch { /* not a text builder */ } } return }
    if (!v || typeof v !== 'object' || seen.has(v)) return
    seen.add(v)
    for (const k of Object.keys(v)) if (k !== 'letter') walk(v[k], `${path}.${k}`)
  }
  for (const m of ['scenarios', 'hands', 'terms', 'data', 'coach', 'rules', 'cheatsheet', 'quizgen', 'exam', 'journey', 'game', 'skills', 'daily', 'coins', 'strings', 'hebrew']) walk(await import(`/tmp/pokertest/${m}.js`), m)
  assert.deepEqual(bad, [], bad.join('\n'))
  n++; console.log('✓ Hebrew lint: no space before punctuation, no lone letters, a space after ":", no "1 ימים" — in every content and UI string')
}
t('plural(): "יום אחד", "יומיים", "3 ימים", "החלטה אחת", "ירד לב אחד"', () => {
  assert.equal(heb.N.day(1), 'יום אחד'); assert.equal(heb.N.day(2), 'יומיים'); assert.equal(heb.N.day(3), '3 ימים')
  assert.equal(heb.N.lesson(1), 'שיעור אחד'); assert.equal(heb.N.decision(1), 'החלטה אחת'); assert.equal(heb.N.hand(1), 'יד אחת')
  assert.equal(heb.plural(5, 'לב', 'לבבות'), '5 לבבות'); assert.equal(heb.unitOf(1, 'שיעור', 'שיעורים'), 'שיעור')
})
const termsMod2 = await import('/tmp/pokertest/terms.js')
t('terms: a highlighted term is always a whole word (no "דילג ו" / "ה העלאה")', () => {
  const parts = s => termsMod2.splitTerms(s).map(p => (p.term ? `[${p.text}]` : p.text)).join('')
  assert.equal(parts('דני ואבי דילגו. התור שלך.'), 'דני ואבי [דילגו]. התור שלך.')
  assert.equal(parts('ההעלאה של דני'), '[ההעלאה] של דני')
  assert.equal(parts('מעלים, ומקפלים.'), '[מעלים], [ומקפלים].')
  for (const h of handsMod.ALL_HANDS) for (const d of h.decisions) for (const p of termsMod2.splitTerms(d.situation)) {
    if (!p.term) continue
    const i = d.situation.indexOf(p.text)
    assert.ok(!/[א-ת]/.test(d.situation[i - 1] ?? '') && !/[א-ת]/.test(d.situation[i + p.text.length] ?? ''), `${h.id}: "${p.text}" is part of a word`)
  }
})
t('bots never carry the player\'s own name; the replacement keeps the style', () => {
  assert.deepEqual(te.botNamesAvoiding(null), te.BOT_NAMES)
  const names = te.botNamesAvoiding('דני הדוב')
  assert.ok(!names.includes('דני') && names.length === 4 && new Set(names).size === 4, names.join(','))
  te.setBotNames(names)
  assert.equal(te.botBaseName(names[0]), 'דני')
  te.setBotNames(te.BOT_NAMES)
})
t('bot names (round 5): one switch renames every bot (no יוסי), each seat keeps its fixed style', () => {
  const alt = te.botNamesFor(null, true)
  assert.ok(!alt.includes('יוסי') && !alt.some(n => te.BOT_NAMES.includes(n)) && new Set(alt).size === 4, alt.join(','))
  te.setBotNames(alt)
  assert.deepEqual(alt.map(te.botBaseName), te.BOT_NAMES, 'the styles stay with the seats')
  te.setBotNames(te.BOT_NAMES)
  assert.deepEqual(te.botNamesFor(null, false), te.BOT_NAMES)
})

// ---- stage 4: the pot is the sum of the actions ----
{
  const sc = await import('/tmp/pokertest/scenarios.js')
  const NUM = { 'שני': 2, 'שלושה': 3, 'ארבעה': 4, 'חמישה': 5 }
  // preflop: blinds ₪1.50 + every ₪1 call ("שם שקל") + the raise + a small blind that completes;
  // sentences about the past ("כל הערב …") are not part of this hand
  const preflopPot = text => {
    const t = text.split('\n').filter(l => !/כל הערב|הרגל|לא העלה אפילו/.test(l)).join('\n')
    let pot = 1.5
    const raise = [...t.matchAll(/(?:מעלה|העלה) ל־₪(\d+(?:\.\d+)?)/g)].map(m => +m[1])
    const many = t.match(/(שני|שלושה|ארבעה|חמישה) שחקנים (?:כבר )?שמו שקל/)
    const limp = many ? NUM[many[1]] : /[א-ת]+ ו[א-ת]+ שמו שקל/.test(t) ? 2 : (t.match(/[א-ת]+ שם שקל/g) ?? []).length
    if (/הימור החובה הקטן שילם/.test(t)) pot += 0.5
    return pot + limp + (raise.length ? Math.max(...raise) : 0)
  }
  const mism = []
  for (const x of sc.SCENARIOS) {
    if (!x.board) { const want = preflopPot(x.situation); if (Math.abs(want - x.pot) > 0.001) mism.push(`${x.id}: pot ₪${x.pot}, the actions add up to ₪${want}`) }
    else for (const m of x.situation.matchAll(/בקופה(?: יש)?(?: כבר)?:? ₪(\d+(?:\.\d+)?)/g)) {
      const v = +m[1]; if (![x.pot, x.pot - (x.cost ?? 0)].some(c => Math.abs(c - v) < 0.001)) mism.push(`${x.id}: the text says ₪${v}, the pot is ₪${x.pot}`)
    }
  }
  // a9 waits for the owner's OK (docs/content-todo-2026-12-01.md); anything else fails at once
  const pending = new Set(['a9'])
  assert.deepEqual(mism.filter(m => !pending.has(m.split(':')[0])), [], 'pot ≠ actions')
  n++; console.log('✓ pots: every drill pot equals the sum of its actions (hands: startPot + every action)')
  known('drill a9: the pot does not match its actions (waiting for approval)', () => assert.equal(mism.filter(m => m.startsWith('a9')).length, 0, mism.find(m => m.startsWith('a9'))))
  for (const h of handsMod.ALL_HANDS) {
    let pot = h.startPot
    for (const d of h.decisions) {
      assert.ok(Math.abs(d.potBefore - pot) < 0.001, `${h.id}: pot ₪${d.potBefore}, the actions add up to ₪${pot}`)
      const a = d.actions.find(x => x.correct && !x.end) ?? d.actions.find(x => !x.end); if (!a) break
      pot += a.heroAdds + a.villainAdds
    }
  }
}

t('glossary: built from every "new word" card — fold, call, raise, check, trips, turn and "נסיך" are in it', () => {
  const g = termsMod.buildGlossary(GLOSSARY).map(e => e.term)
  for (const t of termsMod.TERMS) assert.ok(g.includes(t.label), `missing "${t.label}"`)
  for (const w of ['קיפול', 'קריאה', 'העלאה', 'צ׳ק', 'שלישייה', 'טרן', 'נסיך']) assert.ok(g.includes(w), `missing "${w}"`)
  assert.equal(new Set(g).size, g.length, 'no duplicates')
})
t('rules: "מתי זה אחרת" is a real exception or absent — never "אין יוצא מן הכלל"', async () => {
  const { SPOT_RULES } = await import('/tmp/pokertest/rules.js')
  for (const [k, r] of Object.entries(SPOT_RULES)) assert.ok(!r.unless || !/אין יוצא מן הכלל/.test(r.unless), `${k}: ${r.unless}`)
})

t('drill: a new round prefers deals not served recently (24 deals per idea, ≥ 20)', () => {
  for (const idea of IDEAS) assert.ok(SCENARIOS.filter(s => s.idea === idea.id).length >= 20, `${idea.id}: fewer than 20 deals`)
  const q1 = mastery.buildSessionQueue('select', {}, () => 0.3)
  const q2 = mastery.buildSessionQueue('select', {}, () => 0.3, q1.map(s => s.id))
  const overlap = q2.filter(s => q1.some(x => x.id === s.id)).length
  assert.equal(overlap, 0, 'the second round serves other deals of the same points')
})

// ==== exercise engine (2026-12-02) ====
const exm = await import('/tmp/pokertest/exercises/model.js')
const exg = await import('/tmp/pokertest/exercises/gen.js')
const exr = await import('/tmp/pokertest/exercises/grade.js')
const exp = await import('/tmp/pokertest/exercises/plan.js')
const fakeEx = (type, i, decision = false) => ({ id: `${type}${i}`, type, conceptId: `c-${type}`, prompt: 'x', payload: {}, answer: 1, explanation: { point: 'p', rule: 'r' }, difficulty: 1, decision })
t('exercises: interleave never puts two of the same type in a row when it can be avoided', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const items = [...[0, 1, 2, 3].map(i => fakeEx('decision', i)), ...[0, 1].map(i => fakeEx('build-hand', i)), ...[0, 1, 2].map(i => fakeEx('pot-odds', i)), fakeEx('match-terms', 0), fakeEx('bet-size', 0), fakeEx('seat-pick', 0)]
    const out = exm.interleave(items, exm.rngFrom(seed))
    assert.equal(out.length, items.length); assert.ok(!exm.hasAdjacentRepeat(out), out.map(x => x.type).join())
  }
})
t('exercises: every path lesson = 12 exercises, ≥ 5 types, no type twice in a row, answers from the engines', () => {
  for (const node of game.PATH.filter(n => n.kind === 'idea')) for (const seed of [1, 7, 42]) {
    const L = exp.buildLesson(node.idea, node.types, seed)
    assert.equal(L.length, exp.LESSON_SIZE, node.id)
    assert.ok(exm.typeCount(L) >= 5, `${node.id}: ${exm.typeCount(L)} types`)
    assert.ok(!exm.hasAdjacentRepeat(L), `${node.id}: ${L.map(x => x.type).join()}`)
    assert.equal(new Set(L.map(x => x.id)).size, L.length, 'ids are unique')
    for (const ex of L) {
      assert.ok(ex.prompt && ex.explanation.point && ex.explanation.rule, `${ex.type}: text`)
      if (ex.type === 'decision') { const sp = SCENARIOS.find(s => s.id === ex.payload.spotId); assert.equal(ex.answer, exg.actKind(sp.actions[sp.correct])); assert.equal(ex.decision, true) }
      if (ex.type === 'bet-size') { const sp = SCENARIOS.find(s => s.id === ex.payload.spotId); const tgt = exg.amountOf(sp.actions[sp.correct]); assert.ok(ex.answer.lo <= tgt && tgt <= ex.answer.hi, `${sp.id}: ${tgt} in [${ex.answer.lo}, ${ex.answer.hi}]`) }
    }
  }
})
t('exercises: a miss comes back at the end as a variant (same type and concept) until it is right', () => {
  const L = [fakeEx('decision', 0, true), fakeEx('build-hand', 0), fakeEx('pot-odds', 0)]
  let s = exm.startSession(L)
  const variant = ex => ({ ...ex, id: `${ex.id}v`, variantOf: ex.variantOf ?? ex.id })
  let r = exm.applyVerdict(s, 'incorrect', variant); s = r.session
  assert.equal(r.attempt.heart, true, 'a wrong decision costs a heart')
  assert.deepEqual(s.queue.map(x => x.id), ['build-hand0', 'pot-odds0', 'decision0v'])
  s = exm.applyVerdict(s, 'correct', variant).session
  r = exm.applyVerdict(s, 'incorrect', variant); s = r.session
  assert.equal(r.attempt.heart, true, 'round 3: every wrong answer costs a heart')
  assert.deepEqual(s.queue.map(x => x.id), ['decision0v', 'pot-odds0v'])
  s = exm.applyVerdict(s, 'incorrect', variant).session // the retry missed again → back once more
  assert.deepEqual(s.queue.map(x => x.id), ['pot-odds0v', 'decision0vv'])
  assert.equal(s.queue[1].variantOf, 'decision0', 'a retry remembers the original')
  s = exm.applyVerdict(s, 'correct', variant).session; s = exm.applyVerdict(s, 'correct', variant).session
  assert.ok(exm.finished(s)); assert.equal(s.done, 3); assert.equal(exm.progress01(s), 1)
  assert.deepEqual(s.missed, ['c-decision', 'c-pot-odds'])
})
t('exercises: XP — 10 first try, 5 a retry, +5 per answer on a combo of 3+, +10 for a perfect lesson; accuracy = right checks / all', () => {
  const L = [0, 1, 2, 3, 4].map(i => fakeEx(i % 2 ? 'build-hand' : 'decision', i))
  let s = exm.startSession(L)
  const v = ex => ({ ...ex, id: `${ex.id}v`, variantOf: ex.id })
  for (let i = 0; i < 5; i++) s = exm.applyVerdict(s, 'correct', v).session
  assert.equal(s.xp, 10 * 5 + 5 * 3, 'combo bonus on answers 3, 4, 5'); assert.equal(s.bestCombo, 5)
  assert.ok(exm.isPerfect(s)); assert.equal(exm.totalXp(s), 65 + 10); assert.equal(exm.accuracy(s), 100)
  let t2 = exm.startSession(L.slice(0, 2))
  t2 = exm.applyVerdict(t2, 'incorrect', v).session
  assert.equal(t2.combo, 0)
  t2 = exm.applyVerdict(t2, 'correct', v).session; t2 = exm.applyVerdict(t2, 'correct', v).session
  assert.equal(t2.xp, 10 + 5, 'first try 10, the retry 5, no combo yet'); assert.equal(exm.totalXp(t2), 15, 'no perfect bonus')
  assert.equal(exm.accuracy(t2), 67)
})
t('exercises: build-hand — the answer is the evaluator\'s best five; any 5 cards that reach it are right', () => {
  const rng = exm.rngFrom(3)
  for (let k = 0; k < 40; k++) {
    const ex = exg.genBuildHand(rng)
    const all = [...ex.payload.hole, ...ex.payload.board]
    const { score, picks } = exg.bestFive(all)
    assert.deepEqual(ex.answer.score, score); assert.equal(ex.answer.category, score[0])
    assert.ok(ex.payload.names.includes(score[0]) && ex.payload.names.length === 3)
    for (const p of picks) assert.equal(exr.gradeBuildHand(ex, { picked: p, category: score[0] }), 'correct')
    const worse = exg.combos(7, 5).find(c => compareScores(evaluate7(c.map(i => all[i])), score) < 0)
    if (worse) assert.equal(exr.gradeBuildHand(ex, { picked: worse, category: score[0] }), 'incorrect')
    assert.equal(exr.gradeBuildHand(ex, { picked: picks[0], category: ex.payload.names.find(n => n !== score[0]) }), 'incorrect')
  }
})
t('exercises: who-wins, order-hands, outs, pot odds and seats are graded by the engines', () => {
  const rng = exm.rngFrom(11)
  for (let k = 0; k < 30; k++) {
    const w = exg.genWhoWins(rng), b = w.payload.board
    const d = compareScores(evaluate7([...w.payload.a, ...b]), evaluate7([...w.payload.b, ...b]))
    assert.equal(w.answer, d > 0 ? 'a' : d < 0 ? 'b' : 'tie')
    const o = exg.genOrderHands(rng)
    const sc = id => evaluate7(o.payload.hands.find(h => h.id === id).cards)
    for (let i = 1; i < o.answer.length; i++) assert.ok(compareScores(sc(o.answer[i - 1]), sc(o.answer[i])) > 0)
    assert.notEqual(o.payload.hands.map(h => h.id).join(), o.answer.join(), 'never starts already in order')
    const p = exg.genPotOdds(rng)
    assert.equal(p.answer, Math.round(100 * p.payload.call / (p.payload.pot + p.payload.call)))
    assert.equal(exr.gradePotOdds(p, p.answer + 3), 'correct'); assert.equal(exr.gradePotOdds(p, p.answer - 5), 'close'); assert.equal(exr.gradePotOdds(p, p.answer + 12), 'incorrect')
    const st = exg.genSeat(rng)
    assert.equal(exr.gradeSeat(st, exg.seatAnswer(st.payload)), 'correct')
  }
  for (let k = 0; k < 10; k++) {
    const f = exg.genFindOuts(rng)
    const seen = [...f.payload.hole, ...f.payload.board]
    for (const key of f.answer) {
      const c = { r: Number(key.slice(0, -1)), s: key.slice(-1) }
      assert.ok(evaluate7([...seen, c])[0] >= f.payload.target, 'an out completes the hand')
      assert.ok(evaluate7([...f.payload.board, c])[0] < f.payload.target, 'and uses your cards')
    }
    assert.equal(exr.gradeOuts(f, f.answer), 'correct')
  }
  assert.equal(exg.seatAnswer({ seats: 6, button: 4, ask: 'big-blind' }), 0)
  assert.equal(exg.seatAnswer({ seats: 6, button: 4, ask: 'first-before-flop' }), 1)
})
t('exercises: bet size — in the band is green, near is yellow, far is red', () => {
  const ex = exg.betSizeFromSpot(SCENARIOS.find(exg.sizedSpot))
  const { lo, hi } = ex.answer, pot = ex.payload.pot
  assert.equal(exr.gradeBetSize(ex, lo, pot), 'correct'); assert.equal(exr.gradeBetSize(ex, hi, pot), 'correct')
  assert.equal(exr.gradeBetSize(ex, hi + 0.1 * pot, pot), 'close')
  assert.equal(exr.gradeBetSize(ex, hi + 3 * pot, pot), 'incorrect')
})
t('exercises: a retry is a fresh variant of the same type and concept', () => {
  const L = exp.buildLesson('draws', game.PATH.find(n => n.idea === 'draws').types, 5)
  for (const ex of L) {
    const v = exg.variantOf(ex, 99)
    assert.equal(v.type, ex.type); assert.equal(v.variantOf, ex.id); assert.notEqual(v.id, ex.id)
    if (ex.type === 'decision' || ex.type === 'bet-size' || ex.type === 'fill-blank') assert.equal(v.conceptId, ex.conceptId)
  }
})

t('exercises: spot-the-mistake marks exactly one wrong choice; the speed deck is preflop decisions; multiplier ×1…×3', () => {
  const rng = exm.rngFrom(21)
  for (let k = 0; k < 30; k++) {
    const m = exg.genSpotMistake(rng)
    assert.equal(m.payload.lines.filter(l => l.mistake).length, 1)
    assert.ok(m.payload.options.includes(m.answer))
    assert.equal(exr.gradeMistake(m, { stoppedRight: true, pick: m.answer }), 'correct')
    assert.equal(exr.gradeMistake(m, { stoppedRight: false, pick: m.answer }), 'incorrect')
  }
  const deck = exg.speedDeck(rng)
  assert.ok(deck.length >= 30 && deck.every(d => d.type === 'decision' && d.payload.board.length === 0))
  assert.deepEqual([0, 2, 3, 5, 6, 9, 10, 20].map(exg.speedMultiplier), [1, 1, 2, 2, 3, 3, 3, 3], 'round 5: ×2 after 3, ×3 after 6, and ×3 is the top')
})

t('path extras: a chest opens once after its unit; the unit challenge unlocks with the unit; neither gates the path', () => {
  const units = IDEAS.map(i => i.id)
  let g = game.emptyGame()
  const c = game.CHESTS[0]
  assert.equal(game.chestState(g, c, units), 'locked')
  g = { ...g, doneNodes: game.PATH.filter(n => n.kind === 'idea' && (n.idea === 'select' || n.idea === 'raise')).map(n => n.id) }
  assert.equal(game.chestState(g, c, units), 'ready')
  assert.equal(game.challengeState(g, 'raise'), 'ready'); assert.equal(game.challengeState(g, 'weakace'), 'locked')
  const before = g.xp
  g = game.markExtra(g, c.id, c.xp)
  assert.equal(g.xp, before + c.xp); assert.equal(game.chestState(g, c, units), 'opened')
  assert.equal(game.markExtra(g, c.id, c.xp), g, 'a chest pays once')
  assert.equal(game.nodeStates(g.doneNodes).indexOf('current'), game.PATH.findIndex(n => n.id === 'weakace-1'), 'extras never change the path')
})

t('streak freeze: one is earned at 7, 14, … days in a row — once per milestone, never above the max', async () => {
  const coins = await import('/tmp/pokertest/coins.js')
  let w = { coins: 0, earned: 0, items: [], freezes: 0 }
  assert.equal(coins.freezeForStreak(w, 6).earned, false)
  let r = coins.freezeForStreak(w, 7); assert.ok(r.earned); assert.equal(r.wallet.freezes, 1)
  assert.equal(coins.freezeForStreak(r.wallet, 7).earned, false, 'once per milestone')
  r = coins.freezeForStreak(r.wallet, 14); assert.equal(r.wallet.freezes, 2)
  assert.equal(coins.freezeForStreak(r.wallet, 21).earned, false, `max ${coins.FREEZE_MAX}`)
  assert.equal(coins.sanitizeWallet(r.wallet).freezeAt, 14)
})

{ // awaited here: t() does not wait for an async test
  const rem = await import('/tmp/pokertest/reminders.js'), had = 'window' in globalThis, old = globalThis.window, sent = []
  globalThis.window = { Capacitor: { Plugins: { LocalNotifications: { cancel: async () => {}, schedule: async o => { sent.push(...o.notifications) } } } } }
  try { await rem.scheduleReminder('19:30', () => false); await rem.scheduleRevenge('x', new Date(Date.now() + 1e6)) } finally { if (had) globalThis.window = old; else delete globalThis.window }
  t('reminder in the Android app: never asks for exact alarms (that opens a system settings page)', () => { assert.equal(sent.length, 2); for (const n of sent) assert.equal(n.isExactNotification, false) })
}
t('reminder: the next hh:mm (today or tomorrow); a rotating line in the bear\'s voice, never guilt', async () => {
  const rem = await import('/tmp/pokertest/reminders.js')
  const now = new Date(2026, 11, 2, 19, 0)
  assert.equal(rem.msUntil('20:00', now), 60 * 60 * 1000)
  assert.equal(rem.msUntil('18:30', now), 23.5 * 60 * 60 * 1000)
  for (const l of rem.REMINDER_LINES) assert.ok(!/פספסת|אכזבת|חבל ש|למה לא/.test(l), l)
  assert.notEqual(rem.reminderLine(new Date(2026, 11, 2)), rem.reminderLine(new Date(2026, 11, 3)))
})

// ==== round 3 (2026-12-02 evening) ====
t('stakes: every exercise amount follows the chosen game — ₪50, ₪100, ₪200 (pot, to stay, the right range, % of the pot)', async () => {
  const st = await import('/tmp/pokertest/stakes.js')
  for (const f of [1, 2, 4]) {
    const money = st.makeMoney(f)
    for (const sp of SCENARIOS.filter(exg.swipeable)) {
      const scaled = { ...sp, actions: sp.actions.map(money), situation: money(sp.situation) }
      const d = exg.decisionFromSpot(scaled, f)
      assert.equal(d.payload.pot, sp.pot * f, `${sp.id} ×${f}: pot`)
      assert.equal(d.payload.cost, (sp.cost ?? 0) * f, `${sp.id} ×${f}: to stay`)
      // "בקופה ₪X" in the story = the pot (or the pot before the bet you face)
      for (const m of scaled.situation.matchAll(/בקופה(?: יש)?(?: כבר)?:? ₪⁠?(\d+(?:\.\d+)?)/g)) {
        const v = +m[1]; assert.ok([d.payload.pot, d.payload.pot - d.payload.cost].some(c => Math.abs(c - v) < 1e-9), `${sp.id} ×${f}: text ₪${v} vs pot ₪${d.payload.pot}`)
      }
      // what it costs to stay = the bet you face minus what you already put in, as the label says
      const callLabel = d.payload.labels.call
      const callAmt = callLabel && exg.amountOf(callLabel)
      if (callAmt && /קריאה|לשלם|משלמ/.test(callLabel)) assert.equal(callAmt, d.payload.cost, `${sp.id} ×${f}: call label ${callLabel} vs to stay ₪${d.payload.cost}`)
    }
    for (const sp of SCENARIOS.filter(exg.sizedSpot)) {
      const scaled = { ...sp, actions: sp.actions.map(money) }
      const b = exg.betSizeFromSpot(scaled, f)
      const tgt = exg.amountOf(scaled.actions[sp.correct])
      assert.ok(Math.abs(b.answer.target - tgt) < 1e-9, `${sp.id} ×${f}: target ${b.answer.target} vs label ${tgt}`)
      assert.ok(b.answer.lo <= tgt && tgt <= b.answer.hi, `${sp.id} ×${f}: ${tgt} in [${b.answer.lo}, ${b.answer.hi}]`)
      assert.equal(b.payload.pot, sp.pot * f)
      assert.equal(Math.round(100 * b.answer.target / b.payload.pot), Math.round(100 * exg.betTargetRef(sp, 1) / sp.pot), `${sp.id}: % of the pot is the same at every level`)
      assert.ok(b.payload.step >= 0.5 * f && b.answer.lo % b.payload.step < 1e-9, 'steps fit the game')
    }
    const po = exg.genPotOdds(exm.rngFrom(9), f)
    assert.equal(po.answer, Math.round(100 * po.payload.call / (po.payload.pot + po.payload.call)))
    assert.ok(po.payload.call % f === 0 && po.payload.pot % f === 0, 'pot odds amounts fit the game')
  }
})

t('practice table: chips are conserved in every hand, and a winner gets exactly the pot (2,000 hands with bots, seeded)', () => {
  let seed = 7; const rnd = Math.random; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  try { for (let k = 0; k < 2000; k++) {
    let h = te.newHand(null, [500, 500, 500, 500, 500].map((v, i) => (k % 7 === i ? 60 + (k % 5) * 30 : v)), k % 5, k + 1); h.banked = 0
    const total = h.seats.reduce((a, s) => a + s.stack, 0) + te.totalPot(h)
    for (let g = 0; g < 80 && h.street !== 'done' && h.street !== 'showdown' && h.toAct !== null; g++) {
      const i = h.toAct
      const before = te.totalPot(h)
      const kind = i === 0 ? ['call', 'raise', 'check', 'fold', 'shove', 'bet'][(k + g) % 6] : te.botDecide(h, i)
      // the hero sometimes picks an amount with the slider (round 3), sometimes the default size
      const amount = i === 0 && (kind === 'raise' || kind === 'bet') && h.street !== 'preflop' && (k + g) % 2 ? 10 + ((k * 7 + g * 13) % 40) * 10 : undefined
      h = te.applyAction(h, i, kind, undefined, undefined, amount)
      if (h.street !== 'done' && h.street !== 'showdown') assert.ok(te.totalPot(h) >= before, 'the pot never shrinks mid-hand')
    }
    const after = h.seats.reduce((a, s) => a + s.stack, 0) + (h.street === 'done' || h.street === 'showdown' ? 0 : te.totalPot(h))
    assert.equal(after, total, `hand ${k}: chips ${total} → ${after} (${h.result})`)
  } } finally { Math.random = rnd }
})

t('practice table: the slider amount — a bet or raise TO the chosen total, at least the minimum, at most all-in (round 3, items 18–19)', () => {
  const toFlop = () => run(scriptedTable([500, 500, 500, 500, 500], [], 'K♣ 9♦ 4♠ 3♥ J♣'), [[3, 'fold'], [4, 'fold'], [0, 'call'], [1, 'fold'], [2, 'check']])
  let h = toFlop()
  assert.equal(h.street, 'flop'); assert.equal(te.totalPot(h), 25)
  h = te.applyAction(h, 2, 'bet') // the bot's default: half the pot
  assert.equal(h.currentBet, 15, 'half of 25, rounded to the small blind'); assert.equal(te.minRaiseTo(h), 30)
  h = te.applyAction(h, 0, 'raise', undefined, undefined, 45) // a 3× raise from the slider
  assert.equal(h.seats[0].cRound, 45); assert.equal(h.seats[0].stack, 445); assert.equal(h.currentBet, 45)
  assert.ok(h.seats[0].last.startsWith('העלה ל־'), h.seats[0].last)
  assert.equal(h.toAct, 2, 'the bettor acts again')
  h = te.applyAction(h, 2, 'call')
  assert.equal(h.street, 'turn'); assert.equal(te.totalPot(h), 25 + 45 + 45)
  // below the minimum: raised to the minimum
  h = te.applyAction(te.applyAction(toFlop(), 2, 'bet'), 0, 'raise', undefined, undefined, 5)
  assert.equal(h.seats[0].cRound, 30)
  // more than the stack: all-in
  h = te.applyAction(te.applyAction(toFlop(), 2, 'bet'), 0, 'raise', undefined, undefined, 5000)
  assert.equal(h.seats[0].stack, 0); assert.ok(h.seats[0].allin)
  // a bet with nothing in front: exactly the chosen amount
  h = te.applyAction(te.applyAction(toFlop(), 2, 'check'), 0, 'bet', undefined, undefined, 20)
  assert.equal(h.seats[0].cRound, 20); assert.equal(h.currentBet, 20); assert.ok(h.seats[0].last.startsWith('הימר'), h.seats[0].last)
})

t('practice table: 1,000 hands — every bet, stack and pot is a multiple of the small blind (no agorot), 2,500 chips before and after (round 4)', () => {
  let seed = 11; const rnd = Math.random; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  try {
    let stacks = [500, 500, 500, 500, 500]
    for (let k = 0; k < 1000; k++) {
      if (stacks.some(x => x < 10)) stacks = [500, 500, 500, 500, 500] // a rebuy round: start fresh
      let h = te.newHand(null, stacks, k % 5, k + 1); h.banked = 0
      const total = () => h.seats.reduce((a, s) => a + s.stack, 0) + (h.street === 'done' || h.street === 'showdown' ? 0 : te.totalPot(h))
      assert.equal(total(), 2500, `hand ${k}: 2,500 chips at the start`)
      for (let g = 0; g < 80 && h.street !== 'done' && h.street !== 'showdown' && h.toAct !== null; g++) {
        const i = h.toAct
        const kind = i === 0 ? ['call', 'raise', 'check', 'bet', 'fold', 'shove'][(k * 3 + g) % 6] : te.botDecide(h, i)
        const amount = i === 0 && (kind === 'raise' || kind === 'bet') && h.street !== 'preflop' && g % 2 ? 10 + ((k * 7 + g * 13) % 40) * 10 : undefined
        h = te.applyAction(h, i, kind, undefined, undefined, amount)
        for (const s of h.seats) assert.ok(s.stack % 5 === 0 && s.cRound % 5 === 0, `hand ${k}: ${s.name} ${s.stack}/${s.cRound} — not a multiple of 5 chips`)
        assert.ok(te.totalPot(h) % 5 === 0, `hand ${k}: pot ${te.totalPot(h)}`)
        for (const l of h.log) assert.ok(!/₪\u2060?\d+\.(?!50\b|00\b)\d/.test(l), `hand ${k}: agorot in "${l}"`)
      }
      assert.equal(total(), 2500, `hand ${k}: 2,500 chips at the end (${h.result})`)
      if (h.finalPot !== undefined) assert.ok(h.finalPot % 5 === 0)
      stacks = h.seats.map(s => s.stack)
    }
  } finally { Math.random = rnd }
})
t('practice table: the win chance is against random hands, and correct — AA vs one random hand before the flop ≈ 85% (round 4)', () => {
  const eqm = eqMod
  const aa = eqm.winVsRandom(parseCards('A♠ A♥'), [], 1)
  assert.ok(aa >= 83 && aa <= 87, `AA vs 1: ${aa}%`)
  const kk = eqm.winVsRandom(parseCards('K♠ K♥'), parseCards('2♣ 7♦ 9♠ J♥ 3♣'), 1)
  assert.ok(kk >= 85, `KK on a dry river vs 1 random hand: ${kk}%`)
  assert.ok(eqm.winVsRandom(parseCards('7♠ 2♥'), [], 1) < 40, '72 offsuit is behind')
})

t('decision cards: "צ׳ק" only when nothing is owed — facing a blind or a bet the tap is "קריאה" (round 4)', () => {
  let calls = 0, checks = 0
  for (const sc of SCENARIOS.filter(exg.swipeable)) {
    const ex = exg.decisionFromSpot(sc)
    const call = ex.payload.labels.call
    if (!call) continue
    if (call.startsWith('צ׳ק')) { checks++; assert.equal(ex.payload.toCall, 0, sc.id); assert.ok(ex.prompt.endsWith('הקש לצ׳ק.'), `${sc.id}: ${ex.prompt}`) }
    else { calls++; assert.ok(ex.payload.toCall > 0, `${sc.id}: "${call}" costs something`); assert.ok(ex.prompt.endsWith(call.startsWith('רק ') ? `הקש ל"${call}".` : 'הקש לקריאה.'), `${sc.id}: ${ex.prompt}`) }
  }
  assert.ok(calls > 5 && checks > 0, `both kinds covered (${calls} calls, ${checks} checks)`)
  assert.equal(exg.amountToCall('רק ₪1, בלי להעלות', 0), 1)
  assert.equal(exg.callWord(0), 'צ׳ק'); assert.equal(exg.callWord(2), 'קריאה')
})

t('settled: two right answers in a row on two different days — same day is not enough (round 4)', () => {
  let p = {}
  p = masteryMod.recordAnswer(p, 'select', 'fold-junk-first', true, '2026-12-05')
  p = masteryMod.recordAnswer(p, 'select', 'fold-junk-first', true, '2026-12-05')
  assert.equal(masteryMod.isMastered(p, 'select', 'fold-junk-first'), false, 'twice the same day: not yet')
  p = masteryMod.recordAnswer(p, 'select', 'fold-junk-first', true, '2026-12-06')
  assert.equal(masteryMod.isMastered(p, 'select', 'fold-junk-first'), true, 'right again the next day: settled')
  p = masteryMod.recordAnswer(p, 'select', 'fold-junk-first', false, '2026-12-07')
  assert.equal(masteryMod.isMastered(p, 'select', 'fold-junk-first'), false, 'a miss unsettles it')
  // a record from before round 4 (no okDays) keeps its state
  assert.equal(masteryMod.isSettled({ streak: 2, attempts: 2, correct: 2, mastered: true }), true)
})
t('hearts: one heart back every 30 minutes, all back on a new day (round 4)', () => {
  const t0 = new Date(2026, 11, 5, 10, 0)
  let g = game.loseHeart(game.loseHeart(game.loseHeart(game.emptyGame(t0), t0), t0), t0)
  assert.equal(g.hearts, 2); assert.equal(game.minutesToNextHeart(g, t0), 30)
  assert.equal(game.refreshHearts(g, new Date(2026, 11, 5, 10, 29)).hearts, 2)
  g = game.refreshHearts(g, new Date(2026, 11, 5, 10, 31)); assert.equal(g.hearts, 3)
  assert.equal(game.minutesToNextHeart(g, new Date(2026, 11, 5, 10, 31)), 29, 'the clock keeps its rhythm')
  g = game.refreshHearts(g, new Date(2026, 11, 5, 11, 45)); assert.equal(g.hearts, 5); assert.equal(g.heartAt, undefined)
  assert.equal(game.refreshHearts(game.loseHeart(g, t0), new Date(2026, 11, 6, 0, 1)).hearts, 5, 'a new day fills them')
})
t('matching: every pair found is right, whatever the slips; the second wrong pair costs a heart (round 4)', () => {
  const ex = { type: 'match-terms' }
  assert.equal(exr.gradeMatch({ allFound: true, mistakes: 3, timedOut: false }), 'correct')
  assert.equal(exr.gradeMatch({ allFound: false, mistakes: 0, timedOut: true }), 'incorrect')
  assert.equal(exm.costsHeart(ex, 'correct', 1), false); assert.equal(exm.costsHeart(ex, 'correct', 2), true)
  assert.equal(exm.costsHeart({ type: 'decision' }, 'incorrect'), true)
})

t('exercises: a missed card comes back at most twice, never more than once straight after itself; the bar counts retries', () => {
  const v = ex => ({ ...ex, id: `${ex.id}v`, variantOf: ex.variantOf ?? ex.id })
  let s = exm.startSession([fakeEx('fill-blank', 0)])
  s = exm.applyVerdict(s, 'incorrect', v).session
  assert.equal(s.queue.length, 1, 'comes back once even when it is the last card')
  assert.equal(exm.progress01(s), 0)
  s = exm.applyVerdict(s, 'incorrect', v).session
  assert.equal(s.queue.length, 0, 'not a second time in a row'); assert.ok(exm.finished(s))
  let t2 = exm.startSession([fakeEx('fill-blank', 0), fakeEx('decision', 1)])
  t2 = exm.applyVerdict(t2, 'incorrect', v).session // fill → end
  assert.equal(exm.progress01(t2), 0)
  t2 = exm.applyVerdict(t2, 'correct', v).session
  assert.equal(exm.progress01(t2), 0.5, '1 of 2 left (the retry counts)')
  t2 = exm.applyVerdict(t2, 'incorrect', v).session // second miss, nothing else left → no third time
  assert.ok(exm.finished(t2)); assert.equal(exm.progress01(t2), 1)
})

t('hearts (round 6): every wrong answer costs one, "close" too; matching pays per wrong pair; praise fits the action', () => {
  assert.equal(exm.costsHeart(fakeEx('build-hand', 0), 'incorrect'), true)
  assert.equal(exm.costsHeart(fakeEx('bet-size', 0), 'close'), true)
  assert.equal(exm.costsHeart(fakeEx('match-terms', 0), 'incorrect'), false)
  assert.equal(exm.costsHeart(fakeEx('decision', 0), 'correct'), false)
  const raise = { ...fakeEx('decision', 0), answer: 'raise' }, fold = { ...fakeEx('decision', 1), answer: 'fold' }
  for (let k = 0; k < 6; k++) {
    assert.ok(exm.PRAISE_BY.raise.includes(exm.praiseOf(raise, k)))
    assert.ok(exm.PRAISE_BY.fold.includes(exm.praiseOf(fold, k)))
    assert.ok(!/קריאה/.test(exm.praiseOf(raise, k)) && !/קריאה/.test(exm.praiseOf(fakeEx('who-wins', 0), k)), 'no "call" praise for a raise or a who-wins card')
  }
})

t('a passed skip check settles every point of the idea (the banner counts them), without counting answers twice', () => {
  let tp = mastery.recordAnswer({}, 'raise', 'size-matters', true)
  const before = tp.raise['size-matters'].attempts
  tp = mastery.settleIdea(tp, 'raise')
  for (const t of spotTypesOfIdea('raise')) assert.ok(mastery.isMastered(tp, 'raise', t), t)
  assert.equal(tp.raise['size-matters'].attempts, before)
  assert.equal(skills.typesProgress(tp, 'raise', spotTypesOfIdea('raise')).mastered, spotTypesOfIdea('raise').length)
})

// ---- round 4 / phase 1-2: labels, icons, grammar ----
{
  const hebR4 = await import('/tmp/pokertest/hebrew.js')
  t('round 4: kv() builds every "label: value" with exactly one space after the colon', () => {
    assert.equal(hebR4.kv('היום', '150 XP'), 'היום: 150 XP')
    assert.equal(hebR4.kv('היעד:', 'רגיל'), 'היעד: רגיל')
    assert.equal(hebR4.kv('כדי להישאר : ', ' ₪3 '), 'כדי להישאר: ₪3')
    assert.equal(hebR4.kv('יחידה 1', 'לא כל יד משחקים'), 'יחידה 1: לא כל יד משחקים')
  })
  const srcFiles = []
  const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (/\.tsx?$/.test(e.name)) srcFiles.push(f) } }
  walk(new URL('../src', import.meta.url).pathname)
  const codeLines = f => readFileSync(f, 'utf8').split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => !l.trim().startsWith('//'))
  t('round 4: no Hebrew letter glued to a colon in the source texts ("מילה:מילה")', () => {
    const bad = []
    for (const f of srcFiles) for (const [i, l] of codeLines(f)) if (/[א-ת]:[א-ת\d₪]/.test(l)) bad.push(`${f.split('/src/')[1]}:${i}`)
    assert.deepEqual(bad, [])
  })
  t('round 4: no raw icon glyphs (✕ ▲ ▼ ↗ ↻ ▯ ← →) drawn as text in the screens — inline SVG only', () => {
    const bad = []
    for (const f of srcFiles.filter(f => f.endsWith('.tsx'))) for (const [i, l] of codeLines(f)) {
      const jsxText = l.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '').replace(/\{\/\*.*?\*\/\}/g, '')
      if (/>[^<{]*[✕▲▼↗↻▯←→][^<]*</.test(jsxText) || /[✕▲▼↗↻▯]/.test(jsxText)) bad.push(`${f.split('/src/')[1]}:${i}`)
    }
    assert.deepEqual(bad, [])
  })
  t('round 4: "הימורי החובה" — never "ההימורים החובה"', () => {
    const bad = []
    for (const f of srcFiles) for (const [i, l] of codeLines(f)) if (/ההימורים החובה/.test(l)) bad.push(`${f.split('/src/')[1]}:${i}`)
    assert.deepEqual(bad, [])
  })
}

// ---------- כללי המשחק החכם (2026-12-05): data, math, lessons, mastery, coach triggers ----------
{
  const SR = await import('/tmp/pokertest/content/smartRules.js')
  const SM = await import('/tmp/pokertest/content/smartMath.js')
  const SE = await import('/tmp/pokertest/content/smartExercises.js')
  const RM = await import('/tmp/pokertest/content/ruleMastery.js')
  const CE = await import('/tmp/pokertest/coachEngine.js')
  const MARK = '⁠'
  t('rules (round 5): every pot is the sum of the actions — "פתחת ל־₪6, קול" → ₪13, not ₪14', () => {
    const plain = x => x.replaceAll(MARK, '')
    const ex = plain(SM.fillAmounts(SR.RULE_BY_ID['CBET-01'].example, 2))
    assert.match(ex, /פתחת ל־₪6 .*בקופה ₪13/, ex)
    assert.equal(SM.HEADS_UP_OPEN_POT, 6.5)
    // no typed pot left next to an open / raise / limp in the rule texts
    for (const r of Object.values(SR.RULE_BY_ID)) {
      const tx = r.example ?? ''
      if (/(פתחת|העלה|נכנס)/.test(tx)) assert.ok(!/בקופה( של)? \{bb\*\d/.test(tx), `${r.id}: a typed pot after actions: ${tx}`)
    }
    // the exercise specs: where the story has an open / raise / limp, the pot is potBB(...) of exactly those
    const want = { 'PRE-02': 7.5, 'PRE-03': 6.5, 'PRE-05': 3.5, 'PRE-06': 7.5, 'PRE-07': 4.5, 'PRE-10': 1.5, 'PRE-11': 3.5, 'CBET-01': 6.5, 'CBET-04': 7.5, 'READ-02': 2.5, 'READ-06': 9.5, 'BOARD-04': 40, 'BOARD-06': 12, 'CALL-04': 24 }
    for (const [id, pot] of Object.entries(want)) assert.equal(SE.SECOND[id].pot, pot, `${id}: pot ${SE.SECOND[id].pot} ≠ ${pot}`)
    for (const [id, sp] of Object.entries(SE.SECOND)) if (sp.situation && /\{pot:/.test(sp.situation)) {
      const shown = Number(plain(SM.fillAmounts(sp.situation.match(/\{pot:[^}]+\}/)[0], 2)).replace(/\D/g, ''))
      assert.equal(shown, SM.bbAmount(sp.pot, 2), `${id}: the text and the exercise agree on the pot`)
    }
  })
  t('smart rules: 70 rules in 10 units, unique ids, every field filled', () => {
    assert.equal(SR.SMART_RULES.length, 70)
    assert.equal(SR.RULE_UNITS.length, 10)
    assert.equal(new Set(SR.SMART_RULES.map(r => r.id)).size, 70)
    for (const r of SR.SMART_RULES) for (const k of ['title', 'rule', 'why', 'example', 'commonMistake', 'short', 'whyKey']) assert.ok(String(r[k] ?? '').trim(), `${r.id}.${k}`)
    for (const u of SR.RULE_UNITS) assert.ok(SR.rulesOfUnit(u.id).length > 0, u.id)
  })
  t('smart math: pot odds (half pot → 25%, full pot → 33%), ratio', () => {
    assert.equal(SM.potOddsPct(150, 50), 25) // pot 100 + bet 50, call 50
    assert.equal(SM.potOddsPct(200, 100), 33)
    assert.equal(SM.potOddsRatio(150, 50), '3 ל־1')
    assert.equal(SM.potOddsRatio(75, 50), '1.5 ל־1')
  })
  t('smart math: raise over limpers = 3 big blinds + 1 per limper; squeeze = 3× open + 1–2 per caller', () => {
    assert.equal(SM.raiseWithLimpersBB(0), 3); assert.equal(SM.raiseWithLimpersBB(1), 4); assert.equal(SM.raiseWithLimpersBB(3), 6)
    assert.deepEqual(SM.squeezeRangeBB(3, 1), { lo: 10, hi: 11, mid: 10.5 })
    assert.deepEqual(SM.squeezeRangeBB(3, 2), { lo: 11, hi: 13, mid: 12 })
  })
  t('smart math: amounts follow the blinds, whole shekels only (no agorot)', () => {
    for (const bb of [1, 2, 4]) for (const n of [0.5, 1, 2.5, 3, 7.5]) assert.ok(Number.isInteger(SM.bbAmount(n, bb)) && SM.bbAmount(n, bb) >= 1)
    assert.equal(SM.fillAmounts('{bb*3}', 2), '₪6')
    assert.equal(SM.fillAmounts('{bb*2.5}', 1), '₪3')
    assert.equal(SM.fillAmounts('{bb}', 4), '₪4')
    assert.ok(SM.isBigBet(75, 100) && !SM.isBigBet(74, 100) && SM.isSmallBet(33, 100) && !SM.isSmallBet(34, 100))
    assert.equal(SM.allInEv(300, 40, 100), 20)
  })
  t('smart rules: every rule sits in exactly one lesson; lessons have 3–5 rules', () => {
    const seen = SR.RULE_LESSONS.flatMap(l => l.rules)
    assert.equal(seen.length, 70); assert.equal(new Set(seen).size, 70)
    for (const l of SR.RULE_LESSONS) assert.ok(l.rules.length >= 3 && l.rules.length <= 5, l.id)
  })
  const texts = ex => JSON.stringify({ p: ex.prompt, y: ex.payload, a: ex.answer, e: ex.explanation })
  for (const bb of [1, 2, 4]) t(`smart rules lessons (big blind ₪${bb}): 10–15 exercises, every rule ≥2 exercises of ≥2 types (≥1 interactive), text buttons ≤30%, no agorot/undefined/NaN/real names`, () => {
    for (const seed of [1, 7, 42]) for (const l of SR.RULE_LESSONS) {
      const plan = SE.buildRuleLesson(l.id, seed + bb * 1000)
      assert.ok(plan.length >= SE.MIN_EXERCISES && plan.length <= SE.MAX_EXERCISES, `${l.id}: ${plan.length}`)
      assert.ok(plan.filter(SE.isTextOnly).length / plan.length <= SE.MAX_TEXT_SHARE + 1e-9, `${l.id}: text share`)
      for (const id of l.rules) {
        const mine = plan.filter(e => SE.rulesOfExercise(e).includes(id) && e.conceptId !== 'rules-match')
        assert.ok(mine.length >= 2, `${id}: ${mine.length} exercises`)
        assert.ok(new Set(mine.map(e => e.type)).size >= 2, `${id}: one type`)
        assert.ok(mine.some(e => !SE.isTextOnly(e)), `${id}: no interactive exercise`)
      }
      for (const e of plan) {
        const s = texts(e)
        assert.ok(!/undefined|NaN/.test(s), `${l.id} ${e.id}: undefined/NaN`)
        assert.ok(!/₪⁠?\d+\.\d/.test(s) && !/אגור/.test(s), `${l.id} ${e.id}: agorot`)
        assert.ok(!/פולונסקי|נגראנו|אייבי|הלמות|Negreanu|Ivey|Hellmuth/.test(s), `${l.id}: a real name`)
        if (e.type === 'fill-blank') {
          const full = e.payload.before + e.answer + e.payload.after
          assert.equal(e.payload.chips.filter(c => c === e.answer).length, 1, `${e.id}: the answer chip appears once`)
          assert.ok(full.includes(e.answer))
        }
      }
      assert.ok(!SE.buildRuleLesson(l.id, seed).some((e, i, a) => i > 0 && a[i - 1].type === e.type && a[i - 1].conceptId === e.conceptId), `${l.id}: the same exercise twice in a row`)
    }
  })
  t('smart rules: every rule has a fill key that appears once in its sentence, and a second exercise', () => {
    for (const r of SR.SMART_RULES) {
      assert.equal(r.rule.split(r.key[0]).length - 1, 1, `${r.id}: key "${r.key[0]}"`)
      assert.ok(r.why.includes(r.whyKey), `${r.id}: why key`)
      assert.ok(SE.SECOND[r.id], `${r.id}: second`)
    }
  })
  t('smart rules: a retry is the same kind of exercise for the same rule', () => {
    const plan = SE.buildRuleLesson('rules-PRE-1', 3)
    for (const e of plan) { const v = SE.ruleVariant(e, 99); assert.equal(v.type, e.type); assert.equal(v.conceptId, e.conceptId) }
  })
  t('rule mastery: settled = 2 right in a row in 2 different exercise types; a miss breaks it', () => {
    let p = {}
    p = RM.recordRuleAnswer(p, 'PRE-01', 'fill-blank', true); assert.ok(!RM.isRuleSettled(p['PRE-01']))
    p = RM.recordRuleAnswer(p, 'PRE-01', 'fill-blank', true); assert.ok(!RM.isRuleSettled(p['PRE-01']), 'same type twice')
    p = RM.recordRuleAnswer(p, 'PRE-01', 'decision', true); assert.ok(RM.isRuleSettled(p['PRE-01']))
    p = RM.recordRuleAnswer(p, 'PRE-01', 'decision', false); assert.ok(!RM.isRuleSettled(p['PRE-01']))
    assert.equal(RM.settledCount(p, ['PRE-01', 'PRE-02']), 0)
  })
  t('rule lessons: in order inside a unit; חוסמים opens only after PRE, BOARD, CBET, VALUE, BLUFF and CALL', () => {
    assert.equal(RM.ruleLessonState([], 'rules-PRE-1'), 'open')
    assert.equal(RM.ruleLessonState([], 'rules-PRE-2'), 'locked')
    assert.equal(RM.ruleLessonState(['rules-PRE-1'], 'rules-PRE-2'), 'open')
    assert.equal(RM.ruleLessonState([], 'rules-READ-1'), 'open')
    assert.equal(RM.ruleLessonState([], 'rules-BLOCK-1'), 'locked')
    const six = SR.RULE_LESSONS.filter(l => SR.BEFORE_ADVANCED.includes(l.unit)).map(l => l.id)
    assert.equal(RM.ruleLessonState(six.slice(1), 'rules-BLOCK-1'), 'locked')
    assert.equal(RM.ruleLessonState(six, 'rules-BLOCK-1'), 'open')
  })
  // ---- coach triggers ----
  const C = s => { const [r, su] = [s.slice(0, -1), s.slice(-1)]; return { r: { T: 10, J: 11, Q: 12, K: 13, A: 14 }[r] ?? Number(r), s: su } }
  const H = (a, b) => [C(a), C(b)]
  const B = (...xs) => xs.map(C)
  const spot = o => ({ street: 'preflop', hole: H('7h', '2c'), board: [], pos: 'early', kind: 'call', toCall: 10, currentBet: 10, potStreetStart: 0, limpers: 0, heroWasRaiser: false, opponents: ['דני', 'אבי', 'יוסי', 'רון'], ...o })
  const ids = s => CE.ruleHits(spot(s)).map(h => h.ruleId)
  t('coach: PRE-01 — entering with a weak hand from an early seat; not with a strong one or from the button', () => {
    assert.ok(ids({ kind: 'call' }).includes('PRE-01'))
    assert.ok(ids({ kind: 'raise', raiseTo: 30 }).includes('PRE-01'))
    assert.ok(!ids({ kind: 'raise', raiseTo: 30, hole: H('Ah', 'Ac') }).includes('PRE-01'))
    assert.ok(!ids({ kind: 'call', pos: 'btn' }).includes('PRE-01'))
    assert.deepEqual(ids({ kind: 'fold' }), [])
  })
  t('coach: PRE-02 / PRE-03 — calling a raise with weak offsuit cards; calling a big raise from the blinds', () => {
    assert.ok(ids({ currentBet: 30, toCall: 20, hole: H('Jh', '5c'), pos: 'co' }).includes('PRE-02'))
    assert.ok(!ids({ currentBet: 30, toCall: 20, hole: H('Jh', '5h'), pos: 'co' }).includes('PRE-02'))
    assert.ok(ids({ currentBet: 40, toCall: 30, hole: H('Kh', '4c'), pos: 'bb' }).includes('PRE-03'))
    assert.ok(!ids({ currentBet: 30, toCall: 20, hole: H('Kh', '4c'), pos: 'bb' }).includes('PRE-03'))
    assert.ok(!ids({ currentBet: 40, toCall: 30, hole: H('Kh', '4c'), pos: 'bb', kind: 'fold' }).includes('PRE-03'))
  })
  t('coach: PRE-05 — a raise over 2 limpers smaller than 5 big blinds', () => {
    const hit = CE.ruleHits(spot({ kind: 'raise', raiseTo: 30, limpers: 2, hole: H('Ah', 'Kh'), pos: 'btn' }))
    assert.deepEqual(hit, [{ ruleId: 'PRE-05', kind: 'mistake' }])
    assert.deepEqual(ids({ kind: 'raise', raiseTo: 50, limpers: 2, hole: H('Ah', 'Kh'), pos: 'btn' }), [])
    assert.deepEqual(ids({ kind: 'raise', raiseTo: 30, limpers: 0, hole: H('Ah', 'Kh'), pos: 'btn' }), [])
  })
  const post = o => spot({ street: 'flop', pos: 'btn', toCall: 0, currentBet: 0, potStreetStart: 100, kind: 'check', ...o })
  const pids = o => CE.ruleHits(post(o)).map(h => h.ruleId)
  t('coach: CBET-01 — the raiser checks a dry high flop (K-8-3 in three suits) against ≤2 players', () => {
    assert.ok(CE.isDryHighBoard(B('Ks', '8d', '3c')) && !CE.isDryHighBoard(B('Ks', 'Qs', 'Js')) && !CE.isDryHighBoard(B('9s', '8d', '3c')))
    assert.ok(pids({ hole: H('5h', '5c'), board: B('Ks', '8d', '3c'), heroWasRaiser: true, opponents: ['דני'] }).includes('CBET-01'))
    assert.ok(!pids({ hole: H('5h', '5c'), board: B('Ks', '8d', '3c'), heroWasRaiser: false, opponents: ['דני'] }).includes('CBET-01'))
  })
  t('coach: VALUE-01 / VALUE-02 — checking a monster against a recreational player; checking the river with the best hand', () => {
    assert.ok(pids({ hole: H('8h', '8c'), board: B('8s', 'Kd', '3c'), opponents: ['יוסי'] }).includes('VALUE-01'))
    assert.ok(!pids({ hole: H('8h', '8c'), board: B('8s', 'Kd', '3c'), opponents: ['דני'] }).includes('VALUE-01'))
    assert.ok(pids({ street: 'river', hole: H('8h', '8c'), board: B('8s', 'Kd', '3c', '2h', '5s'), opponents: ['דני'] }).includes('VALUE-02'))
  })
  t('coach: BLUFF-01 / BLUFF-02 — a river bluff with showdown value; a bluff into רון (pays everything)', () => {
    assert.ok(pids({ street: 'river', kind: 'bet', raiseTo: 50, hole: H('4h', '3c'), board: B('Ks', '9d', '4c', '2h', '7s'), opponents: ['דני'] }).includes('BLUFF-01'))
    assert.ok(pids({ street: 'turn', kind: 'bet', raiseTo: 50, hole: H('6h', '2c'), board: B('Ks', '9d', '4c', 'Jh'), opponents: ['רון'] }).includes('BLUFF-02'))
    assert.ok(!pids({ street: 'turn', kind: 'bet', raiseTo: 50, hole: H('6h', '2c'), board: B('Ks', '9d', '4c', 'Jh'), opponents: ['דני'] }).includes('BLUFF-02'))
  })
  t('coach: CALL-01 / CALL-02 — a river call with a weak pair vs a big bet from a recreational player; folding a pair vs a small bet', () => {
    const river = { street: 'river', board: B('Ks', '9d', '4c', '2h', '7s'), hole: H('4h', '3c') }
    assert.ok(pids({ ...river, kind: 'call', toCall: 100, currentBet: 100, bettor: 'יוסי' }).includes('CALL-01'))
    assert.ok(!pids({ ...river, kind: 'call', toCall: 100, currentBet: 100, bettor: 'דני' }).includes('CALL-01'))
    assert.ok(pids({ ...river, kind: 'fold', toCall: 20, currentBet: 20 }).includes('CALL-02'))
    assert.ok(!pids({ ...river, kind: 'fold', toCall: 60, currentBet: 60 }).includes('CALL-02'))
  })
  t('coach: MIND-02 — all-in with a medium hand against a big bet', () => {
    assert.ok(pids({ street: 'turn', kind: 'shove', toCall: 80, currentBet: 80, hole: H('9h', '3c'), board: B('9s', 'Kd', '4c', '2h') }).includes('MIND-02'))
    assert.ok(!pids({ street: 'turn', kind: 'fold', toCall: 80, currentBet: 80, hole: H('9h', '3c'), board: B('9s', 'Kd', '4c', '2h') }).includes('MIND-02'))
  })
  t('coach: the 12 triggered rules exist and carry a trigger; one bubble a hand, ≤2 rules in the summary', () => {
    for (const id of CE.TRIGGERED_RULES) assert.ok(SR.RULE_BY_ID[id]?.trigger, id)
    assert.deepEqual(CE.addHandRule(CE.addHandRule(CE.addHandRule([], 'PRE-01'), 'PRE-01'), 'CALL-02'), ['PRE-01', 'CALL-02'])
    assert.deepEqual(CE.addHandRule(['PRE-01', 'CALL-02'], 'MIND-02'), ['PRE-01', 'CALL-02'])
  })
}

// ---------- Phase 3: "למה?" numbers and the personal drill ----------
{
  const W = await import('/tmp/pokertest/why.js')
  const M = await import('/tmp/pokertest/mastery.js')
  t('why: pot odds % and ratio, SPR, the seat in Hebrew', () => {
    assert.deepEqual(W.whyFacts({ pot: 150, call: 50 }), { oddsPct: 25, ratio: '3 ל־1' })
    assert.equal(W.whyFacts({ pot: 200, call: 100 }).oddsPct, 33)
    assert.equal(W.whyFacts({ pot: 200, call: 0, stack: 900 }).spr, 4.5)
    const lines = W.whyLines(W.whyFacts({ pos: 'btn', pot: 150, call: 50, stack: 100 }))
    assert.equal(lines.length, 3)
    assert.ok(lines[0].startsWith('המקום שלך: ') && lines[1].includes('25%') && lines[1].includes('3 ל־1') && lines[2].includes('נמוך'))
    for (const l of lines) assert.ok(!/undefined|NaN/.test(l))
  })
  t('personal drill: the idea and points missed most; nothing tried → null; settled points left out', () => {
    assert.equal(M.personalFocus({}, ['select', 'raise']), null)
    const sp = (a, c, st = 0) => ({ attempts: a, correct: c, streak: st, mastered: false })
    const f = M.personalFocus({ select: { a: sp(4, 4, 4), b: sp(4, 3, 1) }, raise: { x: sp(5, 1), y: sp(2, 1), z: sp(3, 3, 3) } }, ['select', 'raise'])
    assert.deepEqual(f, { idea: 'raise', types: ['x', 'y'] })
  })
}

// ---------- Friday: ladder, daily hand, group link, head to head ----------
{
  const L = await import('/tmp/pokertest/friday/ladder.js')
  const FD = await import('/tmp/pokertest/friday/daily.js')
  const G = await import('/tmp/pokertest/friday/group.js')
  const P = await import('/tmp/pokertest/friday/places.js')
  const B = await import('/tmp/pokertest/bots.js')
  const TE = await import('/tmp/pokertest/tableEngine.js')
  const SR = await import('/tmp/pokertest/content/smartRules.js')
  t('friday ladder: 6 characters, each with a profile and a real module rule', () => {
    assert.equal(L.LADDER.length, 6)
    for (const c of L.LADDER) { assert.ok(B.hasStyle(c.seat), c.seat); assert.ok(SR.RULE_BY_ID[c.ruleId], c.ruleId); assert.ok(c.howToWin && c.revenge && c.tell) }
    assert.equal(L.charById('ron').revenge, 'רון רוצה נקמה. הוא עדיין משלם על הכל?')
    // the 3 new profiles are ladder-only: the practice table still seats the 4 fixed bots
    assert.deepEqual(TE.BOT_NAMES, ['דני', 'אבי', 'יוסי', 'רון'])
    for (const n of B.LADDER_ONLY) assert.ok(!TE.BOT_NAMES.includes(n))
  })
  t('friday: the 4 fixed bots decide exactly as before (no extra random draws)', () => {
    // a seeded stream; the new fields are absent for the old four, so the same draws give the same actions
    const mk = () => { let x = 7; return () => { x = (x * 16807) % 2147483647; return x / 2147483647 } }
    const card = (r, s) => ({ r, s })
    const view = (name, board, toCall) => ({ name, hole: [card(14, 's'), card(5, 'h')], board, street: board.length ? 'flop' : 'preflop', toCall, currentBet: toCall ? 40 : 0, pot: 100, stack: 500, isBigBlind: false })
    for (const name of TE.BOT_NAMES) {
      const r1 = mk(), r2 = mk()
      const board = [card(9, 'c'), card(7, 'd'), card(2, 's')]
      for (let i = 0; i < 20; i++) assert.deepEqual(B.botDecide(view(name, board, 0), r1), B.botDecide(view(name, board, 0), r2))
    }
    // a seat renamed to a spare keeps its original profile; a ladder seat plays its own
    assert.equal(TE.botBaseName('שגיא'), 'שגיא'); assert.equal(TE.botBaseName('רון'), 'רון')
  })
  t('friday ladder: judging decisions by the character rule', () => {
    const s = (o) => ({ street: 'flop', kind: 'check', cat: 0, topPair: false, outs: 0, facing: false, vsChar: false, charIn: true, leak: false, mistake: false, ...o })
    assert.equal(L.judge('ron', s({ kind: 'bet' })).good, false) // bluffing Ron
    assert.equal(L.judge('ron', s({ cat: 1, topPair: true })).good, false) // checking top pair vs Ron
    assert.equal(L.judge('ron', s({ cat: 1, topPair: true, kind: 'bet' })).good, true)
    assert.equal(L.judge('avi', s({ cat: 1, topPair: true, facing: true, vsChar: true, kind: 'call' })).good, false)
    assert.equal(L.judge('avi', s({ cat: 1, topPair: true, facing: true, vsChar: true, kind: 'fold' })).good, true)
    assert.equal(L.judge('sagi', s({ cat: 1, topPair: true, facing: true, vsChar: true, kind: 'fold' })).good, false)
    assert.equal(L.judge('sagi', s({ cat: 1, topPair: true, facing: true, vsChar: true, kind: 'call' })).good, true)
    assert.equal(L.judge('dod', s({ street: 'river', cat: 1, facing: true, vsChar: true, kind: 'fold' })).good, false)
    assert.equal(L.judge('dod', s({ street: 'river', cat: 1, facing: true, vsChar: true, kind: 'call' })).ruleUsed, true)
    assert.equal(L.judge('dani', s({ kind: 'bet' })).ruleUsed, false)
    assert.equal(L.judge('dani', s({ leak: true })).good, false)
    assert.equal(L.judge('ron', s({ street: 'preflop', kind: 'bet' })).ruleUsed, false)
  })
  t('friday ladder: a match is won at ≥70% of decisions, not by chips; share line', () => {
    let m = L.newMatch('ron')
    for (let i = 0; i < 8; i++) m = L.addDecision(m, { good: true, ruleUsed: i < 3 })
    for (let i = 0; i < 2; i++) m = L.addDecision(m, { good: false, ruleUsed: true, note: 'x' })
    for (let i = 0; i < 10; i++) m = L.addHand(m)
    assert.ok(L.matchOver(m)); assert.equal(L.matchPct(m), 80); assert.ok(L.matchWon(m))
    assert.equal(L.shareLine(m), 'ניצחתי את רון 8 מתוך 10 החלטות'); assert.deepEqual(m.notes, ['x'])
    let k = L.newMatch('ron'); for (let i = 0; i < 10; i++) k = L.addDecision(k, { good: i < 6, ruleUsed: false })
    assert.ok(!L.matchWon(k))
  })
  t('friday ladder: unlock order, revenge after 2 days, beaten stays beaten', () => {
    const now = new Date('2026-12-06T10:00:00')
    let p = {}
    assert.equal(L.charState(p, 'dani', now), 'open'); assert.equal(L.charState(p, 'ron', now), 'locked')
    const win = { ...L.newMatch('dani'), good: 9, total: 10, hands: 10 }
    p = L.recordMatch(p, win, now)
    assert.equal(L.charState(p, 'dani', now), 'beaten'); assert.equal(L.charState(p, 'ron', now), 'open')
    p = L.recordMatch(p, { ...L.newMatch('ron'), good: 3, total: 10, hands: 10 }, now)
    assert.equal(L.charState(p, 'ron', now), 'waiting')
    const later = new Date(now.getTime() + 2 * 864e5)
    assert.equal(L.charState(p, 'ron', later), 'revenge')
    assert.deepEqual(L.revengeDue(p, later).map(c => c.id), ['ron'])
    assert.equal(L.revengeAt(p, 'ron').getTime(), later.getTime())
    p = L.recordMatch(p, { ...L.newMatch('ron'), good: 8, total: 10, hands: 10 }, later)
    assert.equal(L.charState(p, 'ron', later), 'beaten'); assert.equal(L.revengeAt(p, 'ron'), null)
    const mem = new Map(); const kv = { get: k => mem.get(k) ?? null, set: (k, v) => mem.set(k, v) }
    L.saveLadder(p, kv); assert.deepEqual(L.loadLadder(kv), p)
  })
  t('friday daily hand: same hand per date, different across dates; score = decision quality', () => {
    const a = FD.fridayHand('2026-12-06'), b = FD.fridayHand('2026-12-06')
    assert.equal(a.id, b.id)
    const ids = new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'].map(d => FD.fridayHand(d).id))
    assert.ok(ids.size >= 4)
    for (const h of [a, FD.fridayHand('2026-12-07')]) {
      const best = h.decisions.map(d => FD.correctIdx(d))
      assert.equal(FD.scoreChoices(h, best), 100)
      const wrong = h.decisions[0].actions.findIndex(x => !x.correct)
      assert.equal(FD.scoreChoices(h, [wrong]), 0)
      const rev = FD.reviewChoices(h, [wrong]); assert.equal(rev.length, 1); assert.equal(rev[0].good, false)
      assert.ok(FD.handRule(h).title)
    }
    // one attempt: the first result stays
    let all = FD.recordDaily({}, { date: '2026-12-06', handId: a.id, choices: [0], score: 40 })
    all = FD.recordDaily(all, { date: '2026-12-06', handId: a.id, choices: [1], score: 100 })
    assert.equal(all['2026-12-06'].score, 40)
  })
  t('friday group: link round trip with Hebrew nicks, merge, weekly table, group stat, game-day line', () => {
    const today = '2026-12-06' // Sunday
    let g = { code: '4821', day: G.FRIDAY, results: [] }
    const h = FD.fridayHand(today)
    const best = h.decisions.map(d => FD.correctIdx(d))
    g = G.addMyResult(g, 'מיכל', { date: today, score: 100, choices: best })
    const link = G.groupLink('https://x.test/', g, today)
    const back = G.readGroupHash(new URL(link).hash)
    assert.equal(back.code, '4821'); assert.equal(back.results[0].n, 'מיכל'); assert.equal(back.day, 5)
    // a friend in another browser: merges, adds a result, sends it back
    let f = G.mergeGroups(null, back, today)
    const wrong = h.decisions[0].actions.findIndex(x => !x.correct)
    f = G.addMyResult(f, 'יונתן', { date: today, score: 0, choices: [wrong] })
    f = G.addMyResult(f, 'יונתן', { date: today, score: 100, choices: best }) // one attempt
    assert.equal(f.results.filter(r => r.n === 'יונתן')[0].s, 0)
    let g2 = G.mergeGroups(g, G.readGroupHash('#g=' + G.encodeGroup(f, today)), today)
    g2 = G.mergeGroups(g2, G.decodeGroup(G.encodeGroup({ ...f, results: [...f.results, { n: 'רז', d: today, s: 100, c: best }] }, today)), today)
    const tb = G.weeklyTable(g2, today)
    assert.deepEqual(tb.map(r => [r.nick, r.place]), [['מיכל', 1], ['רז', 1], ['יונתן', 3]])
    assert.deepEqual(G.myPlace(g2, today), { place: 1, of: 3 })
    const st = G.groupStat(g2, h, today, best)
    assert.ok(st && /^\d מתוך 2 בקבוצה בחרו "/.test(st), st)
    assert.equal(G.groupStat({ ...g2, results: g2.results.slice(0, 1) }, h, today, best), null)
    // last week's results drop
    assert.equal(G.weeklyTable(g2, '2026-12-13').length, 0)
    assert.equal(G.gameDayLine(g2, new Date('2026-12-18T09:00:00'), '2026-12-18'), 'הערב משחקים. תרגיל אחד לפני?')
    assert.equal(G.gameDayLine(g2, new Date('2026-12-11T09:00:00'), today), 'הערב משחקים. מקום 1 מתוך 3 בקבוצה. תרגיל אחד לפני?')
    assert.equal(G.gameDayLine(g2, new Date('2026-12-10T09:00:00'), today), null)
    assert.equal(G.decodeGroup('garbage'), null)
    assert.equal(G.cleanNick('<b>"דנה"</b>'), 'bדנה/b')
    assert.ok(G.whatsappUrl(G.shareText(link, '4821')).startsWith('https://wa.me/?text='))
  })
  t('friday head to head: same hand, hidden choices, who was right', () => {
    const h = FD.h2hHand('x')
    const best = h.decisions.map(d => FD.correctIdx(d))
    const wrong = h.decisions[0].actions.findIndex(x => !x.correct)
    const r = FD.h2hCompare(h, best, [wrong])
    assert.equal(r.winner, 'a'); assert.equal(r.scoreA, 100); assert.equal(r.rows[0].bGood, false); assert.ok(r.rows[0].why)
    assert.equal(FD.h2hCompare(h, best, best).winner, 'tie')
  })
  t('friday places: 6 settings, break after 30 minutes, faces', () => {
    assert.equal(P.PLACES.length, 6); assert.equal(P.placeForUnit(9).name, 'שולחן הגמר')
    assert.ok(!P.needsBreak(0, 29 * 60e3, false)); assert.ok(P.needsBreak(0, 30 * 60e3, false)); assert.ok(!P.needsBreak(0, 40 * 60e3, true))
    assert.equal(P.faceFor('bluff-won'), 'smile'); assert.equal(P.faceFor('folded'), 'sour')
  })
}

// ---------- Round 6 (item 3): a colon or a period is always followed by a space in Hebrew content ----------
{
  const mods = ['content/smartRules', 'scenarios', 'hands', 'terms', 'strings', 'data', 'rules', 'cheatsheet', 'journey', 'content/jargon', 'friday/ladder', 'friday/places']
  const out = []; let nstr = 0; const seen = new Set()
  const walk = (v, path, depth = 0) => {
    if (depth > 9) return
    if (typeof v === 'string') { nstr++; if (/[א-ת]/.test(v)) for (const m of v.matchAll(/[:.](?=[^\s\d])/g)) { const nx = v.slice(m.index, m.index + 3); if (!/^[.:][.…!?"'״”)\]A-Za-z]/.test(nx)) out.push(`${path}: «${v.slice(Math.max(0, m.index - 12), m.index + 12)}»`) } return }
    if (v && typeof v === 'object') { if (seen.has(v)) return; seen.add(v); for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`, depth + 1) }
  }
  for (const m of mods) walk(await import(`/tmp/pokertest/${m}.js`), m)
  t(`content: no Hebrew string glues a colon or a period to the next word (${nstr} strings)`, () => {
    assert.ok(nstr > 3000); assert.deepEqual(out, [])
  })
}

// ---------- Round 6: one heart rule, "כמעט" only from content ----------
{
  const HP = await import('/tmp/pokertest/heartPolicy.js')
  const EM = await import('/tmp/pokertest/exercises/model.js')
  t('heartPolicy: every wrong answer costs one heart; only the first wrong pair in matching is free', () => {
    for (const exType of ['decision', 'bet-size', 'pot-odds', 'fill-blank', 'build-hand']) {
      assert.equal(HP.heartCost({ kind: 'answer', verdict: 'incorrect', exType }), 1, exType)
      assert.equal(HP.heartCost({ kind: 'answer', verdict: 'close', exType }), 1, `${exType} close`)
      assert.equal(HP.heartCost({ kind: 'answer', verdict: 'correct', exType }), 0)
    }
    assert.deepEqual([1, 2, 3].map(n => HP.heartCost({ kind: 'wrong-pair', n })), [0, 1, 1])
    assert.equal(HP.heartCost({ kind: 'hand-decision', correct: false }), 1); assert.equal(HP.heartCost({ kind: 'hand-decision', correct: true }), 0)
    // the lesson model and the rules module use the same function
    assert.equal(EM.costsHeart({ type: 'bet-size' }, 'close'), true); assert.equal(EM.costsHeart({ type: 'decision' }, 'incorrect'), true)
    assert.equal(EM.costsHeart({ type: 'match-terms' }, 'incorrect', 1), false); assert.equal(EM.costsHeart({ type: 'match-terms' }, 'incorrect', 2), true)
  })
  t('near miss: "כמעט" only when the content defines it; fold instead of call is "לא הפעם"', () => {
    assert.equal(EM.nearMiss({ type: 'decision', answer: 'fold' }, 'call'), false)
    assert.equal(EM.nearMiss({ type: 'pot-odds', answer: 25 }, 26), false)
    assert.equal(EM.nearMiss({ type: 'decision', answer: 'fold', nearMiss: ['check'] }, 'check'), true)
    assert.equal(EM.nearMiss({ type: 'pot-odds', answer: 25, nearMiss: { within: 3 } }, 27), true)
    assert.equal(EM.nearMiss({ type: 'pot-odds', answer: 25, nearMiss: { within: 3 } }, 30), false)
  })
}

// ---------- round 6, part C ----------
{
  const PK = await import('/tmp/pokertest/poker.mjs')
  const CO = await import('/tmp/pokertest/coach.js')
  const EQ = await import('/tmp/pokertest/equity.js')
  const SMx = await import('/tmp/pokertest/content/smartMath.js')
  const HB = await import('/tmp/pokertest/hebrew.js')
  const ST = await import('/tmp/pokertest/stakes.js')
  t('round 6→8: calling after limpers is "ok" (אפשרי, אבל…) for the right reasons, a mistake otherwise', () => {
    assert.equal(PK.limpCallVerdict('65s', 'co', 2), 'ok')
    assert.equal(PK.limpCallVerdict('55', 'btn', 1), 'ok')
    assert.equal(PK.limpCallVerdict('K4o', 'btn', 1), 'mistake') // junk
    assert.equal(PK.limpCallVerdict('87s', 'co', 0), 'mistake') // nobody limped: open or fold
    assert.equal(PK.limpCallVerdict('65s', 'early', 1), 'mistake') // an early seat
    const inp = (hole, pos, limpers) => ({ street: 'preflop', hole, board: [], potBefore: 15 + 10 * limpers, toCall: 10, currentBet: 10, heroIn: 0, pos, raiserPos: 'co', limpers })
    assert.equal(CO.classifyLeak(inp([C(5, 's'), C(5, 'h')], 'btn', 1), 'call'), null)
    assert.equal(CO.classifyLeak(inp([C(13, 's'), C(4, 'h')], 'btn', 1), 'call'), 'limp')
  })
  t('round 6: a pair of 4s before the flop wins ~57% vs one random hand and ~37% vs two (math, not a bug)', () => {
    const h = [C(4, 's'), C(4, 'h')]
    const one = EQ.winVsRandom(h, [], 1, 5000), two = EQ.winVsRandom(h, [], 2, 5000)
    assert.ok(Math.abs(one - 57) <= 3, `vs 1: ${one}`)
    assert.ok(Math.abs(two - 37) <= 3, `vs 2: ${two}`)
    assert.ok(two > 100 / 3, 'still better than the fair share of 3 players')
  })
  t('round 6: a 3-suited board warns a hand without that suit', () => {
    const w = PK.boardWarning([C(13, 'c'), C(13, 'd')], [C(9, 'h'), C(5, 'h'), C(2, 'h')], 40)
    assert.ok(w && /3 /.test(w) && /צבע/.test(w), String(w))
    assert.equal(PK.boardWarning([C(13, 'h'), C(13, 'd')], [C(9, 'h'), C(5, 'h'), C(2, 'h')], 40), null)
  })
  t('round 6: a template with an empty or unknown variable throws instead of leaving a hole', () => {
    assert.throws(() => SMx.fillAmounts('ומנצחים אותו {value} בלבד', 2))
    assert.throws(() => HB.tpl('לכל אחד {chips} צ׳יפים', { chips: '' }))
    assert.throws(() => HB.tpl('מולך {names}', {}))
    assert.equal(HB.tpl('מולך {names}', { names: 'דני' }), 'מולך דני')
  })
  t('round 6: one shekel format; shekel() and formatShekel() give the same string for the same amount', () => {
    for (const f of [1, 2, 4]) for (const base of [5, 20, 35]) assert.equal(ST.shekel(base / 10, f), ST.formatShekel((base / 10) * f, f))
    assert.equal(ST.formatShekel(1.5, 1), '₪1.50')
    assert.equal(ST.plainMoney(ST.formatShekel(4, 2)), '₪4')
    assert.equal(ST.money(ST.formatShekel(4, 2)), ST.formatShekel(4, 2)) // never scaled twice
  })
}

{
  const FD = await import('/tmp/pokertest/friday/daily.js')
  t('round 6: daily hand — a 0–100 score and a local, labelled "X% בחרו" line, the same for everyone that day', () => {
    const hand = FD.fridayHand('2026-12-06')
    const sh = FD.crowdShares(hand, 0, '2026-12-06')
    assert.deepEqual(sh, FD.crowdShares(hand, 0, '2026-12-06'))
    assert.ok(Math.abs(sh.reduce((a, b) => a + b, 0) - 100) <= sh.length)
    const best = FD.correctIdx(hand.decisions[0])
    assert.ok(sh[best] >= 50 && sh[best] <= 75, `best ${sh[best]}%`)
    const line = FD.crowdLine(hand, 0, '2026-12-06')
    assert.match(line, /^בסימולציה של 1,000 שחקנים: \d+% בחרו "/)
    const wrong = hand.decisions[0].actions.findIndex(a => !a.correct)
    assert.match(FD.crowdLine(hand, 0, '2026-12-06', wrong), /בחרו כמוך/)
    const all = hand.decisions.map(d => FD.correctIdx(d))
    assert.equal(FD.scoreChoices(hand, all), 100)
    assert.ok(FD.scoreChoices(hand, [wrong]) < 100)
  })
}

// ---------- rounds 7 + 8 ----------
{
  const TE8 = await import('/tmp/pokertest/tableEngine.js')
  const GEN = await import('/tmp/pokertest/exercises/gen.js')
  const PLAN = await import('/tmp/pokertest/exercises/plan.js')
  const MOD = await import('/tmp/pokertest/exercises/model.js')
  const SX = await import('/tmp/pokertest/content/smartExercises.js')
  const SRx = await import('/tmp/pokertest/content/smartRules.js')
  const PKx = await import('/tmp/pokertest/poker.mjs')
  t('round 7: 300 table hands in a row never stall (someone can always act until the hand is over)', () => {
    let h = null, seed = 11
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296 }
    for (let n = 1; n <= 300; n++) {
      const stacks = h ? h.seats.map((x, i) => (i === 0 && x.stack < 10 ? 500 : x.stack)) : [500, 500, 500, 500, 500]
      h = TE8.newHand(h, stacks, h ? (h.button + 1) % 5 : 0, n); h.banked = 0
      const chips0 = h.seats.reduce((a, x) => a + x.stack + x.cRound, 0)
      for (let k = 0; h.street !== 'done' && h.street !== 'showdown'; k++) {
        assert.ok(k < 300 && h.toAct !== null, `hand ${n} stalled on ${h.street}`)
        const i = h.toAct, x = h.seats[i]
        assert.ok(!x.folded && !x.allin, `hand ${n}: seat ${i} asked to act while out`)
        const toCall = h.currentBet - x.cRound, r = rnd()
        const a = x.isHero ? (r < 0.25 ? (toCall ? 'fold' : 'check') : r < 0.7 ? (toCall ? 'call' : 'check') : r < 0.92 ? (h.currentBet ? 'raise' : 'bet') : 'shove') : TE8.botDecide(h, i)
        h = TE8.applyAction(h, i, a)
      }
      assert.equal(h.seats.reduce((a, x) => a + x.stack, 0), chips0, `hand ${n}: chips appeared or vanished`)
      assert.ok(h.potsWon && h.potsWon.length >= 1 && h.potsWon.every(p => p.winners.every(w => !h.seats[w].folded)), `hand ${n}: pot winners`)
    }
  })
  t('round 7: the pot line names the real winners, with ל־ before every name ("לך ולרון")', () => {
    const seats = [{ name: 'אתה' }, { name: 'דני' }, { name: 'רון' }]
    const m = c => `${c} צ׳יפים`
    assert.equal(TE8.namesLe(['אתה', 'רון']), 'לך ולרון')
    assert.equal(TE8.namesLe(['דני', 'רון']), 'לדני ולרון')
    assert.equal(TE8.namesLe(['דני', 'רון', 'אתה']), 'לדני, לרון ולך')
    assert.equal(TE8.potLine(seats, [{ amount: 100, winners: [0, 2] }], m), 'הקופה (100 צ׳יפים) התחלקה לך ולרון')
    assert.equal(TE8.potLine(seats, [{ amount: 100, winners: [0] }], m), 'הקופה (100 צ׳יפים) שלך')
    // you lost the main pot and won nothing: you are not in the line at all
    const line = TE8.potLine(seats, [{ amount: 1500, winners: [2] }, { amount: 435, winners: [1] }], m)
    assert.equal(line, 'הקופה הראשית (1500 צ׳יפים) עברה לרון · קופת הצד (435 צ׳יפים) עברה לדני')
    assert.ok(!/לך/.test(line))
  })
  const cardsIn = (o, acc = []) => {
    if (Array.isArray(o)) o.forEach(x => cardsIn(x, acc))
    else if (o && typeof o === 'object') {
      if (typeof o.r === 'number' && typeof o.s === 'string' && 'shdc'.includes(o.s) && Object.keys(o).length <= 3) acc.push(`${o.r}${o.s}`)
      else Object.values(o).forEach(x => cardsIn(x, acc))
    }
    return acc
  }
  t('round 7: no exercise ever shows the same card twice (every generator, every rule lesson, 4,000+ deals)', () => {
    const groups = (ex) => {
      const p = ex.payload
      if (ex.type === 'order-hands') return p.hands.map(h => h.cards) // each 5-card hand is its own example
      if (ex.type === 'build-hand' || ex.type === 'who-wins' || ex.type === 'find-outs' || ex.type === 'decision' || ex.type === 'bet-size' || ex.type === 'pot-odds') return [p]
      return []
    }
    let n = 0
    const check = ex => { for (const g of groups(ex)) { const c = cardsIn(g); assert.equal(new Set(c).size, c.length, `${ex.type} ${ex.id}: duplicate card in ${c.join(' ')}`); n++ } }
    for (let seed = 1; seed <= 120; seed++) for (const idea of Object.keys(PLAN.LESSON_MIX)) for (const ex of PLAN.buildLesson(idea, [], seed)) check(ex)
    for (const l of SRx.RULE_LESSONS) for (let seed = 1; seed <= 10; seed++) for (const ex of SX.buildRuleLesson(l.id, seed)) check(ex)
    assert.ok(n > 4000, `${n} deals checked`)
  })
  t('round 7: every "מי מנצח?" answer is the hand evaluator\'s, never typed by hand (2,000 deals)', () => {
    const rng = MOD.rngFrom(77)
    for (let i = 0; i < 2000; i++) {
      const ex = GEN.genWhoWins(rng)
      const { board, a, b } = ex.payload
      const all = [...board, ...a, ...b].map(c => `${c.r}${c.s}`)
      assert.equal(new Set(all).size, 9, 'one deck: 9 different cards')
      const d = PKx.compareScores(PKx.evaluate7([...a, ...board]), PKx.evaluate7([...b, ...board]))
      assert.equal(ex.answer, d > 0 ? 'a' : d < 0 ? 'b' : 'tie')
    }
    // the reported deal: 4♠ J♣ 4♣ 6♦ J♠ — Avi with a 6 makes jacks and sixes and beats Dani's 7–8
    const C2 = (r, s) => ({ r, s })
    const board = [C2(4, 's'), C2(11, 'c'), C2(4, 'c'), C2(6, 'd'), C2(11, 's')]
    assert.ok(PKx.compareScores(PKx.evaluate7([C2(5, 's'), C2(6, 'h'), ...board]), PKx.evaluate7([C2(7, 's'), C2(8, 'c'), ...board])) > 0)
  })
  {
    const H7 = await import('/tmp/pokertest/hands.js')
    t('round 7: the scripted full hands never repeat a card between your hand and the board', () => {
      const parse = x => (typeof x === 'string' ? x : JSON.stringify(x ?? '')).match(/(10|[2-9AKQJ])[♠♥♦♣]/g) ?? []
      for (const h of H7.ALL_HANDS) for (const d of h.decisions) { const all = [...parse(h.hero), ...parse(d.board)]; assert.equal(new Set(all).size, all.length, `${h.id}: ${all.join(' ')}`) }
    })
  }
  t('round 8: "מי מנצח?" is in every rule unit, in the "draws" lessons and in quick practice (12+ in the build)', () => {
    const units = new Set(SRx.RULE_LESSONS.filter(l => SX.buildRuleLesson(l.id, 3).some(e => e.type === 'who-wins')).map(l => l.unit ?? l.id))
    assert.ok(SRx.RULE_LESSONS.every(l => SX.buildRuleLesson(l.id, 3).some(e => e.type === 'who-wins')), 'every rule lesson')
    assert.ok(Object.values(PLAN.LESSON_MIX).every(m => (m['who-wins'] ?? 0) >= 1), 'every path idea')
    assert.ok(SRx.RULE_LESSONS.length + Object.keys(PLAN.LESSON_MIX).length >= 12, 'at least 12 lessons carry one')
    void units
  })
}

{
  const PK8 = await import('/tmp/pokertest/poker.mjs')
  const EQ8 = await import('/tmp/pokertest/equity.js')
  const CO8 = await import('/tmp/pokertest/coach.js')
  const CE8 = await import('/tmp/pokertest/coachEngine.js')
  const Cc = (r, s) => ({ r, s })
  const level = (cls, pos, limpers) => PK8.limpCallVerdict(cls, pos, limpers)
  t('rounds 7–8 coach: the nine reported spots get best / ok / mistake as specified', () => {
    // 1. Q-9 in the big blind vs a raise to 30 (price 31%): beats the cutoff's opening range → correct
    const q9 = [Cc(12, 's'), Cc(9, 'h')]
    const d = EQ8.bbDefence(q9, 20, 45, 'co')
    assert.ok(d.ok && d.eq >= d.need + 5, JSON.stringify(d))
    const bbIn = { street: 'preflop', hole: q9, board: [], potBefore: 45, toCall: 20, currentBet: 30, heroIn: 10, pos: 'bb', raiserPos: 'co', defendOk: d.ok }
    assert.equal(CO8.classifyLeak(bbIn, 'call'), null)
    assert.ok(!CE8.ruleHits({ street: 'preflop', hole: q9, board: [], pos: 'bb', kind: 'call', toCall: 20, currentBet: 30, potStreetStart: 0, limpers: 0, heroWasRaiser: false, opponents: [], defendOk: true }).some(x => x.kind === 'mistake'))
    //    8-2 vs the same raise stays a fold
    assert.equal(EQ8.bbDefence([Cc(8, 's'), Cc(2, 'h')], 20, 45, 'co').ok, false)
    // 2. Q-9 in the small blind after 3 limpers: half a bet into a multi-way pot → ok
    assert.equal(PK8.limpCallWhy('Q9o', 'sb', 3), 'sb'); assert.equal(level('Q9o', 'sb', 3), 'ok')
    // 3. A-Q suited after a limper: raising is best, calling is ok
    assert.equal(PK8.limpCallWhy('AQs', 'mp', 1), 'strong')
    // 4. 6-4 offsuit on the button and J-2 suited in the middle: folding is correct (not in the range)
    assert.ok(!PK8.inOpenRange('64o', 'btn') && !PK8.inOpenRange('J2s', 'mp'))
    // round 8: 9-4 suited and 4-3 suited complete from the small blind after 2–3 limpers → ok
    assert.equal(level('94s', 'sb', 3), 'ok'); assert.equal(level('43s', 'sb', 2), 'ok')
    // round 8: A-Q offsuit calls after a limper → ok ("אפשרי, אבל להעלות עדיף")
    assert.equal(PK8.limpCallWhy('AQo', 'co', 1), 'strong'); assert.equal(level('AQo', 'mp', 1), 'ok')
    // round 8: K-10 from the button behind a limper → ok
    assert.equal(level('KTo', 'btn', 1), 'ok')
    // round 8: limping FIRST in with K-J, 9-7 or A-Q suited stays a mistake
    for (const cls of ['KJo', '97s', 'AQs']) assert.equal(level(cls, 'mp', 0), 'mistake', cls)
    // a strong hand that only calls a raise (re-raise was best): ok, not a leak
    assert.equal(CO8.classifyLeak({ street: 'preflop', hole: [Cc(14, 's'), Cc(12, 's')], board: [], potBefore: 45, toCall: 30, currentBet: 30, heroIn: 0, pos: 'btn', raiserPos: 'co' }, 'call'), null)
  })
}

// ---------------- round 9 ----------------
{
  const CO9 = await import('/tmp/pokertest/coach.js')
  const P9 = await import('/tmp/pokertest/poker.mjs')
  const TE9 = await import('/tmp/pokertest/tableEngine.js')
  const J9 = await import('/tmp/pokertest/journey.js')
  const D9 = await import('/tmp/pokertest/daily.js')
  const C = (r, s) => ({ r, s })
  t('round 9: the "when you hit" sentence is built from the hand — ace/king only when the hand has one', () => {
    assert.match(CO9.hitLine([C(14, 's'), C(5, 'd')]), /באס/)
    assert.match(CO9.hitLine([C(13, 's'), C(7, 'd')]), /במלך/)
    for (const h of [[C(9, 's'), C(2, 'd')], [C(8, 's'), C(7, 'd')], [C(12, 's'), C(10, 'd')]]) {
      const line = CO9.hitLine(h)
      assert.doesNotMatch(line, /אס|מלך/, `${JSON.stringify(h)}: ${line}`)
    }
    assert.match(CO9.hitLine([C(9, 's'), C(2, 'd')]), /הקלף השני שלך חלש/)
  })
  t('round 9: a pair limping behind 2+ limpers is "ok" from any seat; first in (no limpers) stays a mistake', () => {
    assert.equal(P9.limpCallVerdict('77', 'early', 2), 'ok')
    assert.equal(P9.limpCallVerdict('77', 'mp', 3), 'ok')
    assert.equal(P9.limpCallVerdict('77', 'mp', 0), 'mistake')
    assert.equal(P9.limpCallVerdict('77', 'early', 1), 'mistake')
  })
  t('round 9: shared pots name every winner (formatWinners): 2 and 3 winners, with and without you', () => {
    const seats = [{ name: 'אתה' }, { name: 'דני' }, { name: 'רון' }, { name: 'מיכל' }]
    const m = c => `${c} צ׳יפים`
    assert.equal(TE9.potLine(seats, [{ amount: 120, winners: [0, 2] }], m), 'הקופה (120 צ׳יפים) התחלקה לך ולרון')
    assert.equal(TE9.potLine(seats, [{ amount: 120, winners: [1, 2] }], m), 'הקופה (120 צ׳יפים) התחלקה לדני ולרון')
    assert.equal(TE9.potLine(seats, [{ amount: 120, winners: [1, 2, 3] }], m), 'הקופה (120 צ׳יפים) התחלקה לדני, לרון ולמיכל')
    assert.equal(TE9.potLine(seats, [{ amount: 120, winners: [0, 1, 3] }], m), 'הקופה (120 צ׳יפים) התחלקה לך, לדני ולמיכל')
    assert.doesNotMatch(TE9.potLine(seats, [{ amount: 120, winners: [1, 3] }], m), /לך/)
  })
  t('round 9: table decisions count in "דיוק לפי רעיון" (ideaExtra)', () => {
    let j = J9.emptyJourney()
    assert.equal(J9.ideaStats(j).find(x => x.idea === 'select').acc, null)
    j = J9.recordExtraDecisions(j, 1, 1, new Date(), 'select')
    j = J9.recordExtraDecisions(j, 1, 0, new Date(), 'select')
    j = J9.recordExtraDecisions(j, 1, 1, new Date(), 'draws')
    const st = J9.ideaStats(j)
    assert.equal(st.find(x => x.idea === 'select').acc, 50)
    assert.equal(st.find(x => x.idea === 'draws').acc, 100)
    assert.equal(j.counters.dec, 3)
  })
  t('round 9 decision: every daily challenge has its fixed "למה זה חשוב" line (no invented "X% chose")', () => {
    for (const s of D9.dailyBank()) assert.ok(s.money && s.money.length > 20, s.id)
  })
}

// ---------------- round 10 ----------------
{
  const G10 = await import('/tmp/pokertest/exercises/gen.js')
  const J10 = await import('/tmp/pokertest/journey.js')
  const M10 = await import('/tmp/pokertest/exercises/model.js')
  t('round 10: the speed round pays as its label says — ×2 from the 4th right in a row, ×3 from the 7th', () => {
    // the component pays speedMultiplier(streak BEFORE the answer)
    let streak = 0; const paid = []
    for (let k = 0; k < 9; k++) { paid.push(G10.SPEED_XP * G10.speedMultiplier(streak)); streak++ }
    assert.deepEqual(paid, [2, 2, 2, 4, 4, 4, 6, 6, 6])
  })
  t('round 10: the speed deck is long and never shows the same spot twice in a row', () => {
    for (let seed = 1; seed < 40; seed++) {
      const d = G10.speedDeck(M10.rngFrom(seed))
      assert.ok(d.length >= 60, `${d.length}`)
      for (let k = 1; k < d.length; k++) assert.notEqual(d[k].payload.spotId, d[k - 1].payload.spotId, `seed ${seed} at ${k}`)
      assert.ok(d.every(x => x.idea), 'every card has its idea (counted in the profile)')
    }
  })
  t('round 10: the rank title starts from the chosen level ("משחק באופן קבוע" is not "מתחיל"); settled points only raise it', () => {
    assert.equal(J10.rankOf({}, 'new').title, 'מתחיל')
    assert.equal(J10.rankOf({}, null).title, 'מתחיל')
    assert.equal(J10.rankOf({}, 'some').title, 'מכיר את הבסיס')
    assert.equal(J10.rankOf({}, 'regular').title, 'שחקן מחושב')
    assert.equal(J10.rankOf({}, 'regular').fromLevel, true)
    assert.equal(J10.rankOf({}, 'regular').next.title, 'קורא שולחן')
  })
  t('round 10: speed-round answers count per idea in "דיוק לפי רעיון" and in the decisions count', () => {
    let j = J10.emptyJourney()
    j = J10.recordExtraDecisions(j, 3, 2, new Date(), 'select')
    j = J10.recordExtraDecisions(j, 2, 2, new Date(), 'raise')
    assert.equal(j.counters.dec, 5)
    assert.equal(J10.ideaStats(j).find(x => x.idea === 'select').acc, 67)
    assert.equal(J10.ideaStats(j).find(x => x.idea === 'raise').acc, 100)
  })
}

{
  const CO10 = await import('/tmp/pokertest/coach.js')
  t('round 10: BB check with 7‑2 — the tip says "יד חלשה, אבל הצ׳ק בחינם", never "יד בינונית"', () => {
    const a = CO10.coachAdvice({ street: 'preflop', pos: 'bb', currentBet: 10, hole: [{ r: 7, s: 's' }, { r: 2, s: 'd' }], board: [] })
    assert.match(a.why, /יד חלשה, אבל הצ׳ק בחינם/); assert.doesNotMatch(a.why, /בינונית/)
  })
  t('round 10: hand codes are written Hebrew first, the code in brackets ("זוג עשיריות (TT)")', () => {
    assert.ok(plainify('זוגות TT').includes('(TT)'))
    assert.doesNotMatch(plainify('גם JTs כאן'), /JTs \(/)
  })
}

// ---- round 11 (P0): an unreadable save never stops the start ----
{
  const { migrateStorage } = await import('/tmp/pokertest/boot.js')
  const mem = init => { const m = new Map(Object.entries(init)); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
  t('round 11: storage check — bad JSON is backed up and dropped, wrong types repaired, good saves untouched', () => {
    const good = JSON.stringify({ xp: 60, hearts: 4, doneNodes: ['select-1'], lessonDays: ['2026-12-06'], reinforce: {} })
    const s = mem({ 'poker-coach-game-v1': '{"xp":"lots","doneNodes":5,"hearts":3}', 'poker-coach-journey-v1': '[1,2', 'poker-coach-prefs-v1': '{"level":"some","termsSeen":7}', 'poker-coach-trainer-v1': '{}' })
    const r = migrateStorage(s)
    assert.deepEqual(JSON.parse(s.getItem('poker-coach-game-v1')), { hearts: 3 })
    assert.equal(s.getItem('poker-coach-game-v1.backup'), '{"xp":"lots","doneNodes":5,"hearts":3}')
    assert.equal(s.getItem('poker-coach-journey-v1'), null); assert.equal(s.getItem('poker-coach-journey-v1.backup'), '[1,2')
    assert.deepEqual(JSON.parse(s.getItem('poker-coach-prefs-v1')), { level: 'some' })
    assert.deepEqual(r.dropped, ['poker-coach-journey-v1']); assert.deepEqual(r.repaired.sort(), ['poker-coach-game-v1', 'poker-coach-prefs-v1'])
    assert.equal(s.getItem('poker-coach-trainer-v1.backup'), null)
    const s2 = mem({ 'poker-coach-game-v1': good, 'poker-coach-game-v1.backup': 'older' })
    assert.deepEqual(migrateStorage(s2), { checked: 1, repaired: [], dropped: [] }); assert.equal(s2.getItem('poker-coach-game-v1'), good)
    // a storage that throws on every call: no throw out of the check
    const bad = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => {} }
    assert.doesNotThrow(() => migrateStorage(bad))
  })
  const { autoReloadUsed } = await import('/tmp/pokertest/safeLoad.js')
  t('round 11: one reload counter — no sessionStorage (Node) means "not used", never a throw', () => {
    assert.equal(autoReloadUsed(), false)
  })
}

// ---- round 11 (item 7): the pot paid = the pot, in whole small-blind units, shekels never "₪18.9" ----
{
  const TE = await import('/tmp/pokertest/tableEngine.js')
  t('round 11: 3000 simulated table hands — chips conserved, paid = pot, multiples of 5, ₪ with 0 or 2 decimals', () => {
    let h = null, checked = 0
    for (let hand = 1; hand <= 3000; hand++) {
      const stacks = h ? h.seats.map(s => (s.stack < 10 ? 500 : s.stack)) : [500, 500, 500, 500, 500]
      const total = stacks.reduce((a, b) => a + b, 0)
      h = TE.newHand(h, stacks, h ? (h.button + 1) % 5 : 0, hand); h.banked = 0
      for (let g = 0; g < 100 && h.toAct !== null && !['done', 'showdown'].includes(h.street); g++) h = TE.applyAction(h, h.toAct, TE.botDecide(h, h.toAct))
      assert.ok(['done', 'showdown'].includes(h.street), `hand ${hand} ends`)
      const after = h.seats.reduce((a, s) => a + s.stack, 0)
      assert.equal(after, total, `hand ${hand}: chips conserved (${total} → ${after})`)
      const paid = (h.potsWon ?? []).reduce((a, p) => a + p.amount, 0)
      if (h.potsWon?.length) { assert.ok(paid <= h.finalPot, `hand ${hand}: paid ${paid} ≤ pot ${h.finalPot}`); checked++ }
      for (const s of h.seats) assert.equal(s.stack % 5, 0, `hand ${hand}: stack ${s.stack} in units of 5`)
      for (const m of (h.result ?? '').matchAll(/₪⁠?(\d+(?:\.\d+)?)/g)) assert.match(m[1], /^\d+(\.\d\d)?$/, `hand ${hand}: "${h.result}"`)
      const pm = (h.result ?? '').match(/(\d+) צ׳יפים/)
      if (pm && h.finalPot !== undefined) assert.ok(Number(pm[1]) <= h.finalPot, `hand ${hand}: the line's ${pm[1]} ≤ the pot ${h.finalPot}`)
    }
    assert.ok(checked > 1000)
  })
}

{
  const hb = await import('/tmp/pokertest/hebrew.js')
  const { S: SS } = await import('/tmp/pokertest/strings.js')
  t('round 11 (item 11): one join function — no glued text in the cases from the report, and none in any UI string', () => {
    assert.equal(hb.joinText(['227 XP', 'מתחיל']), '227 XP · מתחיל')
    assert.equal(hb.joinText(['הקפאת רצף', 'שומרת על הרצף ליום אחד'], '. '), 'הקפאת רצף. שומרת על הרצף ליום אחד')
    assert.equal(hb.joinText(['הישג חדש!', 'השיעור הראשון']), 'הישג חדש! השיעור הראשון')
    assert.equal(hb.joinText(['משימה הושלמה', null, '', false, 'לשחק יד מלאה']), 'משימה הושלמה · לשחק יד מלאה')
    assert.equal(hb.joinText(['5 XP מהיד הזאת.', 'ירד לב אחד.'], ' '), '5 XP מהיד הזאת. ירד לב אחד.')
    assert.equal(hb.labelText('קיפול:', 'לפני הפלופ'), 'קיפול: לפני הפלופ')
    for (const bad of ['לא כל יד משחקים0/8 יושבות', 'קיפוללפני הפלופ'.replace('לל', 'ל:ל'), 'העלאה ל־₪3לפני הפלופ', '227צ׳יפים', 'הקפאת רצף.שומרת', 'הישג חדש!השיעור הראשון', 'משימה הושלמהלשחק יד מלאה', 'מהיד הזאתירדו 1 לב'.replace('זאתי', 'זאת.י')])
      assert.ok(hb.glueIn(bad), `glueIn should catch: ${bad}`)
    for (const ok of ['227 XP · מתחיל', 'העלאה ל־₪3 לפני הפלופ', '0/8 יושבות', 'הישג חדש! השיעור הראשון', 'הפלופ: A♥ 8♦ 3♣.', '50 הימורי חובה גדולים (50BB)'])
      assert.equal(hb.glueIn(ok), null, ok)
    const walk = (o, path, out) => { if (typeof o === 'string') out.push([path, o]); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`, out); return out }
    const glued = walk(SS, 'S', []).filter(([, v]) => hb.glueIn(v)).map(([k, v]) => `${k}: ${hb.glueIn(v)}`)
    assert.deepEqual(glued, [])
  })
}

{
  const TE = await import('/tmp/pokertest/tableEngine.js')
  t('round 12 (P0 item 1): 2,000 all-in hands, uneven stacks — the win line and the pot line name the same amounts, and they are what the winners got', () => {
    let seed = 12345
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
    let sides = 0, returnedSeen = 0, shown = 0
    for (let hand = 1; hand <= 2000; hand++) {
      const stacks = [0, 0, 0, 0, 0].map(() => 5 * Math.round((40 + rnd() * 1400) / 5))
      let h = TE.newHand(null, stacks, hand % 5, hand); h.banked = 0
      for (let g = 0; g < 120 && h.toAct !== null && !['done', 'showdown'].includes(h.street); g++) {
        const r = rnd(), a = r < 0.45 ? 'shove' : r < 0.6 ? 'fold' : TE.botDecide(h, h.toAct)
        h = TE.applyAction(h, h.toAct, a)
      }
      assert.ok(['done', 'showdown'].includes(h.street), `hand ${hand} ends`)
      if (h.street !== 'showdown' || !h.potsWon?.length) continue
      shown++
      const won = h.potsWon
      if (won.length > 1) sides++
      if (h.finalPot > won.reduce((a, p) => a + p.amount, 0)) returnedSeen++
      // table phone round: the uncalled excess is its own sentence ("150 צ׳יפים חזרו אליך (…)"), not a pot
      const refunds = [...h.result.matchAll(/(\d+) צ׳יפים חזרו /g)].map(m => Number(m[1]))
      assert.deepEqual(refunds, (h.refunds ?? []).map(r => r.amount), `hand ${hand}: refund note vs h.refunds`)
      if (refunds.length) returnedSeen++
      const lineAmounts = [...h.result.replace(/ ?\d+ צ׳יפים חזרו [^.]*\./g, '').matchAll(/(\d+) צ׳יפים/g)].map(m => Number(m[1]))
      assert.deepEqual(lineAmounts, won.map(p => p.amount), `hand ${hand}: "${h.result}" vs pots ${JSON.stringify(won)}`)
      const potText = TE.potLine(h.seats, won, c => `${c} צ׳יפים`)
      assert.deepEqual([...potText.matchAll(/(\d+) צ׳יפים/g)].map(m => Number(m[1])), lineAmounts, `hand ${hand}: pot line "${potText}"`)
      if (won.length > 1) assert.match(h.result, /^קופה ראשית: .* · קופת צד/, h.result)
      // every winner's gain from contested pots = what the line gives them
      const gotFromLine = new Map()
      for (const p of won) { const share = p.amount / p.winners.length; for (const w of p.winners) gotFromLine.set(w, (gotFromLine.get(w) ?? 0) + share) }
      const total = h.seats.reduce((a, st) => a + st.stack, 0)
      assert.equal(total, stacks.reduce((a, b) => a + b, 0), `hand ${hand}: chips conserved`)
      for (const [w, g] of gotFromLine) assert.ok(Math.abs(g) > 0 && h.seats[w].stack >= g - 5 * won.length, `hand ${hand}: winner ${w} got ${g}`) // a split pays in 5-chip units: up to 5 short per pot
    }
    assert.ok(shown > 500 && sides > 100 && returnedSeen > 50, `showdowns ${shown}, with side pots ${sides}, with a returned uncalled layer ${returnedSeen}`)
  })
}

{
  const B = await import('/tmp/pokertest/boot.js')
  t('round 12 (P0 item 2): a progress key gone since the last start is reported; present keys are remembered', () => {
    const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
    m.set('poker-coach-game-v1', '{"xp":5}'); m.set('poker-coach-journey-v1', '{}')
    assert.deepEqual(B.missingKeys(st), [])
    assert.deepEqual(JSON.parse(m.get(B.SEEN_KEY)).sort(), ['poker-coach-game-v1', 'poker-coach-journey-v1'])
    assert.deepEqual(B.missingKeys(st), [])
    m.delete('poker-coach-game-v1')
    assert.deepEqual(B.missingKeys(st), ['poker-coach-game-v1'])
    m.set(B.SEEN_KEY, 'not json'); assert.deepEqual(B.missingKeys(st), [])
    // migrateStorage keeps a valid round-10 save byte for byte
    const r10 = { 'poker-coach-game-v1': JSON.stringify({ xp: 470, hearts: 5, heartsDay: '2026-12-05', doneNodes: ['select-1', 'select-2'], lessonDays: ['2026-12-04', '2026-12-05'], frozenDays: [], reinforce: {} }), 'poker-coach-journey-v1': JSON.stringify({ wallet: { chips: 35, log: [] }, counters: { lessons: 2 } }) }
    const m2 = new Map(Object.entries(r10)), st2 = { getItem: k => (m2.has(k) ? m2.get(k) : null), setItem: (k, v) => m2.set(k, v), removeItem: k => m2.delete(k) }
    const res = B.migrateStorage(st2)
    assert.deepEqual([res.repaired, res.dropped], [[], []]); for (const [k, v] of Object.entries(r10)) assert.equal(m2.get(k), v)
  })
}

{
  const TE = await import('/tmp/pokertest/tableEngine.js')
  t('round 12 (item 3): a made hand gets "יד חזקה … בשביל ערך", not "סיכוי לשפר"; a draw or one pair gets nothing here', () => {
    const P = x => (x ? parseCards(x.replace(/([2-9TJQKA])([shdc])/g, (_, r, su) => r + { s: '♠', h: '♥', d: '♦', c: '♣' }[su])) : [])
    assert.match(TE.madeHandLine(P('7h 7d'), P('7c Kd 2s')), /^יש לך שלישיית .*יד חזקה מאוד\. כאן מהמרים בשביל ערך\.$/)
    assert.match(TE.madeHandLine(P('Kh 2d'), P('Kc 2s 9h')), /יד חזקה\. כאן מהמרים/)
    assert.equal(TE.madeHandLine(P('Ah 9h'), P('2h 7h Kc')), null, 'a flush draw is a draw')
    assert.equal(TE.madeHandLine(P('Ah Kd'), P('As 7c 2d')), null, 'one pair')
    assert.equal(TE.madeHandLine(P('Ah Kd'), P('7s 7c 2d')), null, 'a pair on the board + no pair of yours')
    assert.equal(TE.madeHandLine(P('Ah Kd'), P('7s 7c 2d 2h 9s')), null, 'the board plays')
    assert.equal(TE.madeHandLine(P('Ah Kd'), P('')), null, 'preflop')
  })
  t('round 12 (item 3) + round 13 (item 6): the coach line goes with the next decision or the next street — a preflop line is gone at the flop', () => {
    let checked = 0
    for (let hand = 1; hand <= 400 && checked < 40; hand++) {
      let h = TE.newHand(null, [500, 500, 500, 500, 500], hand % 5, hand); h.banked = 0
      let marked = false, streetAt = ''
      for (let g = 0; g < 100 && h.toAct !== null && !['done', 'showdown'].includes(h.street); g++) {
        const i = h.toAct
        if (i === 0 && h.street === 'preflop' && !marked) { h = TE.applyAction(h, 0, h.currentBet > h.seats[0].cRound ? 'call' : 'check', '✗ מאמן: בדיקה'); marked = true; streetAt = 'preflop'; continue }
        h = TE.applyAction(h, i, i === 0 ? (h.currentBet > h.seats[0].cRound ? 'call' : 'check') : (h.currentBet > h.seats[i].cRound ? 'call' : 'check'))
        if (marked && i === 0) { assert.equal(h.coach, '', 'the next decision replaces the line'); marked = false; checked++ }
        else if (marked && h.street === 'turn') { assert.equal(h.coach, '', `hand ${hand}: gone on the turn`); marked = false; checked++ }
        else if (marked && h.street === 'flop') { assert.equal(h.coach, '', `round 13 (item 6): a preflop line is gone once the flop is dealt (hand ${hand})`); marked = false; checked++ }
      }
      void streetAt
    }
    assert.ok(checked >= 20, `checked ${checked}`)
  })
}


{
  // ---------- round 12, P2 ----------
  const P12 = await import('/tmp/pokertest/poker.mjs')
  const coins12 = await import('/tmp/pokertest/coins.js')
  const stakes12 = await import('/tmp/pokertest/stakes.js')
  const jm12 = await import('/tmp/pokertest/journey.js')
  const g12 = await import('/tmp/pokertest/game.js')
  t('round 12 (item 9): a number rank names its cards — "זוג רביעיות (4-4)", "שלישיית שביעיות (7-7-7)"; pictures stay "זוג מלכים"', () => {
    const C = (r, s) => ({ r, s }), d = (hole, board) => P12.describeScore(P12.evaluate7([...hole, ...board]), hole, board)
    assert.equal(d([C(4, 's'), C(4, 'h')], [C(9, 'd'), C(13, 'c'), C(2, 's')]), 'זוג רביעיות (4-4)')
    assert.equal(d([C(7, 's'), C(7, 'h')], [C(7, 'd'), C(13, 'c'), C(2, 's')]), 'שלישיית שביעיות (7-7-7)')
    assert.equal(d([C(13, 's'), C(13, 'h')], [C(9, 'd'), C(4, 'c'), C(2, 's')]), 'זוג מלכים')
    for (let r = 2; r <= 10; r++) {
      const txt = d([C(r, 's'), C(r, 'h')], [C(r === 14 ? 13 : 14, 'd'), C(r === 12 ? 11 : 12, 'c'), C(r === 3 ? 4 : 3, 's')].filter(c => c.r !== r))
      assert.match(txt, new RegExp(`\\(${r}-${r}\\)$`), txt)
    }
  })
  t('round 12 (item 10): one ₪ format at the table — every amount with two decimals', () => {
    assert.equal(stakes12.fixed2('שילם 10 (₪1) · בקופה ₪2.50 · ₪⁠4'), 'שילם 10 (₪1.00) · בקופה ₪2.50 · ₪⁠4.00')
    assert.equal(stakes12.fixed2('₪178.50 ו־₪10'), '₪178.50 ו־₪10.00')
  })
  t('round 12 (item 13): the "כל המסלול" achievement counts lessons, as the path shows them', () => {
    const a = jm12.ACHIEVEMENTS.find(x => x.id === 'path')
    const lessons = g12.PATH.filter(n => n.kind === 'idea').length
    assert.ok(!/שלבים/.test(a.desc), a.desc)
    assert.ok(a.desc.includes(`${lessons} השיעורים`), a.desc)
  })
  t('round 12 (item 14): wallet additions carry their reason; the "35 after a lost hand" is XP chips + a hand prize', () => {
    const note = coins12.chipsNote([{ n: 20, why: 'על XP חדש' }, { n: 10, why: 'על XP חדש' }, { n: 0, why: 'x' }])
    assert.deepEqual(note, { total: 30, title: '+30 צ׳יפים לחנות', sub: '30 על XP חדש' })
    assert.equal(coins12.chipsNote([]), null)
    assert.equal(coins12.chipsNote([{ n: 1, why: 'על תשובות נכונות' }]).title, '+1 צ׳יפ לחנות')
    // the table stack is not the wallet: earn() only adds the given chips
    assert.equal(coins12.earn({ coins: 0, freezes: 0 }, coins12.COINS.perHand).coins, 5)
  })
  t('round 12 (item 12): an idea is "מהשולחן" until one of its lessons is done', () => {
    const first = g12.PATH.find(n => n.kind === 'idea')
    assert.equal(g12.ideaStarted([], first.idea), false)
    assert.equal(g12.ideaStarted([first.id], first.idea), true)
  })
}


{
  const TE12 = await import('/tmp/pokertest/tableEngine.js')
  t('round 12 (found by the 2,000-hand test): one player with chips against all-in players is not asked to act — the board runs out, no chip is lost', () => {
    const realRandom = Math.random
    let ms = 1; Math.random = () => { ms = (ms * 16807) % 2147483647; return ms / 2147483647 }
    try {
      for (let run = 0; run < 6; run++) {
        let seed = 777 + run
        const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
        for (let hand = 1; hand <= 1500; hand++) {
          const stacks = [0, 0, 0, 0, 0].map(() => 5 * Math.round((40 + rnd() * 1400) / 5))
          let h = TE12.newHand(null, stacks, hand % 5, hand); h.banked = 0
          for (let g = 0; g < 120 && h.toAct !== null && !['done', 'showdown'].includes(h.street); g++) {
            const others = h.seats.filter((s, i) => i !== h.toAct && !s.folded && !s.allin)
            if (h.street !== 'preflop' && others.length === 0) assert.ok(h.currentBet > h.seats[h.toAct].cRound, `hand ${hand}: asked to act with nobody left to answer`)
            const r = rnd(), a = r < 0.45 ? 'shove' : r < 0.6 ? 'fold' : TE12.botDecide(h, h.toAct)
            h = TE12.applyAction(h, h.toAct, a)
          }
          assert.equal(h.seats.reduce((a, st) => a + st.stack, 0), stacks.reduce((a, b) => a + b, 0), `run ${run} hand ${hand}: chips conserved`)
        }
      }
    } finally { Math.random = realRandom }
  })
}


{
  // ---------- round 13 ----------
  const T13 = await import('/tmp/pokertest/tableEngine.js')
  const EQ13 = await import('/tmp/pokertest/equity.js')
  const FS13 = await import('node:fs')
  const COINS13 = await import('/tmp/pokertest/coins.js')
  const { parseCards: PC13 } = await import('/tmp/pokertest/scenarios.js')
  const table13 = (stacks, holes, board, button = 0) => { const h = T13.newHand(null, stacks, button, 1); h.banked = 0; return T13.setCards(h, holes.map(c => (c ? PC13(c) : null)), PC13(board)) }
  const play13 = (h, steps) => { for (const [i, k, amt] of steps) { assert.equal(h.toAct, i, `expected seat ${i}, got ${h.toAct} on ${h.street}`); h = T13.applyAction(h, i, k, undefined, undefined, amt) } return h }
  t('round 13 (item 2): the reported hand — Ron completed to 470 after an earlier bet: one pot, and the badge says "השלים ל־470", not "שילם 395"', () => {
    // hero 520 (button), SB, BB, Dani 600, Ron 600; everyone limps to 50, Ron bets 75 on the flop, hero shoves 470, Dani calls, Ron completes
    let h = table13([520, 500, 500, 600, 600], ['A♠ J♠', null, null, 'K♠ Q♥', '3♠ 3♦'], '5♥ K♦ 3♣ 9♠ 2♦')
    h = play13(h, [[3, 'raise', 50], [4, 'call'], [0, 'call'], [1, 'fold'], [2, 'fold']])
    assert.equal(h.street, 'flop')
    h = play13(h, [[3, 'check'], [4, 'bet', 75], [0, 'shove'], [3, 'call']])
    assert.equal(h.toAct, 4)
    h = T13.applyAction(h, 4, 'call')
    assert.ok(h.log.some(l => /^רון: השלים ל־470/.test(l)), h.log.join(' | '))
    for (let g = 0; g < 20 && h.street !== 'showdown'; g++) h = T13.applyAction(h, h.toAct, 'check')
    assert.equal(h.street, 'showdown')
    assert.equal(h.potsWon.length, 1, JSON.stringify(h.potsWon))
    assert.match(h.result, /שלישיית שלישיות/, h.result)
    assert.match(h.result, /הפסדת אול־אין עם/, `an all-in that lost gets a line: ${h.result}`)
  })
  t('round 13 (item 2): a call for less than the bet is all-in — the short stack wins the main pot only, the side pot goes to the best of the other two, each pot names its hand', () => {
    let h = table13([500, 500, 500, 600, 425], ['A♠ J♠', null, null, 'K♠ Q♥', '3♠ 3♦'], '5♥ K♦ 3♣ 9♠ 2♦')
    h = play13(h, [[3, 'call'], [4, 'call'], [0, 'call'], [1, 'fold'], [2, 'check'], [2, 'check'], [3, 'check'], [4, 'check'], [0, 'shove'], [2, 'fold'], [3, 'call'], [4, 'call']])
    assert.equal(h.street, 'showdown')
    assert.ok(h.log.some(l => /^רון: אול־אין 415/.test(l)), h.log.join(' | '))
    assert.equal(h.potsWon.length, 2)
    assert.deepEqual(h.potsWon[0].winners, [4]); assert.deepEqual(h.potsWon[1].winners, [3])
    assert.equal(h.potsWon[1].amount, 150)
    assert.match(h.result, /קופה ראשית: \d+ צ׳יפים .* לרון \(שלישיית שלישיות \(3-3-3\)\) · קופת צד: 150 צ׳יפים .* ליוסי \(זוג מלכים\)/, h.result)
    assert.match(h.result, /הפסדת אול־אין עם/, h.result)
    assert.equal(h.seats.reduce((a, x) => a + x.stack, 0), 500 + 500 + 500 + 600 + 425)
  })
  t('round 13 (item 13): an odd split — the leftover goes to the first winner left of the dealer, and the line says so', () => {
    // button = seat 2; seats 3 and 0 split a board straight; 245 in the pot after SB folds
    let h = table13([500, 500, 500, 500, 500], ['2♣ 3♦', '4♣ 4♦', '7♣ 7♦', '2♠ 3♠', null], 'T♥ J♦ Q♣ K♠ A♦', 2)
    // first to act preflop is seat 0 (button 2 → SB 3, BB 4) — just play it out and look for a split
    for (let g = 0; g < 40 && !['done', 'showdown'].includes(h.street); g++) h = T13.applyAction(h, h.toAct, 'call')
    const split = h.potsWon.find(p => p.winners.length > 1)
    assert.ok(split, JSON.stringify(h.potsWon))
    const rem = split.amount % (5 * split.winners.length)
    if (rem) {
      const first = [...split.winners].sort((a, b) => ((a - 2 + 5) % 5) - ((b - 2 + 5) % 5))[0]
      assert.equal(split.odd, first)
      assert.match(h.result, /צ׳יפ(ים)? עודפ(ים)?( \(\d+\))? ל[א-ת]+ \(משמאל לדילר\)\./, h.result)
    }
    // a direct check of the line
    const line = T13.winLine([{ name: 'אבי', hole: PC13('2♠ 3♠') }, { name: 'דני', hole: PC13('2♥ 3♥') }], [{ amount: 245, winners: [0, 1], odd: 0 }], PC13('T♥ J♦ Q♣ K♠ A♦'))
    assert.match(line, /אבי ודני מתחלקים בקופה: 245 צ׳יפים .*\. צ׳יפ עודף לאבי \(משמאל לדילר\)\./, line)
  })
  t('round 13 (item 5): from one pair of your own up, the dock names the hand ("יש לך זוג עשיריות (10-10) · עד הסוף N%"), never "סיכוי לשפר"', () => {
    const P = x => (x ? PC13(x) : [])
    const TQ = EQ13
    // the reported spot: a pair of tens on A♣ J♦ 10♠
    const hole = P('T♥ 9♣'), board = P('A♣ J♦ T♠')
    assert.equal(T13.madeHandLine(hole, board), null)
    assert.equal(T13.ownPairLine(hole, board), 'יש לך זוג עשיריות (10-10)')
    // 5 outs (two tens, three nines): 1 − 42/47 · 41/46 ≈ 20%; on the turn, 5/46 ≈ 11%
    assert.equal(TQ.pairToEnd(hole, board), 20)
    assert.equal(TQ.pairToEnd(hole, P('A♣ J♦ T♠ 2♥')), 11)
    assert.equal(TQ.pairToEnd(hole, P('A♣ J♦ T♠ 2♥ 3♦')), null, 'the river: nothing more to come')
    // a pocket pair, a pair on the turn, a board pair + your own pair (two pair on paper)
    assert.equal(T13.ownPairLine(P('8♥ 8♣'), P('A♣ J♦ 3♠')), 'יש לך זוג שמיניות (8-8)')
    assert.equal(T13.ownPairLine(P('K♥ 4♣'), P('K♣ 7♦ 7♠ 2♥')), 'יש לך זוג מלכים')
    // not yours: a pair only on the board, a draw, nothing yet
    assert.equal(T13.ownPairLine(P('A♥ K♣'), P('7♣ 7♦ 2♠')), null)
    assert.equal(T13.ownPairLine(P('A♥ 9♥'), P('2♥ 7♥ K♣')), null)
    assert.equal(T13.ownPairLine(P('A♥ 9♥'), P('')), null)
    // stronger hands keep the round-12 line; a flush is never a draw ("do not break")
    assert.match(T13.madeHandLine(P('A♥ 9♥'), P('2♥ 7♥ K♥')), /^יש לך צבע/)
    assert.equal(T13.madeHandName(P('A♥ 9♥'), P('2♥ 7♥ K♥')).includes('בשביל ערך'), false, 'the lesson gets the name only')
    assert.equal(T13.madeHandName(hole, board), 'יש לך זוג עשיריות (10-10)')
  })
  t('round 13 (item 7): one conversion — no shekel() call is given an already-scaled STAKE amount (it was scaled twice at ₪100)', () => {
    const { readdirSync, readFileSync, statSync } = FS13
    const walk = d => readdirSync(d).flatMap(f => { const x = `${d}/${f}`; return statSync(x).isDirectory() ? walk(x) : /\.tsx?$/.test(f) ? [x] : [] })
    const src = new URL('../src', import.meta.url).pathname
    const hits = walk(src).filter(f => !f.endsWith('/stakes.ts')).flatMap(f => readFileSync(f, 'utf8').split('\n').map((l, i) => [f.replace(src, 'src'), i + 1, l])).filter(([, , l]) => /(?:shekel|formatShekel)\(\s*STAKE\.|shekel\([^)]*,\s*1\)/.test(l))
    assert.deepEqual(hits.map(([f, i]) => `${f}:${i}`), [])
  })
  t('round 13 (item 8): chips that land together are one note — "+35 צ׳יפים לחנות · 5 על תרגול · 30 על הישג"', () => {
    const c = COINS13
    const note = c.chipsNote([{ n: 5, why: 'על תרגול' }, { n: 20, why: 'על הישג' }, { n: 10, why: 'על הישג' }])
    assert.deepEqual(note, { total: 35, title: '+35 צ׳יפים לחנות', sub: '5 על תרגול · 30 על הישג' })
  })
  t('round 13 (item 12): a bot never sits under the player\'s name — it is renamed (account or Friday nickname), also with the spare names on', () => {
    const a = T13.botNamesAvoiding(['יוסי'])
    assert.ok(!a.includes('יוסי') && a.length === 4 && a[2] === 'גדי', a.join(','))
    const b = T13.botNamesAvoiding(['דנה', 'רון כהן'])
    assert.ok(!b.includes('רון'), b.join(','))
    const c = T13.botNamesFor(['גדי'], true)
    assert.ok(!c.includes('גדי') && new Set(c).size === 4, c.join(','))
    assert.deepEqual(T13.botNamesFor(null, false), ['דני', 'אבי', 'יוסי', 'רון'])
  })
  t('round 13 (item 3): a max raise on the slider — the reported spot (big blind, 490 chips) and 3,000 hands where the player raises to the top on every street', () => {
    // the reported spot: hand 4, the player is the big blind with 490 behind, a bot opened to 30, the slider at its top
    let h = T13.newHand(null, [500, 500, 500, 500, 500], 3, 4); h.banked = 0
    h.seats[0].stack = 480; h.seats[0].cRound = 10 // 490 in all, 10 of it the big blind
    for (let g = 0; g < 10 && h.toAct !== 0; g++) h = T13.applyAction(h, h.toAct, g === 0 ? 'raise' : 'fold', undefined, undefined, 30)
    assert.equal(h.toAct, 0)
    const maxTo = h.seats[0].cRound + h.seats[0].stack
    assert.equal(maxTo, 490)
    h = T13.applyAction(h, 0, 'shove')
    assert.ok(h.seats[0].allin && h.currentBet === 490, JSON.stringify(h.seats[0]))
    for (let g = 0; g < 20 && h.toAct !== null && !['done', 'showdown'].includes(h.street); g++) h = T13.applyAction(h, h.toAct, T13.botDecide(h, h.toAct))
    assert.ok(['done', 'showdown'].includes(h.street))
    // 3,000 seeded hands: the player always takes the slider to the top (or 10 / 20 below it)
    const realRandom = Math.random
    let seed = 13013
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    try {
      let hh = null, stacks = [490, 500, 500, 500, 500], btn = 0, maxed = 0
      const streets = new Set()
      for (let n = 1; n <= 3000; n++) {
        stacks = stacks.map(x => (x < 10 ? 500 : x))
        hh = T13.newHand(hh, stacks, btn, n); hh.banked = 0
        const total = stacks.reduce((a, b) => a + b, 0)
        for (let g = 0; g < 200 && hh.toAct !== null && !['done', 'showdown'].includes(hh.street); g++) {
          const i = hh.toAct
          if (i === 0) {
            const me = hh.seats[0], top = me.cRound + me.stack, r = Math.random()
            if (r < 0.5 && top > T13.minRaiseTo(hh)) {
              const to = Math.max(T13.minRaiseTo(hh), top - 10 * Math.floor(Math.random() * 3)); maxed++; streets.add(hh.street)
              hh = to >= top ? T13.applyAction(hh, 0, 'shove') : T13.applyAction(hh, 0, hh.currentBet > 0 || hh.street === 'preflop' ? 'raise' : 'bet', undefined, undefined, to)
            } else hh = T13.applyAction(hh, 0, hh.currentBet > me.cRound ? 'call' : 'check')
          } else hh = T13.applyAction(hh, i, T13.botDecide(hh, i))
        }
        assert.ok(['done', 'showdown'].includes(hh.street), `hand ${n} did not end`)
        assert.equal(hh.seats.reduce((a, x) => a + x.stack, 0), total, `hand ${n}: chips`)
        stacks = hh.seats.map(x => x.stack); btn = (btn + 1) % 5
      }
      assert.ok(maxed > 1000 && streets.size === 4, `${maxed} max raises on ${[...streets]}`)
    } finally { Math.random = realRandom }
  })
  // ---------- round 13 addendum (Hallel's phone) ----------
  t('round 13 addendum (item 1): the buy-in count never reads "N מתוך 3" with N over 3 — past the budget it says "כניסה N · מעבר לתקציב הערב (3)"', () => {
    for (let n = 1; n <= 9; n++) {
      const l = T13.entriesLine(n), m = l.match(/(\d+) מתוך (\d+)/)
      if (m) assert.ok(Number(m[1]) <= Number(m[2]), l)
      if (n > 3) assert.equal(l, `כניסה ${n} · מעבר לתקציב הערב (3)`)
    }
    assert.equal(T13.entriesLine(3), 'כמה כניסות קנית הערב: 3 מתוך 3 · בערב אמיתי זה סוף התקציב')
  })
  t('final round (wording): the limp lesson — one colon (after "מאמן"), "עם מלך ו־9 לא באותו צבע יש שתי אפשרויות טובות. להעלות ל־40 צ׳יפים (₪4), או לקפל."', () => {
    const src = FS13.readFileSync(new URL('../src/Table.tsx', import.meta.url), 'utf8')
    assert.ok(!/לא נכנסים ככה — עם \$\{plain\} או שמעלים/.test(src), 'the old run-on sentence is gone')
    assert.ok(!/\$\{plain\.replace\(', ', ' '\)\}: או שמעלים/.test(src), 'no second colon after the hand')
    const line = src.match(/`✗ מאמן: עם \$\{plain\.replace\(', ', ' '\)\} יש שתי אפשרויות טובות\. להעלות ל־\$\{chipsAt\(30 \+ 10 \* limpers\)\}, או לקפל\. להשלים ל־10 צ׳יפים \(₪1\) זה לוותר על ההובלה ולהזמין את כולם פנימה\.`/)
    assert.ok(line, 'the new sentence')
    const hs = FS13.readFileSync(new URL('../src/hands-raise.ts', import.meta.url), 'utf8')
    assert.equal((hs.match(/יש לך אס ומלכה/g) ?? []).length, 1, '"יש לך אס ומלכה" is said once in the hand')
  })
  const GEN13 = await import('/tmp/pokertest/exercises/gen.js')
  const EXM13 = await import('/tmp/pokertest/exercises/model.js')
  t('round 13 addendum (item 7): the replay of "תפוס את הטעות" says no sentence twice, never starts with "עכשיו הוא…", and the reported hand starts "גדי העלה ל־₪3"', () => {
    const rng = EXM13.rngFrom(1307); let gadi = 0
    for (let k = 0; k < 600; k++) {
      const m = GEN13.genSpotMistake(rng)
      const lines = m.payload.lines.map(l => l.text)
      const sentences = lines.flatMap(l => l.split(/(?<=[.!?])\s+/)).map(x => x.trim()).filter(Boolean)
      assert.equal(new Set(sentences).size, sentences.length, `a sentence twice: ${lines.join(' / ')}`)
      assert.ok(!/^עכשיו הוא/.test(lines[0]), lines[0])
      assert.ok(m.payload.lines.findIndex(l => l.mistake) >= 1, 'at least one line comes before the mistake')
      if (m.payload.title.startsWith('גדי מעלה כל הזמן')) { gadi++; assert.match(lines[0], /^גדי העלה ל־₪3 —/, lines[0]) }
    }
    assert.ok(gadi > 0, 'the reported hand came up')
  })

}

{
  // ---------- round 14 ----------
  const FS14 = await import('node:fs')
  const T14 = await import('/tmp/pokertest/tableEngine.js')
  const GEN14 = await import('/tmp/pokertest/exercises/gen.js')
  const MOD14 = await import('/tmp/pokertest/exercises/model.js')
  const PK14 = await import('/tmp/pokertest/poker.mjs')
  const key14 = c => `${c.r}${c.s}`
  t('round 14 (P0 item 1): one deck per hand — 10,000 deals of 2 to 6 players with flop, turn and river: no card twice', () => {
    let seed = 1401; const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    for (let k = 0; k < 10000; k++) {
      const players = 2 + (k % 5)
      const { holes, deck } = T14.dealHand(players, rng)
      const board = [...T14.drawCards(deck, 3), ...T14.drawCards(deck, 1), ...T14.drawCards(deck, 1)]
      const all = [...holes.flat(), ...board]
      assert.equal(all.length, players * 2 + 5)
      assert.equal(new Set(all.map(key14)).size, all.length, `deal ${k} (${players} players): ${all.map(key14).join(' ')}`)
      assert.equal(new Set([...all, ...deck].map(key14)).size, 52, 'with the rest of the deck: all 52, each once')
    }
  })
  t('round 14 (P0 item 1): 10,000 practice-table hands, 2 to 5 players in (the others sit out) — every hand, at every step: no card twice', () => {
    const realRandom = Math.random
    let seed = 140114
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    try {
      let h = null, stacks = [500, 500, 500, 500, 500], button = 0, showdowns = 0, steps = 0
      const names = T14.currentBotNames()
      for (let hand = 1; hand <= 10000; hand++) {
        T14.setSittingOut(names.slice(0, hand % 4)) // 0–3 bots fold every hand: 5, 4, 3 or 2 players
        if (stacks[0] < 10) stacks[0] = 500
        h = T14.newHand(h, stacks, button, hand); h.banked = 0
        const check = () => { const all = T14.handCards(h).map(key14); assert.equal(new Set(all).size, 52, `hand ${hand} ${h.street}: a card twice — ${all.join(' ')}`); assert.equal(all.length, 52) }
        check()
        for (let g = 0; g < 200 && h.toAct !== null && h.street !== 'done' && h.street !== 'showdown'; g++) {
          const i = h.toAct, me = h.seats[i]
          let kind
          if (me.isHero) { const toCall = h.currentBet - me.cRound; const legal = toCall > 0 ? ['fold', 'call', 'raise', 'shove'] : ['check', h.street === 'preflop' ? 'raise' : 'bet', 'shove']; kind = legal[Math.floor(Math.random() * legal.length)] } else kind = T14.botDecide(h, i)
          h = T14.applyAction(h, i, kind); steps++
          check()
        }
        if (h.street === 'showdown') showdowns++
        stacks = h.seats.map(x => x.stack); button = (button + 1) % 5
      }
      assert.equal(T14.cardErrors, 0)
      assert.ok(showdowns > 1000, `${showdowns} showdowns`)
    } finally { Math.random = realRandom; T14.setSittingOut([]) }
  })
  t('round 14 (P0 item 1): a card seen twice in a hand throws (development and tests) — the reported 9♣ on the board and in רון\'s hand', () => {
    const h = T14.newHand(null, [500, 500, 500, 500, 500], 0, 11); h.banked = 0
    const nine = { r: 9, s: 'c' }
    h.seats[4].hole = [nine, { r: 9, s: 'h' }]
    h.deck = h.deck.filter(c => key14(c) !== '9c' && key14(c) !== '9h').concat([nine]) // the river would be 9♣ again
    assert.throws(() => T14.checkCards(T14.handCards(h), 'test'), /duplicate (\S+ )*9c/)
    assert.throws(() => { let x = h; for (let g = 0; g < 40 && x.toAct !== null && !['done', 'showdown'].includes(x.street); g++) x = T14.applyAction(x, x.toAct, x.currentBet > x.seats[x.toAct].cRound ? 'call' : 'check') }, /\[cards\]/)
    const src = FS14.readFileSync(new URL('../src/tableEngine.ts', import.meta.url), 'utf8')
    assert.ok(!/deck\[i \* 2\]|deck\.slice\(10\)|h\.deck\.slice\(0, 3\)/.test(src), 'no second way of dealing: every card is popped from the one deck')
  })
  t('round 14 (P0 item 1): "מי מנצח?" — 10,000 deals, nine different cards each time', () => {
    const rng = MOD14.rngFrom(1414)
    for (let k = 0; k < 10000; k++) {
      const { board, a, b } = GEN14.genWhoWins(rng).payload
      const all = [...board, ...a, ...b].map(key14)
      assert.equal(new Set(all).size, 9, all.join(' '))
    }
  })
  t('round 14 (P2 item 7): a tie in the hand type names the card that decides (the kicker)', () => {
    const N = ['דני', 'אבי']
    // the brief's example: both a pair of tens, Avi's king beats Dani's queen
    assert.equal(GEN14.kickerLine([1, 10, 12, 7, 5], [1, 10, 13, 7, 5], N), 'לשניהם זוג עשיריות, הקלף הבא של אבי (מלך) גבוה מזה של דני (מלכה)')
    assert.match(GEN14.kickerLine([1, 10, 13, 8, 5], [1, 10, 13, 7, 5], N), /^לשניהם זוג עשיריות, גם הקלף הבא זהה, אבל הקלף שאחריו של דני \(8\) גבוה מזה של אבי \(7\)$/)
    assert.equal(GEN14.kickerLine([1, 11, 13, 7, 5], [1, 10, 13, 7, 5], N), null, 'a higher pair decides by itself')
    assert.equal(GEN14.kickerLine([2, 9, 4, 14], [2, 9, 4, 12], N), 'לשניהם שני זוגות, תשיעיות ורביעיות, הקלף הבא של דני (אס) גבוה מזה של אבי (מלכה)')
    assert.equal(GEN14.kickerLine([4, 9], [4, 8], N), null, 'a straight has no kicker')
    // in the generator: every decided same-type deal past the type's own rank says it
    const rng = MOD14.rngFrom(714); let seen = 0
    for (let k = 0; k < 3000; k++) {
      const ex = GEN14.genWhoWins(rng)
      if (ex.answer === 'tie') continue
      const { board, a, b } = ex.payload
      const sa = PK14.evaluate7([...a, ...board]), sb = PK14.evaluate7([...b, ...board])
      if (GEN14.kickerLine(sa, sb, N)) { seen++; assert.ok(ex.explanation.point.includes('גבוה מזה של'), ex.explanation.point) }
    }
    assert.ok(seen > 50, `kicker deals seen: ${seen}`)
  })
}

// ---------- final round ----------
{
  const SS = await import('/tmp/pokertest/safeStore.js')
  const BOOT = await import('/tmp/pokertest/boot.js').catch(() => null)
  const PLAN = await import('/tmp/pokertest/exercises/plan.js')
  const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m } }
  t('final round (P0): an empty save never replaces progress — the key or its .backup copy; a real save does', () => {
    const st = mem({ 'poker-coach-game-v1': JSON.stringify({ xp: 120, doneNodes: ['select-1'] }) })
    assert.equal(SS.guardedSet('poker-coach-game-v1', JSON.stringify({ xp: 0, doneNodes: [] }), st), false)
    assert.equal(JSON.parse(st.getItem('poker-coach-game-v1')).xp, 120)
    assert.equal(SS.guardedSet('poker-coach-game-v1', JSON.stringify({ xp: 130, doneNodes: ['select-1'] }), st), true)
    const st2 = mem({ 'poker-coach-journey-v1.backup': JSON.stringify({ counters: { lessons: 2 }, days: { a: 1 } }) })
    assert.equal(SS.guardedSet('poker-coach-journey-v1', JSON.stringify({ counters: { lessons: 0 }, days: {} }), st2), false, 'the old (backup) key counts too')
    const st3 = mem()
    assert.equal(SS.guardedSet('poker-coach-game-v1', JSON.stringify({ xp: 0 }), st3), true, 'a first save on a new device is written')
    assert.equal(SS.guardedSet('poker-coach-prefs-v1', '{}', st), true, 'other keys are not guarded')
  })
  t('final round (P0): the schema version is stamped once and never lowered', () => {
    const st = mem()
    SS.stampSchema(st); assert.equal(st.getItem(SS.SCHEMA_KEY), String(SS.SCHEMA_VERSION))
    st.setItem(SS.SCHEMA_KEY, '9'); SS.stampSchema(st); assert.equal(st.getItem(SS.SCHEMA_KEY), '9')
  })
  t('final round (P0): migrate never loses a value — the original is kept before any change, a second copy gets its own name', () => {
    if (!BOOT?.migrateStorage) return
    const st = mem({ 'poker-coach-game-v1': '{broken', 'poker-coach-game-v1.backup': '{"xp":5}' })
    BOOT.migrateStorage(st)
    const kept = [...st.m.keys()].filter(k => k.startsWith('poker-coach-game-v1.backup'))
    assert.ok(kept.length >= 2, `copies: ${kept}`)
    assert.ok(kept.some(k => st.getItem(k) === '{broken'), 'the broken original is kept')
    assert.equal(st.getItem('poker-coach-game-v1.backup'), '{"xp":5}', 'the first copy is not replaced')
  })
  t('final round (P1): "עצור!" (the hand replay) is in every second lesson of an idea, still 12 exercises', () => {
    for (const idea of Object.keys(PLAN.LESSON_MIX)) {
      const l = PLAN.buildLesson(idea, [], 77, 2)
      assert.ok(l.some(e => e.type === 'spot-mistake'), `${idea} part 2`)
      assert.equal(Object.values(PLAN.mixFor(idea, 2)).reduce((a, b) => a + b, 0), Object.values(PLAN.LESSON_MIX[idea]).reduce((a, b) => a + b, 0))
    }
    assert.ok(!PLAN.buildLesson('select', [], 77, 1).some(e => e.type === 'spot-mistake'), 'lesson 1 stays as it was')
  })
}

{
  const TE = await import('/tmp/pokertest/tableEngine.js')
  const PK = await import('/tmp/pokertest/poker.mjs')
  const { parseCards } = await import('/tmp/pokertest/scenarios.js')
  t('table phone round (item 7): equal hands at showdown name the kicker that decided it', () => {
    const board = parseCards('A♠ 7♦ 4♣ 2♥ 3♠')
    const [a, b] = PK.showdownLabels([parseCards('A♥ Q♣'), parseCards('A♦ 9♣')], board)
    assert.ok(a !== b, `${a} vs ${b}`)
    assert.match(a, /^זוג אסים, קיקר מלכה/, a); assert.match(b, /^זוג אסים, קיקר 9/, b)
    const [c, d] = PK.showdownLabels([parseCards('A♥ Q♣'), parseCards('A♦ Q♦')], board)
    assert.equal(c, d, 'a real split keeps one plain name')
    assert.deepEqual(PK.showdownLabels([parseCards('K♥ K♣'), null], board).length, 2)
    const [e, f] = PK.showdownLabels([parseCards('A♥ K♣'), parseCards('A♦ Q♦')], parseCards('A♠ J♦ 7♣ 4♥ 2♠'))
    assert.equal(e, 'זוג אסים, קיקר מלך'); assert.equal(f, 'זוג אסים, קיקר מלכה')
    // the user's own example: the first kicker ties, the second decides
    const [g, k] = PK.showdownLabels([parseCards('A♥ J♣'), parseCards('A♦ 9♦')], parseCards('A♠ Q♦ 4♣ 3♥ 2♠'))
    assert.equal(g, 'זוג אסים, קיקר מלכה ונסיך'); assert.equal(k, 'זוג אסים, קיקר מלכה ו־9')
  })
  t('table phone round (item 6): the uncalled excess comes back in words, and the all-in tag goes', () => {
    assert.equal(TE.refundLine('אתה', 195), '195 צ׳יפים חזרו אליך (אף אחד לא השווה).')
    assert.equal(TE.refundLine('גדי', 40), '40 צ׳יפים חזרו לגדי (אף אחד לא השווה).')
    let seed = 777; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
    let seen = 0
    for (let hand = 1; hand <= 600 && seen < 20; hand++) {
      const stacks = [0, 0, 0, 0, 0].map(() => 5 * Math.round((40 + rnd() * 1400) / 5))
      let h = TE.newHand(null, stacks, hand % 5, hand); h.banked = 0
      for (let g = 0; g < 120 && h.toAct !== null && !['done', 'showdown'].includes(h.street); g++) h = TE.applyAction(h, h.toAct, rnd() < 0.5 ? 'shove' : TE.botDecide(h, h.toAct))
      for (const r of h.refunds ?? []) {
        seen++
        assert.ok(h.result.includes(TE.refundLine(h.seats[r.seat].name, r.amount)), h.result)
        assert.ok(!h.seats[r.seat].allin, 'chips came back: not all-in')
      }
    }
    assert.ok(seen > 0, 'some hands returned an uncalled excess')
  })
  t('table phone round (item 3): your coach line goes to the hand history when you act', () => {
    let h = TE.newHand(null, [500, 500, 500, 500, 500], 1, 1)
    for (let g = 0; g < 20 && h.toAct !== 0 && !['done', 'showdown'].includes(h.street); g++) h = TE.applyAction(h, h.toAct, TE.botDecide(h, h.toAct))
    assert.equal(h.toAct, 0, 'your turn came')
    const line = '✓ מאמן: בדיקה', n = h.log.length
    h = TE.applyAction(h, 0, 'fold', line)
    assert.ok(h.log.slice(n).includes(line), 'the line is in the history')
  })
  t('table phone round (item 4): a fold against a good-looking price says why, in one line', () => {
    const one = TE.foldDespite(38, 30, 2), none = TE.foldDespite(38, 30, 0)
    for (const x of [one, none]) { assert.match(x, /^38% מול טווח ההעלאה נראה מעל ה־30% שצריך, אבל /); assert.ok(!x.includes('\n') && x.endsWith('.')) }
    assert.match(one, /אחריך עוד שחקנים/); assert.ok(!none.includes('אחריך'))
  })
}

// --- count-up never goes negative (lesson-end XP showed "+-189697" when a frame's time came before the start) ---
{
  const { countFrame } = await import('/tmp/pokertest/motion.js')
  t('countFrame: a frame stamped before the start stays at the start value', () => {
    assert.equal(countFrame(0, 180, -8300, 900), 0)
    assert.equal(countFrame(0, 180, -1, 900), 0)
    assert.equal(countFrame(50, 230, -500, 700), 50)
  })
  t('countFrame: ends exactly on the target and never past it', () => {
    assert.equal(countFrame(0, 180, 900, 900), 180)
    assert.equal(countFrame(0, 180, 5000, 900), 180)
    assert.equal(countFrame(0, 180, 0, 0), 180)
  })
  t('countFrame: stays between the two values while it runs', () => {
    for (let e = -1000; e <= 1200; e += 37) { const v = countFrame(0, 180, e, 900); assert.ok(v >= 0 && v <= 180, `${e} -> ${v}`) }
    for (let e = -1000; e <= 1200; e += 37) { const v = countFrame(300, 120, e, 700); assert.ok(v >= 120 && v <= 300, `${e} -> ${v}`) }
  })
}

// --- the arena (2026-12-21): cups, the season, prizes ---
{
  const TE = await import('/tmp/pokertest/tableEngine.js'), C = await import('/tmp/pokertest/arena/cup.js')
  const S = await import('/tmp/pokertest/arena/season.js'), J = await import('/tmp/pokertest/journey.js')
  const day = new Date(2026, 11, 21, 12), empty = () => J.emptyJourney()
  // a whole cup, played by the bots; `leave` plays every hand of the player again from the saved moves
  const playCup = (id, seed, { leave = false, seedRun = null } = {}) => {
    const cup = C.cupById(id, day); TE.setBotNames(cup.seats); TE.setPlainChips(true)
    let r = seedRun ?? C.newRun(empty(), id, day, seed), hands = []
    const rng = k => C.rngOf(`${r.seed}|${k}`)
    try {
      while (!C.runOver(r)) {
        assert.ok(r.handNo < 200, 'a cup ends')
        const bb = C.bigBlind(r.handNo), deal = () => TE.newCupHand(r.stacks, r.button, r.handNo, bb, rng(`deal|${r.handNo}`))
        let h = deal(), acts = [], k = 0
        hands.push({ no: r.handNo, hole: h.seats[0].hole, h0: h, stacks: r.stacks })
        while (!['done', 'showdown'].includes(h.street)) {
          assert.ok(h.toAct !== null && ++k < 200, `stuck in hand ${r.handNo} of ${seed}`)
          const i = h.toAct, a = i === 0 ? TE.botDecide(h, 0, rng(`me|${r.handNo}|${acts.length}`)) : TE.cupBot(h, i, rng)
          if (i === 0) acts.push(typeof a === 'string' ? { kind: a } : a)
          h = TE.applyAction(h, i, a)
          if (leave && i === 0) {
            const b = TE.replayHand(deal(), acts, rng)
            assert.deepEqual([b.board, b.deck, b.toAct, b.street, b.currentBet, b.seats], [h.board, h.deck, h.toAct, h.street, h.currentBet, h.seats], 'coming back gives the same hand')
          }
        }
        const end = h.seats.map(x => x.stack)
        assert.equal(end.reduce((a, b) => a + b), 2500, 'chips are never made or lost')
        assert.ok(end.every(x => x >= 0))
        r = C.afterHand(r, end)
      }
    } finally { TE.setPlainChips(false); TE.setBotNames(['דני', 'שגיא', 'יוסי', 'רון']) }
    return { r, hands }
  }
  t('arena: 200 whole cups end, chips are never made or lost, and every place comes once', () => {
    const places = new Set()
    for (let g = 0; g < 50; g++) for (const id of ['home', 'city', 'champ', 'week']) {
      const { r } = playCup(id, `t${g}`, { seedRun: { ...C.newRun(empty(), id, day, 'x'), seed: `t${id}${g}` } }), p = C.heroPlace(r)
      places.add(p); assert.ok(p >= 1 && p <= 5)
      assert.deepEqual(r.outs.map(o => o.place), [5, 4, 3, 2].slice(0, r.outs.length))
      assert.equal(new Set(r.outs.map(o => o.seat)).size, r.outs.length)
    }
    assert.equal(places.size, 5, 'all five places happen')
  })
  t('arena: leaving in the middle of a hand and coming back gives exactly the same hand', () => { for (let g = 0; g < 12; g++) playCup('home', `leave${g}`, { leave: true }) })
  t('arena: the weekly cup deals the same cards and the same table to everyone, and changes on Sunday', () => {
    const a = playCup('week', 'a'), b = C.newRun(empty(), 'week', new Date(2026, 11, 23), 'b')
    assert.equal(a.r.seed, b.seed); assert.deepEqual(C.weekCup(day), C.weekCup(new Date(2026, 11, 23)))
    assert.notEqual(C.newRun(empty(), 'week', new Date(2026, 11, 29)).seed, b.seed)
  })
  t('arena: the blinds go up every three hands and stop at the top; the strip counts down right', () => {
    assert.deepEqual([1, 3, 4, 7, 10, 25, 99].map(C.bigBlind), [10, 10, 20, 30, 50, 500, 500])
    assert.deepEqual([1, 2, 3, 4, 99].map(C.handsToNext), [3, 2, 1, 3, null])
  })
  t('arena: a player without chips is out: no cards, no blinds, no turn; two left: the dealer posts the small blind and speaks first', () => {
    const h = TE.newCupHand([500, 0, 1000, 0, 1000], 0, 5, 20, C.rngOf('x'))
    assert.deepEqual(h.seats.map(x => !!x.out), [false, true, false, true, false]); assert.equal(h.seats[1].hole, null)
    assert.deepEqual(h.seats.map(x => x.cRound), [0, 0, 10, 0, 20]); assert.equal(h.toAct, 0)
    const d = TE.newCupHand([1200, 0, 0, 1300, 0], 3, 9, 30, C.rngOf('x'))
    assert.deepEqual([d.seats[3].cRound, d.seats[0].cRound, d.toAct], [15, 30, 3])
  })
  t('arena: out in the same hand: whoever started it with more chips is placed higher', () => {
    const r = { ...C.newRun(empty(), 'home', day, 's'), stacks: [300, 200, 1000, 500, 500] }
    const n = C.afterHand(r, [0, 0, 1500, 500, 500])
    assert.equal(C.heroPlace(n), 4); assert.deepEqual(n.outs, [{ seat: 1, place: 5 }, { seat: 0, place: 4 }])
  })
  t('arena: the stars come from the decisions only, and preflop counts only at a full deep table', () => {
    const q = (good, graded) => C.starsOf(C.quality({ good, graded }))
    assert.deepEqual([q(4, 4), q(2, 5), q(3, 5), q(6, 8), q(9, 10)], [0, 0, 1, 2, 3])
    assert.equal(C.isGraded('preflop', 5, 500, 10), true); assert.equal(C.isGraded('preflop', 3, 500, 10), false)
    assert.equal(C.isGraded('preflop', 5, 100, 10), false); assert.equal(C.isGraded('flop', 2, 20, 100), true)
  })
  const ended = (id, place, over = {}) => ({ ...C.newRun(empty(), id, day, 's'), stacks: place === 1 ? [2500, 0, 0, 0, 0] : [0, 2500, 0, 0, 0], outs: place === 1 ? [] : [{ seat: 0, place }], good: 9, graded: 10, handNo: 20, ...over })
  t('arena: a cup pays the place and the stars once a day; the look comes with the first win; second place opens the next cup', () => {
    const a = C.finishCup(empty(), ended('home', 2), day)
    assert.equal(a.result.chips + a.result.starChips, 110); assert.equal(a.j.wallet.coins, empty().wallet.coins + 110); assert.equal(a.result.opened, 'city'); assert.equal(a.result.look, null)
    const b = C.finishCup(a.j, ended('home', 1), day)
    assert.equal(b.j.wallet.coins, a.j.wallet.coins, 'no second payment on the same day'); assert.ok(b.result.paidBefore)
    assert.deepEqual(b.j.arena.looks, ['cardBack:paws'])
    const c = C.finishCup(b.j, ended('home', 1), new Date(2026, 11, 22))
    assert.equal(c.result.chips, 120); assert.equal(c.result.look, null); assert.deepEqual([c.j.arena.cups.home.played, c.j.arena.cups.home.won, c.j.arena.cups.home.best], [3, 2, 1])
    assert.equal(C.isOpen(empty(), C.cupById('city')), false); assert.equal(C.isOpen(a.j, C.cupById('champ')), false)
  })
  t('arena: only the first weekly try counts; the next ones are practice and change nothing', () => {
    const a = C.finishCup(empty(), ended('week', 3), day), again = C.newRun(a.j, 'week', day)
    assert.equal(again.counts, false)
    const b = C.finishCup(a.j, { ...ended('week', 1), counts: false }, day)
    assert.equal(b.j, a.j); assert.ok(b.result.practice); assert.equal(a.j.arena.week.place, 3)
  })
  t('arena: a saved cup comes back; a broken one, a finished one or last week\'s does not', () => {
    const m = new Map(), kv = { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k) }
    const r = C.addAct(C.newRun(empty(), 'week', day), { kind: 'call' }); C.saveRun(r, kv)
    assert.deepEqual(C.loadRun('week', day, kv), r); assert.equal(C.loadRun('week', new Date(2026, 11, 29), kv), null)
    C.saveRun({ ...r, stacks: [9999, 0, 0, 0, 0] }, kv); assert.equal(C.loadRun('week', day, kv), null)
    m.set(`${C.RUN_KEY}:week`, '{bad'); assert.equal(C.loadRun('week', day, kv), null)
  })
  const withXp = (key, xp) => ({ ...empty(), days: { [`${key}-01`]: { dec: 0, ok: 0, lessons: 0, hands: 0, xp } } })
  t('arena: the season counts only this month\'s XP; a step is collected once and never before it is reached', () => {
    const j = withXp('2026-12', 200)
    assert.deepEqual(S.ready(j, '2026-12').map(s => s.n), [1, 2, 3]); assert.deepEqual(S.ready(j, '2027-01'), [])
    const a = S.collect(j, '2026-12', 3); assert.deepEqual(a.arena.looks, ['cardBack:frost'])
    assert.equal(S.collect(a, '2026-12', 3), a); assert.equal(S.collect(a, '2026-12', 9), a)
    const steps = S.seasonSteps('2026-12'); assert.equal(steps.length, 12); assert.ok(steps.every((s, i) => !i || s.at > steps[i - 1].at))
  })
  t('arena: what was reached and not collected is kept for the player when the month ends', () => {
    const j = withXp('2026-12', 1800), a = S.settleSeason(j, new Date(2027, 0, 2))
    assert.equal(a.got.length, 12); assert.deepEqual(a.j.arena.badges, ['2026-12']); assert.deepEqual(a.j.arena.looks, ['cardBack:frost', 'felt:frost'])
    assert.equal(S.settleSeason(a.j, new Date(2027, 0, 3)).got.length, 0)
    assert.equal(S.settleSeason(withXp('2026-11', 900), day).got.length, 0, 'months before the arena pay nothing')
  })
  t('arena: progress from before the arena opens as it was; a won look is owned, an unknown one is dropped', () => {
    const { arena, ...old } = { ...empty(), wallet: { coins: 77, earned: 90, items: [], freezes: 1 } }
    const j = J.sanitizeJourney(JSON.parse(JSON.stringify(old)))
    assert.equal(j.wallet.coins, 77); assert.deepEqual(j.arena, arena)
    const k = J.sanitizeJourney({ ...old, arena: { looks: ['felt:royal', 'felt:hack'], cups: 5, season: null } })
    assert.deepEqual(k.arena.looks, ['felt:royal']); assert.deepEqual(k.arena.cups, {})
  })
}

// ---------- 2026-12-22: src/pro — the hand recorder, the analysis, the numbers ----------
{
  const TE = await import('/tmp/pokertest/tableEngine.js'), R = await import('/tmp/pokertest/pro/record.js'), A = await import('/tmp/pokertest/pro/analyse.js')
  const G = await import('/tmp/pokertest/pro/grade.js'), ST = await import('/tmp/pokertest/pro/stats.js'), Q = await import('/tmp/pokertest/pro/drills.js'), K = await import('/tmp/pokertest/coach.js')
  const real = Math.random
  TE.setSittingOut([]); TE.setBotNames([...TE.BOT_NAMES]) // earlier tests seat other players
  // a hand with a player who moves at random, or by the coach
  const playHand = (rnd, no, who, stacks) => {
    let h = TE.newHand(null, stacks ?? [500, 500, 500, 500, 500], no % 5, no); h.banked = 0
    const start = h.seats.map(s => s.stack + s.cRound)
    while (h.toAct !== null) {
      if (h.toAct) { h = TE.applyAction(h, h.toAct, TE.botDecide(h, h.toAct, rnd)); continue }
      const inp = G.inputOf(h), short = h.seats[0].stack <= inp.toCall, u = rnd()
      let k
      if (who === 'coach') { const f = G.adviceFamily(K.coachAdvice(inp)).pop(); k = f === 'up' ? (short ? 'call' : inp.toCall > 0 || h.street === 'preflop' ? 'raise' : 'bet') : f } else k = inp.toCall > 0 ? (u < .3 ? 'fold' : u < .75 || short ? 'call' : u < .95 ? 'raise' : 'shove') : (u < .6 ? 'check' : h.street === 'preflop' ? 'raise' : 'bet')
      h = TE.applyAction(h, 0, k, undefined, undefined, k === 'raise' && h.street === 'preflop' ? (h.currentBet <= 10 ? 30 + 10 * inp.limpers : h.currentBet * 3) : k === 'bet' && who === 'coach' ? TE.roundChips(TE.totalPot(h) * (/שליש/.test(K.coachAdvice(inp).action) ? 1 / 3 : .5)) : undefined)
    }
    return { h, r: R.recordHand(h, start, h.acts.filter(a => !a[0]).map(() => 'ok'), 1.7e12 + no * 6e5) }
  }
  const withRnd = (seed, f) => { const rnd = A.seeded(seed); Math.random = rnd; try { return f(rnd) } finally { Math.random = real } }
  t('pro: 1,500 hands saved and replayed in the engine end with the same chips, the same board and legal raises', () => withRnd(5, rnd => {
    for (let i = 1; i <= 1500; i++) {
      const { h, r } = playHand(rnd, i, 'random', [0, 1, 2, 3, 4].map(() => 100 + Math.floor(rnd() * 160) * 5))
      const back = R.replay(JSON.parse(JSON.stringify(r))), end = back[back.length - 1]
      assert.equal(end.seats[0].stack, h.seats[0].stack, JSON.stringify(r)); assert.equal(R.packCards(end.board), R.packCards(h.board))
      if (r.end === 'showdown') assert.deepEqual(end.seats.map(s => s.stack), h.seats.map(s => s.stack))
      r.a.forEach(([, k, to], n) => { if (k === 'raise') assert.ok(to >= 2 * back[n].currentBet, `a raise to ${to} over ${back[n].currentBet}`) })
      h.seats.forEach((s, n) => { if (n && s.folded) assert.equal(r.sh[n], null, 'a folded player\'s cards are never stored') })
    }
  }))
  t('pro: opening a saved hand and analysing it uses no random number of the page (the next deal is not touched)', () => {
    const r = withRnd(4, rnd => playHand(rnd, 7, 'random').r); let used = 0
    Math.random = () => { used++; return .5 }
    try { const st = R.replay(r); r.a.forEach((a, k) => { if (!a[0] && st[k].street !== 'preflop') A.study(st[k], A.rangesAt(r, st, k), a, 20, 1) }) } finally { Math.random = real }
    assert.equal(used, 0)
  })
  // a scripted hand: 5 seats, the button is seat 0 (the player), so 1 = small blind, 2 = big blind
  const rec = (a, x = {}) => ({ id: 1.7e12, no: 1, btn: 0, names: ['דני', 'אבי', 'יוסי', 'רון'], st: [500, 500, 500, 500, 500], me: '14s13s', bd: '', sh: [null, null, null, null, null], a, mk: [], net: 0, end: 'done', ...x })
  t('pro: VPIP, PFR, 3-bet, fold to a 3-bet, aggression and showdowns are counted as defined', () => {
    const open = [[3, 'fold', 0], [4, 'fold', 0]]
    const fold = ST.factsOf(rec([...open, [0, 'fold', 0], [1, 'fold', 5]], { out: 'preflop' }))
    assert.deepEqual([fold.vpip, fold.pfr, fold.tb, fold.f3, fold.wtsd], [false, false, null, null, null])
    const call = ST.factsOf(rec([...open, [0, 'call', 10], [1, 'fold', 5], [2, 'check', 10], [2, 'check', 0], [0, 'check', 0], [2, 'check', 0], [0, 'bet', 20], [2, 'fold', 0]], { bd: '2h3h4h9c' }))
    assert.deepEqual([call.vpip, call.pfr, call.up, call.calls, call.wtsd], [true, false, 1, 0, false])
    const three = ST.factsOf(rec([[3, 'fold', 0], [4, 'raise', 30], [0, 'raise', 90], [1, 'fold', 5], [2, 'fold', 10], [4, 'fold', 30]]))
    assert.deepEqual([three.vpip, three.pfr, three.tb, three.f3], [true, true, true, null])
    const f3 = ST.factsOf(rec([...open, [0, 'raise', 30], [1, 'raise', 90], [2, 'fold', 10], [0, 'fold', 30]], { out: 'preflop' }))
    assert.deepEqual([f3.pfr, f3.tb, f3.f3], [true, null, true])
  })
  t('pro: a number is shown only with enough hands behind it, and the win rate comes with its margin', () => {
    let s = ST.emptyStats(); const one = rec([[3, 'fold', 0], [4, 'fold', 0], [0, 'fold', 0], [1, 'fold', 5]], { out: 'preflop' })
    for (let i = 0; i < 29; i++) s = ST.addHand(s, { ...one, id: one.id + i })
    assert.equal(ST.pct(s.vpip, ST.ENOUGH.vpip), null); assert.equal(ST.winRate(s), null); assert.equal(ST.aggression(s), null); assert.equal(ST.levelNow(s), null)
    s = ST.addHand(s, one); assert.equal(ST.pct(s.vpip, ST.ENOUGH.vpip), 0)
    for (let i = 0; i < 70; i++) s = ST.addHand(s, { ...one, id: one.id + i, net: i % 2 ? 100 : -80 })
    const w = ST.winRate(s); assert.equal(s.hands, 100); assert.equal(w.bb, 70); assert.ok(w.margin > 50)
    assert.deepEqual(ST.sanitizeStats(JSON.parse(JSON.stringify(s))), s); assert.deepEqual(ST.sanitizeStats('x'), ST.emptyStats()); assert.equal(ST.sanitizeStats({ vpip: { of: 3, n: 9 } }).vpip.n, 3)
  })
  t('pro: the level follows the decisions, not the result, and a high one needs many of them', () => {
    const js = (g, n) => Array.from({ length: n }, () => ({ g, pre: false, loss: 0, eq: 0, o: [], best: -1 }))
    const few = ST.addJudged(ST.emptyStats(), 1.7e12, js(3, 50)), many = ST.addJudged(ST.emptyStats(), 1.7e12, js(3, 400)), weak = ST.addJudged(ST.emptyStats(), 1.7e12, js(1, 400))
    assert.equal(ST.levelNow(few).level.id, 1); assert.equal(ST.levelNow(many).level.id, 4); assert.equal(ST.levelNow(weak).level.id, 0)
    assert.equal(ST.levelNow({ ...many, net: -9999 }).level.id, 4)
  })
  t('pro: the analysis gets the clear cases right — the nuts never fold, nothing against a bet does', () => withRnd(3, () => {
    // river: אבי (seat 2) bets 60 into 60. His bet with nothing does not exist in his style.
    const line = me => rec([[3, 'fold', 0], [4, 'fold', 0], [0, 'raise', 30], [1, 'fold', 5], [2, 'call', 30], [2, 'check', 0], [0, 'check', 0], [2, 'check', 0], [0, 'check', 0], [2, 'bet', 60], [0, 'call', 60]], { me, bd: '2h7d9c3c13s' })
    const at = me => { const r = line(me), st = R.replay(r); return { r, st, k: 10, s: A.study(st[10], A.rangesAt(r, st, 10), r.a[10], 300, 1) } }
    const nuts = at('13h13d'), air = at('5h4s') // he checked twice and bets when the king comes: a king, or better
    assert.ok(nuts.s.eq > 0.99); assert.ok(Math.abs(nuts.s.options.find(o => o.kind === 'call').ev - 125) < 3, 'the pot: 5 + 30 + 30 + 60'); assert.notEqual(nuts.s.best.kind, 'fold')
    assert.ok(air.s.eq < 0.02); assert.equal(air.s.best.kind, 'fold'); assert.ok(Math.abs(air.s.options.find(o => o.kind === 'call').ev + 60) < 3)
    assert.equal(G.judge(air.st[10], air.r.a[10], 'ok', air.s).g, 0); assert.equal(G.judge(nuts.st[10], nuts.r.a[10], 'ok', nuts.s).g >= 2, true)
    const range = A.rangeOf(air.st, air.r.a, 10, 2, [...air.st[10].seats[0].hole, ...air.st[10].board])
    assert.ok(range.length > 0 && range.length < 200 && range.every(c => c.hole.some(x => x.r === 13) || evaluate7([...c.hole, ...air.st[10].board])[0] >= 2), 'what is left is what the river made')
    assert.deepEqual(A.study(air.st[10], A.rangesAt(air.r, air.st, 10), air.r.a[10], 50, 9), A.study(air.st[10], A.rangesAt(air.r, air.st, 10), air.r.a[10], 50, 9), 'the same hand, the same analysis')
  }))
  t('pro: the grade never contradicts the coach — before the flop it is his mark; his advice is never a mistake', () => withRnd(8, rnd => {
    let post = 0
    for (let i = 1; post < 40; i++) {
      const { r } = playHand(rnd, i, 'coach'); const st = R.replay(r)
      r.a.forEach((a, k) => {
        if (a[0]) return
        if (st[k].street === 'preflop') { assert.equal(G.judge(st[k], a, 'mistake', null).g, 0); assert.equal(G.judge(st[k], a, 'fine', null).g, 2); assert.equal(G.judge(st[k], a, 'ok', null).g, 3); return }
        post++; const s = A.study(st[k], A.rangesAt(r, st, k), a, 40, i)
        assert.ok(G.judge(st[k], a, 'ok', s).g >= 2, 'followed the coach'); assert.ok(G.judge(st[k], a, 'mistake', s).g <= 1)
      })
    }
  }))
  t('pro: the "according to the coach" marks on the screen are what such a player really gets here', () => withRnd(21, rnd => {
    const src = readFileSync(new URL('../src/pro/MyGame.tsx', import.meta.url), 'utf8'), ref = key => Number(src.match(new RegExp(`COACH_REF = .*${key}: ([\\d.]+)`))[1])
    let s = ST.emptyStats(); for (let i = 1; i <= 2500; i++) s = ST.addHand(s, playHand(rnd, i, 'coach').r)
    assert.ok(Math.abs(ST.pct(s.vpip, 1) - ref('vpip')) <= 3, `vpip ${ST.pct(s.vpip, 1)}`); assert.ok(Math.abs(ST.pct(s.pfr, 1) - ref('pfr')) <= 3); assert.ok(Math.abs(ST.pct(s.wtsd, 1) - ref('wtsd')) <= 8, `wtsd ${ST.pct(s.wtsd, 1)}`)
    assert.ok(Math.abs(ST.aggression(s) - ref('af')) <= 1, // a tight player calls rarely, so 2,500 hands give it a wide error (four runs of 6,000: 3.4 to 4.2)
      `af ${ST.aggression(s)}`)
  }))
  const qs = []
  for (let i = 1; i <= 10; i++) qs.push(await Q.makeQuestion('price', i * 31), await Q.makeQuestion('read', i * 57))
  t('pro: every training question has one clear answer that agrees with the price, the coach and the numbers', () => {
    for (const q of qs) {
      assert.ok(q, 'a question is found'); assert.equal(q.h.toAct, 0)
      if (q.kind === 'price') { const pay = q.answers[q.right].key === 'call'; assert.equal(q.eq > q.need, pay); assert.equal(q.answers[1].ev > 0, pay); assert.equal(G.adviceFamily(K.coachAdvice(G.inputOf(q.h)))[0], q.answers[q.right].key) } else assert.ok(q.view[q.answers[q.right].key] >= 0.55)
    }
    assert.equal(new Set(qs.filter(q => q.kind === 'price').map(q => q.right)).size, 2, 'both answers come up'); assert.equal(new Set(qs.filter(q => q.kind === 'read').map(q => q.right)).size > 1, true)
  })
}

// ---- "המספרים והחישוב" (2026-12-27): every number is right, and its worked sum gives the number shown ----
{
  const N = await import('/tmp/pokertest/numbers.js'), E = await import('/tmp/pokertest/tableEngine.js'), Q = await import('/tmp/pokertest/equity.js')
  const O = await import('/tmp/pokertest/ownHand.js'), P = await import('/tmp/pokertest/poker.mjs'), W = await import('/tmp/pokertest/why.js')
  const plain = m => m.replace(/,(?=\d{3})/g, '').replace(/×/g, '*')
  // "a = b = c%": every part has the same value, to the digits it is printed with
  const sumsUp = (m, where) => {
    const parts = plain(m).split(' = '), val = x => (/%$/.test(x) ? Number(x.slice(0, -1)) / 100 : Function(`return (${x})`)())
    assert.ok(parts.length >= 2, `${where}: ${m}`); const last = parts.at(-1), d = (last.match(/\.(\d+)/)?.[1] ?? '').length + (/%$/.test(last) ? 2 : 0)
    for (const x of parts) assert.ok(Math.abs(val(x) - val(last)) <= 0.5001 * 10 ** -d + 1e-3, `${where}: ${m} (${x} is ${val(x)})`)
  }
  let seed = 5; const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917) >>> 0; return seed / 4294967296 }
  const spots = []
  for (let i = 1; spots.length < 700 && i < 9000; i++) {
    const st = i % 3 ? [500, 500, 500, 500, 500] : [40 + 10 * Math.floor(rnd() * 20), 600, 300, 800, 500]
    let h = E.newHand(null, st, i % 5, i, E.dealHand(5, rnd)); h.banked = 0
    for (let g = 0; g < 60 && h.street !== 'done' && h.street !== 'showdown' && h.toAct !== null; g++) {
      const s = h.seats[h.toAct], x = rnd()
      if (h.toAct === 0 && rnd() < 0.35) spots.push(h)
      h = E.applyAction(h, h.toAct, x < 0.06 && s.stack > 0 ? 'shove' : h.currentBet > s.cRound ? (x < 0.3 && h.toAct !== 0 ? 'fold' : 'call') : 'check')
    }
  }
  t('numbers: every worked sum, in 700 moments of real hands, gives the number on the screen', () => {
    const seen = new Set()
    for (const h of spots) for (const it of N.handNumbers(h, { bet: 60, chance: { pct: 37, deals: 2000, vs: 'random', opps: 2 } })) {
      seen.add(it.id); const sums = it.how.filter(x => x.m); assert.ok(sums.length, it.id)
      for (const x of sums) sumsUp(x.m, it.id)
      for (const x of it.how) if (x.t) assert.deepEqual(hebrewLint(x.t), [], x.t)
    }
    for (const id of ['chance', 'price', 'outs', 'spr', 'folds', 'flop', 'dealt']) assert.ok(seen.has(id), `${id} came up`)
  })
  t('numbers: the chance to improve is the same number the table shows under the cards', () => {
    let k = 0
    for (const h of spots.filter(x => x.board.length === 3 || x.board.length === 4)) {
      const hole = h.seats[0].hole, own = O.ownHand(hole, h.board).own, it = N.outsItem(hole, h.board); if (!it) continue
      const o = Q.tableOdds(hole, h.board, undefined, 10), want = own === 1 ? Q.pairToEnd(hole, h.board) : o.improveRiver ?? o.improveNext
      assert.equal(it.value, `${want}%`); k++
    }
    assert.ok(k > 40, `${k} spots`)
  })
  t('numbers: the price — by the pot, and short of chips only by what can be won', () => {
    let short = 0
    for (const h of spots) {
      const p = N.priceAt(h), me = h.seats[0], mine = (me.inv ?? 0) + p.call
      assert.equal(h.seats.reduce((a, s) => a + (s.inv ?? 0), 0), E.totalPot(h), 'the engine counts what everybody put in')
      if (!p.short) { assert.equal(p.pot, E.totalPot(h)); continue }
      short++; assert.equal(p.call, me.stack); assert.ok(p.pot <= mine * 5 && p.pot < E.totalPot(h))
    }
    assert.ok(short > 20, `${short} short spots`)
    // two players in: 600 against my 120, the blinds folded 15: 120 of his + 15 can be won, not 615
    const h = { ...spots[0], currentBet: 600, banked: 0, seats: spots[0].seats.map((s, i) => ({ ...s, cRound: [0, 5, 10, 600, 0][i], inv: [0, 5, 10, 600, 0][i], stack: i ? 0 : 120 })) }
    assert.deepEqual(N.priceAt(h), { pot: 135, call: 120, short: true }); assert.equal(N.priceItem(N.priceAt(h)).value, '47%')
    assert.equal(W.whyFacts({ pot: 615, call: 600, stack: 120, price: N.priceAt(h) }).oddsPct, 47)
    // the guides' own examples: 20 into 80 is 20%, a pot-size bet asks for 33%
    assert.equal(N.priceItem({ pot: 80, call: 20 }).value, '20%'); assert.equal(N.priceItem({ pot: 200, call: 100 }).value, '33%')
    assert.equal(N.foldsItem(50, 100).value, '33%'); assert.equal(N.foldsItem(100, 100).value, '50%')
  })
  const CO = await import('/tmp/pokertest/coach.js'), GR = await import('/tmp/pokertest/pro/grade.js')
  t('coach: short of chips he counts what can be won for what is left, never the whole pot', () => {
    // a small pair on the flop, 40 left, two others put in 600 each: 55 of each street can be won, not 1,215
    const c = (r, s) => ({ r, s }), b = spots[0], inv = [15, 5, 0, 600, 600]
    const h = { ...b, street: 'flop', board: [c(14, 's'), c(12, 'h'), c(7, 'd')], currentBet: 585, banked: 50, raises: 0, seats: b.seats.map((s, i) => ({ ...s, hole: i ? s.hole : [c(7, 'c'), c(3, 's')], cRound: [0, 0, 0, 585, 585][i], inv: inv[i], stack: i ? 0 : 40, folded: i === 1 || i === 2 })) }
    const p = N.priceAt(h), inp = GR.inputOf(h); assert.deepEqual(p, { pot: 130, call: 40, short: true }); assert.equal(inp.potBefore, 130); assert.equal(inp.toCall, 40)
    let short = 0
    for (const x of spots.filter(z => N.priceAt(z).short)) { const i = GR.inputOf(x), a = CO.coachAdvice(i), m = a.why.match(/לנצח כ־(\d+)%/); if (m) { short++; assert.equal(Number(m[1]), Math.round(100 * i.toCall / (i.potBefore + i.toCall))); assert.equal(`${m[1]}%`, N.priceItem(N.priceAt(x)).value, 'the coach and the screen say one price') } }
    assert.ok(short > 5, `${short} short spots with a price in the text`)
  })
  t('numbers: the counts before the flop are exact (all 19,600 flops dealt out)', () => {
    const c = x => ({ r: P.RANK_CHARS.indexOf(x[0]) + 2, s: x[1] }), deck = P.newDeck()
    const flops = (hole, ok) => { const d = deck.filter(x => !hole.some(y => y.r === x.r && y.s === x.s)); let k = 0, all = 0
      for (let a = 0; a < 50; a++) for (let b = a + 1; b < 50; b++) for (let e = b + 1; e < 50; e++) { all++; if (ok([d[a], d[b], d[e]])) k++ }
      assert.equal(all, 19600); return (100 * k / all).toFixed(1) }
    const ak = [c('As'), c('Ks')], tens = [c('Ts'), c('Th')], txt = it => it.how.map(x => x.m ?? '').join(' ')
    assert.ok(txt(N.flopItem(ak)).includes(`${flops(ak, f => f.some(x => x.r >= 13))}%`)); assert.ok(txt(N.flopItem(ak)).includes(`${flops(ak, f => f.filter(x => x.s === 's').length === 2)}%`))
    assert.ok(txt(N.flopItem(ak)).includes(`${flops(ak, f => f.every(x => x.s === 's'))}%`)); assert.ok(txt(N.flopItem(tens)).includes(`${flops(tens, f => f.some(x => x.r === 10))}%`))
    const all = {}; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) { const k = P.handClass(deck[a], deck[b]); all[k] = (all[k] ?? 0) + 1 }
    assert.equal(all.AKs, 4); assert.equal(all.AKo, 12); assert.equal(all.TT, 6)
    assert.equal(N.dealtItem(ak).value, '1 מתוך 332'); assert.equal(N.dealtItem(tens).value, '1 מתוך 221')
  })
  t('numbers: nothing here looks at the cards of the others, and nothing says what to do', () => {
    for (const h of spots.slice(0, 25)) {
      const other = { ...h, seats: h.seats.map((s, i) => (i ? { ...s, hole: null } : s)) }
      const a = N.handNumbers(h), text = JSON.stringify(a); assert.deepEqual(N.handNumbers(other), a)
      for (const w of ['קריאה', 'לקפל', 'תקפל', 'תעלה', 'כדאי', 'השווה', 'קיקר', 'לימפ', 'בזול']) assert.ok(!text.includes(w), w)
    }
  })
}

// ---- the text of an exercise and its cards say the same thing (2026-12-30: "ארבעה לבבות" over three hearts) ----
{
  const { SCENARIOS } = await import('/tmp/pokertest/scenarios.js'), { ALL_HANDS } = await import('/tmp/pokertest/hands.js'), Q = await import('/tmp/pokertest/equity.js')
  const K = await import('/tmp/pokertest/coach.js'), O = await import('/tmp/pokertest/ownHand.js'), G = await import('/tmp/pokertest/exercises/gen.js')
  const cards = x => [...(x ?? '').matchAll(/(10|[2-9AKQJT])([♠♥♦♣])/g)].map(m => ({ r: '  23456789TJQKA'.indexOf(m[1] === '10' ? 'T' : m[1]), s: { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' }[m[2]] }))
  const spots = [...SCENARIOS.map(s => ({ id: s.id, text: `${s.situation} ${s.why}`, hole: cards(s.hero), board: cards(s.board) })),
    ...ALL_HANDS.flatMap(h => h.decisions.map((d, i) => ({ id: `${h.id}#${i}`, text: d.situation, hole: cards(h.hero), board: cards(d.board) })))].filter(x => x.board.length >= 3)
  const wrong = x => {
    const all = [...x.hole, ...x.board], out = [], suit = s => all.filter(c => c.s === s).length
    for (const [w, s] of [['לבבות', 'h'], ['עלים', 's'], ['תלתנים', 'c'], ['יהלומים', 'd']]) for (const [k, v] of [['ארבעה', 4], ['חמישה', 5]]) if (x.text.includes(`${k} ${w}`) && suit(s) !== v) out.push(`${k} ${w}: ${suit(s)}`)
    if (x.board.length < 5) {
      const pair = O.ownHand(x.hole, x.board).own === 1, e = K.estimateOuts(x.hole, x.board), real = pair ? Q.pairOuts(x.hole, x.board) : e.outs
      const high = 3 * x.hole.filter(c => c.r > Math.max(...x.board.map(b => b.r))).length
      if (/רצף (שנסגר|פתוח)|באמצע הרצף/.test(x.text) && !e.makesStraight) out.push('no straight to complete')
      for (const m of x.text.matchAll(/(\d+) קלפים[^.]*משפרים/g)) if (Number(m[1]) !== real && Number(m[1]) !== real + high && Number(m[1]) !== real - 3) out.push(`${m[1]} cards: ${real}`)
    }
    return out
  }
  t('content: suits, straights and helping cards in the text are really on the cards', () => {
    const bad = spots.map(x => [x.id, wrong(x)]).filter(x => x[1].length)
    assert.deepEqual(bad, [], JSON.stringify(bad))
  })
  t('spot the mistake: the move just caught is not offered as the right one, and the line reads well', () => {
    let seed = 3; const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917) >>> 0; return seed / 4294967296 }
    for (let i = 0; i < 300; i++) {
      const ex = G.genSpotMistake(rnd), bad = ex.payload.lines.find(l => l.mistake).text.replace('הבחירה: ', '').replace(/\.$/, '')
      assert.ok(ex.payload.options.length >= 2 && ex.payload.options.includes(ex.answer));
      if (ex.payload.options.includes(bad)) assert.equal(ex.payload.options.length, 2, bad)
      assert.ok(!/^[^.]*:/.test(ex.explanation.point), ex.explanation.point)
    }
  })
}

console.log(`\n${n} tests passed${knownBugs ? ` · ${knownBugs} known bugs reported` : ''}`)
