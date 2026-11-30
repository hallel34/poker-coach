# POKIO — brand system (implements brand guide v2)

**POKIO** · *PLAY SMART. THINK DEEP.* · *Learn Poker. Level Up.*
Premium, gamified poker training for beginners and regular players. Training only, play money.
Sources from the owner (approved direction 2026-11-29) are in `design/source/`
(brand guide v2, screen concepts v2, Spade pose sheet, emblem render).

## Logo — two tiers
| tier | what | where |
|---|---|---|
| Dimensional emblem | the render (obsidian, gold rim, emerald gem) — `src/assets/emblem*.webp`, `public/brand/emblem.webp` | intro, loading screen, loader, app icons, OG image, share cards |
| Simplified mark | original geometric SVG: two lobes + apex + stem, inner emerald diamond, gold rim — `PokioMark` (`src/brand.ts`) | header, favicon, UI, ≤ 32 px, table watermark |
- Wordmark: POKIO in **Outfit 800**, uppercase, tracking 10%, as **outlines**
  (`src/wordmark.ts`, made by `scripts/make-wordmark.py`) — never a font glyph or emoji.
- Tagline: Outfit 700, gold, letter-spaced. On ivory below 18 px the tagline uses a darker gold (AA).
- Dark surfaces: emblem/mark + ivory wordmark. Light surfaces: green wordmark.
- Components: `PokioLogo` (horizontal / stacked / icon, `tone`, `tagline`), `PokioMark`,
  `PokioWordmark`, `PokioEmblem`, `PokioLoader`. Brand sheet: open the app with `#brand`.

## Colour
| | hex | use |
|---|---|---|
| Poker Green | `#073B2E` | environment, primary surfaces, felt |
| Royal Gold | `#D9AD55` | XP, rewards, milestones, key progress — earned, never decoration |
| Midnight | `#171B1B` | emblem body, cards/panels, text on light |
| Ivory | `#F2EFE7` | text on dark, light surfaces |
| Emerald *(supporting)* | `#2BB27A` | correct answers, the inner gem, success |
All text pairs ≥ 4.5:1 (smoke-p1 computes it from the live tokens).

## Type
Outfit 700/800 (Latin headings, numbers, wordmark, brand labels) + Heebo 400/700/800
(Hebrew, full RTL). Two families, subset woff2 (`scripts/subset-fonts.py`). Tabular figures.

## Spade — the character
The owner's 3D renders, cut out on transparency by `scripts/make-brand-assets.py`
(6 poses × 120/200/320 px WebP; the browser picks by size and screen density).
| pose | used for |
|---|---|
| wave | onboarding (step 1) |
| celebrate | the correct moment (daily challenge; a drill point that becomes "יושבת"); lesson complete |
| thumbs | encouragement (placement not passed, a wrong daily answer) |
| think | the coach's empty state |
| crown | achievements |
| rest | hearts out (come back after midnight) |
Never on every screen, never next to the poker table. The mark has no face.

## Motion (§05)
- Intro 7.5 s (first launch only, skippable, `#intro` replays): emblem push-in, gold light sweep, POKIO reveal, underline draw, taglines.
- Correct 3.5 s: Spade pops (ease-out-back), emerald glow, gold particles, "נכון!" + gold XP pill. Never blocks taps.
- Achievement 4 s: rotating gold rays, crown pose, coins, "הישג חדש!" + underline draw. Tap closes.
- Loader 2.5 s loop: emblem bob, breathing emerald glow, shimmering gold line.
- `prefers-reduced-motion`: end frame only.

## Names
In the product: POKIO Journey (the path), Daily Quests, Poker Challenges (weekly + daily),
POKIO Coach. **Reserved** until the features exist: POKIO League, Hall of Fame.
**Player Card**: proposal, waiting for the owner's confirmation — not shown.
Storage keys keep `poker-coach-*` so progress survives the rename.

## Regenerating
```
python3 scripts/make-brand-assets.py      # Spade poses + emblem from design/source
python3 scripts/make-wordmark.py          # POKIO outlines from Outfit 800
python3 scripts/subset-fonts.py           # Heebo + Outfit subsets
node tests/compile-tests.mjs && PW_CORE=… CHROME=… node scripts/make-icons.mjs   # icons, OG, loading screen
```
