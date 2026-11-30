// PokerBear logo system + Spade (brand guide v2 visuals, renamed 2026-11-30).
// - BrandMark: the simplified geometric mark (SVG) — UI, 32 px, favicon.
// - BrandEmblem: the dimensional emblem (render) — splash, hero, loader, large use.
// - BrandWordmark: POKERBEAR in Outfit 800 (POKER ink + BEAR gold), as outlines (no font needed).
// - Spade: the character, as the owner's 3D renders (6 poses, transparent WebP).
//   Used selectively: onboarding, correct answers, encouragement, achievements,
//   empty states, loading. Never on every screen, never next to the poker table.
import { BRAND, MARK_BODY, MARK_STEM, MARK_GEM, MARK_GLOSS, MARK_RIM, WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } from './brand'
import emblem1 from './assets/emblem.webp'
import emblem2 from './assets/emblem@2x.webp'
import emblemHero from './assets/emblem-hero.webp'

// tone: 'dark' = on dark surfaces (ivory wordmark), 'light' = on light surfaces (green wordmark)
type Tone = 'dark' | 'light'

let gid = 0
export function BrandMark({ size = 32, title }: { size?: number; title?: string }) {
  const id = `pkm${++gid}`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="pokio-mark" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stopColor="#3A4040" /><stop offset=".45" stopColor="#121515" /><stop offset="1" stopColor="#050606" /></linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F6DE9A" /><stop offset=".5" stopColor={BRAND.gold} /><stop offset="1" stopColor="#9C7428" /></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7BF0BE" /><stop offset=".5" stopColor={BRAND.emerald} /><stop offset="1" stopColor="#0E6B45" /></linearGradient>
      </defs>
      <path d={MARK_STEM} fill={`url(#${id}b)`} stroke={`url(#${id}r)`} strokeWidth={MARK_RIM} strokeLinejoin="round" />
      <path d={MARK_BODY} fill={`url(#${id}b)`} stroke={`url(#${id}r)`} strokeWidth={MARK_RIM} strokeLinejoin="round" />
      <path d={MARK_GLOSS} fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="2.2" strokeLinecap="round" />
      <path d={MARK_GEM} fill={`url(#${id}g)`} stroke={`url(#${id}r)`} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export function BrandWordmark({ height = 20, tone = 'dark' }: { height?: number; tone?: Tone }) {
  const b = WORDMARK_BOX
  return (
    <svg height={height} width={(height * b.w) / b.h} viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`} className="pokio-wordmark" aria-hidden="true">
      <path d={WORDMARK_D} fill={tone === 'dark' ? BRAND.ivory : BRAND.green} />
      <path d={WORDMARK_ACCENT_D} fill={tone === 'dark' ? BRAND.gold : '#8A6A22'} />
    </svg>
  )
}

// Lockups. Always one accessible name: "PokerBear".
export function BrandLogo({ variant = 'horizontal', size = 36, tone = 'dark', tagline = false }: { variant?: 'horizontal' | 'icon' | 'stacked'; size?: number; tone?: Tone; tagline?: boolean }) {
  if (variant === 'icon') return <span className="pokio-logo" role="img" aria-label={BRAND.name}><BrandMark size={size} /></span>
  const word = <BrandWordmark height={Math.round(size * 0.52)} tone={tone} />
  return (
    <span className={`pokio-logo ${variant} tone-${tone}`} role="img" aria-label={tagline ? `${BRAND.name} — ${BRAND.tagline}` : BRAND.name} style={{ gap: Math.round(size * (variant === 'stacked' ? 0.2 : 0.26)) }}>
      <BrandMark size={size} />
      {tagline ? <span className="pokio-words">{word}<span className="pokio-tagline" aria-hidden="true">{BRAND.tagline}</span></span> : word}
    </span>
  )
}

// The dimensional emblem (render). size = height in px.
export function BrandEmblem({ size = 96, hero = false, className = '' }: { size?: number; hero?: boolean; className?: string }) {
  return <img className={`pokio-emblem ${className}`} src={hero ? emblemHero : emblem2} srcSet={hero ? undefined : `${emblem1} 1x, ${emblem2} 2x`} height={size} width={Math.round(size * 469 / 566)} alt="" aria-hidden="true" decoding="async" />
}

// ---------- Spade — the character ----------
export type SpadePose = 'wave' | 'celebrate' | 'thumbs' | 'think' | 'crown' | 'rest'
// three heights per pose (120/200/320 px, made by scripts/make-brand-assets.py); the browser picks one
const FILES = import.meta.glob('./assets/spade/*.webp', { eager: true, import: 'default' }) as Record<string, string>
const RATIO: Record<SpadePose, number> = { wave: 358 / 439, celebrate: 401 / 447, thumbs: 338 / 440, think: 327 / 429, crown: 421 / 428, rest: 389 / 398 }
export function Spade({ pose = 'thumbs', size = 96, className = '', eager = false }: { pose?: SpadePose; size?: number; className?: string; eager?: boolean }) {
  const r = RATIO[pose]
  const set = [120, 200, 320].map(h => `${FILES[`./assets/spade/${pose}-${h}.webp`]} ${Math.round(h * r)}w`).join(', ')
  const w = Math.round(size * r)
  return <img className={`spade-char pose-${pose} ${className}`} src={FILES[`./assets/spade/${pose}-200.webp`]} srcSet={set} sizes={`${w}px`} height={size} width={w} alt="" aria-hidden="true" loading={eager ? 'eager' : 'lazy'} decoding="async" />
}

// Latin brand label above a Hebrew section title ("PokerBear Journey" over "המסלול").
export function Eyebrow({ children }: { children: string }) {
  return <div className="eyebrow-wrap"><span className="brand-eyebrow" lang="en">{children}</span></div>
}

// Branded loader (guide: emblem bob, breathing emerald glow, shimmering gold progress line).
export function BrandLoader({ label = 'טוען…', size = 72 }: { label?: string; size?: number }) {
  return (
    <div className="pokio-loader" role="status">
      <span className="pl-emblem"><BrandEmblem size={size} /></span>
      <span className="pl-line" aria-hidden="true"><i /></span>
      <span className="pl-label">{label}</span>
    </div>
  )
}

// Dev brand sheet (open the app with #brand): logo tiers, tones, sizes, Spade poses.
export function BrandSheet() {
  const poses: SpadePose[] = ['wave', 'celebrate', 'thumbs', 'think', 'crown', 'rest']
  return (
    <div className="brand-sheet" dir="ltr">
      <div className="bs-row" style={{ background: BRAND.green }}><BrandLogo size={72} tagline /><BrandLogo size={36} /><BrandMark size={32} /><BrandMark size={16} /><BrandEmblem size={140} /></div>
      <div className="bs-row" style={{ background: BRAND.ivory }}><BrandLogo size={72} tone="light" tagline /><BrandLogo size={36} tone="light" /><BrandMark size={48} /></div>
      <div className="bs-row" style={{ background: BRAND.midnight }}><BrandLoader /><BrandLogo variant="stacked" size={64} tagline /></div>
      <div className="bs-row" style={{ background: BRAND.green }}>{poses.map(p => <Spade key={p} pose={p} size={150} eager />)}</div>
    </div>
  )
}
