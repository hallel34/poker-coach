import { Dialog } from './Dialog'
import './exercises/exercises.css'
import { useMemo, useState } from 'react'
import type React from 'react'
import type { Idea } from './scenarios'
import type { TrainerProgress } from './mastery'
import { recordAnswer } from './mastery'
import { pickPlacement, placementPassed, PLACEMENT_PASS, PLACEMENT_QUESTIONS } from './game'
import type { Scenario } from './scenarios'
import type { Exercise, Verdict } from './exercises/model'
import type { ExProps } from './exercises/ui/common'
import type { BetSizePayload, BetSizeAnswer, ActKind } from './exercises/gen'
import { decisionFromSpot, betSizeFromSpot, swipeable, sizedSpot } from './exercises/gen'
import { gradeDecision, gradeBetSize } from './exercises/grade'
import Decision from './exercises/ui/Decision'
import BetSize from './exercises/ui/BetSize'
import { play } from './sound'
import { haptic } from './haptics'
import Mascot from './Mascot'
import { MarkText } from './Icons'

// The short check for experienced players: one deal from each of six spot
// types. Pass it and the idea's lessons are marked done; either way the
// answers count toward mastery like any other answer.
const cards = new Map<string, Exercise>()
function cardOf(q: Scenario): Exercise {
  if (!cards.has(q.id)) cards.set(q.id, !swipeable(q) && sizedSpot(q) ? betSizeFromSpot(q) : decisionFromSpot(q))
  return cards.get(q.id)!
}
export default function Placement({ idea, progress, onSave, onPass, onStartLesson, onExit, tapOnly = false, onOver }: {
  tapOnly?: boolean
  onOver?: () => void
  idea: Idea
  progress: TrainerProgress
  onSave: (p: TrainerProgress) => void
  onPass: (right: number, total: number) => void
  onStartLesson: () => void
  onExit: () => void
}) {
  const qs = useMemo(() => pickPlacement(idea.id), [idea.id])
  const [i, setI] = useState(0)
  const [value, setValue] = useState<unknown>(null)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [right, setRight] = useState(0)
  const [tp, setTp] = useState(progress)
  const done = i >= qs.length
  const q = qs[i]
  const check = () => {
    if (verdict || value === null) return
    const ex = cardOf(q)
    const v = ex.type === 'bet-size' ? gradeBetSize(ex as Exercise<BetSizePayload, BetSizeAnswer>, value as number, (ex.payload as BetSizePayload).pot) : gradeDecision(ex as Exercise<unknown, ActKind>, value as ActKind)
    setVerdict(v)
    const ok = v === 'correct'
    if (ok) { setRight(r => r + 1); play('ding'); haptic('light') } else { play('low'); haptic('error') }
    const next = recordAnswer(tp, idea.id, q.type, ok)
    setTp(next); onSave(next)
  }
  const nextQ = () => {
    setVerdict(null); setValue(null)
    if (i + 1 >= qs.length) onOver?.()
    if (i + 1 >= qs.length && placementPassed(right, qs.length)) onPass(right, qs.length)
    setI(x => x + 1)
  }

  if (done) {
    const passed = placementPassed(right, qs.length)
    return (
      <Dialog className="pause-screen" labelledBy="placement-end-h" onClose={onExit}>
        <Mascot mood={passed ? 'cheer' : 'idle'} size={56} />
        {' '}<h2 id="placement-end-h">{passed ? 'עברת את הבדיקה' : 'כדאי לעבור את השיעורים'}</h2>
        {' '}<p className="complete-line"><b>{right}/{qs.length}</b> תשובות נכונות</p>
        {' '}<p>{passed ? `השיעורים של "${idea.title}" סומנו כהושלמו, וקיבלת עליהם XP. היום נספר ברצף וביעד היומי. אפשר תמיד לחזור אליהם מהמסלול.` : `צריך ${PLACEMENT_PASS} נכונות כדי לדלג. השיעורים עוברים מהר למי שכבר מכיר.`}</p>
        {passed
          ? <button className="big-btn" onClick={onExit}>חזרה למסלול</button>
          : <>
              <button className="big-btn" onClick={onStartLesson}>להתחיל את השיעור</button>
              {' '}<button className="big-btn secondary" style={{ marginTop: 8 }} onClick={onExit}>חזרה למסלול</button>
            </>}
      </Dialog>
    )
  }

  // the same cards as the lessons (round 3): swipe or tap the decision, the slider for an amount
  const ex = cardOf(q)
  if (typeof navigator !== 'undefined' && navigator.webdriver) (window as unknown as { __pbEx?: unknown }).__pbEx = ex
  const Comp = (ex.type === 'bet-size' ? BetSize : Decision) as unknown as React.ComponentType<ExProps<unknown, unknown, unknown>>
  const ok = verdict === 'correct'
  return (
    <div className="placement">
      <h1 className="page">בדיקה קצרה · {idea.title}</h1>
      {' '}<div className="sub">שאלה {i + 1} מתוך {qs.length} · {PLACEMENT_PASS} נכונות מתוך {PLACEMENT_QUESTIONS} ומדלגים</div>
      {' '}<section key={q.id} className="ex-card-wrap placement-card">
        <h2 className="ex-prompt">{ex.prompt}</h2>
        {' '}<Comp ex={ex as Exercise<unknown, unknown>} locked={verdict !== null} verdict={verdict} onChange={setValue} tapOnly={tapOnly} />
      </section>
      {' '}{verdict && <div className={`feedback ${ok ? 'good' : 'bad'}`}><MarkText text={ok ? '✓ נכון.' : '✗ לא הפעם. התשובה הנכונה מסומנת.'} /></div>}
      <button className={`big-btn placement-main${verdict ? (ok ? ' good' : ' bad') : ''}`} style={{ marginTop: 10 }} disabled={!verdict && value === null}
        onClick={verdict ? nextQ : check}>{verdict ? (i + 1 >= qs.length ? 'לתוצאה' : 'הבא') : 'בדיקה'}</button>
    </div>
  )
}
