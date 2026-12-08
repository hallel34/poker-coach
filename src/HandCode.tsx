import type { ReactNode } from 'react'
// table phone round (item 1.2): a hand code — "(9-9, 2-2)", "(A-A, K-K)", "(6-6-6)" — is Latin inside Hebrew;
// each one is isolated in <bdi dir="ltr"> so RTL never turns it around ("(8-J-J, 8"), wherever engine text shows
const R = '(?:10|[2-9AKQJT])'
const CODE = new RegExp(`\\(${R}(?:-${R})+(?:, ?${R}(?:-${R})+)*\\)`, 'g')
export function WithCodes({ text }: { text: string }) {
  const out: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(CODE)) {
    out.push(text.slice(at, m.index), <bdi key={m.index} dir="ltr" className="hand-code">{m[0]}</bdi>)
    at = m.index + m[0].length
  }
  if (!out.length) return <>{text}</>
  out.push(text.slice(at))
  return <>{out}</>
}
