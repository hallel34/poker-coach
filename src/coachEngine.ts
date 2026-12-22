// The smart-rules coach at the practice table (2026-12-05, "כללי המשחק החכם", stage 3).
// Pure: one hero decision in → the rules it touches out. No DOM, no storage, unit-tested.
// Only rules whose condition can be read from the table are checked (12 of 70). Sizes follow the
// owner's thresholds: a big bet is ≥ 75% of the pot, a small one ≤ 33% (smartMath.ts).
// "Recreational players" are the fixed bot profiles (bots.ts): יוסי (loose-passive) and רון (pays
// everything). רון is the calling station. There is no maniac profile, and none is added.
import type { CardT, Position } from './poker'
import { handClass, parseClass, inOpenRange, facingRaiseAction } from './poker'
import { beatenBy } from './ownHand'
import { madeHandInfo, estimateOuts } from './coach'
import { isBigBet, isSmallBet, raiseWithLimpersBB } from './content/smartMath'
import { RULE_BY_ID } from './content/smartRules'

export type CoachKind = 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'shove'
export const RECREATIONAL = ['יוסי', 'רון'] as const
export const CALLING_STATION = 'רון'

export interface CoachSpot {
  street: 'preflop' | 'flop' | 'turn' | 'river'
  hole: [CardT, CardT]
  board: CardT[]
  pos: Position
  kind: CoachKind
  raiseTo?: number // chips the hero raises/bets to this street (raise / bet / shove)
  toCall: number // chips the hero must add to stay in
  currentBet: number // this street's bet level (preflop: 10 = only the big blind)
  potStreetStart: number // the pot before anyone bet on this street
  limpers: number // preflop: players who only called the big blind before the hero
  heroWasRaiser: boolean // the hero made the last raise before the flop
  opponents: string[] // base names (bots.ts) of the players still in the hand
  bettor?: string // base name of the player whose bet the hero is facing
  allIn?: boolean // this action puts all the hero's chips in
  defendOk?: boolean // round 7: a big-blind call that beats the opener's range by the price + 5%
}

export interface RuleHit { ruleId: string; kind: 'mistake' | 'tip' }

const BB = 10 // chips in one big blind at the table

// a dry, high flop: three different suits, top card Q or higher, not paired, no two cards within 2
export function isDryHighBoard(board: CardT[]): boolean {
  if (board.length !== 3) return false
  const suits = new Set(board.map(c => c.s)).size
  const rs = board.map(c => c.r).sort((a, b) => b - a)
  if (suits < 3 || rs[0] < 12 || new Set(rs).size < 3) return false
  return rs[0] - rs[1] > 2 && rs[1] - rs[2] > 2
}

// "weak and offsuit": not a pair, not suited, and the table's own chart folds it against a raise
function weakOffsuit(hole: [CardT, CardT]): boolean {
  const cls = handClass(hole[0], hole[1])
  const p = parseClass(cls)
  return !p.pair && !p.suited && facingRaiseAction(cls, 'co') === 'fold'
}

