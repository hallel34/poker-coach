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

// Round 5 (item 4): the owner's acceptance check, on what a user can copy or a screen reader says:
// the page's innerText may never have a digit and a Hebrew letter touching ("היום3", "1יום"),
// a Hebrew letter glued to a colon ("הנקודה:מילה"), a % glued to a word ("29%מהקופה"), or an
// amount glued to a percent ("₪429%"). "ל־" and "ב־" (maqaf joins) are fine by construction.
export function innerTextScan() {
  // both readings: innerText (what Chrome copies) and the flat text a screen reader / another
  // browser may join without line breaks (the text of what is visible and not aria-hidden)
  const parts = []
  const walk = n => {
    if (n.nodeType === 3) { parts.push(n.textContent); return }
    if (n.nodeType !== 1) return
    if (n.matches('script, style, .sr-only') || !n.checkVisibility()) return
    // a playing card / icon is its own visual unit: it separates the text around it
    if (n.matches('svg, .xcard, .pcard, .card-run')) { parts.push(' '); return }
    // final round: a block / flex item / button is its own unit — the border between two blocks is
    // checked by flatGlue (the DOM, with the gap that is drawn), not by joining them with no space
    const block = !/^inline$/.test(getComputedStyle(n).display)
    if (block) parts.push(' ')
    for (const c of n.childNodes) walk(c)
    if (block) parts.push(' ')
  }
  walk(document.body)
  const text = (document.body.innerText + '\n' + parts.join('')).replace(/[⁦-⁩⁠‎‏]/g, '')
  const RX = [/\d[א-ת]/g, /[א-ת]\d/g, /[א-ת]:[א-תA-Z0-9]/g, /%[א-ת]|[א-ת]%/g, /₪\d+%/g]
  const out = []
  for (const rx of RX) for (const m of text.matchAll(rx)) out.push(`${rx.source}: «${text.slice(Math.max(0, m.index - 16), m.index + 16).replace(/\n/g, '⏎')}»`)
  return [...new Set(out)]
}

// Round 6 (item 6): what TalkBack says — every visible aria-label (and alt/title on images) — under
// the same rules, plus word pairs that are known to glue ("בשימושבשימוש", "לנצחמול") and empty
// template slots ("undefined", "NaN", a double space before a period).
export function ariaScan() {
  const out = []
  const RX = [/\d[א-ת]/g, /[א-ת]\d/g, /[א-ת]:[א-תA-Z0-9]/g, /%[א-ת]|[א-ת]%/g, /₪\d+%/g, /undefined|NaN|null/g, /\s{2,}[.,]/g]
  for (const el of document.querySelectorAll('[aria-label], img[alt]')) {
    if (!el.checkVisibility() && !el.closest('dialog')) continue
    const t = (el.getAttribute('aria-label') ?? el.getAttribute('alt') ?? '').replace(/[⁦-⁩⁠‎‏]/g, '')
    for (const rx of RX) for (const m of t.matchAll(rx)) out.push(`aria ${rx.source}: «${t.slice(Math.max(0, m.index - 16), m.index + 16)}»`)
  }
  return [...new Set(out)]
}
export const GLUED_WORDS = ['בשימושבשימוש', 'לנצחמול', 'יותרבבאטון', 'המשךקטן', 'הושלמה5', 'לבתשובה', '(בלוקרים)נפתח', 'כחולבשימוש']
export function wordScan(words) {
  const text = document.body.innerText.replace(/[⁦-⁩⁠‎‏]/g, '')
  const parts = []
  const walk = n => {
    if (n.nodeType === 3) { parts.push(n.textContent); return }
    if (n.nodeType !== 1 || n.matches('script, style, .sr-only') || !n.checkVisibility()) return
    if (n.matches('svg, .xcard, .pcard, .card-run')) { parts.push(' '); return }
    for (const c of n.childNodes) walk(c)
  }
  walk(document.body)
  const flat = parts.join('').replace(/[⁦-⁩⁠‎‏]/g, '')
  return words.filter(w => text.includes(w) || flat.includes(w)).map(w => `word: ${w}`)
}

