// POKIO logo system + the Spade mascot. Pure SVG (no fonts, no emoji), so it
// is crisp at any size and reads at 32 px. Geometry lives in brand.ts.
import { BRAND, SYMBOL_BODY, SYMBOL_STEM, SYMBOL_CHEVRON, SYMBOL_CHEVRON_WIDTH, WORDMARK, WORD_STROKE, WORD_W, WORD_H } from './brand'

// tone: 'dark' = for dark backgrounds (ivory ink), 'light' = for light backgrounds (midnight ink)
type Tone = 'dark' | 'light'
const ink = (t: Tone) => (t === 'dark' ? BRAND.ivory : BRAND.midnight)

export function PokioSymbol({ size = 32, tone = 'dark', title }: { size?: number; tone?: Tone; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="pokio-symbol" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={SYMBOL_BODY} fill={ink(tone)} />
      <path d={SYMBOL_STEM} fill={ink(tone)} />
      <path d={SYMBOL_CHEVRON} fill="none" stroke={BRAND.gold} strokeWidth={SYMBOL_CHEVRON_WIDTH} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PokioWordmark({ height = 20, tone = 'dark' }: { height?: number; tone?: Tone }) {
  return (
    <svg height={height} width={(height * WORD_W) / WORD_H} viewBox={`0 0 ${WORD_W} ${WORD_H}`} className="pokio-wordmark" aria-hidden="true">
      {WORDMARK.map((l, i) => (
        <path key={i} d={l.d} fill="none" stroke={l.gold ? BRAND.gold : ink(tone)} strokeWidth={WORD_STROKE} strokeLinecap={l.gold ? 'round' : 'butt'} strokeLinejoin="miter" />
      ))}
    </svg>
  )
}

// The app icon: the symbol on a Poker Green tile (used in the header and on the loading screen)
export function PokioIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="pokio-icon" aria-hidden="true">
      <defs>
        <linearGradient id="pk-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0B5040" /><stop offset="1" stopColor={BRAND.green} /></linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="15" fill="url(#pk-tile)" stroke={BRAND.gold} strokeOpacity=".55" strokeWidth="1.5" />
      <g transform="translate(12 10) scale(.625)">
        <path d={SYMBOL_BODY} fill={BRAND.ivory} />
        <path d={SYMBOL_STEM} fill={BRAND.ivory} />
        <path d={SYMBOL_CHEVRON} fill="none" stroke={BRAND.gold} strokeWidth={SYMBOL_CHEVRON_WIDTH} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

// Horizontal lockup (icon + wordmark) or the icon alone. Always has an accessible name.
export function PokioLogo({ variant = 'horizontal', size = 36, tone = 'dark' }: { variant?: 'horizontal' | 'icon'; size?: number; tone?: Tone }) {
  if (variant === 'icon') return <span className="pokio-logo" role="img" aria-label={BRAND.name}><PokioIcon size={size} /></span>
  return (
    <span className="pokio-logo horizontal" role="img" aria-label={BRAND.name} style={{ gap: Math.round(size * 0.28) }}>
      <PokioIcon size={size} />
      <PokioWordmark height={Math.round(size * 0.5)} tone={tone} />
    </span>
  )
}

// ---------- Spade — the mascot ----------
// A premium black spade with emerald eyes and a gold bow tie. Used sparingly:
// onboarding, a right answer worth celebrating, achievements, empty states.
export type SpadeMood = 'idle' | 'cheer' | 'think' | 'wow' | 'sad' | 'wave'
export function Spade({ mood = 'idle', size = 64, className = '' }: { mood?: SpadeMood; size?: number; className?: string }) {
  const eye = (cx: number) => {
    if (mood === 'cheer') return <path d={`M${cx - 4.5} 29 Q ${cx} 23.5 ${cx + 4.5} 29`} fill="none" stroke={BRAND.emerald} strokeWidth="3" strokeLinecap="round" />
    if (mood === 'sad') return <g><ellipse cx={cx} cy={30} rx="3.6" ry="3.2" fill={BRAND.emerald} /><path d={`M${cx - 5} ${cx < 32 ? 25 : 22.5} L ${cx + 5} ${cx < 32 ? 22.5 : 25}`} stroke="#5d6b66" strokeWidth="2" strokeLinecap="round" /></g>
    const r = mood === 'wow' ? 5 : 4.2
    const look = mood === 'think' ? -1.6 : 0
    return (
      <g>
        <ellipse cx={cx} cy={28} rx={r} ry={r + 0.8} fill={BRAND.emerald} />
        <circle cx={cx + 1.1 + look} cy={26.3 + look} r="1.5" fill="#E9FFF6" />
      </g>
    )
  }
  const mouth = mood === 'wow' ? <ellipse cx="32" cy="37.5" rx="3.2" ry="3.8" fill="#0B0E0E" stroke={BRAND.gold} strokeWidth="1" />
    : mood === 'sad' ? <path d="M27 40 Q32 36.5 37 40" fill="none" stroke={BRAND.ivory} strokeWidth="2.2" strokeLinecap="round" />
      : mood === 'think' ? <path d="M28.5 38.5 L 35.5 37.5" stroke={BRAND.ivory} strokeWidth="2.2" strokeLinecap="round" />
        : <path d={mood === 'cheer' ? 'M25.5 35 Q32 43 38.5 35 Z' : 'M27 36 Q32 40.5 37 36'} fill={mood === 'cheer' ? '#0B0E0E' : 'none'} stroke={BRAND.ivory} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`spade-mascot mood-${mood} ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`sp-body-${mood}`} x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stopColor="#2C3333" /><stop offset=".55" stopColor={BRAND.midnight} /><stop offset="1" stopColor="#0A0C0C" /></linearGradient>
      </defs>
      {mood === 'cheer' && <g fill={BRAND.gold}><path d="M8 10 l1.6 3.6 3.6 1.6 -3.6 1.6 -1.6 3.6 -1.6 -3.6 -3.6 -1.6 3.6 -1.6Z" /><path d="M55 6 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2Z" /></g>}
      {mood === 'think' && <g fill={BRAND.gold}><circle cx="52" cy="14" r="2.2" /><circle cx="57" cy="7.5" r="3" /></g>}
      {mood === 'wave' && <g className="sp-arm"><path d="M52 34 Q 58 28 57 19" fill="none" stroke={BRAND.gold} strokeOpacity=".8" strokeWidth="7.4" strokeLinecap="round" /><path d="M52 34 Q 58 28 57 19" fill="none" stroke="#1E2424" strokeWidth="5" strokeLinecap="round" /></g>}
      <path d={SYMBOL_STEM} fill="#0A0C0C" />
      <path d={SYMBOL_BODY} fill={`url(#sp-body-${mood})`} stroke={BRAND.gold} strokeOpacity=".7" strokeWidth="1.2" />
      {/* gold bow tie where the stem meets the body */}
      <path d="M32 46 L 25.5 42.5 L 25.5 49.5 Z M32 46 L 38.5 42.5 L 38.5 49.5 Z" fill={BRAND.gold} />
      <circle cx="32" cy="46" r="1.8" fill="#B8893A" />
      {eye(24.5)}{eye(39.5)}
      {mouth}
      {/* emerald gloss on the crown */}
      <path d="M32 9 C 34.5 14 39 18.5 43 22" fill="none" stroke={BRAND.emerald} strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

// Dev brand sheet (open the app with #brand): every logo variant and mascot mood, both tones.
export function BrandSheet() {
  const moods: SpadeMood[] = ['idle', 'cheer', 'think', 'wow', 'sad', 'wave']
  return (
    <div className="brand-sheet" dir="ltr">
      <div className="bs-row" style={{ background: BRAND.green }}><PokioLogo size={64} /><PokioLogo size={32} /><PokioLogo variant="icon" size={32} /><PokioSymbol size={32} /><PokioSymbol size={16} /></div>
      <div className="bs-row" style={{ background: BRAND.ivory }}><PokioLogo size={64} tone="light" /><PokioSymbol size={48} tone="light" /><PokioWordmark height={24} tone="light" /></div>
      <div className="bs-row" style={{ background: BRAND.green }}>{moods.map(m => <Spade key={m} mood={m} size={110} />)}</div>
      <div className="bs-row" style={{ background: BRAND.midnight }}>{moods.map(m => <Spade key={m} mood={m} size={40} />)}</div>
    </div>
  )
}

// Latin brand label above a Hebrew section title ("POKIO JOURNEY" over "המסלול").
// The label is a name, read as-is; the Hebrew title stays the accessible heading.
export function Eyebrow({ children }: { children: string }) {
  return <div className="eyebrow-wrap"><span className="brand-eyebrow" lang="en">{children}</span></div>
}
