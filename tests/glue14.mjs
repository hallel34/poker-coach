// Round 14 (item 4): the text a screen reader or a copy reads is the elements' text joined with
// nothing in between — "מתחיל" + "רמה 2" = "מתחילרמה 2", "נכון!" + "+15 XP" = "נכון!+15 XP".
// flatGlue() walks what is visible (and what is there for screen readers: .sr-only), joins it flat,
// and reports, with context:
//   - a word that ends and a word that starts at the border between two elements, with no space
//   - a Hebrew letter or digit right after ".", "!" or ":" that follows a Hebrew letter ("9.נקודה")
//   - a space before a comma ("שישי , שישה") and a "·" glued to a word ("לדני· קופת")
//   - bidi control characters (U+2066–2069) in the text, and a text node that is only "," or "·"
// Runs inside the page: page.evaluate(flatGlue, rootSelector?)
export function flatGlue(root) {
  // How Chrome hands a block's text to TalkBack: the text nodes in order, where a whitespace-only text
  // node directly inside a flex/grid container is NOT rendered (dropped), flex/grid items are joined
  // with nothing between them, a normal block boundary is a line break, and a control / list item /
  // dialog / heading is read on its own. .sr-only text is read. aria-hidden and hidden things are not.
  const base = (root && document.querySelector(root)) || document.body
  const SKIP = 'script, style, svg, [aria-hidden="true"], textarea, input, select'
  const UNIT = 'button, a[href], li, [role="listitem"], [role="paragraph"], [role="button"], [role="option"], [role="radio"], [role="checkbox"], [role="tab"], [role="group"], [role="dialog"], [role="status"], [role="alert"], [role="note"], [role="img"], dialog, section, h1, h2, h3, h4, p, nav, header, footer, label'
  let text = ''
  const borders = []
  const lone = []
  const isFlex = el => /flex|grid/.test(getComputedStyle(el).display)
  const walk = (n, parentFlex) => {
    if (n.nodeType === 3) {
      const v = n.textContent ?? ''
      if (!v.trim() && parentFlex) return // not rendered between flex/grid items
      text += v; return
    }
    if (n.nodeType !== 1) return
    if (n.matches(SKIP)) return
    if (!n.matches('.sr-only') && !n.checkVisibility()) return
    // a control / group / cell with an aria-label is read by that label, apart from what is around it
    if (n.matches('[aria-label]') && n.matches('[role="img"], [role="group"], [role="gridcell"], [role="columnheader"], button, a[href], [role="button"], [role="progressbar"]')) { text += `\n${n.getAttribute('aria-label')}\n`; return }
    const d = getComputedStyle(n).display
    const block = !parentFlex && !/^inline|contents/.test(d) && !n.matches('.sr-only')
    const unit = n.matches(UNIT)
    if (unit || block) text += '\n'
    borders.push(text.length)
    if (/^[\s]*,[\s]*$/.test(n.textContent ?? '') && !n.matches('.sr-only, .sep-i')) lone.push(`<${n.tagName.toLowerCase()} class="${n.className}">`)
    const flex = isFlex(n)
    for (const c of n.childNodes) walk(c, flex)
    borders.push(text.length)
    if (unit || block) text += '\n'
  }
  walk(base, false)
  const out = []
  const ctx = i => text.slice(Math.max(0, i - 18), i + 18).replace(/\n/g, '⏎')
  const word = ch => /[\p{L}\p{N}%₪!?+]/u.test(ch)
  for (const b of new Set(borders)) {
    if (b <= 0 || b >= text.length) continue
    const la = text[b - 1], fb = text[b]
    if (word(la) && word(fb) && !(la === '₪' && /\d/.test(fb)) && !(/\d/.test(la) && fb === '%') && !(la === '+' && /\d/.test(fb))) out.push(`border: «${ctx(b)}»`)
  }
  const RX = [/[א-ת][.!:][א-ת\d+]/g, / ,/g, /[א-ת\d)]·/g, /·[א-ת\d(]/g, /[⁦-⁩]/g]
  for (const rx of RX) for (const m of text.matchAll(rx)) out.push(`${JSON.stringify(m[0])}: «${ctx(m.index + 1)}»`)
  for (const l of lone) out.push(`a lone "," element ${l}`)
  // the page's innerText with its line breaks flattened, as a copy into one line reads it: never a space
  // before a comma ("ערב שישי , שישה") and never a "·" glued to a word
  const one = (base.innerText ?? '').replace(/[\u2060]/g, '').replace(/\s+/g, ' ')
  for (const m of one.matchAll(/ ,|[א-ת\d)]·|·[א-ת\d(]/g)) out.push(`innerText ${JSON.stringify(m[0])}: «${one.slice(Math.max(0, m.index - 18), m.index + 18)}»`)
  return [...new Set(out)]
}

