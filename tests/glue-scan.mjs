// Finds "glued words" in what the browser renders: two separate elements (or an element and
// text) whose text meets with no space between them — "בקופה₪35", "זמן2:16 דקות", "1יום ברצף".
// On screen they may look apart, but a screen reader (TalkBack) and copy-paste read them glued.
// Runs inside the page (page.evaluate(glueScan)).
export function glueScan() {
  const SKIP = '.xcard, .pcard, .outs-cell, svg, script, style, .card-run, .ltr-iso, [aria-hidden="true"], [role="img"]'
  const out = []
  const vis = el => el.offsetParent !== null || getComputedStyle(el).position === 'fixed'
  const wordy = ch => /[\p{L}\p{N}₪%!?:]/u.test(ch)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT)
  for (let el = walker.nextNode(); el; el = walker.nextNode()) {
    if (el.closest(SKIP) || !vis(el)) continue
    // one reading unit: a label, a button, a stat, a line — not a whole screen section
    if ((el.textContent ?? '').length > 90 && !/^(P|LI|BUTTON|H[1-6]|LABEL|A)$/.test(el.tagName)) continue
    const kids = [...el.childNodes].filter(n => (n.textContent ?? '').length > 0 && !(n.nodeType === 1 && (n.matches(SKIP) || !vis(n))))
    for (let i = 1; i < kids.length; i++) {
      const a = kids[i - 1], b = kids[i]
      if (a.nodeType === 3 && b.nodeType === 3) continue
      // separate controls / list items / sections are separate units for a screen reader
      const unit = n => n.nodeType === 1 && (n.matches('button, a, input, select, li, section, nav, header, main, footer, ol, ul, [role="dialog"], [role="group"], [role="radiogroup"]') || !!n.querySelector('button, a, input, li, section'))
      if (unit(a) || unit(b)) continue
      const ta = a.textContent.replace(/[⁦-⁩⁠]/g, ''), tb = b.textContent.replace(/[⁦-⁩⁠]/g, '')
      if (!ta.trim() || !tb.trim()) continue
      const la = ta[ta.length - 1], fb = tb[0]
      if (/\s/.test(la) || /\s/.test(fb)) continue
      if (/[־\-–—(/+]/.test(la) || /[.,;)%׳"'״\-–—]/.test(fb)) continue // a hyphen/maqaf join or punctuation that belongs to the word
      if (la === '₪' || fb === '₪' && /\d/.test(la)) continue
      if (!wordy(la) || !wordy(fb)) continue
      out.push(`${(ta.trim().slice(-14))}|${tb.trim().slice(0, 14)}  ← <${el.tagName.toLowerCase()} class="${el.className}">`)
    }
  }
  return [...new Set(out)]
}
