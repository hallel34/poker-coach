import { useMemo, useState } from 'react'
import type { Idea } from './scenarios'
import { parseCards, fmtILS } from './scenarios'
import type { TrainerProgress } from './mastery'
import { recordAnswer } from './mastery'
import { pickPlacement, placementPassed, PLACEMENT_PASS, PLACEMENT_QUESTIONS } from './game'
import { shuffleArr } from './shuffle'
import { CardView } from './App'
import { withCards } from './RichText'
import Mascot from './Mascot'

// The short check for experienced players: one deal from each of six spot
// types. Pass it and the idea's lessons are marked done; either way the
// answers count toward mastery like any other answer.
export default function Placement({ idea, progress, onSave, onPass, onStartLesson, onExit }: {
  idea: Idea
  progress: TrainerProgress
  onSave: (p: TrainerProgress) => void
  onPass: (right: number, total: number) => void
  onStartLesson: () => void
  onExit: () => void
}) {
  const qs = useMemo(() => pickPlacement(idea.id), [idea.id])
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [right, setRight] = useState(0)
  const [tp, setTp] = useState(progress)
  const done = i >= qs.length
  const q = qs[i]
  const order = useMemo(() => (q ? shuffleArr(q.actions.map((_, k) => k)) : []), [q])

  const answer = (k: number) => {
    if (picked !== null) return
    setPicked(k)
    const ok = k === q.correct
    if (ok) setRight(r => r + 1)
    const next = recordAnswer(tp, idea.id, q.type, ok)
    setTp(next); onSave(next)
  }
  const nextQ = () => {
    setPicked(null)
    if (i + 1 >= qs.length && placementPassed(right, qs.length)) onPass(right, qs.length)
    setI(x => x + 1)
  }

  if (done) {
    const passed = placementPassed(right, qs.length)
    return (
      <div className="pause-screen">
        <Mascot mood={passed ? 'cheer' : 'idle'} size={56} />
        <h2>{passed ? 'עברת את הבדיקה' : 'כדאי לעבור את השיעורים'}</h2>
        <p className="complete-line"><b>{right}/{qs.length}</b> תשובות נכונות</p>
        <p>{passed ? `השיעורים של "${idea.title}" סומנו כהושלמו, וקיבלת עליהם XP. היום נספר ברצף וביעד היומי. אפשר תמיד לחזור אליהם מהמסלול.` : `צריך ${PLACEMENT_PASS} נכונות כדי לדלג. השיעורים עוברים מהר למי שכבר מכיר.`}</p>
        {passed
          ? <button className="big-btn" onClick={onExit}>חזרה למסלול</button>
          : <>
              <button className="big-btn" onClick={onStartLesson}>להתחיל את השיעור</button>
              <button className="big-btn secondary" style={{ marginTop: 8 }} onClick={onExit}>חזרה למסלול</button>
            </>}
      </div>
    )
  }

  const hero = parseCards(q.hero)
  const board = q.board ? parseCards(q.board) : []
  return (
    <div className="placement">
      <h1 className="page">בדיקה קצרה · {idea.title}</h1>
      <div className="sub">שאלה {i + 1} מתוך {qs.length} · {PLACEMENT_PASS} נכונות מתוך {PLACEMENT_QUESTIONS} ומדלגים</div>
      <div className="situation-card"><div className="q-text">{withCards(q.situation)}</div></div>
      <div className="felt-box placement-felt">
        <div className="pot-line">בקופה: {fmtILS(q.pot)}{q.cost ? ` · כדי להישאר: ${fmtILS(q.cost)}` : ''}</div>
        <div className="felt-row">
          <div className="felt-hero"><div className="felt-hero-cards">{hero.map((c, k) => <CardView key={k} c={c} />)}</div><div className="felt-label">היד שלך</div></div>
          {board.length > 0 && <div className="felt-board-wrap"><div className="felt-board">{board.map((c, k) => <CardView key={k} c={c} />)}</div><div className="felt-label">על הלוח</div></div>}
        </div>
      </div>
      {order.map(k => (
        <button key={k}
          className={`opt-btn${picked !== null && k === q.correct ? ' correct' : ''}${picked === k && k !== q.correct ? ' wrong' : ''}`}
          disabled={picked !== null} onClick={() => answer(k)}>
          {q.actions[k]}
        </button>
      ))}
      {picked !== null && (
        <>
          <div className={`feedback ${picked === q.correct ? 'good' : 'bad'}`}>{picked === q.correct ? '✓ נכון.' : '✗ לא הפעם — התשובה הנכונה מסומנת.'}</div>
          <button className="big-btn" style={{ marginTop: 10 }} onClick={nextQ}>{i + 1 >= qs.length ? 'לתוצאה' : 'הבא'}</button>
        </>
      )}
    </div>
  )
}