// Round 9 (item 11): what a reader / copy gets. Chrome drops a whitespace-only text node that sits
// between flex or grid items, so <span>לפני הפלופ</span> <span>יד 1</span> in a flex row reads
// "לפני הפלופיד 1". This walk joins the text the same way (hidden .sr-only separators count, since
// readers hear them) and reports Hebrew/number glue and the words the owner listed.
export const FLEX_WORDS = ['הפלופיד', 'מולךההסבר', 'אתה₪', 'צ׳יפיםסמול', 'צ׳יפיםביג', 'צ׳יפיםהכפתור', 'צ׳יפיםאמצע', 'צ׳יפיםראשון', 'צ׳יפיםלפני', 'הזאתכל', 'הזאתאיבדת', '%רון', '%דני', '%יוסי', '%אבי', '%מיכל']
export function flexScan(words) {
  const parts = []
  const walk = n => {
    if (n.nodeType === 3) {
      const pd = getComputedStyle(n.parentElement).display
      if (!n.textContent.trim() && /flex|grid/.test(pd)) { parts.push(globalThis.__flexWhere ? `\u0001[${n.parentElement.className}]` : '\u0001'); return } // the dropped space
      parts.push(n.textContent); return
    }
    if (n.nodeType !== 1 || n.matches('script, style') || n.getAttribute('aria-hidden') === 'true') return
    if (!n.matches('.sr-only') && !n.checkVisibility()) return
    const lbl = n.getAttribute('aria-label')
    if (lbl && (n.getAttribute('role') || /^(BUTTON|A|svg)$/.test(n.tagName))) { parts.push(' ' + lbl + ' '); return } // read by its name
    // a button / link / list item is its own stop for a reader (and Chrome spaces block children
    // inside a name-from-content), so its edges and its inside are not a glue point
    if (/^(BUTTON|A|LI)$/.test(n.tagName)) { parts.push(' ' + n.innerText.replace(/\s+/g, ' ') + ' '); return }
    for (const c of n.childNodes) walk(c)
  }
  walk(document.body)
  const raw = parts.join('').replace(/[⁦-⁩⁠‎‏]/g, '').replace(/\u0001(\s)/g, '$1').replace(/(\s)\u0001/g, '$1')
  const flat = raw.replace(/\u0001(\[[^\]]*\])?/g, '')
  const out = words.filter(w => flat.includes(w)).map(w => `flex word: ${w}`)
  for (const m of raw.matchAll(/[0-9%₪א-ת)](?:\u0001(?:\[[^\]]*\])?)+[0-9₪א-ת+(]/g)) out.push(`flex glue: «${raw.slice(Math.max(0, m.index - 20), m.index + 20).replace(/\u0001/g, '|')}»`)
  return out
}

// Round 12 (item 5): what TalkBack reads, joined the way it joins it. Every visible text node in
// document order, with NO space added between elements (CSS gaps are not text). Content under
// aria-hidden is skipped; an element with an aria-label is read by that label; a focusable element
// (button, link, field) is its own stop, so its edges are breaks — but its inside is read as one
// string. Reports: a Hebrew letter next to a digit / ₪ / +, a digit or % next to a Hebrew letter,
// "." "," ":" "!" "?" right before a letter, a digit+digit, and two words from different elements
// that meet with nothing between them ("מתחילשחקן").
export function readerScan() {
  const B = '\u0001', STOP = '\u0002'
  const parts = []
  const shown = el => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && (el.matches('.sr-only') || el.getClientRects().length > 0 || cs.display === 'contents') }
  const focusable = el => el.matches('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"]), [role="button"], [role="tab"], [role="link"]')
  const walk = n => {
    if (n.nodeType === 3) { if (n.textContent) parts.push({ t: n.textContent, p: n.parentElement }); return }
    if (n.nodeType !== 1 || n.matches('script, style, svg, template') || n.getAttribute('aria-hidden') === 'true' || !shown(n)) return
    const lbl = n.getAttribute('aria-label')
    const stop = focusable(n) || n.matches('[role="dialog"], [role="alert"], [role="status"]')
    if (stop) parts.push({ t: STOP })
    if (lbl) parts.push({ t: lbl, p: n })
    else if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') { /* fields: read by label */ }
    else for (const c of n.childNodes) walk(c)
    if (stop) parts.push({ t: STOP })
  }
  walk(document.body)
  // join; mark element boundaries where two words meet with nothing between them
  let s = ''
  for (let i = 0; i < parts.length; i++) {
    const a = parts[i]
    if (a.t === STOP) { s += STOP; continue }
    const prev = parts[i - 1]
    if (prev && prev.t !== STOP && prev.p !== a.p && /[\p{L}\p{N}%)]$/u.test(prev.t) && /^[\p{L}\p{N}(₪+]/u.test(a.t)) s += B
    s += a.t
  }
  const out = []
  const flat = s.replace(new RegExp(B, 'g'), '').replace(/[⁦-⁩⁠‎‏]/g, '')
  const RX = [/[א-ת][0-9₪+]/g, /[0-9%][א-ת]/g, /[א-ת)][.,:!?][א-תA-Za-z(]/g, /\d\.[א-ת]/g, /\d\+\d/g]
  for (const rx of RX) for (const m of flat.matchAll(rx)) out.push(`«${flat.slice(Math.max(0, m.index - 18), m.index + 18).replace(new RegExp(STOP, 'g'), '|')}»`)
  const marked = s.replace(/[⁦-⁩⁠‎‏]/g, '')
  for (const m of marked.matchAll(new RegExp(`[\\p{L}\\p{N}%)]${B}[\\p{L}\\p{N}(₪+]`, 'gu'))) {
    const around = marked.slice(Math.max(0, m.index - 18), m.index + 18).replace(new RegExp(STOP, 'g'), '|').replace(new RegExp(B, 'g'), '¦')
    out.push(`«${around}»`)
  }
  return [...new Set(out)]
}
