// Share cards (brief task 1): an achievement becomes a 1080×1080 PNG made on a
// canvas in the browser, ready for WhatsApp. No personal data on the card — no
// name, no game date: only the achievement, XP and the streak.
// Loaded on demand (when "שתף" is pressed), not on the first visit.

export type ShareKind = 'lesson' | 'streak' | 'week' | 'level' | 'cup'
export interface ShareInput {
  kind: ShareKind
  lessonTitle?: string // "שיעור 2"
  ideaTitle?: string // "לא כל יד משחקים"
  levelTitle?: string // "רמה 2"
  cup?: { title: string; place: number; pct: number | null } // a finished cup (2026-12-21)
  xp: number
  streak: number
}
export interface ShareLines { tag: string; headline: string; detail: string; stats: string[] }

import { BRAND, WORDMARK_D, WORDMARK_ACCENT_D, WORDMARK_BOX } from './brand'
const APP_NAME = BRAND.name
const days = (n: number) => (n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`)

// Pure: the words on the card (unit-tested for every kind).
export function shareLines(c: ShareInput): ShareLines {
  const stats = [`${c.xp} XP`, c.streak > 0 ? `${days(c.streak)} ברצף` : 'מתחילים רצף']
  switch (c.kind) {
    case 'lesson': return { tag: 'שיעור הושלם', headline: `סיימתי את ${c.lessonTitle ?? 'השיעור'}`, detail: c.ideaTitle ?? '', stats }
    case 'streak': return { tag: 'רצף', headline: `${days(c.streak)} ברצף של אימון`, detail: 'כל יום שיעור אחד, בלי לפספס', stats }
    case 'week': return { tag: 'אתגר השבוע', headline: 'השלמתי את אתגר השבוע', detail: c.ideaTitle ?? '', stats }
    case 'cup': return { tag: c.cup?.title ?? 'גביע', headline: c.cup?.place === 1 ? `לקחתי את ${c.cup.title}!` : `מקום ${c.cup?.place ?? ''} ב${c.cup?.title ?? 'גביע'}`, detail: c.cup?.pct != null ? `${c.cup.pct}% החלטות טובות. מה הציון שלך?` : 'חמישה שחקנים, אחד נשאר', stats }
    case 'level': return { tag: 'רמה חדשה', headline: c.levelTitle ? `עליתי ל${c.levelTitle}` : 'עליתי רמה', detail: 'לומדים לקבל החלטות טובות יותר בשולחן', stats }
  }
}
export function shareMessage(c: ShareInput, url: string): string {
  const l = shareLines(c)
  return `${l.headline}${l.detail ? ` — ${l.detail}` : ''} · ${APP_NAME} · משחקים חכם. לומדים פוקר בעברית, על כסף דמיוני. ${url}`
}

const C = { bg: BRAND.green, deep: '#04231B', surface: BRAND.midnight, gold: BRAND.gold, goldHi: '#F0D28C', text: BRAND.ivory, text2: '#B7C4BC' }
export const SIZE = 1080

// The dimensional emblem (render) over the outlined wordmark, centred on cx.
let emblemImg: Promise<HTMLImageElement | null> | null = null
function loadEmblem(): Promise<HTMLImageElement | null> {
  emblemImg ??= new Promise(res => {
    const im = new Image()
    im.onload = () => res(im); im.onerror = () => res(null)
    im.src = new URL('./assets/emblem-hero.webp', import.meta.url).href
  })
  return emblemImg
}
async function drawLockup(ctx: CanvasRenderingContext2D, cx: number, top: number) {
  const em = await loadEmblem()
  const eh = 150
  if (em) ctx.drawImage(em, cx - (eh * em.width / em.height) / 2, top, eh * em.width / em.height, eh)
  const b = WORDMARK_BOX, wh = 40, ww = wh * b.w / b.h
  ctx.save(); ctx.translate(cx - ww / 2, top + eh + 26); ctx.scale(wh / b.h, wh / b.h); ctx.translate(-b.x, -b.y)
  ctx.fillStyle = C.text; ctx.fill(new Path2D(WORDMARK_D))
  ctx.fill(new Path2D(WORDMARK_ACCENT_D)) // one colour, as in the owner's lockup
  ctx.restore()
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(' '), lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (ctx.measureText(t).width > max && cur) { lines.push(cur); cur = w } else cur = t
  }
  if (cur) lines.push(cur)
  return lines
}

export async function renderShareCard(c: ShareInput): Promise<HTMLCanvasElement> {
  const l = shareLines(c)
  try { await Promise.all(['800 80px Heebo', '700 40px Heebo', '400 28px Heebo', '800 76px Outfit', '700 28px Outfit'].map(f => document.fonts.load(f))) } catch { /* system fonts */ }
  const cv = document.createElement('canvas')
  cv.width = SIZE; cv.height = SIZE
  const ctx = cv.getContext('2d')!
  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // background: Poker Green with a soft light from the top and a gold frame
  const bg = ctx.createLinearGradient(0, 0, 0, SIZE)
  bg.addColorStop(0, '#0A4535'); bg.addColorStop(.55, C.bg); bg.addColorStop(1, C.deep)
  ctx.fillStyle = bg; ctx.fillRect(0, 0, SIZE, SIZE)
  const glow = ctx.createRadialGradient(SIZE / 2, 0, 40, SIZE / 2, 0, SIZE * 0.75)
  glow.addColorStop(0, 'rgba(217,173,85,.18)'); glow.addColorStop(1, 'rgba(217,173,85,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.strokeStyle = C.gold; ctx.lineWidth = 6
  ctx.beginPath(); ctx.roundRect(36, 36, SIZE - 72, SIZE - 72, 48); ctx.stroke()
  ctx.strokeStyle = 'rgba(217,173,85,.25)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(54, 54, SIZE - 108, SIZE - 108, 36); ctx.stroke()
  // PokerBear lockup: symbol + wordmark, drawn from the same geometry as the app logo
  const cx = SIZE / 2
  await drawLockup(ctx, cx, 62)
  // tag pill
  ctx.font = '700 36px Heebo, sans-serif'
  const tw = ctx.measureText(l.tag).width + 64
  ctx.fillStyle = 'rgba(217,173,85,.14)'; ctx.strokeStyle = 'rgba(217,173,85,.5)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(cx - tw / 2, 375, tw, 64, 32); ctx.fill(); ctx.stroke()
  ctx.fillStyle = C.gold; ctx.fillText(l.tag, cx, 408)
  // headline (up to 2 lines) + detail
  ctx.fillStyle = C.text; ctx.font = '800 76px Outfit, Heebo, sans-serif'
  const head = wrap(ctx, l.headline, SIZE - 220).slice(0, 2)
  let y = head.length > 1 ? 530 : 570
  for (const line of head) { ctx.fillText(line, cx, y); y += 96 }
  if (l.detail) {
    ctx.fillStyle = C.text2; ctx.font = '700 42px Heebo, sans-serif'
    for (const line of wrap(ctx, l.detail, SIZE - 260).slice(0, 2)) { ctx.fillText(line, cx, y + 6); y += 56 }
  }
  // stats row
  ctx.font = '800 44px Heebo, sans-serif'
  const boxW = 330, gap = 36, top = 800
  l.stats.forEach((s, i) => {
    const x = cx + (i === 0 ? gap / 2 : -gap / 2 - boxW) // RTL: first stat on the right
    ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.strokeStyle = 'rgba(232,196,120,.25)'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.roundRect(x, top, boxW, 104, 26); ctx.fill(); ctx.stroke()
    ctx.fillStyle = C.goldHi
    ctx.direction = /^\d+ XP$/.test(s) ? 'ltr' : 'rtl' // "140 XP" stays in reading order
    ctx.fillText(s, x + boxW / 2, top + 54)
    ctx.direction = 'rtl'
  })
  ctx.fillStyle = C.text2; ctx.font = '400 30px Heebo, sans-serif'
  ctx.direction = 'ltr'; ctx.fillStyle = C.gold; ctx.font = '700 28px Outfit, Heebo, sans-serif'
  const ls = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  ls.letterSpacing = '6px'; ctx.fillText(BRAND.tagline, cx, 955); ls.letterSpacing = '0px'
  ctx.direction = 'rtl'; ctx.fillStyle = C.text2; ctx.font = '400 28px Heebo, sans-serif'
  ctx.fillText('לומדים פוקר בעברית · על כסף דמיוני', cx, 1000)
  return cv
}

export async function shareCardBlob(c: ShareInput): Promise<Blob> {
  const cv = await renderShareCard(c)
  return new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'))
}

// Share the PNG (Android Chrome: WhatsApp etc.); where files cannot be shared, download it.
export async function shareOrDownload(c: ShareInput): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await shareCardBlob(c)
  const file = new File([blob], `poker-coach-${c.kind}.png`, { type: 'image/png' })
  const url = typeof location !== 'undefined' ? location.origin : ''
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], text: shareMessage(c, url) }); return 'shared' } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = file.name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'downloaded'
}
