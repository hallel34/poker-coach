// POKIO brand geometry and colours — one source for the React logo, the
// canvas share card and the generated app icons. Pure data, no DOM.
//
// Symbol: a geometric spade (two round lobes, a sharp crown, a tapered stem)
// with a gold "level-up" chevron cut into its body — play smart, move up.
// Wordmark: P O K I O drawn as monoline geometry (no font needed); the last
// O is a gold progress ring with a gap at the top.

export const BRAND = {
  name: 'POKIO',
  tagline: 'PLAY SMART. THINK DEEP.',
  tagline2: 'Learn Poker. Level Up.',
  green: '#073B2E', // Poker Green — the environment
  gold: '#D9AD55', // Royal Gold — XP, rewards, milestones
  midnight: '#171B1B', // Midnight — surfaces, ink on light
  ivory: '#F2EFE7', // Ivory — text on dark
  emerald: '#1FA67A', // the mascot's eyes / small highlights
} as const

// ---- symbol, viewBox 0 0 64 64 ----
// Spade body: crown point at the top, two lobes (circles r=13 at 20,37 and 44,37),
// joined by straight tangents; stem as a separate tapered shape.
export const SYMBOL_BODY = 'M32 4 C 36 12 47 20 53.19 27.81 A 13 13 0 1 1 34.04 45.36 L 32 42 L 29.96 45.36 A 13 13 0 1 1 10.81 27.81 C 17 20 28 12 32 4 Z'
export const SYMBOL_STEM = 'M32 40 L 38.5 58 Q 39.2 60 37 60 L 27 60 Q 24.8 60 25.5 58 Z'
export const SYMBOL_CHEVRON = 'M23 37 L 32 28 L 41 37' // stroked, width 5.5, round caps
export const SYMBOL_CHEVRON_WIDTH = 5.5

// ---- wordmark, viewBox 0 0 161 40, stroke width 7 (letters: P 0–26, O 31–71, K 76–104, I 109–116, O 121–161) ----
export const WORD_STROKE = 7
export const WORDMARK: { d: string; gold?: boolean }[] = [
  { d: 'M3.5 36.5 V3.5 H13 A9.5 9.5 0 0 1 13 22.5 H3.5' }, // P
  { d: 'M67.5 20 A16.5 16.5 0 1 1 34.5 20 A16.5 16.5 0 1 1 67.5 20 Z' }, // O
  { d: 'M79.5 3.5 V36.5 M103 3.5 L81 22 M87 16.5 L103.5 36.5' }, // K
  { d: 'M112.5 3.5 V36.5' }, // I
  // gold progress ring with a gap at the top (from -70° clockwise to -110°)
  { d: 'M146.64 4.5 A16.5 16.5 0 1 1 135.36 4.5', gold: true },
]
export const WORD_W = 161
export const WORD_H = 40
