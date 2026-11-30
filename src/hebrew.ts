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
