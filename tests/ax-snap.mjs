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
