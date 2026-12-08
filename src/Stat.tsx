// Round 5 (item 1): a number and its label, or a title and its line, never glued together —
// a space (or a line break) is always in the DOM, so a screen reader, copy-paste and every
// browser read "86% דיוק באימון", not "86%דיוק באימון". Layout stays in CSS.
import type { ReactNode } from 'react'

export function Stat({ value, label, className = '', as: Tag = 'span' }: { value: ReactNode; label: ReactNode; className?: string; as?: 'span' | 'div' }) {
  return <Tag className={`stat ${className}`.trim()}><b className="stat-v">{value}</b>{' '}<span className="stat-l">{label}</span></Tag>
}
// "title: value" with the colon and one space made here, never in the strings
export function Labeled({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  // round 8: the colon AND the space live inside one text node, so no copy / innerText / reader glues them
  return <span className={className}><b>{`${title.replace(/\s*:\s*$/, '')}:\u00a0`}</b>{children}</span>
}
// two blocks that sit apart on screen (a title and its sub-line): a space between them in the DOM
export const Sp = () => <>{' '}</>
// round 9 (item 11): between flex items Chrome drops a plain space (innerText, TalkBack, copy), so
// two items on one row glue ("לפני הפלופיד 1 מתוך 4"). A hidden comma only the reader hears.
// round 10: the space at its end is a no-break space: a plain one at the end of the hidden box collapsed ("דיוק,נקודות")
// Round 11 (item 11): a piece of UI made of several visible parts is read as ONE sentence: the full text
// (built with joinText, hebrew.ts) is the only thing the screen reader gets; the visible parts are hidden
// from it. One text node can never come out glued, whatever order or layout the reader uses.
export function Said({ text, children, as: Tag = 'span', className, title }: { text: string; children: ReactNode; as?: 'span' | 'div' | 'li'; className?: string; title?: string }) {
  return <Tag className={className} title={title}><span className="sr-only">{text.replace(/[\u2066-\u2069]/g, '')}</span><span className="said-vis" aria-hidden="true">{children}</span></Tag>
}
// round 14 (item 4): "+15 XP" on screen, kept left-to-right by the element (no bidi characters in the text)
export const PlusXp = ({ n, className }: { n: number; className?: string }) => <bdi dir="ltr" className={className}>{`+${n} XP`}</bdi>
// round 14 (item 4): BOTH ends as no-break spaces — Chrome's reader tree drops a plain leading space ("לדני· קופת הצד")
// Table phone round: the separator's MARK (, . · :) is CSS generated content (::before, attr(data-sep)) — the
// reader tree has it, innerText / copy / a test tool do NOT ("בול!." and "לפני הפלופ," were in the raw text).
// Its trailing space stays real text (a no-break space), so no copy ever reads two words glued.
// `after`: the text it follows; when that already ends with . ! ? … : only the space is kept.
const NB = (x: string) => x.replace(/^ /, '\u00a0').replace(/ $/, '\u00a0')
export const Sep = ({ t = ', ', after }: { t?: string; after?: string }) => {
  const mark = after !== undefined && /[.!?…:]\s*$/.test(after) ? '' : NB(t.replace(/\s+$/, ''))
  return <span className="sep-i" data-sep={mark}>{'\u00a0'}</span>
}

// Round 6 (item 1): one tile for every "number + label" on screen. The value and the label are two
// elements with a gap (CSS), a space in the DOM, and one full aria-label ("1 יום ברצף") so a screen
// reader never says "היום2". The visible parts are hidden from the reader (it reads the label once).
export function StatTile({ value, label, className = '', as: Tag = 'div', title, icon }: { value: ReactNode; label: string; className?: string; as?: 'div' | 'span'; title?: string; icon?: ReactNode }) {
  const v = typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  return (
    <Tag className={`stat-tile ${className}`.trim()} role="group" aria-label={`${v} ${label}`.trim()} title={title}>
      {icon}<b className="stat-v" aria-hidden="true">{value}</b>{' '}<span className="stat-l" aria-hidden="true">{label}</span>
    </Tag>
  )
}
