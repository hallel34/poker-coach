# PokerBear — brand system (brand guide v2 visuals)

Renamed from POKIO on 2026-11-30: an existing real-money poker app is called Pokio.
The owner chose **PokerBear**. The bear identity (head emblem, character, lockup, motion videos) followed the same day.

**PokerBear** · *PLAY SMART. THINK DEEP.* · *Learn Poker. Level Up.*
Premium, gamified poker training for beginners and regular players. Training only, play money.
Sources from the owner (approved direction 2026-11-29) are in `design/source/`
(brand guide v2, screen concepts v2) and `design/source/bear/` (PokerBear: poses, head, icon, lockup).

## Logo
| piece | what | where |
|---|---|---|
| Bear-head emblem | the owner's faceted obsidian bear head with gold lines, emerald gem and eyes — `src/assets/emblem*.webp`, `public/brand/emblem.webp` | header mark (`BrandMark`), intro, loading screen, loader, OG image, share cards, maskable/Apple icons |
| App icon | the owner's tile (`design/source/bear/app-icon.jpg`) | favicon 32, icon 192/512 |
| Wordmark | POKERBEAR in **Outfit 800**, ivory, as **outlines** (`src/wordmark.ts`, `scripts/make-wordmark.py`) | next to the head, as in the owner's lockup |
- Tagline: Outfit 700, gold, letter-spaced. Light surfaces: green wordmark.
- Components: `BrandLogo` (horizontal / stacked / icon, `tone`, `tagline`), `BrandMark`, `BrandWordmark`,
  `BrandEmblem`, `BrandLoader`. Brand sheet: open the app with `#brand`.

## Colour
| | hex | use |
|---|---|---|
| Poker Green | `#073B2E` | environment, primary surfaces, felt |
| Royal Gold | `#D9AD55` | XP, rewards, milestones, key progress — earned, never decoration |
| Midnight | `#171B1B` | emblem body, cards/panels, text on light |
| Ivory | `#F2EFE7` | text on dark, light surfaces |
| Emerald *(supporting)* | `#2BB27A` | correct answers, the bear's gem and eyes, success |
All text pairs ≥ 4.5:1 (smoke-p1 computes it from the live tokens).

## Type
Outfit 700/800 (Latin headings, numbers, wordmark, brand labels) + Heebo 400/700/800
(Hebrew, full RTL). Two families, subset woff2 (`scripts/subset-fonts.py`). Tabular figures.

## The bear — the character
The owner's 3D renders (black fur, gold markings, emerald chest gem, white gloves, gold
sneakers), cut out on transparency by `scripts/make-brand-assets.py`: the pose sheet for
wave / thumbs / think / rest, the motion videos' frames (sharper) for celebrate and crown.
6 poses × 120/200/320 px WebP; the browser picks by size and screen density.
| pose | used for |
|---|---|
| wave | onboarding (step 1) |
| celebrate | the correct moment (daily challenge; a drill point that becomes "יושבת"); lesson complete |
| thumbs | encouragement (placement not passed, a wrong daily answer) |
| think | the coach's empty state |
| crown | achievements |
| rest | hearts out (come back after midnight) |
Never on every screen, never next to the poker table.

## Motion (§05)
- Intro 7.5 s (first launch only, skippable, `#intro` replays): bear-head push-in, gold light sweep, wordmark reveal, underline draw, taglines.
- Correct 3.5 s: the bear pops (ease-out-back), emerald glow, gold particles, "נכון!" + gold XP pill. Never blocks taps.
- Achievement 4 s: rotating gold rays, crown pose, coins, "הישג חדש!" + underline draw. Tap closes.
- Loader 2.5 s loop: emblem bob, breathing emerald glow, shimmering gold line.
- `prefers-reduced-motion`: end frame only.

## Names
In the product: PokerBear Journey (the path), Daily Quests, Poker Challenges (weekly + daily),
PokerBear Coach. **Reserved** until the features exist: PokerBear League, Hall of Fame.
**Player Card**: proposal, waiting for the owner's confirmation — not shown.
Storage keys keep `poker-coach-*` so progress survives the rename.

## Regenerating
```
python3 scripts/make-brand-assets.py      # bear poses + head emblem from design/source/bear
python3 scripts/make-wordmark.py          # POKERBEAR outlines from Outfit 800
python3 scripts/subset-fonts.py           # Heebo + Outfit subsets
node tests/compile-tests.mjs && PW_CORE=… CHROME=… node scripts/make-icons.mjs   # icons, OG, loading screen
```
