// PokerBear brand constants.
// One source for the React logo, the canvas share card and the generated icons.
// Pure data, no DOM. The emblem is the owner's bear-head render (src/assets/emblem*.webp).
import { WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } from './wordmark'

export const BRAND = {
  name: 'PokerBear',
  tagline: 'PLAY SMART. THINK DEEP.',
  tagline2: 'Learn Poker. Level Up.',
  // Round 4: the splash and every text a player sees is Hebrew; the Latin lines stay for the brand sheet only.
  taglineHe: 'משחקים חכם',
  taglineHe2: 'לומדים פוקר, עולים שלב',
  green: '#073B2E', // Poker Green — environment, primary surfaces
  gold: '#D9AD55', // Royal Gold — XP, rewards, milestones, key progress
  midnight: '#171B1B', // Midnight — emblem body, text on light
  ivory: '#F2EFE7', // Ivory — text on dark, light surfaces
  emerald: '#2BB27A', // Emerald (supporting) — correct answers, the bear's gem and eyes, success
} as const

export { WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX }
