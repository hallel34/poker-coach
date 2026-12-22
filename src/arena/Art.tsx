// The arena's drawings: trophies, season scenes, the prize chest. All our own SVG, no image files.
// Gold, silver and bronze are only for what was earned; everything else is a dark shape.
import { useId, useRef } from 'react'
import type { ReactNode, PointerEvent } from 'react'
import type { Theme } from './season'
import { reducedMotion } from '../motion'

export type Metal = 'gold' | 'silver' | 'bronze' | 'dark'
export type TrophyKind = 'home' | 'city' | 'champ' | 'week' | 'medal' | 'crown' | 'season'
const METAL: Record<Metal, [string, string, string, string]> = { // light, main, shade, line
  gold: ['#fff3c9', '#e6b957', '#8a6019', '#5d3f0d'],
  silver: ['#ffffff', '#c3cdd3', '#66737c', '#434d54'],
  bronze: ['#ffe0c4', '#cf8a55', '#7a4521', '#522c13'],
  dark: ['#3b4540', '#29312d', '#171c1a', '#0f1312'],
}
export const metalOf = (place: number): Metal => (place === 1 ? 'gold' : place === 2 ? 'silver' : place === 3 ? 'bronze' : 'dark')

const Paw = ({ x, y, s, fill }: { x: number; y: number; s: number; fill: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
    <path d="M0 -2 C8 -2 14 6 13 12 C12 18 5 16 0 16 C-5 16 -12 18 -13 12 C-14 6 -8 -2 0 -2 Z" />
    <ellipse cx="-14" cy="-3" rx="4.6" ry="6.4" transform="rotate(-24 -14 -3)" /><ellipse cx="-5.4" cy="-11" rx="4.8" ry="6.8" transform="rotate(-8 -5.4 -11)" />
    <ellipse cx="5.4" cy="-11" rx="4.8" ry="6.8" transform="rotate(8 5.4 -11)" /><ellipse cx="14" cy="-3" rx="4.6" ry="6.4" transform="rotate(24 14 -3)" />
  </g>
)
const SPADE = 'M0 -14 C6 -6 14 -2 14 6 A7 7 0 0 1 3 11 L5 18 H-5 L-3 11 A7 7 0 0 1 -14 6 C-14 -2 -6 -6 0 -14 Z'
const CROWN = 'M-18 10 L-21 -9 L-9 0 L0 -15 L9 0 L21 -9 L18 10 Z'

export function Trophy({ kind, metal, size = 96 }: { kind: TrophyKind; metal: Metal; size?: number }) {
  const id = useId().replace(/[^\w-]/g, '')
  const [hi, main, shade, line] = METAL[metal]
  const body = `url(#${id}b)`, side = `url(#${id}s)`
  const base = (
    <>
      <path d="M53 84 H67 L70 100 H50 Z" fill={side} />
      <ellipse cx="60" cy="84" rx="11" ry="3.6" fill={hi} opacity=".85" />
      <path d="M42 100 H78 L83 111 H37 Z" fill={body} />
      <rect x="31" y="111" width="58" height="19" rx="4" fill={metal === 'dark' ? '#121615' : '#2a1b10'} stroke={line} />
      <rect x="44" y="116" width="32" height="9" rx="2" fill={body} />
    </>
  )
  const shine = metal !== 'dark' && <path d="M44 26 C44 46 48 62 54 72" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" fill="none" opacity=".55" />
  return (
    <svg className={`trophy t-${metal}`} width={size * 6 / 7} height={size} viewBox="0 0 120 140" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}b`} x1="0" x2="1"><stop offset="0" stopColor={shade} /><stop offset=".25" stopColor={hi} /><stop offset=".5" stopColor={main} /><stop offset="1" stopColor={shade} /></linearGradient>
        <linearGradient id={`${id}s`} x1="0" x2="1"><stop offset="0" stopColor={shade} /><stop offset=".4" stopColor={main} /><stop offset="1" stopColor={line} /></linearGradient>
      </defs>
      {kind === 'home' && <>
        <path d="M35 28 C10 26 12 62 44 66 M85 28 C110 26 108 62 76 66" stroke={side} strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M31 18 H89 C89 58 80 79 60 85 C40 79 31 58 31 18 Z" fill={body} stroke={line} />
        <ellipse cx="60" cy="18" rx="29" ry="6" fill={shade} stroke={line} />{shine}
        <Paw x={60} y={46} s={0.82} fill={line} />{base}
      </>}
      {kind === 'city' && <>
        <path d="M41 24 C22 24 20 52 45 60 M79 24 C98 24 100 52 75 60" stroke={side} strokeWidth="5.5" fill="none" strokeLinecap="round" />
        <path d="M37 24 V13 H46 V19 H52 V6 H68 V19 H74 V13 H83 V24 C83 58 76 79 60 85 C44 79 37 58 37 24 Z" fill={body} stroke={line} strokeLinejoin="round" />{shine}
        <path d={SPADE} transform="translate(60 47) scale(1.05)" fill={line} />{base}
      </>}
      {kind === 'champ' && <>
        <circle cx="34" cy="17" r="11" fill={side} stroke={line} /><circle cx="86" cy="17" r="11" fill={side} stroke={line} /><circle cx="34" cy="17" r="5" fill={line} /><circle cx="86" cy="17" r="5" fill={line} />
        <path d="M30 34 C4 30 6 72 43 71 M90 34 C116 30 114 72 77 71 M22 47 C18 58 28 64 38 62 M98 47 C102 58 92 64 82 62" stroke={side} strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M26 20 C36 12 84 12 94 20 C96 60 84 81 60 87 C36 81 24 60 26 20 Z" fill={body} stroke={line} />{shine}
        <path d={CROWN} transform="translate(60 47) scale(.95)" fill={line} />{base}
        {metal !== 'dark' && <circle cx="60" cy="120.5" r="3.4" fill="#2bb27a" />}
      </>}
      {kind === 'week' && <>
        <path d="M60 4 L71 30 L99 32 L78 51 L85 79 L60 64 L35 79 L42 51 L21 32 L49 30 Z" fill={body} stroke={line} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M60 4 L60 64 L35 79 L42 51 L21 32 L49 30 Z" fill={hi} opacity=".28" />
        <circle cx="60" cy="42" r="13" fill={line} /><path d="M60 31 L69 42 L60 53 L51 42 Z" fill={main} />
        <path d="M54 64 H66 L69 100 H51 Z" fill={side} /><path d="M42 100 H78 L83 111 H37 Z" fill={body} /><rect x="31" y="111" width="58" height="19" rx="4" fill={metal === 'dark' ? '#121615' : '#2a1b10'} stroke={line} /><rect x="44" y="116" width="32" height="9" rx="2" fill={body} />
      </>}
      {kind === 'medal' && <>
        <path d="M38 4 H58 L68 52 H50 Z" fill={metal === 'dark' ? '#222a26' : '#1f6b4c'} /><path d="M82 4 H62 L52 52 H70 Z" fill={metal === 'dark' ? '#1b211e' : '#0f4431'} />
        <circle cx="60" cy="86" r="38" fill={body} stroke={line} strokeWidth="1.5" /><circle cx="60" cy="86" r="29" fill="none" stroke={line} strokeWidth="1.6" strokeDasharray="3 3.5" />
        <path d={SPADE} transform="translate(60 85) scale(1.25)" fill={line} />
      </>}
      {kind === 'crown' && <>
        <path d="M16 96 L8 38 L38 62 L60 18 L82 62 L112 38 L104 96 Z" fill={body} stroke={line} strokeWidth="1.5" strokeLinejoin="round" /><rect x="15" y="96" width="90" height="16" rx="5" fill={side} stroke={line} />
        <circle cx="60" cy="16" r="6" fill={main} stroke={line} /><circle cx="8" cy="36" r="5" fill={main} stroke={line} /><circle cx="112" cy="36" r="5" fill={main} stroke={line} />
        <path d="M60 58 L70 73 L60 88 L50 73 Z" fill={metal === 'dark' ? line : '#2bb27a'} stroke={line} />
      </>}
      {kind === 'season' && <>
        <path d="M60 8 L104 28 V72 C104 104 82 122 60 132 C38 122 16 104 16 72 V28 Z" fill={body} stroke={line} strokeWidth="1.5" />
        <path d="M60 20 L94 35 V71 C94 97 77 111 60 119 C43 111 26 97 26 71 V35 Z" fill={line} opacity=".9" />
        <Paw x={60} y={72} s={1.35} fill={main} />
      </>}
    </svg>
  )
}

// A trophy that turns with the finger. Decoration: the text next to it says everything.
export function Tilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement | null>(null)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const n = el.current
    if (!n || reducedMotion()) return
    const r = n.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    n.style.setProperty('--ry', `${x * 38}deg`); n.style.setProperty('--rx', `${-y * 26}deg`); n.style.setProperty('--gx', `${50 + x * 90}%`)
  }
  const rest = () => { const n = el.current; if (n) for (const k of ['--ry', '--rx', '--gx']) n.style.removeProperty(k) }
  return <div ref={el} className={`ar-tilt ${className}`} onPointerMove={move} onPointerLeave={rest} onPointerUp={rest}><div className="ar-tilt-in">{children}</div></div>
}

// ---------- season scenes ----------
const pine = (x: number, y: number, s: number) => `M${x} ${y - 34 * s} L${x + 9 * s} ${y - 18 * s} H${x + 5 * s} L${x + 12 * s} ${y - 7 * s} H${x + 6 * s} L${x + 15 * s} ${y + 4 * s} H${x - 15 * s} L${x - 6 * s} ${y - 7 * s} H${x - 12 * s} L${x - 5 * s} ${y - 18 * s} H${x - 9 * s} Z`
const row = (from: number, n: number, gap: number, y: (x: number) => number, s: (i: number) => number) => Array.from({ length: n }, (_, i) => { const x = from + i * gap; return pine(x, y(x), s(i)) }).join(' ')
const SCENE: Record<Theme, { sky: [string, string, string]; orb: string; far: string; mid: string; near: string }> = {
  frost: { sky: ['#071427', '#14395a', '#4b93ae'], orb: '#eaf7ff', far: '#2c617f', mid: '#17405b', near: '#0a2030' },
  forest: { sky: ['#06170f', '#14442f', '#5f9d5f'], orb: '#f7f0c4', far: '#2a6448', mid: '#154530', near: '#08241a' },
  dune: { sky: ['#1d0f1c', '#6b2c2c', '#dd8d4a'], orb: '#ffe1a6', far: '#a9583a', mid: '#743428', near: '#3a1a1a' },
  wave: { sky: ['#061129', '#13456a', '#4bb0ab'], orb: '#fff4d2', far: '#1f7f8e', mid: '#125a72', near: '#082c44' },
}
export function Scene({ theme }: { theme: Theme }) {
  const id = useId().replace(/[^\w-]/g, ''), c = SCENE[theme]
  return (
    <div className={`ar-scene th-${theme}`} aria-hidden="true">
      <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.sky[0]} /><stop offset=".55" stopColor={c.sky[1]} /><stop offset="1" stopColor={c.sky[2]} /></linearGradient>
          <radialGradient id={`${id}o`}><stop offset="0" stopColor={c.orb} stopOpacity=".55" /><stop offset="1" stopColor={c.orb} stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="400" height="240" fill={`url(#${id}k)`} />
        <circle cx="92" cy="62" r="70" fill={`url(#${id}o)`} /><circle cx="92" cy="62" r={theme === 'dune' ? 25 : 17} fill={c.orb} />
        {theme === 'frost' && <g className="ar-aurora"><path d="M-20 84 C60 24 130 110 220 50 S360 70 430 20 V58 C360 108 300 66 220 92 S70 90 -20 128 Z" fill="#6ff0c0" opacity=".28" /><path d="M-20 60 C80 90 150 10 250 58 S380 30 430 60 V84 C370 60 320 100 240 84 S80 110 -20 92 Z" fill="#8fb6ff" opacity=".24" /></g>}
        {(theme === 'frost' || theme === 'forest') && <>
          <path d="M0 160 L46 104 L78 138 L126 78 L176 146 L214 112 L262 158 L318 88 L362 134 L400 108 V240 H0 Z" fill={c.far} />
          {theme === 'frost' && <path d="M126 78 L144 103 L133 99 L126 107 L118 99 L108 101 Z M318 88 L334 105 L322 104 L314 110 L304 105 Z M46 104 L57 116 L46 115 L37 116 Z" fill="#dff3fb" />}
          <path d={`M0 182 C60 162 110 192 170 176 S300 164 400 186 V240 H0 Z ${row(10, 14, 30, x => 184 + Math.sin(x / 30) * 6, i => 0.8 + (i % 3) * 0.18)}`} fill={c.mid} />
          <path d={`M0 216 C90 198 160 226 240 212 S340 204 400 214 V240 H0 Z ${row(-4, 9, 52, x => 218 + Math.cos(x / 40) * 5, i => 1.2 + (i % 2) * 0.4)}`} fill={c.near} />
        </>}
        {theme === 'dune' && <>
          <path d="M0 158 C70 120 130 168 210 140 S340 122 400 152 V240 H0 Z" fill={c.far} /><path d="M0 188 C80 176 120 140 190 172 S320 200 400 168 V240 H0 Z" fill={c.mid} /><path d="M190 172 C170 190 150 206 120 240 H230 C214 212 206 190 190 172 Z" fill="#8d4430" />
          <path d="M0 214 C100 190 190 232 270 210 S360 206 400 214 V240 H0 Z" fill={c.near} /><path d="M318 208 V176 M318 192 H308 V180 M318 186 H329 V172" stroke={c.near} strokeWidth="7" strokeLinecap="round" fill="none" />
        </>}
        {theme === 'wave' && <>
          <path d="M0 150 H400 V240 H0 Z" fill={c.far} /><path d="M70 150 H114 L108 158 H76 Z M92 112 V146 M92 114 L112 144 H92 Z" fill={c.near} stroke={c.near} />
          <path className="ar-w1" d="M-60 176 Q-45 162 -30 176 T0 176 T30 176 T60 176 T90 176 T120 176 T150 176 T180 176 T210 176 T240 176 T270 176 T300 176 T330 176 T360 176 T390 176 T420 176 T450 176 V240 H-60 Z" fill={c.mid} />
          <path className="ar-w2" d="M-80 208 Q-60 190 -40 208 T0 208 T40 208 T80 208 T120 208 T160 208 T200 208 T240 208 T280 208 T320 208 T360 208 T400 208 T440 208 T480 208 V240 H-80 Z" fill={c.near} />
        </>}
      </svg>
      <span className="ar-drift">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${7 + (i * 5) % 8}s`, ['--w' as string]: `${-(i * 1.7) % 12}s`, ['--z' as string]: `${2 + (i % 3)}px` }} />)}</span>
    </div>
  )
}

export function Chest({ open }: { open: boolean }) {
  return (
    <svg className={`ar-chest${open ? ' open' : ''}`} width="180" height="150" viewBox="0 0 180 150" aria-hidden="true">
      <g className="ar-lid"><path d="M22 66 C22 26 158 26 158 66 V76 H22 Z" fill="#0f4a37" stroke="#062a1f" strokeWidth="2" /><path d="M22 66 H158 V77 H22 Z M44 41 C40 48 39 58 39 66 H53 C53 54 55 45 59 36 Z M136 41 C140 48 141 58 141 66 H127 C127 54 125 45 121 36 Z" fill="#8d6a35" /></g>
      <path d="M22 76 H158 V128 Q158 138 148 138 H32 Q22 138 22 128 Z" fill="#0b3d2e" stroke="#062a1f" strokeWidth="2" /><path d="M39 76 H53 V138 H39 Z M127 76 H141 V138 H127 Z M22 76 H158 V84 H22 Z" fill="#8d6a35" />
      <rect x="76" y="70" width="28" height="32" rx="6" fill="#a88145" stroke="#5a4119" strokeWidth="1.5" /><g transform="translate(90 87) scale(.55)" fill="#2b1d08"><circle cy="-3" r="7" /><path d="M-4 0 H4 L7 16 H-7 Z" /></g>
    </svg>
  )
}

export function Stars({ n, size = 34 }: { n: number; size?: number }) {
  return <span className="ar-stars" aria-hidden="true">{[1, 2, 3].map(i => <svg key={i} className={i <= n ? 'on' : ''} style={{ ['--i' as string]: i }} width={size} height={size} viewBox="0 0 24 24"><path d="M12 1.8 L15.1 8.4 L22.3 9.3 L17 14.2 L18.4 21.3 L12 17.8 L5.6 21.3 L7 14.2 L1.7 9.3 L8.9 8.4 Z" /></svg>)}</span>
}
