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

// Number + noun for every counter (user test 2026-12-01 stage 2): "יום אחד", "שיעור אחד",
// "ירד לב אחד" — never "1 ימים". fem → "אחת". A dual form ("יומיים") is used for 2 when given.
export function plural(n: number, one: string, many: string, fem = false, two?: string): string {
  if (n === 1) return `${one} ${fem ? 'אחת' : 'אחד'}`
  if (n === 2 && two) return two
  return `${n} ${many}`
}
// The noun alone, for a label under a big number: 1 → "שיעור", else "שיעורים".
export function unitOf(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}
// Round 4: the ONE way a "label: value" text is built — always one space after the colon,
// never one before it (no "היום:150", no "זמן :2"). Labels may be passed with or without a colon.
export function kv(label: string, value: string | number): string {
  return `${label.replace(/\s*:\s*$/, '')}: ${String(value).trim()}`
}
// Round 5: the one way to put a title and its value together — always "title: value", one space
export const label = (title: string, value: string | number): string => kv(title, value)
export const N = {
  day: (n: number) => plural(n, 'יום', 'ימים', false, 'יומיים'),
  lesson: (n: number) => plural(n, 'שיעור', 'שיעורים'),
  heart: (n: number) => plural(n, 'לב', 'לבבות'),
  decision: (n: number) => plural(n, 'החלטה', 'החלטות', true),
  hand: (n: number) => plural(n, 'יד', 'ידיים', true),
  point: (n: number) => plural(n, 'נקודה', 'נקודות', true),
  rightAnswer: (n: number) => plural(n, 'תשובה נכונה', 'תשובות נכונות', true),
  chip: (n: number) => plural(n, 'צ׳יפ', 'צ׳יפים'),
  task: (n: number) => plural(n, 'משימה', 'משימות', true),
}

// Round 6: one template filler for the code's own strings. "{name}" takes vars.name; a missing,
// empty or NaN value throws instead of leaving a hole in the sentence.
export function tpl(template: string, vars: Record<string, string | number | undefined | null>): string {
  return template.replace(/\{(\w+)\}/g, (_m, k: string) => {
    const v = vars[k]
    if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v)) || String(v).trim() === '') throw new Error(`tpl: empty "${k}" in "${template}"`)
    return String(v)
  })
}
