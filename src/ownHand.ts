import type { CardT } from './poker'
import { compareScores, evaluate7, newDeck } from './poker'

// 2026-12-22: the rank of a hand and its strength are two things. 2-2 on K-7-K IS two pair (evaluate7 is right), but
// the kings are everybody's: the player has a pair of twos. ownHand says which part of the best five cards comes
// from the player's own two cards. The coach, the opponents and the hand analysis all ask here.
export interface OwnHand {
  score: number[] // the real rank: the best 5 of the 7 cards
  own: number // the category the player's own cards make (0 nothing … 8), with what is only on the board taken out
  pairRank: number | null // own === 1: the player's pair
  topPair: boolean // own === 1: nothing unpaired on the board is higher (an overpair too)
  boardPair: number | null // own === 1: the other pair of the hand, which lies on the board
  boardPlays: boolean // all five cards are on the board (river): everybody has at least this
}
export function ownHand(hole: CardT[], board: CardT[]): OwnHand {
  const score = evaluate7([...hole, ...board]), cat = score[0]
  const mine = (r: number) => hole.some(c => c.r === r), onBoard = (r: number) => board.filter(c => c.r === r).length
  const boardPlays = board.length === 5 && compareScores(evaluate7(board), score) === 0
  const res = (own: number): OwnHand => ({ score, own, pairRank: null, topPair: false, boardPair: null, boardPlays })
  const pair = (r: number, boardPair: number | null): OwnHand => ({ ...res(1), pairRank: r, boardPair, topPair: board.every(c => c.r <= r || onBoard(c.r) > 1) })
  if (boardPlays) return res(0)
  if (cat === 1) return mine(score[1]) ? pair(score[1], null) : res(0)
  if (cat === 2) {
    const own = [score[1], score[2]].filter(r => mine(r) && onBoard(r) < 2)
    return own.length === 2 ? res(2) : own.length === 1 ? pair(own[0], [score[1], score[2]].find(r => r !== own[0])!) : res(0)
  }
  if (cat === 3 && !mine(score[1])) return res(0) // three of a kind on the board
  if (cat === 7 && !mine(score[1])) return res(0) // four of a kind on the board: only the fifth card is the player's
  return res(cat)
}
// Of all the two cards another player can hold, the share that is ahead of this hand right now.
// `step` > 1 looks at every step-th holding only: a quick estimate for the thousands of continuations of the hand analysis.
let beatenMemo: { key: string; v: number } = { key: '', v: 0 }
export function beatenBy(hole: CardT[], board: CardT[], step = 1): number {
  const id = (c: CardT) => `${c.r}${c.s}`, key = `${step} ${[...hole, ...board].map(id).join(' ')}`
  if (beatenMemo.key === key) return beatenMemo.v
  const used = new Set([...hole, ...board].map(id)), rest = newDeck().filter(c => !used.has(id(c))), mine = evaluate7([...hole, ...board])
  let n = 0, ahead = 0, at = 0
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) { if (at++ % step) continue; n++; if (compareScores(evaluate7([rest[i], rest[j], ...board]), mine) > 0) ahead++ }
  beatenMemo = { key, v: ahead / n }
  return ahead / n
}
