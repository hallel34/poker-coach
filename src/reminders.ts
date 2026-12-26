// Daily reminder (stage 6, 2026-12-02) at the time the player chose, in the bear's voice —
// friendly, no pressure, no guilt. Two ways:
//  - wrapped as an app (Capacitor): LocalNotifications schedules a real daily notification
//  - in the browser: the Notification API while the app is open (a web page cannot wake
//    itself up without a push server; that would be a later, separate decision)
export const REMINDER_LINES = [
  'הדוב פה. חמש דקות של פוקר חכם?',
  'שיעור קצר ונמשיך את הרצף ביחד?',
  'יש לי יד מעניינת בשבילך היום.',
  'קפה, שיעור אחד, וזהו. מתחילים?',
  'מוכן לסבב קצר? אני מחכה בשולחן.',
  'היום נלמד עוד החלטה אחת טובה.',
]
export function reminderLine(d: Date = new Date()): string {
  const k = Math.floor(d.getTime() / 86_400_000)
  return REMINDER_LINES[k % REMINDER_LINES.length]
}
// ms until the next hh:mm (today if still ahead, else tomorrow)
export function msUntil(time: string, now: Date = new Date()): number {
  const [h, m] = time.split(':').map(Number)
  const t = new Date(now); t.setHours(h, m, 0, 0)
  if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1)
  return t.getTime() - now.getTime()
}
type LocalNotif = { schedule: (o: unknown) => Promise<unknown>; cancel: (o: unknown) => Promise<unknown>; requestPermissions: () => Promise<{ display: string }> }
function capacitor(): LocalNotif | null {
  const w = (typeof window !== 'undefined' ? window : {}) as { Capacitor?: { Plugins?: { LocalNotifications?: LocalNotif } } }
  return w.Capacitor?.Plugins?.LocalNotifications ?? null
}
// Android: an exact alarm needs a permission this app does not have, and asking for one throws the player into a
// system settings page. A reminder a few minutes late is fine.
const INEXACT = { isExactNotification: false }
export async function askPermission(): Promise<boolean> {
  const cap = capacitor()
  if (cap) return (await cap.requestPermissions()).display === 'granted'
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}
let timer: number | null = null
export async function scheduleReminder(time: string | null, doneToday: () => boolean): Promise<void> {
  if (timer !== null) { clearTimeout(timer); timer = null }
  const cap = capacitor()
  if (cap) {
    await cap.cancel({ notifications: [{ id: 1 }] }).catch(() => {})
    if (!time) return
    const [hour, minute] = time.split(':').map(Number)
    await cap.schedule({ notifications: [{ id: 1, title: 'PokerBear', body: reminderLine(), ...INEXACT, schedule: { on: { hour, minute }, repeats: true } }] }).catch(() => {})
    return
  }
  if (!time || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  timer = window.setTimeout(() => {
    timer = null
    if (!doneToday()) { try { new Notification('PokerBear', { body: reminderLine(), icon: '/icon-192.png', tag: 'pb-daily' }) } catch { /* not allowed here */ } }
    void scheduleReminder(time, doneToday)
  }, msUntil(time))
}

// Friday ladder (2026-12-06): "רון רוצה נקמה…" when a character the player lost to comes back.
// Only when notifications are already allowed — this never asks for permission by itself.
let revengeTimer: number | null = null
export async function scheduleRevenge(body: string | null, at: Date | null): Promise<void> {
  if (revengeTimer !== null) { clearTimeout(revengeTimer); revengeTimer = null }
  const cap = capacitor()
  if (cap) {
    await cap.cancel({ notifications: [{ id: 2 }] }).catch(() => {})
    if (body && at && at.getTime() > Date.now()) await cap.schedule({ notifications: [{ id: 2, title: 'PokerBear', body, ...INEXACT, schedule: { at } }] }).catch(() => {})
    return
  }
  if (!body || !at || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const ms = at.getTime() - Date.now()
  if (ms <= 0 || ms > 2 ** 31 - 1) return
  revengeTimer = window.setTimeout(() => { revengeTimer = null; try { new Notification('PokerBear', { body, icon: '/icon-192.png', tag: 'pb-revenge' }) } catch { /* not allowed here */ } }, ms)
}
