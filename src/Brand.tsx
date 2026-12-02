// PokerBear logo system + the bear (owner's renders, 2026-11-30).
// - BrandMark: the bear-head emblem as a small image — header, UI, table watermark.
// - BrandEmblem: the same head render, larger — splash, intro, loader, icons, OG.
// - BrandWordmark: POKERBEAR in Outfit 800, ivory, as outlines (no font needed).
// - Bear: the character, as the owner's 3D renders (6 poses, transparent WebP).
//   Used selectively: onboarding, correct answers, encouragement, achievements,
//   empty states. Never on every screen, never next to the poker table.
import { BRAND, WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } from './brand'
import emblem1 from './assets/emblem.webp'
import emblem2 from './assets/emblem@2x.webp'
import emblemHero from './assets/emblem-hero.webp'

// tone: 'dark' = on dark surfaces (ivory wordmark), 'light' = on light surfaces (green wordmark)
type Tone = 'dark' | 'light'

// The bear head (render) at UI sizes. Decorative unless given a title.
export function BrandMark({ size = 32, title }: { size?: number; title?: string }) {
  return <img className="pokio-mark" src={emblem2} srcSet={`${emblem1} 1x, ${emblem2} 2x`} height={size} width={Math.round(size * HEAD_RATIO)} alt={title ?? ''} aria-hidden={title ? undefined : true} decoding="async" />
}
const HEAD_RATIO = 535 / 562

export function BrandWordmark({ height = 20, tone = 'dark' }: { height?: number; tone?: Tone }) {
  const b = WORDMARK_BOX
  return (
    <svg height={height} width={(height * b.w) / b.h} viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`} className="pokio-wordmark" aria-hidden="true">
      <path d={WORDMARK_D} fill={tone === 'dark' ? BRAND.ivory : BRAND.green} />
      <path d={WORDMARK_ACCENT_D} fill={tone === 'dark' ? BRAND.ivory : BRAND.green} />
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
      {tagline ? <span className="pokio-words">{word}{' '}<span className="pokio-tagline" aria-hidden="true">{BRAND.tagline}</span></span> : word}
    </span>
  )
}

// The dimensional emblem (render). size = height in px.
export function BrandEmblem({ size = 96, hero = false, className = '' }: { size?: number; hero?: boolean; className?: string }) {
  return <img className={`pokio-emblem ${className}`} src={hero ? emblemHero : emblem2} srcSet={hero ? undefined : `${emblem1} 1x, ${emblem2} 2x`} height={size} width={Math.round(size * HEAD_RATIO)} alt="" aria-hidden="true" decoding="async" />
}

// ---------- the bear — the character ----------
export type BearPose = 'wave' | 'celebrate' | 'thumbs' | 'think' | 'crown' | 'rest'
// three heights per pose (120/200/320 px, made by scripts/make-brand-assets.py); the browser picks one
const FILES = import.meta.glob('./assets/bear/*.webp', { eager: true, import: 'default' }) as Record<string, string>
const RATIO: Record<BearPose, number> = { wave: 0.664, celebrate: 0.638, thumbs: 0.654, think: 0.639, crown: 0.634, rest: 1.042 }
export function Bear({ pose = 'thumbs', size = 96, className = '', eager = false }: { pose?: BearPose; size?: number; className?: string; eager?: boolean }) {
  const r = RATIO[pose]
  const set = [120, 200, 320].map(h => `${FILES[`./assets/bear/${pose}-${h}.webp`]} ${Math.round(h * r)}w`).join(', ')
  const w = Math.round(size * r)
  return <img className={`mascot-char pose-${pose} ${className}`} src={FILES[`./assets/bear/${pose}-200.webp`]} srcSet={set} sizes={`${w}px`} height={size} width={w} alt="" aria-hidden="true" loading={eager ? 'eager' : 'lazy'} decoding="async" />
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
      {' '}<span className="pl-line" aria-hidden="true"><i /></span>
      {' '}<span className="pl-label">{label}</span>
    </div>
  )
}

// Dev brand sheet (open the app with #brand): lockups, tones, sizes, the bear's poses.
export function BrandSheet() {
  const poses: BearPose[] = ['wave', 'celebrate', 'thumbs', 'think', 'crown', 'rest']
  return (
    <div className="brand-sheet" dir="ltr">
      <div className="bs-row" style={{ background: BRAND.green }}><BrandLogo size={72} tagline /><BrandLogo size={36} /><BrandMark size={32} /><BrandMark size={16} /><BrandEmblem size={140} /></div>
      {' '}<div className="bs-row" style={{ background: BRAND.ivory }}><BrandLogo size={72} tone="light" tagline /><BrandLogo size={36} tone="light" /><BrandMark size={48} /></div>
      {' '}<div className="bs-row" style={{ background: BRAND.midnight }}><BrandLoader /><BrandLogo variant="stacked" size={64} tagline /></div>
      {' '}<div className="bs-row" style={{ background: BRAND.green }}>{poses.map(p => <Bear key={p} pose={p} size={150} eager />)}</div>
    </div>
  )
}
