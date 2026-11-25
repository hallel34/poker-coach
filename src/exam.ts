// The path's final exam, built from the same plain-Hebrew spots as the
// lessons and the quick drill: 3 different spot-types from each idea.
// (The older EXAM in data.ts stays with the full-lessons tool.)
import type { QuizQ } from './data'
import { IDEAS, spotTypesOfIdea, scenariosOfIdea } from './scenarios'
import { shuffleArr } from './shuffle'

export const EXAM_PER_IDEA = 3

export function buildPathExam(rng: () => number = Math.random): QuizQ[] {
  const out: QuizQ[] = []
  for (const idea of IDEAS) {
    for (const type of shuffleArr(spotTypesOfIdea(idea.id), rng).slice(0, EXAM_PER_IDEA)) {
      const deals = scenariosOfIdea(idea.id).filter(s => s.type === type)
      const s = deals[Math.floor(rng() * deals.length)]
      const q = [s.situation.replace(/\s*קיבלת:?\s*$/, '').trim(), `היד שלך: ${s.hero}`, s.board ? `על הלוח: ${s.board}` : '']
        .filter(Boolean).join('\n')
      out.push({ q, options: [...s.actions], answer: s.correct, why: s.why })
    }
  }
  return out
}
