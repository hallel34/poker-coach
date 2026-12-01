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
