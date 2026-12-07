// Round 8 (item 14): what a screen reader announces. Playwright's ariaSnapshot puts its own spaces
// between text nodes, so it hides glue; this reads Chrome's own accessibility tree (CDP
// Accessibility.getFullAXTree — the tree TalkBack gets) and checks every computed name. A name may
// never glue a Hebrew letter to a digit, ₪ or %, or a number / % to a word: "בקופה₪14",
// "13%צריך", "משחקים0 מתוך 8", "לפני הפלופהתור" (two known words with no space).
export const AX_RX = [/[א-ת][0-9₪]/g, /[0-9%][א-ת]/g, /[א-ת]:[א-ת0-9]/g, /₪\d+%/g, /הפלופהתור|ישיבות?עכשיו|המארחמרפסת|יושבות[א-ת]/g]
export async function axGlue(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    const out = []
    for (const n of nodes) {
      if (n.ignored || !n.name?.value) continue
      const role = n.role?.value ?? ''
      if (role === 'StaticText' || role === 'InlineTextBox') continue // pieces, not names
      const t = n.name.value.replace(/[⁦-⁩⁠‎‏]/g, '')
      for (const rx of AX_RX) for (const m of t.matchAll(rx)) out.push(`${role} «${t.slice(0, 90)}» @${m.index}`)
    }
    return [...new Set(out)]
  } finally { await cdp.detach().catch(() => {}) }
}

// Round 12 (item 5): what TalkBack hears inside one block. Chrome's own accessibility tree (the tree
// Android gets): the StaticText pieces under each node are joined in order with NO space added —
// a whitespace text node between flex/grid items is dropped by Chrome, so "<span>לנצח</span> <span>מול</span>"
// in a flex row reaches the reader as "לנצחמול". A block (paragraph, heading, list item, button,
// link, group, dialog…) is its own unit; generic containers are joined into their block.
export async function axReaderGlue(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    const byId = new Map(nodes.map(n => [n.nodeId, n]))
    // a container's children are separate units (a card, a row); inside a unit the pieces are joined
    const CONTAINER = /^(RootWebArea|main|region|list|article|navigation|banner|contentinfo|form|dialog|alertdialog|tabpanel|complementary|section)$/
    const BLOCK = /^(paragraph|heading|listitem|button|link|group|status|alert|note|cell|row|tab|menuitem|option|radio|checkbox|textbox|figure|img|meter|progressbar|blockquote|term|definition|LabelText)$/
    const units = []
    const walk = (n, unit) => {
      if (!n) return
      const role = n.role?.value ?? ''
      if (role === 'InlineTextBox') return
      if (role === 'StaticText') { if (!n.ignored && n.name?.value) unit.push(n.name.value); return }
      let u = unit
      if (!n.ignored && CONTAINER.test(role)) { for (const c of n.childIds ?? []) { const cu = []; units.push({ role: `${role}>`, parts: cu }); walk(byId.get(c), cu) } return }
      if (!n.ignored && BLOCK.test(role)) {
        u = []; units.push({ role, parts: u })
        // a node named by aria-label is read by that name, not by its pieces
        const named = n.name?.sources?.some(s => s.type === 'attribute' && s.attribute === 'aria-label' && s.value)
        if (named) { u.push(n.name.value); return }
      }
      for (const c of n.childIds ?? []) walk(byId.get(c), u)
    }
    walk(nodes.find(n => !n.parentId), [])
    const out = []
    const RX = [/[א-ת][0-9₪+]/g, /[0-9%][א-ת]/g, /[א-ת)][.,:!?][א-תA-Za-z(]/g, /\d\.[א-ת]/g, /\d\+\d/g]
    for (const { role, parts } of units) {
      if (!parts.length) continue
      const t = parts.map(x => x.replace(/[⁦-⁩⁠‎‏]/g, '')).join('\u0001')
      // pieces meet at a node boundary: only glue inside a piece counts here
      for (const rx of RX) for (const m of t.matchAll(rx)) {
        const flat = t.replace(/\u0001/g, '')
        if (rx.source.includes('\\u0001')) out.push(`${role} «${t.slice(Math.max(0, m.index - 20), m.index + 20).replace(/\u0001/g, '¦')}»`)
        else { const f = t.slice(0, m.index).replace(/\u0001/g, '').length; out.push(`${role} «${flat.slice(Math.max(0, f - 20), f + 20)}»`) }
      }
    }
    return [...new Set(out)]
  } finally { await cdp.detach().catch(() => {}) }
}
