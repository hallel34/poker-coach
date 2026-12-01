// Hebrew number + noun agreement for counters (review 2026-11-30 #4a). Pure, unit-tested.
// 1 → singular with "אחד/אחת", 2 → the dual form where Hebrew has one, else "N <plural>".

// the full phrase: "יום אחד ברצף" / "יומיים ברצף" / "3 ימים ברצף" (0 → "0 ימים ברצף")
export function streakDays(n: number): string {
  return n === 1 ? 'יום אחד ברצף' : n === 2 ? 'יומיים ברצף' : `${n} ימים ברצף`
}
// the label under a big number (the number is shown on its own): "יום ברצף" / "ימים ברצף"
export function streakUnit(n: number): string {
  return n === 1 ? 'יום ברצף' : 'ימים ברצף'
}
// "יד אחת הסתיימה" / "2 ידיים הסתיימו"
export function handsEnded(n: number): string {
  return n === 1 ? 'יד אחת הסתיימה' : `${n} ידיים הסתיימו`
}
// "+15 XP" inside Hebrew text: a leading "+" is direction-neutral and jumps to the other
// side ("XP 15+"). Wrap the amount in an LTR isolate (U+2066 … U+2069) so it reads right.
export function plusXp(n: number): string {
  return `⁦+${n} XP⁩`
}
// "120 XP" inside a Hebrew sentence ("עוד 120 XP לרמה הבאה"), isolated LTR
export function xpAmount(n: number): string {
  return `\u2066${n} XP\u2069`
}

// Sentences: split only at . ! ? followed by a space or the end, so "₪13.50", "0.5" and
// "A.K" stay whole (user test 2026-12-01: "₪2 לקופה של ₪13.50 …" lost its first half).
export function sentences(s: string): string[] {
  return s.match(/[^]*?[.!?]+(?:\s+|$)|[^]+$/g) ?? [s]
}
// "One fact per line": the first sentence carries the point; a first sentence too short
// to explain anything takes the next one with it. lead + rest always rebuild the text.
export function leadSentence(s: string, minLead = 45): string {
  let out = ''
  for (const p of sentences(s)) { out += p; if (out.trim().length >= minLead) break }
  return out.trim()
}
export function restAfterLead(s: string, minLead = 45): string {
  return s.slice(leadSentence(s, minLead).length).trim()
}
