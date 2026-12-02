import { withCards } from './RichText'
import RuleBox from './RuleBox'
import { useRef, useState } from 'react'
import type { Idea, Scenario } from './scenarios'
import { scenariosOfIdea, spotTypesOfIdea, parseCards, fmtILS } from './scenarios'
import type { TrainerProgress } from './mastery'
import {
  buildSessionQueue, variantExcluding, loadRecent, pushRecent, recordAnswer, masteryPct, spotOf, roundCounter, isSettled,
} from './mastery'
import { CardView } from './App'
import type { CardT } from './poker'
import { DAILY_XP } from './daily'
import { plusXp } from './hebrew'
import { Bear } from './Brand'
import { CorrectBurst } from './Motion'

// ---------- one training session over an idea's spots ----------
// Missed spots are re-inserted a few spots later (a different deal of the
// same type when one exists); a spot answered correctly once gets one more
// deal at the end of the queue, so two clean passes can finish in one
// sitting. Mastery itself persists across sessions (mastery.ts).
function Session({ idea, progressRef, applyAnswer, onExit, onRestart, focusTypes }: {
  focusTypes?: string[]
  idea: Idea
  progressRef: React.RefObject<TrainerProgress>
  applyAnswer: (type: string, ok: boolean) => TrainerProgress
  onExit: () => void
  onRestart: () => void
}) {
  // A "review" visit (from the home's adaptive review) puts the spot-types
  // that are due first, most-missed first; the rest of the session is the
  // usual queue. Grading and mastery are unchanged.
  const [queue, setQueue] = useState<Scenario[]>(() => {
    const q = buildSessionQueue(idea.id, progressRef.current ?? {}, Math.random, loadRecent())
    pushRecent(q.map(s => s.id))
    if (!focusTypes?.length) return q
    const rank = (s: Scenario) => { const i = focusTypes.indexOf(s.type); return i < 0 ? focusTypes.length : i }
    return [...q].sort((a, b) => rank(a) - rank(b))
  })
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [stats, setStats] = useState({ attempts: 0, correct: 0 })
  const reasks = useRef<Map<string, number>>(new Map())
  const completionGiven = useRef<Set<string>>(new Set())
  // Deals already served in this session: a re-ask never repeats one.
  const usedIds = useRef<Set<string>>(new Set(queue.map(s => s.id)))
  // The round's points are fixed at the start; re-asks and "one more right"
  // deals are added to the queue but are not new points, so the counter shows
  // the original points only and marks the extra deals as a repeat.
  const originals = useRef<Set<string>>(new Set(queue.map(s => s.id)))
  const done = idx >= queue.length
  const cur = queue[idx]
  const counter = roundCounter(queue.map(x => x.id), idx, originals.current)
  const [burst, setBurst] = useState(0)

  const answer = (k: number) => {
    if (picked !== null || !cur) return
    setPicked(k)
    const ok = k === cur.correct
    setStats(s => ({ attempts: s.attempts + 1, correct: s.correct + (ok ? 1 : 0) }))
    const was = isSettled(spotOf(progressRef.current ?? {}, idea.id, cur.type))
    const next = applyAnswer(cur.type, ok)
    if (ok && !was && isSettled(spotOf(next, idea.id, cur.type))) setBurst(b => b + 1) // the point is now "יושבת"
    if (!ok) {
      const n = reasks.current.get(cur.type) ?? 0
      if (n < 2) {
        const v = variantExcluding(idea.id, cur.type, usedIds.current)
        if (v) {
          reasks.current.set(cur.type, n + 1)
          usedIds.current.add(v.id)
          setQueue(q => {
            const copy = [...q]
            copy.splice(Math.min(idx + 3, copy.length), 0, v)
            return copy
          })
        }
      }
    } else {
      const sp = spotOf(next, idea.id, cur.type)
      if (!isSettled(sp) && sp.streak === 1 && !completionGiven.current.has(cur.type)) {
        const v = variantExcluding(idea.id, cur.type, usedIds.current)
        if (v) {
          completionGiven.current.add(cur.type)
          usedIds.current.add(v.id)
          setQueue(q => [...q, v])
        }
      }
    }
  }

  const nextBtn = () => { setPicked(null); setIdx(i => i + 1) }

  if (done) {
    const p = progressRef.current ?? {}
    const pct = masteryPct(p, idea.id)
    return (
      <div>
        <div className="score-end">
          <div className="big">{stats.correct}/{stats.attempts}</div>
          <p>תשובות נכונות בסיבוב הזה · {pct}% מהנקודות ברעיון יושבות</p>
        </div>
        <div className="lesson">
          <h3>איפה אתה עומד ברעיון הזה</h3>
          {spotTypesOfIdea(idea.id).map(t => {
            const sp = spotOf(p, idea.id, t)
            const sample = scenariosOfIdea(idea.id).find(s => s.type === t)!
            return (
              <p key={t} style={{ margin: '4px 0' }}>
                {isSettled(sp) ? '✓' : sp.streak === 1 ? '◐' : '○'} {typeLabel(sample)}
                <span style={{ color: 'var(--muted)' }}>
                  {isSettled(sp) ? ' — יושב בראש' : sp.streak === 1 ? ' — עוד תשובה נכונה אחת' : ' — יחזור בסיבוב הבא'}
                </span>
              </p>
            )
          })}
        </div>
        <div className="nav-row">
          <button className="big-btn" onClick={onRestart}>עוד סיבוב</button>
          <button className="big-btn secondary" onClick={onExit}>חזרה לרעיונות</button>
        </div>
      </div>
    )
  }

  const heroCards = parseCards(cur.hero)
  const boardCards = cur.board ? parseCards(cur.board) : []
  const ok = picked !== null && picked === cur.correct

  return (
    <div>
      {burst > 0 && <CorrectBurst key={burst} text="נכון פעמיים ברצף: הנקודה יושבת" onDone={() => setBurst(0)} />}
      <div className="progress-line">
        {counter.kind === 'point'
          ? <>נקודה {counter.n} מתוך {counter.of}</>
          : <>חזרה על נקודה — אותו רעיון, קלפים אחרים</>} · {stats.correct} מתוך {stats.attempts} נכונות · {masteryPct(progressRef.current ?? {}, idea.id)}% מהנקודות יושבות
      </div>
      <div className="drill-bar" aria-hidden="true"><span style={{ width: `${Math.round((100 * Math.min(idx, queue.length)) / Math.max(1, queue.length))}%` }} /></div>
      <DrillFelt hero={heroCards} board={boardCards} pot={cur.pot} cost={cur.cost} />
      <div className="q-text">{withCards(cur.situation)}</div>
      {cur.actions.map((a, k) => (
        <button key={k}
          className={`opt-btn${picked !== null && k === cur.correct ? ' correct' : ''}${picked === k && k !== cur.correct ? ' wrong' : ''}`}
          disabled={picked !== null}
          onClick={() => answer(k)}>
          {a}
        </button>
      ))}
      {picked !== null && (
        <>
          <div className={`feedback ${ok ? 'good' : 'bad'}`}>
            {ok ? '✓ נכון. ' : '✗ לא הפעם. '}{withCards(cur.why)}
          </div>
          <div className="money-line">{cur.money}</div>
          <RuleBox type={cur.type} />
          {!ok && <div style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: 6 }}>הנקודה הזאת תחזור שוב בהמשך הסיבוב — עם קלפים אחרים.</div>}
          <button className="big-btn" style={{ marginTop: 10 }} onClick={nextBtn}>
            {idx + 1 >= queue.length ? 'לסיכום' : 'הבא'}
          </button>
        </>
      )}
    </div>
  )
}

