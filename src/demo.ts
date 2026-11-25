// The animated "watch a hand" demo shown at the start of an idea: built
// from the idea's own scripted hands by following the correct action at
// every decision. No new poker content — every caption comes from a hand.
import type { IdeaId } from './scenarios'
import type { ScriptedHand } from './hands'
import { ALL_HANDS, playHand } from './hands'

export interface DemoFrame {
  caption: string // one short line
  board: string // "" before the flop
  pot: number
  action?: string // the correct button label, on action frames
}

export interface Demo { hand: ScriptedHand; frames: DemoFrame[]; villain: KnownVillain | null }

const firstSentence = (s: string) => {
  const line = s.split('\n')[0]
  const m = line.match(/^.*?[.!?](\s|$)/)
  return (m ? m[0] : line).trim()
}

export function demoFrames(hand: ScriptedHand): DemoFrame[] {
  const { steps, end } = playHand(hand, (_, d) => d.actions.findIndex(a => a.correct))
  const frames: DemoFrame[] = [{ caption: `היד שלך: ${hand.hero}`, board: '', pot: hand.startPot }]
  for (const st of steps) {
    frames.push({ caption: firstSentence(st.decision.situation), board: st.decision.board ?? '', pot: st.decision.potBefore })
    frames.push({ caption: firstSentence(st.action.why), board: st.decision.board ?? '', pot: st.potAfter, action: st.action.label })
  }
  if (end.lines[0]) frames.push({ caption: firstSentence(end.lines[0]), board: frames[frames.length - 1].board, pot: frames[frames.length - 1].pot })
  return frames
}

// The idea's demo: its hand whose correct line shows the most streets,
// keeping the demo under MAX_DEMO_FRAMES.
export const MAX_DEMO_FRAMES = 9
export function demoForIdea(idea: IdeaId): Demo | null {
  let best: Demo | null = null
  for (const hand of ALL_HANDS.filter(h => h.idea === idea)) {
    const frames = demoFrames(hand)
    if (frames.length > MAX_DEMO_FRAMES) continue
    if (!best || frames.length > best.frames.length) {
      const { end } = playHand(hand, (_, d) => d.actions.findIndex(a => a.correct))
      best = { hand, frames, villain: villainOf(hand, end) }
    }
  }
  return best
}

// The opponent's cards in a scripted hand, for the TV-style percentages:
// the hand shown at the end of the line that was played, or — when that
// line ended without showing — the one opponent hand the script reveals
// in its other lines (only when there is exactly one).
export interface KnownVillain { name: string; cards: string }
export function villainOf(hand: ScriptedHand, endedWith?: { villainHand?: string; villainName?: string }): KnownVillain | null {
  const cardsOf = (v: string) => v.split(' — ')[0].trim()
  if (endedWith?.villainHand) return { name: endedWith.villainName ?? 'היריב', cards: cardsOf(endedWith.villainHand) }
  const seen = new Map<string, string>()
  for (const d of hand.decisions) for (const a of d.actions) {
    const e = a.end
    if (e?.villainHand) seen.set(cardsOf(e.villainHand), e.villainName ?? 'היריב')
  }
  if (seen.size !== 1) return null
  const [[cards, name]] = [...seen]
  return { name, cards }
}
