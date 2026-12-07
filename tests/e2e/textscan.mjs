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
  for (const m of one.matchAll(/!\.|\?\.|(?<![.…])\.\.(?!\.)| \.(?![0-9])| ,/g)) add(`"${m[0]}"`, m.index)
  if (lines) for (const line of one.split('\n')) if (/[א-תA-Za-z0-9)],\s*$/.test(line) && line.trim().length < 60) add('a label ends with ","', one.indexOf(line) + line.length - 1)
  for (const m of one.matchAll(/(?<![0-9])0% מהנקודות יושבות|(?<![0-9])0%[^,.\n]{0,12}יושבות/g)) add('"0%" next to "יושבות"', m.index)
  for (const m of one.matchAll(/[⁦-⁩‪-‮‎‏]/g)) add('a bidi control character', m.index)
  for (const m of one.replace(/BUILD \S+/g, 'BUILD').replace(/PB1-\S+/g, '').matchAll(/\b[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*\b/g)) if (!known.has(m[0]) && !known.has(m[0].replace(/^\d+/, '')) && !HAND_CODE.test(m[0]) && /[A-Za-z]{2}|^[A-Za-z]+\d|\d[A-Za-z]{2}/.test(m[0])) add(`English "${m[0]}"`, m.index)
  for (const rx of SCREEN_REFS) for (const m of one.matchAll(new RegExp(rx, 'g'))) add(`a screen that does not exist "${m[0]}"`, m.index)
  return out
}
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
