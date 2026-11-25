import type { ReactNode } from 'react'
import type { TermDef } from './terms'
import { splitTerms } from './terms'

// Card codes inside Hebrew sentences ("הפלופ: K♣ 7♦ 2♠") are isolated as
// left-to-right runs so the bidi algorithm cannot reorder them, and red
// suits are tinted like the cards on the felt.
const CARD_RUN = /((?:(?:10|[2-9AKQJ])[♠♥♦♣])(?:[ ,]+(?:10|[2-9AKQJ])[♠♥♦♣])*)/
export function withCards(text: string): ReactNode {
  const parts = text.split(CARD_RUN)
  if (parts.length === 1) return text
  return parts.map((s, i) => (i % 2 === 1
    ? <bdi key={i} dir="ltr" className="card-run">{s.split(/([♥♦])/).map((x, k) => (x === '♥' || x === '♦' ? <span key={k} className="suit-red">{x}</span> : x))}</bdi>
    : s))
}

// Renders plain text with the key terms tappable (dotted underline):
// tapping opens the definition popup without leaving the lesson.
export function TermText({ text, onTerm }: { text: string; onTerm: (t: TermDef) => void }) {
  const parts = splitTerms(text)
  return (
    <>
      {parts.map((p, i) => (p.term
        ? <span key={i} className="term" onClick={e => { e.stopPropagation(); onTerm(p.term!) }}>{p.text}</span>
        : <span key={i}>{withCards(p.text)}</span>))}
    </>
  )
}