// ---------- idea intro: the short explanation + worked example ----------
// Shared by the quick-drill trainer and the full-hand lesson player (the
// first node of an idea shows this before play). `mode` only changes the
// "how practice works" block: spots for the drill, full hands for lessons.
export function IdeaIntro({ idea, mode = 'spots' }: { idea: Idea; mode?: 'spots' | 'hands' }) {
  const exHero = idea.example.hero ? parseCards(idea.example.hero) : []
  const exBoard = idea.example.board ? parseCards(idea.example.board) : []
  return (
    <>
      <div className="lesson">
        <h3>הרעיון בשישים שניות</h3>
        {idea.explain.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      <div className="lesson">
        <h3>{idea.example.title}</h3>
        {(exHero.length > 0 || exBoard.length > 0) && (
          <div style={{ textAlign: 'center', margin: '4px 0' }}>
            {exHero.map((c, k) => <CardView key={`h${k}`} c={c} />)}
            {exBoard.length > 0 && (
              <>
                <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4 }}>על הלוח</div>
                {exBoard.map((c, k) => <CardView key={`b${k}`} c={c} />)}
              </>
            )}
          </div>
        )}
        {idea.example.lines.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      <div className="lesson">
        <h3>איך מתאמנים</h3>
        {mode === 'hands'
          ? <p>משחקים ידיים אמיתיות, מההתחלה עד הסוף: אתה בוחר פעולה — והיד פשוט ממשיכה, בלי תשובה נכונה או לא נכונה באמצע. רק בסוף היד עוברים על כל ההחלטות שלך, אחת אחת. נקודה שטעית בה תחזור בתוך יד אחרת, עד שתענה עליה נכון פעמיים ברצף.</p>
          : <p>סדרה של החלטות אמיתיות מהשולחן שלך, עם כסף על כל אחת. ענית לא נכון? הנקודה תחזור שוב — עם קלפים אחרים — עד שתענה עליה נכון פעמיים ברצף. רק אז היא נספרת כ"יושבת בראש".</p>}
      </div>
    </>
  )
}

// Short human label for a spot-type, taken from its first scenario's why.
function typeLabel(sample: Scenario): string {
  const first = sample.why.split('—')[0].split('.')[0]
  return first.length > 60 ? first.slice(0, 60) + '…' : first
}

