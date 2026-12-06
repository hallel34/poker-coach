// Friday group, phase 1 — no server. The link carries everything: the group code (4 digits), the
// game day, and this week's results. Each friend plays the day's hand, adds his own result to the
// link and passes it on. Results are merged and stored locally. Pure — no DOM; the only personal
// data is the nickname the player types, and it travels only in links the player shares himself.
import type { ScriptedHand } from '../hands'
import { STREET_HE } from '../hands'
import { correctIdx } from './daily'

export interface GroupResult { n: string; d: string; s: number; c: number[] } // nick, date, score, choices
export interface Group { code: string; day: number; me?: string; results: GroupResult[] } // day: 0 = Sunday … 5 = Friday
export const GROUP_KEY = 'pokerbear-friday-group-v1'
export const GROUP_PARAM = 'g'
export const FRIDAY = 5
export const MAX_NICK = 16
export const INVITE_LINE = 'בואו נראה מי באמת יודע לשחק לפני שישי'

export function newCode(rnd: () => number = Math.random): string {
  return String(1000 + Math.floor(rnd() * 9000))
}
export const validCode = (c: string): boolean => /^\d{4}$/.test(c)
export const cleanNick = (n: string): string => n.replace(/[<>"'`\n\r\t]/g, '').trim().slice(0, MAX_NICK)

// ---------- the week (Sunday–Saturday, local) ----------
export function weekStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(y, m - 1, d)
  t.setDate(t.getDate() - t.getDay())
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
export const sameWeek = (a: string, b: string): boolean => weekStart(a) === weekStart(b)

// ---------- link codec: base64url of UTF-8 JSON ----------
interface Wire { v: 1; c: string; w: number; r: [string, string, number, number[]][] }
const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
const toUtf8Bin = (s: string) => Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join('')
const fromUtf8Bin = (s: string) => new TextDecoder().decode(Uint8Array.from(s, ch => ch.charCodeAt(0)))

export function encodeGroup(g: Group, today: string): string {
  const r = g.results.filter(x => sameWeek(x.d, today)).map(x => [x.n, x.d, x.s, x.c] as [string, string, number, number[]])
  const wire: Wire = { v: 1, c: g.code, w: g.day, r }
  return b64url(toUtf8Bin(JSON.stringify(wire)))
}
export function decodeGroup(s: string): Group | null {
  try {
    const w = JSON.parse(fromUtf8Bin(unb64url(s))) as Wire
    if (w.v !== 1 || !validCode(w.c) || !(w.w >= 0 && w.w <= 6) || !Array.isArray(w.r)) return null
    const results: GroupResult[] = []
    for (const x of w.r.slice(0, 200)) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(String(x[1]))) continue
      const n = cleanNick(x[0]); const s = Number(x[2])
      if (!n || !(s >= 0 && s <= 100) || !Array.isArray(x[3])) continue
      results.push({ n, d: x[1], s: Math.round(s), c: x[3].slice(0, 8).map(Number).filter(v => Number.isInteger(v) && v >= 0 && v < 8) })
    }
    return { code: w.c, day: w.w, results }
  } catch { return null }
}
export function groupLink(base: string, g: Group, today: string): string {
  return `${base}#${GROUP_PARAM}=${encodeGroup(g, today)}`
}
export function readGroupHash(hash: string): Group | null {
  const m = /[#&]g=([A-Za-z0-9_-]+)/.exec(hash)
  return m ? decodeGroup(m[1]) : null
}
export function shareText(link: string, code: string): string {
  return `${INVITE_LINE}\nקבוצה ${code}\n${link}`
}
export const whatsappUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`

// ---------- merge and store ----------
// one result per nick per day; the first one stays (one attempt). Results older than this week drop.
export function mergeGroups(mine: Group | null, incoming: Group, today: string): Group {
  const base: Group = mine && mine.code === incoming.code ? mine : { code: incoming.code, day: incoming.day, me: mine?.me, results: [] }
  const seen = new Set(base.results.map(r => `${r.n}|${r.d}`))
  const results = base.results.filter(r => sameWeek(r.d, today))
  for (const r of incoming.results) {
    const k = `${r.n}|${r.d}`
    if (!seen.has(k) && sameWeek(r.d, today)) { seen.add(k); results.push(r) }
  }
  return { ...base, day: incoming.day, results }
}
export function addMyResult(g: Group, nick: string, r: { date: string; score: number; choices: number[] }): Group {
  const n = cleanNick(nick)
  if (!n || g.results.some(x => x.n === n && x.d === r.date)) return { ...g, me: n || g.me }
  return { ...g, me: n, results: [...g.results, { n, d: r.date, s: r.score, c: r.choices }] }
}

// ---------- the weekly table ----------
export interface TableRow { nick: string; total: number; days: number; place: number }
export function weeklyTable(g: Group, today: string): TableRow[] {
  const by = new Map<string, { total: number; days: number }>()
  for (const r of g.results) {
    if (!sameWeek(r.d, today)) continue
    const x = by.get(r.n) ?? { total: 0, days: 0 }
    by.set(r.n, { total: x.total + r.s, days: x.days + 1 })
  }
  const rows = [...by.entries()].map(([nick, x]) => ({ nick, ...x, place: 0 }))
    .sort((a, b) => b.total - a.total || b.days - a.days || (a.nick < b.nick ? -1 : 1))
  rows.forEach((r, i) => { r.place = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].place : i + 1 })
  return rows
}
export function myPlace(g: Group, today: string): { place: number; of: number } | null {
  const t = weeklyTable(g, today)
  const me = t.find(r => r.nick === g.me)
  return me ? { place: me.place, of: t.length } : null
}

// "3 מתוך 5 בקבוצה קיפלו בטרן": only from the results in the group link (no global stats).
export function groupStat(g: Group, hand: ScriptedHand, date: string, mine: number[]): string | null {
  const day = g.results.filter(r => r.d === date && r.n !== g.me)
  if (day.length < 2) return null
  // the first decision where I went wrong; with no mistake, the deepest one that ≥ 2 friends reached
  let di = mine.findIndex((c, i) => !hand.decisions[i]?.actions[c]?.correct)
  if (di < 0) for (di = Math.min(mine.length, hand.decisions.length) - 1; di > 0 && day.filter(r => r.c.length > di).length < 2; di--);
  if (di < 0) return null
  const d = hand.decisions[di]
  const reached = day.filter(r => r.c.length > di)
  if (reached.length < 2) return null
  const best = correctIdx(d)
  const k = reached.filter(r => r.c[di] === best).length
  return `${k} מתוך ${reached.length} בקבוצה בחרו "${d.actions[best].label}" ${STREET_HE[d.street]}`
}

// game-day morning: "הערב משחקים. מקום 3 מתוך 6 בקבוצה. תרגיל אחד לפני?"
export function gameDayLine(g: Group | null, now: Date, today: string): string | null {
  if (!g || now.getDay() !== g.day || now.getHours() >= 20) return null
  const p = myPlace(g, today)
  return p ? `הערב משחקים. מקום ${p.place} מתוך ${p.of} בקבוצה. תרגיל אחד לפני?` : 'הערב משחקים. תרגיל אחד לפני?'
}
