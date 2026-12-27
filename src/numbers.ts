// "המספרים והחישוב" (2026-12-27): the statistics of a hand, each one WITH the way it is calculated.
// Pure, unit-tested. Numbers only: nothing here says what to do, that is the coach's part (coach.ts).
// The formulas were checked against public poker guides; the list is in docs/coach-numbers.md.
import type { CardT } from './poker'
import { inOpenRange } from './poker'
import { ownHand } from './ownHand'
import { estimateOuts } from './coach'
import { shekel } from './stakes'
import { S } from './strings'
import { equityVsRange, pairOuts, winVsRandom } from './equity'
import type { HSB } from './tableEngine'
import { seatPos, totalPot } from './tableEngine'
import { sprNote } from './why'

export interface How { t?: string; m?: string } // a Hebrew line, or a sum (always left to right)
export interface NumItem { id: string; label: string; value: string; how: How[] }

const pct = (x: number) => Math.round(Math.round(x * 1000) / 10) // rounded like the odds chart (equity.ts)
const one = (x: number) => String(Math.round(x * 10) / 10)
const n0 = (x: number) => x.toLocaleString('en-US')
const amount = (chips: number) => `${chips} צ׳יפים (${shekel(chips / 10)})`

// ---------- the chance to win: the same rule the table uses ----------
export const raiserSeat = (h: HSB): number | null =>
  h.street === 'preflop' && h.currentBet > h.seats[0].cRound && h.pfr !== undefined && h.pfr !== 0 && !h.seats[h.pfr].folded ? h.pfr : null
export const raiserHas = (h: HSB, seat: number) => (cls: string): boolean =>
  h.raises >= 2 ? /^(AA|KK|QQ|JJ|TT|AK[so]|AQs)$/.test(cls) : inOpenRange(cls, seatPos(h, seat))
export const RANGE_DEALS = 1200
export const randomDeals = (board: number): number => (board === 0 ? 5000 : 2000)
export interface Chance { pct: number; deals: number; vs: 'random' | 'raiser' | 'moves'; name?: string; opps: number }
export function chanceAt(h: HSB): Chance {
  const hole = h.seats[0].hole!, opps = h.seats.filter((s, i) => i > 0 && !s.folded).length, r = raiserSeat(h)
  if (r !== null) return { pct: equityVsRange(hole, raiserHas(h, r), RANGE_DEALS), deals: RANGE_DEALS, vs: 'raiser', name: h.seats[r].name, opps }
  return { pct: winVsRandom(hole, h.board, opps, randomDeals(h.board.length)), deals: randomDeals(h.board.length), vs: 'random', opps }
}

// ---------- one number each ----------
export function chanceItem(c: Chance): NumItem {
  const who = c.vs === 'raiser' ? `עם ידיים ש${c.name} מעלה איתן מהמקום שלו`
    : c.vs === 'moves' ? 'עם ידיים שמתאימות למהלכים שכל שחקן עשה'
    : c.opps === 1 ? 'עם יד אקראית לשחקן שנשאר' : `עם ידיים אקראיות ל־${c.opps} השחקנים שנשארו`
  const how: How[] = [
    { t: `המחשב מחלק את הקלפים שלא רואים ${n0(c.deals)} פעמים, ${who}, וסופר ניצחונות. קופה שמתחלקת נספרת לפי החלק שלך.` },
    { t: 'בערך:' }, { m: `${n0(Math.round((c.pct * c.deals) / 100))} / ${n0(c.deals)} = ${c.pct}%` },
  ]
  if (c.vs === 'random') {
    if (c.opps > 1) how.push({ t: `אם הסיכוי היה שווה לכולם, היית מנצח ב־${pct(1 / (c.opps + 1))}%:` }, { m: `1 / ${c.opps + 1} = ${pct(1 / (c.opps + 1))}%` })
    how.push({ t: 'מי ששם כסף מחזיק לרוב יותר מיד אקראית. לכן מול הימור הסיכוי האמיתי לרוב נמוך מזה.' })
  }
  if (c.vs === 'raiser' && c.opps > 1) how.push({ t: `זה הסיכוי מול ${c.name} לבד. עוד שחקנים ביד מורידים אותו.` })
  return { id: 'chance', label: 'הסיכוי שלך לנצח', value: `${c.pct}%`, how }
}
// What a call costs and what it can win. All-in for less than the bet: from every player only as much as
// the hero put in himself can be won (the rest goes back or to a side pot), so the whole pot is not the price.
export function priceAt(h: HSB): { pot: number; call: number; short: boolean } {
  const me = h.seats[0], full = h.currentBet - me.cRound, pot = totalPot(h)
  if (full <= me.stack) return { pot, call: Math.max(0, full), short: false }
  const mine = (me.inv ?? 0) + me.stack
  return { pot: h.seats.reduce((t, s) => t + Math.min(s.inv ?? 0, mine), 0), call: me.stack, short: true }
}
export function priceItem({ pot, call, short }: { pot: number; call: number; short?: boolean }, river = false): NumItem {
  const need = Math.round((100 * call) / (pot + call))
  return { id: 'price', label: 'המחיר: כמה צריך לנצח', value: `${need}%`, how: [
    ...(short ? [{ t: 'ההימור גדול ממה שנשאר לך. לכן אפשר לזכות מכל שחקן רק בסכום ששמת בעצמך, ולא בכל הקופה.' }] : []),
    { t: `${short ? 'מהקופה אפשר לזכות ב־' : 'בקופה '}${amount(pot)}, ואתה מוסיף ${amount(call)}. מחלקים את מה ששמת בקופה שתהיה אחרי שתשלם:` },
    { m: `${call} / (${pot} + ${call}) = ${call} / ${pot + call} = ${need}%` },
    { t: `כשהסיכוי שלך גבוה מהמחיר, התשלום מרוויח בממוצע לאורך זמן. כשהוא נמוך, התשלום מפסיד.${river || short ? '' : ' זה לפני הימורים נוספים בהמשך היד.'}` },
  ] }
}
export function outsItem(hole: [CardT, CardT], board: CardT[]): NumItem | null {
  if (board.length < 3 || board.length > 4) return null
  const own = ownHand(hole, board).own
  if (own >= 2) return null // two pair and up: a made hand, not a draw
  const o = estimateOuts(hole, board) // the same count as under the table (tableOdds)
  const n = own === 1 ? pairOuts(hole, board) : o.outs
  if (!n) return null
  const unseen = 50 - board.length, next = pct(n / unseen)
  const how: How[] = [
    { t: own === 1 ? `${n === 1 ? 'קלף אחד משפר' : `${n} קלפים משפרים`} את הזוג שלך. נשארו ${unseen} קלפים שלא ראית.` : `${n === 1 ? 'קלף אחד משלים' : `${n} קלפים משלימים`} לך ${o.kind || 'יד מלאה או רביעייה'}. נשארו ${unseen} קלפים שלא ראית.` },
    { t: 'בקלף הבא:' }, { m: `${n} / ${unseen} = ${next}%` },
  ]
  let value = `${next}%`
  if (board.length === 3) {
    const end = pct(1 - ((unseen - n) / unseen) * ((unseen - 1 - n) / (unseen - 1)))
    value = `${end}%`
    how.push({ t: 'עד הסוף: מחשבים את הסיכוי לפספס פעמיים, ומורידים מ־100%:' }, { m: `1 - (${unseen - n}/${unseen} × ${unseen - 1 - n}/${unseen - 1}) = ${end}%` })
    how.push({ t: `קיצור לשולחן: כפול 2 לקלף אחד (${n * 2}%), כפול 4 לשני קלפים (${n * 4}%).${n > 8 ? ' עם יותר מ־8 קלפים, כפול 4 נותן קצת יותר מדי.' : ''}` })
  } else how.push({ t: `קיצור לשולחן: כפול 2 (${n * 2}%).` })
  how.push({ t: 'להשתפר זה עוד לא לנצח: לפעמים גם אז למישהו אחר יש יד גבוהה יותר.' })
  return { id: 'outs', label: board.length === 3 ? 'הסיכוי להשתפר עד הסוף' : 'הסיכוי להשתפר בקלף האחרון', value, how }
}
export function sprItem(stack: number, pot: number): NumItem {
  const v = Math.round((10 * stack) / pot) / 10
  return { id: 'spr', label: 'ערימה מול קופה (SPR)', value: one(v), how: [
    { t: 'לוקחים את הערימה הקטנה: שלך, או של היריב עם הכי הרבה צ׳יפים. מחלקים בקופה:' },
    { m: `${stack} / ${pot} = ${one(v)}` }, { t: sprNote(v) },
  ] }
}
// how often everybody has to fold for a bet to win at once, whatever the cards are
export function foldsItem(risk: number, pot: number): NumItem {
  const v = pct(risk / (pot + risk))
  return { id: 'folds', label: 'כמה קיפולים ההימור צריך', value: `${v}%`, how: [
    { t: `שמת ${amount(risk)} כדי לזכות ב־${amount(pot)} שכבר בקופה:` },
    { m: `${risk} / (${pot} + ${risk}) = ${v}%` },
    { t: 'אם כולם מקפלים יותר מזה, ההימור מרוויח גם בלי יד. עם יד טובה הוא מרוויח גם כשמשלמים לך, ולכן צריך פחות קיפולים.' },
  ] }
}
// ---------- before the flop: exact counts, 50 unseen cards ----------
export function flopItem(hole: [CardT, CardT]): NumItem {
  if (hole[0].r === hole[1].r) return { id: 'flop', label: 'לפגוע בשלישייה בפלופ', value: '12%', how: [
    { t: 'נשארו 2 קלפים שעוזרים לך מתוך 50. מחשבים את הסיכוי לפספס בשלושת הקלפים, ומורידים מ־100%:' },
    { m: '1 - (48/50 × 47/49 × 46/48) = 11.8%' }, { t: 'זו בערך פעם אחת מכל 8 או 9. החישוב כולל גם רביעייה.' },
  ] }
  const how: How[] = [
    { t: '6 קלפים נותנים לך זוג: 3 מכל קלף שביד. מחשבים את הסיכוי לפספס בשלושת הקלפים, ומורידים מ־100%:' },
    { m: '1 - (44/50 × 43/49 × 42/48) = 32.4%' }, { t: 'זו בערך פעם אחת מכל 3. ברוב הפעמים הפלופ לא פוגע בך.' },
  ]
  if (hole[0].s === hole[1].s) how.push({ t: 'שני הקלפים באותו צבע. שניים נוספים מהצבע בפלופ, כלומר צריך עוד אחד לצבע מלא:' }, { m: '55 × 39 / 19,600 = 10.9%' }, { t: 'צבע מלא כבר בפלופ:' }, { m: '165 / 19,600 = 0.8%' })
  return { id: 'flop', label: 'לפגוע לפחות בזוג בפלופ', value: '32%', how }
}
export function dealtItem(hole: [CardT, CardT]): NumItem {
  const pair = hole[0].r === hole[1].r, suited = hole[0].s === hole[1].s, n = pair ? 6 : suited ? 4 : 12
  return { id: 'dealt', label: 'כמה נדיר לקבל את היד הזאת', value: `1 מתוך ${Math.round(1326 / n)}`, how: [
    { t: `יש 1,326 צירופים של שני קלפים. ליד הזאת יש ${n}${pair ? ', כי בוחרים 2 צורות מתוך 4' : suited ? ', אחד לכל צורה' : ', כי לכל אחת מ־4 הצורות של הקלף הראשון יש 3 צורות אחרות'}:` },
    { m: `${n} / 1,326 = ${(100 * n / 1326).toFixed(2)}%` },
  ] }
}

