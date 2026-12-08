// The text rules of the final round, on what a player SEES (innerText, the hidden ", " / ". " separators
// left out) and on what a screen reader READS (every accessible name in Chrome's accessibility tree).
export const POKER_EN = new Set(['XP', 'BB', 'SB', 'BTN', 'UTG', 'CO', 'HJ', 'MP', 'EP', 'LP', 'PokerBear', 'BUILD', 'PB', 'GTO', 'SPR', 'VPIP', 'PFR', 'ICM', 'EV', 'AA', 'KK', 'QQ', 'JJ', 'AK', 'AKs', 'AKo', 'AQ', 'AQs', 'AQo', 'KQ', 'KQs', 'WhatsApp', 'PWA', 'C', 'bet', 'Draws', 'PokerNash', 'PokerTheory', 'Substack', 'raise', 'call', 'fold', 'check', 'all', 'in', 'limp', 'bluff', 'pot', 'odds', 'outs'])
const HAND_CODE = /^(?:[AKQJT2-9]|10){2}[so]?$/
export const SCREEN_REFS = [/המשחק שלי/] // screens that no longer exist
// one text → its problems
export function rulesOn(text, where, { known = POKER_EN, lines = true } = {}) {
  const out = []
  const ctx = i => text.slice(Math.max(0, i - 16), i + 16).replace(/\n/g, '⏎')
  const add = (rule, i) => out.push(`[${where}] ${rule}: «${ctx(i)}»`)
  const one = text.replace(/[⁠­]/g, '')
  // a Hebrew letter or digit right after . ! ? : ) with no space (12.50, 1:2, 10:30 are numbers)
  for (const m of one.matchAll(/([^\s])([.!?:)])([א-ת0-9])/g)) { if (/\d/.test(m[1]) && /\d/.test(m[3]) && /[.:]/.test(m[2])) continue; add(`"${m[2]}" glued to the next word`, m.index + 1) }
  // a digit glued to a Hebrew word (either side)
  for (const m of one.matchAll(/[0-9][א-ת]|[א-ת][0-9]/g)) add('digit glued to a Hebrew word', m.index + 1)
  for (const m of one.matchAll(/[♠♥♦♣][א-ת]/g)) add('a suit glued to a Hebrew word', m.index + 1)
  // table phone round: a Hebrew word glued to an opening bracket ("מדויקת(נפתח")
  for (const m of one.matchAll(/[א-ת]\(/g)) add('"(" glued to a Hebrew word', m.index + 1)
  for (const m of one.matchAll(/[!?][.,]|(?<![.…])\.\.(?!\.)| \.(?![0-9])| ,/g)) add(`"${m[0]}"`, m.index)
  if (lines) for (const line of one.split('\n')) if (/[א-תA-Za-z0-9)],\s*$/.test(line) && line.trim().length < 60) add('a label ends with ","', one.indexOf(line) + line.length - 1)
  for (const m of one.matchAll(/(?<![0-9])0% מהנקודות יושבות|(?<![0-9])0%[^\n]{0,30}(?:יושבות|עוד אין)/g)) add('"0%" next to "יושבות" / "עוד אין"', m.index)
  for (const m of one.matchAll(/[⁦-⁩‪-‮‎‏]/g)) add('a bidi control character', m.index)
  for (const m of one.replace(/BUILD \S+/g, 'BUILD').replace(/PB1-\S+/g, '').matchAll(/\b[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*\b/g)) if (!known.has(m[0]) && !known.has(m[0].replace(/^\d+/, '')) && !HAND_CODE.test(m[0]) && /[A-Za-z]{2}|^[A-Za-z]+\d|\d[A-Za-z]{2}/.test(m[0])) add(`English "${m[0]}"`, m.index)
  for (const rx of SCREEN_REFS) for (const m of one.matchAll(new RegExp(rx, 'g'))) add(`a screen that does not exist "${m[0]}"`, m.index)
  return out
}
// table phone round: the RAW innerText — what a copy, a reader or a test tool gets. The hidden separators
// are in it, so "בול!" + "." is "בול!." here: the punctuation must be right in the text itself.
export const rawText = page => page.evaluate(() => document.body.innerText)
// the visible text of the page: the hidden separators (.sep-i) are not seen
export async function visibleText(page) {
  return page.evaluate(() => {
    const st = document.createElement('style'); st.textContent = '.sep-i, .sr-only { display: none !important }'
    document.head.appendChild(st)
    const t = document.body.innerText
    st.remove()
    return t
  })
}
export async function axNames(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    return [...new Set(nodes.filter(n => !n.ignored && n.name?.value && n.role?.value !== 'InlineTextBox').map(n => n.name.value))]
  } finally { await cdp.detach().catch(() => {}) }
}