// ---------- idea screen: short explanation, then the trainer ----------
export default function Trainer({ idea, progress, onSave, onBack, focusTypes }: {
  focusTypes?: string[]
  idea: Idea
  progress: TrainerProgress
  onSave: (p: TrainerProgress) => void
  onBack: () => void
}) {
  const [phase, setPhase] = useState<'intro' | 'session'>(focusTypes?.length ? 'session' : 'intro')
  const [sessionKey, setSessionKey] = useState(0)
  const progressRef = useRef(progress)
  const [, force] = useState(0)

  const applyAnswer = (type: string, ok: boolean): TrainerProgress => {
    const next = recordAnswer(progressRef.current, idea.id, type, ok)
    progressRef.current = next
    onSave(next)
    force(x => x + 1)
    return next
  }

  const types = spotTypesOfIdea(idea.id)
  const masteredCount = types.filter(t => isSettled(spotOf(progressRef.current, idea.id, t))).length

  return (
    <div>
      <h1 className="page">רעיון {idea.letter} · {idea.title}</h1>
      <div className="sub">{idea.dayLabel} · {masteredCount} מתוך {types.length} נקודות יושבות</div>

      {phase === 'intro' && (
        <>
          <IdeaIntro idea={idea} />
          <button className="big-btn" onClick={() => setPhase('session')}>בוא נתאמן</button>
          <button className="big-btn secondary" style={{ marginTop: 8 }} onClick={onBack}>חזרה לרעיונות</button>
        </>
      )}

      {phase === 'session' && (
        <Session
          key={sessionKey}
          idea={idea}
          progressRef={progressRef}
          applyAnswer={applyAnswer}
          onExit={onBack}
          onRestart={() => setSessionKey(k => k + 1)}
          focusTypes={focusTypes}
        />
      )}
    </div>
  )
}

// The spot on an oval of felt with a gold rim (screen concept v2): pot, then your cards, then the board.
function DrillFelt({ hero, board, pot, cost }: { hero: CardT[]; board: CardT[]; pot: number; cost?: number }) {
  return (
    <div className="drill-felt">
      <div className="pot-line">בקופה: {fmtILS(pot)}{cost ? ` · כדי להישאר ביד: ${fmtILS(cost)}` : ''}</div>
      {board.length > 0 && <div className="df-row"><span className="df-label">על הלוח</span><span className="df-cards">{board.map((c, k) => <CardView key={k} c={c} />)}</span></div>}
      <div className="df-row"><span className="df-label">היד שלך</span><span className="df-cards hero">{hero.map((c, k) => <CardView key={k} c={c} />)}</span></div>
    </div>
  )
}

// ---------- daily challenge (brief task 3): one point, same for everyone today ----------
// A wrong answer costs nothing (no heart): read why, try again. The XP is given
// once, on the first right answer of the day.
export function DailyChallenge({ spot, idea, done, onAnswer, onExit }: {
  spot: Scenario; idea: Idea; done: boolean; onAnswer: (ok: boolean) => void; onExit: () => void
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const [won, setWon] = useState(false)
  const heroCards = parseCards(spot.hero)
  const boardCards = spot.board ? parseCards(spot.board) : []
  const ok = picked !== null && picked === spot.correct
  return (
    <div className="daily-screen">
      {won && <CorrectBurst xp={DAILY_XP} onDone={() => setWon(false)} />}
      <div className="progress-line">אתגר היום · {idea.title}{done ? ' · הושלם היום' : ` · ${plusXp(DAILY_XP)} בתשובה נכונה`}</div>
      <DrillFelt hero={heroCards} board={boardCards} pot={spot.pot} cost={spot.cost} />
      <div className="q-text">{withCards(spot.situation)}</div>
      {spot.actions.map((a, k) => (
        <button key={k}
          className={`opt-btn${picked !== null && ok && k === spot.correct ? ' correct' : ''}${picked === k && k !== spot.correct ? ' wrong' : ''}`}
          disabled={picked !== null}
          onClick={() => { setPicked(k); if (k === spot.correct && !done) setWon(true); onAnswer(k === spot.correct) }}>
          {a}
        </button>
      ))}
      {picked !== null && (
        <>
          <div className="mascot-row daily-result">
            <Bear pose={ok ? 'celebrate' : 'thumbs'} size={88} eager />
            <div className={`feedback ${ok ? 'good' : 'bad'}`}>
              {ok ? <>✓ נכון. {withCards(spot.why)}</> : <>✗ לא הפעם — וזה לא עולה לב. תחשוב שוב על המצב ונסה עוד פעם.</>}
            </div>
          </div>
          {ok && <RuleBox type={spot.type} />}
          {ok
            ? <button className="big-btn" style={{ marginTop: 10 }} onClick={onExit}>חזרה להיום שלי</button>
            : <button className="big-btn" style={{ marginTop: 10 }} onClick={() => setPicked(null)}>לנסות שוב</button>}
          {ok && <p className="muted" style={{ textAlign: 'center', fontSize: 14 }}>אתגר חדש מחר, אחרי חצות.</p>}
        </>
      )}
    </div>
  )
}
