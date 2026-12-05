// Round 5 (item 1): a number and its label, or a title and its line, never glued together —
// a space (or a line break) is always in the DOM, so a screen reader, copy-paste and every
// browser read "86% דיוק באימון", not "86%דיוק באימון". Layout stays in CSS.
import type { ReactNode } from 'react'

export function Stat({ value, label, className = '', as: Tag = 'span' }: { value: ReactNode; label: ReactNode; className?: string; as?: 'span' | 'div' }) {
  return <Tag className={`stat ${className}`.trim()}><b className="stat-v">{value}</b>{' '}<span className="stat-l">{label}</span></Tag>
}
// "title: value" with the colon and one space made here, never in the strings
export function Labeled({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <span className={className}><b>{title.replace(/\s*:\s*$/, '')}:</b>{' '}{children}</span>
}
// two blocks that sit apart on screen (a title and its sub-line): a space between them in the DOM
export const Sp = () => <>{' '}</>
