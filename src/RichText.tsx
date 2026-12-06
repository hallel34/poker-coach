import type { ReactNode } from 'react'
import type { TermDef } from './terms'
import { splitTerms } from './terms'
import { Said } from './Stat'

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
  // Round 11 (item 13): a screen reader read each tappable term as its own piece ("דילג" … "ו.").
  // The reader now gets the whole sentence once; the visible pieces (terms, LTR card runs) are hidden from it.
  if (!parts.some(p => p.term)) return <>{withCards(text)}</>
  return (
    <Said text={text}>
      {parts.map((p, i) => (p.term
        ? <span key={i} className="term" onClick={e => { e.stopPropagation(); onTerm(p.term!) }}>{p.text}</span>
        : <span key={i}>{withCards(p.text)}</span>))}
    </Said>
  )
}