// table phone round: words glued in an accessible NAME. For every named node (a dialog named by its
// heading, a button, a link…) the DOM text under it (or under its aria-labelledby targets) is split
// where two text nodes sit in different blocks with no space between them; if the name holds the two
// words joined ("חכם|לומדים" → "חכםלומדים"), the reader says one made-up word.
export async function axNameGlue(page) {
  const cdp = await page.context().newCDPSession(page)
  const out = []
  try {
    await cdp.send('DOM.enable'); await cdp.send('DOM.getDocument', { depth: 0 })
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    const ROLES = /^(dialog|alertdialog|heading|button|link|radio|checkbox|tab|option|menuitem|group|region|listitem|status|alert|cell|paragraph|img|image|figure|switch|LabelText)$/
    for (const n of nodes) {
      if (n.ignored || !n.name?.value || !n.backendDOMNodeId || !ROLES.test(n.role?.value ?? '')) continue
      if (n.name.sources?.some(s => s.type === 'attribute' && s.attribute === 'aria-label' && s.value)) continue
      let obj
      try { obj = (await cdp.send('DOM.resolveNode', { backendNodeId: n.backendDOMNodeId })).object } catch { continue }
      const { result } = await cdp.send('Runtime.callFunctionOn', { objectId: obj.objectId, returnByValue: true, functionDeclaration: `function () {
        const ids = (this.getAttribute && this.getAttribute('aria-labelledby') || '').split(/\\s+/).filter(Boolean)
        const roots = ids.length ? ids.map(i => document.getElementById(i)).filter(Boolean) : [this]
        const pairs = []
        for (const root of roots) {
          const texts = []
          const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
          for (let t = tw.nextNode(); t; t = tw.nextNode()) {
            const el = t.parentElement
            if (!t.textContent.length || !el || el.closest('[aria-hidden="true"]')) continue
            let b = el; while (b !== root && getComputedStyle(b).display === 'inline') b = b.parentElement
            texts.push({ t: t.textContent, b })
          }
          for (let i = 1; i < texts.length; i++) {
            const a = texts[i - 1], c = texts[i]
            if (a.b === c.b || /\\s$/.test(a.t) || /^\\s/.test(c.t)) continue
            const tail = a.t.split(/\\s+/).pop(), head = c.t.split(/\\s+/)[0]
            if (tail && head && /[\\p{L}\\p{N}]$/u.test(tail) && /^[\\p{L}\\p{N}]/u.test(head)) pairs.push(tail + '¦' + head)
          }
        }
        return pairs
      }` })
      await cdp.send('Runtime.releaseObject', { objectId: obj.objectId }).catch(() => {})
      for (const pr of result.value ?? []) if (n.name.value.includes(pr.replace('¦', ''))) out.push(`${n.role.value} «${pr}» in «${n.name.value.slice(0, 60)}»`)
    }
  } finally { await cdp.detach().catch(() => {}) }
  return [...new Set(out)]
}

// table phone round: words glued in the DOM TEXT itself, whatever the CSS display — what a reader that
// walks the text (TalkBack in browse mode, a copy of textContent) gets. Two neighbouring text nodes in
// different elements, the first ending in a Hebrew letter / digit and the next starting with one or with
// "(", and no whitespace between: "חכם|לומדים", "מדויקת|(נפתח". The hidden separator's own space counts.
export function domGlue() {
  const out = []
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let prev = null
  for (let t = tw.nextNode(); t; t = tw.nextNode()) {
    const el = t.parentElement
    if (!el || el.closest('[aria-hidden="true"], script, style, noscript, svg, .said-vis')) continue
    if (!t.textContent.length) continue
    // one reading unit: a control, a dialog, a heading, a paragraph, a list item — the pieces of a nav bar are
    // separate buttons and read apart
    const UNIT = 'a, button, [role="dialog"], [role="button"], [role="link"], [role="status"], [role="alert"], h1, h2, h3, h4, p, li, label, summary, td, th'
    if (prev && prev.parentElement !== el && prev.parentElement.closest(UNIT) && prev.parentElement.closest(UNIT) === el.closest(UNIT) && !/\s$/.test(prev.textContent) && !/^\s/.test(t.textContent)) {
      const tail = prev.textContent.split(/\s+/).pop(), head = t.textContent.split(/\s+/)[0]
      if (/[א-ת0-9]$/.test(tail) && /^[א-ת(]/.test(head) && !(el.closest('.sr-only') === null && prev.parentElement.closest('.sr-only') === null && /^[0-9]+$/.test(tail))) out.push(`${tail}¦${head}`)
    }
    prev = t
  }
  return [...new Set(out)]
}