// Every rule this decision touches, most important first. The table shows the first one only.
export function ruleHits(s: CoachSpot): RuleHit[] {
  const out: RuleHit[] = []
  const add = (ruleId: string, kind: RuleHit['kind'] = 'mistake') => { if (RULE_BY_ID[ruleId] && !out.some(o => o.ruleId === ruleId)) out.push({ ruleId, kind }) }
  const cls = handClass(s.hole[0], s.hole[1])
  const rec = s.opponents.some(n => (RECREATIONAL as readonly string[]).includes(n))
  const aggressive = s.kind === 'bet' || s.kind === 'raise' || s.kind === 'shove'

  if (s.street === 'preflop') {
    const unraised = s.currentBet <= BB
    // PRE-01: entering with a weak hand from an early seat
    if (unraised && (s.pos === 'early' || s.pos === 'mp') && (s.kind === 'call' || s.kind === 'raise') && !inOpenRange(cls, s.pos)) add('PRE-01')
    // PRE-03: calling a big raise (4 big blinds or more) from the blinds
    if (!unraised && (s.pos === 'sb' || s.pos === 'bb') && s.kind === 'call' && s.currentBet >= 4 * BB && facingRaiseAction(cls, 'co') !== 'call' && !s.defendOk) add('PRE-03')
    // PRE-02: calling a raise with weak offsuit cards
    if (!unraised && s.kind === 'call' && weakOffsuit(s.hole) && !s.defendOk) add('PRE-02')
    // PRE-05: raising over limpers too small (3 big blinds + 1 per limper)
    if (unraised && s.kind === 'raise' && s.limpers > 0 && (s.raiseTo ?? 0) < raiseWithLimpersBB(s.limpers) * BB) add('PRE-05')
    return out
  }

  const made = madeHandInfo(s.hole, s.board)
  const facing = s.toCall > 0
  const facingBig = facing && isBigBet(s.currentBet, s.potStreetStart)
  // the low end of a straight, a flush or a full house: the coach himself checks it
  const big = made.cat >= 3 && (made.cat < 4 || beatenBy(s.hole, s.board) <= 0.15)
  const weakPair = made.cat === 1 && !made.topPair

  // MIND-02: all-in with a medium hand against a big bet
  if (facingBig && (s.kind === 'shove' || (s.kind === 'call' && s.allIn)) && made.cat === 1) add('MIND-02')
  // CALL-01: river call with a weak pair against a big bet from a recreational player
  if (s.street === 'river' && s.kind === 'call' && facingBig && weakPair && s.bettor && (RECREATIONAL as readonly string[]).includes(s.bettor)) add('CALL-01')
  // CALL-02: folding a pair against a small bet
  if (s.kind === 'fold' && facing && made.cat >= 1 && isSmallBet(s.currentBet, s.potStreetStart)) add('CALL-02')
  // BLUFF-02: bluffing the player who pays everything
  if (aggressive && made.cat === 0 && s.opponents.includes(CALLING_STATION) && estimateOuts(s.hole, s.board, made.boardOnly).outs < 8) add('BLUFF-02')
  // BLUFF-01: a river bluff with a hand that can win at showdown
  if (s.street === 'river' && aggressive && weakPair) add('BLUFF-01')
  // VALUE-02: checking the river with a hand that loses only to a slow-played monster
  if (s.street === 'river' && s.kind === 'check' && !facing && big) add('VALUE-02')
  // VALUE-01: checking a very strong hand against a recreational player
  if ((s.street === 'flop' || s.street === 'turn') && s.kind === 'check' && !facing && big && rec) add('VALUE-01')
  // CBET-01: the raiser checks a dry, high flop
  if (s.street === 'flop' && s.kind === 'check' && !facing && s.heroWasRaiser && isDryHighBoard(s.board) && s.opponents.length <= 2) add('CBET-01', 'tip')
  return out
}

// The bubble for a hand: at most one per hand (the first hit), and the summary keeps ≤ 2 rules.
export const MAX_SUMMARY_RULES = 2
export function addHandRule(list: string[], ruleId: string): string[] {
  return list.includes(ruleId) || list.length >= MAX_SUMMARY_RULES ? list : [...list, ruleId]
}

// the rules that have a trigger at the table (for the report and the tests)
export const TRIGGERED_RULES = ['PRE-01', 'PRE-02', 'PRE-03', 'PRE-05', 'CBET-01', 'VALUE-01', 'VALUE-02', 'BLUFF-01', 'BLUFF-02', 'CALL-01', 'CALL-02', 'MIND-02'] as const


// round 6: the limp-call verdict lives in poker.ts (coach.ts uses it too)
export { limpCallVerdict, limpCallWhy, isSpeculative, isStrongCaller } from './poker'
export type { LimpCallVerdict, LimpCallWhy } from './poker'
