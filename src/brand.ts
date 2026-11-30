// PokerBear brand constants and the simplified mark's geometry (brand guide v2).
// One source for the React logo, the canvas share card and the generated icons.
// Pure data, no DOM.
//
// Two tiers: the dimensional emblem (a render: src/assets/emblem*.webp) for
// hero, splash, store and large use; this simplified geometric mark (SVG) for
// 32 px, favicon and UI. Original construction: two lobes + apex + stem, an
// inner diamond (emerald), gold rim, obsidian body. No face on the mark.
import { WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } from './wordmark'

export const BRAND = {
  name: 'PokerBear',
  tagline: 'PLAY SMART. THINK DEEP.',
  tagline2: 'Learn Poker. Level Up.',
  green: '#073B2E', // Poker Green — environment, primary surfaces
  gold: '#D9AD55', // Royal Gold — XP, rewards, milestones, key progress
  midnight: '#171B1B', // Midnight — emblem body, text on light
  ivory: '#F2EFE7', // Ivory — text on dark, light surfaces
  emerald: '#2BB27A', // Emerald (supporting) — correct answers, inner gem, success
} as const

// ---- simplified mark, viewBox 0 0 64 64 ----
// lobes: circles r=13 at (20,37) and (44,37); apex at (32,4); notch at (32,42)
export const MARK_BODY = 'M32 4 C 36 12 47 20 53.19 27.81 A 13 13 0 1 1 34.04 45.36 L 32 42 L 29.96 45.36 A 13 13 0 1 1 10.81 27.81 C 17 20 28 12 32 4 Z'
export const MARK_STEM = 'M32 41.5 C 32.9 49 36.6 55 43 58.2 L 43 60.5 L 21 60.5 L 21 58.2 C 27.4 55 31.1 49 32 41.5 Z'
export const MARK_GEM = 'M32 18.5 L 37.6 28 L 32 37.5 L 26.4 28 Z'
export const MARK_GLOSS = 'M17.5 26 C 20 20 25 15 29 11' // soft highlight on the left shoulder
export const MARK_RIM = 2.6

export { WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX }
