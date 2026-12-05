// A lesson of "כללי המשחק החכם": the exercise engine with the rule exercises of one lesson
// (smartExercises.ts). Lazy-loaded with the rules data.
import { useMemo } from 'react'
import type { ComponentProps } from 'react'
import ExerciseLesson from '../exercises/ExerciseLesson'
import { buildRuleLesson } from './smartExercises'
import { lessonById, RULE_UNITS } from './smartRules'
import { kv } from '../hebrew'
import { saveRuleLessonDone } from './ruleMastery'

type Props = Omit<ComponentProps<typeof ExerciseLesson>, 'exercises' | 'title' | 'node'> & { lessonId: string }
export function ruleLessonTitle(lessonId: string): string {
  const l = lessonById(lessonId)
  const u = RULE_UNITS.find(x => x.id === l?.unit)
  return l && u ? kv(u.title, `שיעור ${l.part}`) : 'כללי המשחק החכם'
}
export default function RuleLesson({ lessonId, onComplete, ...rest }: Props) {
  const exercises = useMemo(() => buildRuleLesson(lessonId), [lessonId])
  const l = lessonById(lessonId)
  const title = ruleLessonTitle(lessonId)
  return <ExerciseLesson {...rest} onComplete={r => { saveRuleLessonDone(lessonId); onComplete(r) }} node={{ id: lessonId, kind: 'idea', part: l?.part ?? 1, title, icon: '' }} exercises={exercises} title={`כללי המשחק החכם · ${title}`} />
}
