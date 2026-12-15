// Weekly table with friends (15.12.2026, Hallel: "תחרות בין יוזרים, הוספת חברים כמו בדואלינגו").
// Every XP earned this week (Sunday to Saturday, the player's local week) counts; the table
// starts over each Sunday. Friends join by link (?friend=CODE) and always see each other.
// Signed-in players only: guests keep everything on the device. Database: supabase/league.sql.
// The pure part is unit-tested; the runtime part talks to Supabase through cloud.rpc.
import { weekKey } from './journey'
import type { DayStat, Trophies } from './journey'
import { prizeChips } from './journey'
export { PRIZE_CHIPS, prizeChips, addTrophy } from './journey'
import { todayKey } from './game'
import { rpc } from './cloud'
import { N } from './hebrew'

export const INVITE_PARAM = 'friend'
export const PENDING_KEY = 'pokerbear-invite'
const CODE_RX = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{7}$/ // the same letters as my_invite_code() in supabase/league.sql

// ---------- pure (unit-tested) ----------
export function cleanCode(raw: string | null | undefined): string | null {
  const c = (raw ?? '').trim().toUpperCase()
  return CODE_RX.test(c) ? c : null
}
export function inviteUrl(base: string, code: string): string {
  return `${base}?${INVITE_PARAM}=${encodeURIComponent(code)}`
}
// XP earned this week, from the day stats the journey keeps (every XP gain lands there)
export function weekXp(days: Record<string, DayStat>, d: Date = new Date()): number {
  const from = weekKey(d), to = todayKey(d)
  let sum = 0
  for (const [k, v] of Object.entries(days)) if (k >= from && k <= to) sum += v.xp ?? 0
  return sum
}
// Whole days left in this week after today (Saturday → 0: "the last day")
export function daysLeft(d: Date = new Date()): number {
  return 6 - d.getDay()
}
export interface LeagueRow { id: string; nickname: string; xp: number; streak: number; me: boolean }
export interface Ranked extends LeagueRow { rank: number }
// Highest XP first; equal XP share a place (1, 2, 2, 4)
export function rankRows(rows: LeagueRow[]): Ranked[] {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || (a.me === b.me ? a.nickname.localeCompare(b.nickname, 'he') : a.me ? -1 : 1))
  let rank = 0
  return sorted.map((r, i) => {
    if (i === 0 || r.xp !== sorted[i - 1].xp) rank = i + 1
    return { ...r, rank }
  })
}
// One line under the table that says where the player stands
export function standingLine(rows: Ranked[]): string {
  const me = rows.find(r => r.me)
  if (!me || rows.length < 2) return ''
  if (me.rank === 1) {
    const second = rows.find(r => !r.me && r.xp <= me.xp)
    if (!second || second.xp === me.xp) return 'אתה במקום הראשון, בתיקו. שיעור אחד ואתה לבד בראש.'
    return `אתה במקום הראשון, ${me.xp - second.xp} XP לפני ${second.nickname}.`
  }
  const above = [...rows].reverse().find(r => r.xp > me.xp)!
  return `עוד ${above.xp - me.xp + 1} XP ואתה עוקף את ${above.nickname}.`
}
export function resetLine(d: Date = new Date()): string {
  const n = daysLeft(d)
  const tail = 'ביום ראשון שלושת הראשונים מקבלים צ׳יפים וגביע, והטבלה מתחילה מחדש.'
  return n === 0 ? `היום היום האחרון של השבוע. ${tail}`
    : n === 1 ? `עוד יום אחד לסוף השבוע. ${tail}`
      : `עוד ${n} ימים לסוף השבוע. ${tail}`
}

// ---------- prizes for last week (15.12.2026, Hallel: "לבנות פרסים") ----------
// Sunday: the top 3 of last week's table (themselves and their friends, only players who earned XP,
// at least two of them) get chips for the shop and a trophy. A tie shares the place and the prize.
// The database gives each place once per player per week (supabase/league-prizes.sql).
export function lastWeekKey(d: Date = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7, 12)
  return weekKey(x)
}
export function trophiesLine(t: Trophies | undefined): string {
  if (!t || !t.some(x => x > 0)) return ''
  const names = ['זהב', 'כסף', 'ארד']
  return 'הגביעים שלך: ' + t.map((n, i) => (n ? `${n} ${names[i]}` : '')).filter(Boolean).join(' · ')
}
// The line under the table on Sunday about the week that ended
export function lastWeekLine(place: number | null, players: number): string {
  if (place === null || players < 2) return ''
  if (place <= 3) return `בשבוע שעבר סיימת במקום ${place} מתוך ${players}, וקיבלת ${N.chip(prizeChips(place))} לחנות.`
  return `בשבוע שעבר סיימת במקום ${place} מתוך ${players}. שלושת הראשונים מקבלים צ׳יפים וגביע.`
}
export function inviteText(url: string): string {
  return `בוא נתחרה בפוקרבר: מי צובר יותר XP השבוע? נכנסים מהקישור, וככה אנחנו באותה טבלה. ${url}`
}
// The friendly sentence for an error from add_friend (the database's own words)
export function addFriendError(msg: string): string {
  if (/own code/.test(msg)) return 'זה הקישור שלך. שלח אותו לחבר, וכשהוא ייכנס תופיעו ביחד.'
  if (/no such code/.test(msg)) return 'הקישור הזה לא תקין או שכבר לא בשימוש. אפשר לבקש מהחבר לשלוח אותו שוב.'
  if (/too many/.test(msg)) return 'יש לך כבר 50 חברים בטבלה, וזה המקסימום.'
  return 'לא הצלחנו להוסיף את החבר כרגע. ננסה שוב בפעם הבאה שתיכנס.'
}

// ---------- the invite on this device ----------
const store = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  del: (k: string) => { try { localStorage.removeItem(k) } catch { /* private mode */ } },
}
// The invite link itself is read at start in main.tsx (kept out of the first download).
export const pendingInvite = (): string | null => cleanCode(store.get(PENDING_KEY))
export const clearInvite = (): void => store.del(PENDING_KEY)

// ---------- runtime (Supabase) ----------
export const fetchLeague = (wk: string) => rpc<LeagueRow[]>('league', { wk })
export const pushWeek = (wk: string, xp: number, streak: number) => rpc<null>('set_week', { wk, wk_xp: xp, wk_streak: streak })
export const myInviteCode = () => rpc<string>('my_invite_code')
export const addFriend = (code: string) => rpc<string>('add_friend', { code })
export const removeFriend = (friend: string) => rpc<null>('remove_friend', { friend })
export const inviterName = (code: string) => rpc<string | null>('invite_name', { code })
export interface WeekPrize { place: number | null; players: number; fresh: boolean }
export const claimWeekPrize = async (wk: string): Promise<WeekPrize | null> => (await rpc<WeekPrize[]>('claim_week_prize', { wk }))?.[0] ?? null
