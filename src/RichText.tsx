import type { ReactNode, MouseEvent } from 'react'
import type { TermDef } from './terms'
import { splitTerms } from './terms'

// Card codes inside Hebrew sentences ("הפלופ: K♣ 7♦ 2♠") are isolated as
// left-to-right runs so the bidi algorithm cannot reorder them, and red
// suits are tinted like the cards on the felt.
const CARD_RUN = /((?:(?:10|[2-9AKQJ])[♠♥♦♣])(?:[ ,]+(?:10|[2-9AKQJ])[♠♥♦♣])*)/
// Percent figures ("14%", "~35%", "20–25%") are isolated as LTR too, so
// "(כ־14%)" never flips inside Hebrew. Elements, not invisible characters:
// the visible text (and innerText) stays exactly the same.
const PCT_RUN = /(~?\d[\d.,]*(?:[–-]\d[\d.,]*)?%)/
function withPercents(text: string, keyBase: string): ReactNode[] {
  return text.split(PCT_RUN).map((s, i) => (i % 2 === 1 ? <bdi key={`${keyBase}p${i}`} dir="ltr">{s}</bdi> : s))
}
export function withCards(text: string): ReactNode {
  const parts = text.split(CARD_RUN)
  if (parts.length === 1) return PCT_RUN.test(text) ? withPercents(text, 't') : text
  return parts.map((s, i) => (i % 2 === 1
    ? <bdi key={i} dir="ltr" className="card-run">{s.split(/([♥♦])/).map((x, k) => (x === '♥' || x === '♦' ? <span key={k} className="suit-red">{x}</span> : x))}</bdi>
    : <span key={i}>{withPercents(s, String(i))}</span>))
}

// Renders plain text with the key terms tappable (dotted underline):
// tapping opens the definition popup without leaving the lesson.
export function TermText({ text, onTerm }: { text: string; onTerm: (t: TermDef) => void }) {
  const parts = splitTerms(text)
  // Round 11 (item 13): each tappable term had its own click handler, so Android made it a separate
  // node and TalkBack read the sentence in pieces ("דילג" … "ו."). Now one handler sits on the whole
  // sentence (the tap finds its term by data-term): the reader gets one text, nothing is doubled.
  if (!parts.some(p => p.term)) return <>{withCards(text)}</>
  const onTap = (e: MouseEvent<HTMLSpanElement>) => {
    const el = (e.target as HTMLElement).closest('[data-term]')
    if (!el) return
    e.stopPropagation(); onTerm(parts[Number(el.getAttribute('data-term'))].term!)
  }
  return (
    <span className="term-text" onClick={onTap}>
      {parts.map((p, i) => (p.term
        ? <span key={i} className="term" data-term={i}>{p.text}</span>
        : <span key={i}>{withCards(p.text)}</span>))}
    </span>
  )
}

