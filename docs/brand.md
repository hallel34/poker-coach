# POKIO — brand system

**POKIO** · *PLAY SMART. THINK DEEP.* · *Learn Poker. Level Up.*
A premium, gamified poker trainer for beginners and regular players: smart,
friendly, competitive, never childish. Training only, on play money.

## Colour
| token | hex | use |
|---|---|---|
| Poker Green | `#073B2E` | the environment: page background, felt, app icon tile |
| Royal Gold | `#D9AD55` | XP, achievements, rewards, milestones, progress, the primary button |
| Midnight | `#171B1B` | cards and panels, the table rail, ink on light backgrounds |
| Ivory | `#F2EFE7` | reading text on dark |
Muted text `#B7C4BC` / `#93A69C`. Every text/background pair is ≥ 4.5:1 (AA);
tests/smoke-p1.mjs computes the ratios from the live CSS tokens.

## Logo (`src/Brand.tsx`, geometry in `src/brand.ts`)
- **Symbol**: a geometric spade (two round lobes, a sharp crown, tapered stem) with
  a gold *level-up chevron* cut into the body. Reads at 16–32 px.
- **Wordmark**: P O K I O as monoline geometry (no font); the last O is a gold
  *progress ring* with a gap at the top.
- Variants: `PokioLogo` horizontal (icon tile + wordmark) or `variant="icon"`;
  `tone="dark"` (ivory ink, for dark backgrounds) / `tone="light"` (midnight ink).
  `PokioSymbol`, `PokioWordmark`, `PokioIcon` for custom layouts. Never a font
  glyph or emoji. Brand sheet: open the app with `#brand`.
- App icons, favicon, OG image and the loading screen are generated from the same
  geometry: `node tests/compile-tests.mjs && node scripts/make-icons.mjs` (PW_CORE/CHROME).

## Spade — the mascot
A premium black spade, emerald eyes, gold bow tie. Moods: idle, cheer, think, wow,
sad, wave. Used **only** on: onboarding (wave), the coach's empty state (think),
achievement toasts (cheer), the daily challenge result, lesson complete / hearts out
/ placement result. Not on every screen.

## Type
Rubik 600/800 — headings, big numbers, card ranks, Latin brand labels.
Heebo 400/700/800 — reading text. Two families, self-hosted woff2 subsets
(`scripts/subset-fonts.py`). Tabular figures for amounts and counters. ₪ always from Heebo.

## Names in the product
POKIO Journey (the path) · Daily Quests · Poker Challenges (weekly + daily) ·
Hall of Fame (achievements) · POKIO Coach (what to improve today) · POKIO League
(the skill-rank ladder in the profile — it is *not* a ranking against other
players; there are no accounts) · Player Card (the player header / profile).
Shown as small Latin labels above the Hebrew section titles; the Hebrew title
remains the heading. Storage keys keep the old `poker-coach-*` names so progress survives.
