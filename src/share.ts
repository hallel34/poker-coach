// Share cards (brief task 1): an achievement becomes a 1080×1080 PNG made on a
// canvas in the browser, ready for WhatsApp. No personal data on the card — no
// name, no game date: only the achievement, XP and the streak.
// Loaded on demand (when "שתף" is pressed), not on the first visit.

export type ShareKind = 'lesson' | 'streak' | 'week' | 'level'
export interface ShareInput {
  kind: ShareKind
  lessonTitle?: string // "שיעור 2"
  ideaTitle?: string // "לא כל יד משחקים"
  levelTitle?: string // "לומד את המשחק"
  xp: number
  streak: number
}
export interface ShareLines { tag: string; headline: string; detail: string; stats: string[] }

const APP_NAME = 'מאמן הפוקר'
const days = (n: number) => (n === 1 ? 'יום אחד' : `${n} ימים`)

// Pure: the words on the card (unit-tested for every kind).
export function shareLines(c: ShareInput): ShareLines {
  const stats = [`${c.xp} XP`, c.streak > 0 ? `${days(c.streak)} ברצף` : 'מתחילים רצף']
  switch (c.kind) {
    case 'lesson': return { tag: 'שיעור הושלם', headline: `סיימתי את ${c.lessonTitle ?? 'השיעור'}`, detail: c.ideaTitle ?? '', stats }
    case 'streak': return { tag: 'רצף', headline: `${days(c.streak)} ברצף של אימון`, detail: 'כל יום שיעור אחד, בלי לפספס', stats }
    case 'week': return { tag: 'אתגר השבוע', headline: 'השלמתי את אתגר השבוע', detail: c.ideaTitle ?? '', stats }
    case 'level': return { tag: 'רמה חדשה', headline: `עליתי רמה: ${c.levelTitle ?? ''}`.trim(), detail: 'לומדים לקבל החלטות טובות יותר בשולחן', stats }
  }
}
export function shareMessage(c: ShareInput, url: string): string {
  const l = shareLines(c)
  return `${l.headline}${l.detail ? ` — ${l.detail}` : ''} · ${APP_NAME}: אימון פוקר בעברית, על כסף דמיוני. ${url}`
}

const C = { bg: '#0a0c0b', surface: '#131715', gold: '#e2b85f', goldHi: '#fbe7ae', goldDeep: '#a87c32', text: '#f4ecd9', text2: '#aaa290', felt: '#16694d', felt2: '#072a1f' }
export const SIZE = 1080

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
  try { await Promise.all(['800 80px Heebo', '700 40px Heebo', '400 80px "Suez One"'].map(f => document.fonts.load(f))) } catch { /* system fonts */ }
  const cv = document.createElement('canvas')
  cv.width = SIZE; cv.height = SIZE
  const ctx = cv.getContext('2d')!
  ctx.direction = 'rtl'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // background: lacquer black with a felt glow and a gold frame
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, SIZE, SIZE)
  const glow = ctx.createRadialGradient(SIZE / 2, SIZE * 0.42, 40, SIZE / 2, SIZE * 0.42, SIZE * 0.7)
  glow.addColorStop(0, 'rgba(22,105,77,.55)'); glow.addColorStop(1, 'rgba(7,42,31,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.strokeStyle = C.gold; ctx.lineWidth = 6
  ctx.beginPath(); ctx.roundRect(36, 36, SIZE - 72, SIZE - 72, 48); ctx.stroke()
  ctx.strokeStyle = 'rgba(226,184,95,.25)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(54, 54, SIZE - 108, SIZE - 108, 36); ctx.stroke()
  // app name + chip
  const cx = SIZE / 2
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(cx, 190, 62, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(cx, 190, 46, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = C.goldHi; ctx.font = '700 56px Heebo, sans-serif'; ctx.fillText('♠', cx, 193)
  ctx.fillStyle = C.goldHi; ctx.font = '400 64px "Suez One", serif'; ctx.fillText(APP_NAME, cx, 305)
  // tag pill
  ctx.font = '700 36px Heebo, sans-serif'
  const tw = ctx.measureText(l.tag).width + 64
  ctx.fillStyle = 'rgba(226,184,95,.14)'; ctx.strokeStyle = 'rgba(226,184,95,.5)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(cx - tw / 2, 375, tw, 64, 32); ctx.fill(); ctx.stroke()
  ctx.fillStyle = C.gold; ctx.fillText(l.tag, cx, 408)
  // headline (up to 2 lines) + detail
  ctx.fillStyle = C.text; ctx.font = '800 78px Heebo, sans-serif'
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
  ctx.fillText('אימון פוקר בעברית · על כסף דמיוני', cx, 975)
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