// ---------- the list for one moment of a hand ----------
// `chance` when it is already known; `bet`: the player's own bet or raise, looked at after the hand
export function handNumbers(h: HSB, o: { chance?: Chance; bet?: number } = {}): NumItem[] {
  const me = h.seats[0], hole = me.hole!, pot = totalPot(h), out: NumItem[] = [chanceItem(o.chance ?? chanceAt(h))]
  const price = priceAt(h), live = h.seats.filter((s, i) => i > 0 && !s.folded)
  if (price.call > 0) out.push(priceItem(price, h.board.length === 5))
  if (h.board.length) {
    const outs = outsItem(hole, h.board); if (outs) out.push(outs)
    // what nobody can cover comes back, so it is not at risk
    const risk = Math.min(o.bet ?? 0, Math.max(0, ...live.map(s => s.stack + s.cRound)) - me.cRound)
    if (risk > 0) out.push(foldsItem(risk, pot))
    const stack = Math.min(me.stack, Math.max(0, ...live.map(s => s.stack)))
    if (stack > 0) out.push(sprItem(stack, pot))
  } else out.push(flopItem(hole), dealtItem(hole))
  return out
}
// a starting hand by its name in the table of ranges ("AKs")
export function startingNumbers(hole: [CardT, CardT]): { items: NumItem[] } {
  const win = (opps: number): NumItem => ({ ...chanceItem({ pct: winVsRandom(hole, [], opps, 5000), deals: 5000, vs: 'random', opps }), id: `win${opps}`, label: opps === 1 ? S.pro.winOne : S.pro.winFour })
  return { items: [win(1), win(4), flopItem(hole), dealtItem(hole)] }
}
