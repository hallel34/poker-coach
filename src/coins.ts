// PokerBear chips — the in-app coins (stage א, 2026-11-30). Virtual only: they cannot be
// bought, sold, cashed out or exchanged for anything outside the app. Earned by learning,
// spent in the shop on looks and streak freezes. Pure, unit-tested; stored in the journey.
import type { CardBack, Felt, Avatar } from './journey'

export interface Wallet {
  coins: number      // balance
  earned: number     // lifetime earned (for stats; never decreases)
  items: string[]    // bought shop items, e.g. 'cardBack:gold'
  freezeAt?: number  // the streak length that last earned a free freeze (2026-12-02)
  freezes: number    // streak freezes held (max FREEZE_MAX)
}
export const emptyWallet = (): Wallet => ({ coins: 0, earned: 0, items: [], freezes: 0 })

// ---- earning ----
export const COINS = {
  perXp: 1,            // every XP gained (lessons, perfect bonus, quests, challenges, achievements, path nodes)
  perCorrect: 1,       // every right answer (lessons, quick drill, daily challenge)
  perHand: 5,          // every counted practice-table hand (reached the flop)
} as const
// round 4: a lesson / practice round pays its chips only at this accuracy or above
export const PASS_ACCURACY = 60
// Round 12 (item 14): every chip that reaches the wallet says why. Additions that land together are
// shown in one note: "+35 צ׳יפים לחנות" · "20 על XP חדש · 10 … · 5 …". The table stack is never here.
export interface ChipNote { n: number; why: string }
export function chipsNote(items: ChipNote[]): { total: number; title: string; sub: string } | null {
  const by = new Map<string, number>()
  for (const it of items) if (it.n > 0) by.set(it.why, (by.get(it.why) ?? 0) + Math.floor(it.n))
  const total = [...by.values()].reduce((a, b) => a + b, 0)
  if (total <= 0) return null
  return { total, title: total === 1 ? '+1 צ׳יפ לחנות' : `+${total} צ׳יפים לחנות`, sub: [...by].map(([why, n]) => `${n} ${why}`).join(' · ') }
}
export function earn(w: Wallet, amount: number): Wallet {
  const a = Math.max(0, Math.floor(amount))
  return a ? { ...w, coins: w.coins + a, earned: w.earned + a } : w
}

// ---- the shop ----
export type ShopItem =
  | { id: string; kind: 'cardBack'; value: CardBack; title: string; price: number }
  | { id: string; kind: 'felt'; value: Felt; title: string; price: number }
  | { id: string; kind: 'avatar'; value: Avatar; title: string; price: number }
  | { id: 'freeze'; kind: 'freeze'; title: string; price: number }
export const FREEZE_MAX = 2
export const SHOP: ShopItem[] = [
  { id: 'freeze', kind: 'freeze', title: 'הקפאת רצף', price: 50 },
  { id: 'avatar:heart', kind: 'avatar', value: 'heart', title: 'דמות לב', price: 100 },
  { id: 'avatar:diamond', kind: 'avatar', value: 'diamond', title: 'דמות יהלום', price: 200 },
  { id: 'avatar:club', kind: 'avatar', value: 'club', title: 'דמות תלתן', price: 200 },
  { id: 'cardBack:ruby', kind: 'cardBack', value: 'ruby', title: 'גב קלפים אדום', price: 150 },
  { id: 'cardBack:emerald', kind: 'cardBack', value: 'emerald', title: 'גב קלפים ירוק', price: 250 },
  { id: 'cardBack:gold', kind: 'cardBack', value: 'gold', title: 'גב קלפים זהב', price: 600 },
  { id: 'felt:navy', kind: 'felt', value: 'navy', title: 'שולחן כחול', price: 200 },
  { id: 'felt:burgundy', kind: 'felt', value: 'burgundy', title: 'שולחן בורדו', price: 300 },
]
export type BuyResult = { ok: true; wallet: Wallet } | { ok: false; reason: 'coins' | 'owned' | 'max' | 'unknown' }
// `ownedAlready`: the item is already unlocked (by an achievement or a purchase)
export function buy(w: Wallet, id: string, ownedAlready = false): BuyResult {
  const it = SHOP.find(x => x.id === id)
  if (!it) return { ok: false, reason: 'unknown' }
  if (it.kind === 'freeze') {
    if (w.freezes >= FREEZE_MAX) return { ok: false, reason: 'max' }
  } else if (ownedAlready || w.items.includes(id)) return { ok: false, reason: 'owned' }
  if (w.coins < it.price) return { ok: false, reason: 'coins' }
  return { ok: true, wallet: it.kind === 'freeze'
    ? { ...w, coins: w.coins - it.price, freezes: w.freezes + 1 }
    : { ...w, coins: w.coins - it.price, items: [...w.items, id] } }
}

// ---- streak freeze ----
// When the app opens and the streak would break, held freezes cover the missed days
// (only if all missed days can be covered). Returns the frozen day keys to add.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function freezesNeeded(activeDays: string[], today: Date): string[] {
  const set = new Set(activeDays)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const y = new Date(t); y.setDate(y.getDate() - 1)
  if (set.has(dayKey(t)) || set.has(dayKey(y)) || !activeDays.length) return []
  const missed: string[] = []
  const c = new Date(y)
  for (let i = 0; i < 31 && !set.has(dayKey(c)); i++) { missed.push(dayKey(c)); c.setDate(c.getDate() - 1) }
  return set.has(dayKey(c)) ? missed : [] // no active day within a month: nothing to protect
}
export function applyFreezes(w: Wallet, activeDays: string[], today: Date): { wallet: Wallet; frozen: string[] } {
  const need = freezesNeeded(activeDays, today)
  if (!need.length || need.length > w.freezes) return { wallet: w, frozen: [] }
  return { wallet: { ...w, freezes: w.freezes - need.length }, frozen: need }
}

export function sanitizeWallet(raw: unknown): Wallet {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Wallet>
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
  return { coins: n(r.coins), earned: n(r.earned), items: Array.isArray(r.items) ? r.items.filter(i => typeof i === 'string' && SHOP.some(s => s.id === i)) : [], freezes: Math.min(FREEZE_MAX, n(r.freezes)), ...(r.freezeAt ? { freezeAt: n(r.freezeAt) } : {}) }
}

// Every 7 days in a row earn one streak freeze (max FREEZE_MAX). Once per milestone.
export function freezeForStreak(w: Wallet, streak: number): { wallet: Wallet; earned: boolean } {
  if (streak <= 0 || streak % 7 !== 0 || w.freezeAt === streak || w.freezes >= FREEZE_MAX) return { wallet: w, earned: false }
  return { wallet: { ...w, freezes: w.freezes + 1, freezeAt: streak }, earned: true }
}