// Round 14 (item 4): the same check on what TalkBack reads — Chrome's accessibility tree, where the
// text pieces of one block are joined with NOTHING between them (a whitespace node between flex
// items is dropped). axReaderGlue (round 12) only looked inside a piece; this looks at the borders:
// "משימות היום" | "1/3" → "משימות היום1/3", "נכון!" | "+15 XP", "לא נכון" | "מאמן: חבל".
export async function axBorderGlue(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    const byId = new Map(nodes.map(n => [n.nodeId, n]))
    const CONTAINER = /^(RootWebArea|main|region|list|article|navigation|banner|contentinfo|form|dialog|alertdialog|tabpanel|complementary|section|grid|table|rowgroup)$/
    const BLOCK = /^(paragraph|heading|listitem|button|link|group|status|alert|note|cell|gridcell|row|tab|menuitem|option|radio|checkbox|textbox|figure|img|image|meter|progressbar|blockquote|term|definition|LabelText|columnheader|rowheader)$/
    const units = []
    const walk = (n, unit) => {
      if (!n) return
      const role = n.role?.value ?? ''
      if (role === 'InlineTextBox') return
      if (role === 'StaticText') { if (!n.ignored && n.name?.value) unit.push(n.name.value); return }
      let u = unit
      if (!n.ignored && CONTAINER.test(role)) { for (const c of n.childIds ?? []) { const cu = []; units.push({ role: `${role}>`, parts: cu }); walk(byId.get(c), cu) } return }
      if (!n.ignored && BLOCK.test(role)) {
        // a block is read on its own: the text before it and the text after it are not joined across it
        unit.push('\n')
        u = []; units.push({ role, parts: u })
        // a control is read by its computed name (Chrome puts a space between its block-level parts)
        const named = n.name?.sources?.some(s => s.type === 'attribute' && s.attribute === 'aria-label' && s.value) || (/^(button|link|radio|checkbox|tab|option|menuitem)$/.test(role) && n.name?.value)
        if (named) { u.push(n.name.value); unit.push('\n'); return }
        for (const c of n.childIds ?? []) walk(byId.get(c), u)
        unit.push('\n'); return
      }
      for (const c of n.childIds ?? []) walk(byId.get(c), u)
    }
    walk(nodes.find(n => !n.parentId), [])
    const out = []
    const word = ch => /[\p{L}\p{N}%₪!?+]/u.test(ch)
    for (const { role, parts } of units) {
      const ps = parts.map(x => x.replace(/[⁠‎‏]/g, '')).filter(x => x.length)
      if (!ps.length) continue
      const flat = ps.join('')
      let at = 0
      for (let i = 1; i < ps.length; i++) {
        at += ps[i - 1].length
        const la = ps[i - 1][ps[i - 1].length - 1], fb = ps[i][0]
        if (/\s/.test(la) || /\s/.test(fb)) continue
        const glued = (word(la) && word(fb) && !(la === '₪' && /\d/.test(fb)) && !(/\d/.test(la) && fb === '%'))
          || (/[.!:?]/.test(la) && /[\p{L}\p{N}+(]/u.test(fb) && /[\p{L})"]/u.test(ps[i - 1][ps[i - 1].length - 2] ?? ''))
        if (glued) out.push(`${role} «${flat.slice(Math.max(0, at - 20), at)}¦${flat.slice(at, at + 20)}»`)
      }
      for (const m of flat.matchAll(/ ,|[א-ת\d)]·|·[א-ת\d(]|[⁦-⁩]/g)) out.push(`${role} ${JSON.stringify(m[0])} «${flat.slice(Math.max(0, m.index - 20), m.index + 20)}»`)
    }
    return [...new Set(out)]
  } finally { await cdp.detach().catch(() => {}) }
}
