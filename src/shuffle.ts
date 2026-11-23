// Fisher–Yates shuffle, shared by the quiz (App.tsx prepare) and the
// lesson player (answer buttons). Never mutates its input; `rng` is
// injectable so tests can seed it.
export function shuffleArr<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
