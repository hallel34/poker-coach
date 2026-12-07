import { S } from './strings'
import { Labeled, PlusXp, Sep } from './Stat'
import { withCards } from './RichText'
import RuleBox from './RuleBox'
import { useRef, useState } from 'react'
import type { Idea, Scenario } from './scenarios'
import { spotTypesOfIdea, parseCards, fmtILS } from './scenarios'
import type { TrainerProgress } from './mastery'
import {
  buildSessionQueue, loadRecent, pushRecent, spotOf, isSettled,
} from './mastery'
import { CardView } from './App'
import ExerciseLesson from './exercises/ExerciseLesson'
import type { EndInfo } from './exercises/LessonEnd'
import type { Exercise } from './exercises/model'
import { decisionFromSpot, betSizeFromSpot, swipeable, sizedSpot, genWhoWins } from './exercises/gen'
import { rngFrom } from './exercises/model'
import type { CardT } from './poker'
import { DAILY_XP } from './daily'
import { Bear } from './Brand'
import { CorrectBurst } from './Motion'
import { MarkText } from './Icons'

// ---------- one training session over an idea's spots ----------
// Missed spots are re-inserted a few spots later (a different deal of the
// same type when one exists); a spot answered correctly once gets one more
// deal at the end of the queue, so two clean passes can finish in one
// sitting. Mastery itself persists across sessions (mastery.ts).
export function IdeaIntro({ idea, mode = 'spots' }: { idea: Idea; mode?: 'spots' | 'hands' }) {
  const exHero = idea.example.hero ? parseCards(idea.example.hero) : []
  const exBoard = idea.example.board ? parseCards(idea.example.board) : []
  return (
    <>
      <div className="lesson">
        <h3>הרעיון בשישים שניות</h3>
        {' '}{idea.explain.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      {' '}<div className="lesson">
        <h3>{idea.example.title}</h3>
        {' '}{(exHero.length > 0 || exBoard.length > 0) && (
          <div style={{ textAlign: 'center', margin: '4px 0' }}>
            {exHero.map((c, k) => <CardView key={`h${k}`} c={c} />)}
            {' '}{exBoard.length > 0 && (
              <>
                <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4 }}>על הלוח</div>
                {' '}{exBoard.map((c, k) => <CardView key={`b${k}`} c={c} />)}
              </>
            )}
          </div>
        )}
        {' '}{idea.example.lines.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      {' '}<div className="lesson">
        <h3>איך מתאמנים</h3>
        {mode === 'hands'
          ? <p>משחקים ידיים אמיתיות, מההתחלה עד הסוף: אתה בוחר פעולה — והיד פשוט ממשיכה, בלי תשובה נכונה או לא נכונה באמצע. רק בסוף היד עוברים על כל ההחלטות שלך, אחת אחת. נקודה שטעית בה תחזור בתוך יד אחרת, עד שתענה עליה נכון פעמיים ברצף, בשני ימים שונים.</p>
          : <p>סדרה של החלטות אמיתיות מהשולחן שלך, עם כסף על כל אחת. ענית לא נכון? הנקודה תחזור שוב — עם קלפים אחרים — עד שתענה עליה נכון פעמיים ברצף, בשני ימים שונים. רק אז היא נספרת כ"יושבת בראש".</p>}
      </div>
    </>
  )
}

// ---------- idea screen: short explanation, then the trainer ----------
// The quick drill runs on the exercise engine (round 3): swipe cards for decisions, the slider
// when the question is the amount, a choice card for spots with two bet sizes; no hearts; a
// "סיים" button ends early with a short summary.
export function drillExercises(idea: Idea['id'], progress: TrainerProgress, focusTypes?: string[]): Exercise[] {
  let q = buildSessionQueue(idea, progress, Math.random, loadRecent())
  pushRecent(q.map(s => s.id))
  if (focusTypes?.length) { const rank = (s: Scenario) => { const i = focusTypes.indexOf(s.type); return i < 0 ? focusTypes.length : i }; q = [...q].sort((a, b) => rank(a) - rank(b)) }
  const out: Exercise[] = q.map(s => (!swipeable(s) && sizedSpot(s) ? betSizeFromSpot(s) : decisionFromSpot(s)))
  // round 8: quick practice reads hands too — one "מי מנצח?" (one deck, the evaluator's answer)
  if (!focusTypes?.length) out.splice(Math.min(3, out.length), 0, genWhoWins(rngFrom(Date.now() % 1e9)))
  return out
}
export default function Trainer({ idea, progress, onSave, onBack, focusTypes, endInfo, onUntypedDecisions, onXp, onFinish }: {
  onFinish?: (accuracy: number, xp: number) => void // round 4: settles the round's chips (none under 60%)
  endInfo: () => EndInfo
  onUntypedDecisions: (dec: number, ok: number) => void
  onXp: (xp: number) => void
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


  const types = spotTypesOfIdea(idea.id)
  const masteredCount = types.filter(t => isSettled(spotOf(progressRef.current, idea.id, t))).length

  return (
    <div>
      <h1 className="page">רעיון {idea.letter} · {idea.title}</h1>
      {' '}<div className="sub">{idea.dayLabel} · {masteredCount} מתוך {types.length} נקודות יושבות</div>

      {phase === 'intro' && (
        <>
          <IdeaIntro idea={idea} />
          {' '}<button className="big-btn" onClick={() => setPhase('session')}>בוא נתאמן</button>
          {' '}<button className="big-btn secondary" style={{ marginTop: 8 }} onClick={onBack}>חזרה לרעיונות</button>
        </>
      )}

      {phase === 'session' && (
        <ExerciseLesson
          key={sessionKey}
          node={{ id: `drill-${idea.id}`, kind: 'idea', idea: idea.id, types: spotTypesOfIdea(idea.id), part: 0, title: 'תרגול מהיר', icon: '' }}
          idea={idea}
          title={`תרגול מהיר: ${idea.title}`}
          exercises={drillExercises(idea.id, progressRef.current, focusTypes)}
          trainerProgress={progressRef.current}
          onTrainerSave={p => { progressRef.current = p; onSave(p); force(x => x + 1) }}
          onUntypedDecisions={onUntypedDecisions}
          hearts={5} onLoseHeart={() => {}} onRefillHearts={() => {}}
          noHearts finishable isDrill
          onComplete={r => { onFinish?.(r.accuracy, r.xp); if (r.xp > 0) onXp(r.xp) }}
          endInfo={endInfo}
          onExit={onBack}
          onNext={() => setSessionKey(k => k + 1)}
        />
      )}
    </div>
  )
}

// The spot on an oval of felt with a gold rim (screen concept v2): pot, then your cards, then the board.
function DrillFelt({ hero, board, pot, cost }: { hero: CardT[]; board: CardT[]; pot: number; cost?: number }) {
  return (
    <div className="drill-felt">
      <div className="pot-line" role="paragraph">בקופה: {fmtILS(pot)}{cost ? ` · כדי להישאר ביד: ${fmtILS(cost)}` : ''}</div>
      {' '}{board.length > 0 && <div className="df-row" role="paragraph"><span className="df-label">על הלוח<Sep t=": " /></span>{' '}<span className="df-cards">{board.map((c, k) => <CardView key={k} c={c} />)}</span></div>}
      <div className="df-row" role="paragraph"><span className="df-label">היד שלך<Sep t=": " /></span>{' '}<span className="df-cards hero">{hero.map((c, k) => <CardView key={k} c={c} />)}</span></div>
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
      <div className="progress-line">אתגר היום · {idea.title}{done ? ' · הושלם היום' : <> · <PlusXp n={DAILY_XP} /> בתשובה נכונה</>}</div>
      {' '}<DrillFelt hero={heroCards} board={boardCards} pot={spot.pot} cost={spot.cost} />
      {' '}<div className="q-text">{withCards(spot.situation)}</div>
      {' '}{spot.actions.map((a, k) => (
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
            {' '}<div className={`feedback ${ok ? 'good' : 'bad'}`}>
              {ok ? <><MarkText text="✓ נכון." /><Sep t=" " />{' '}{withCards(spot.why)}</> : <MarkText text="✗ לא הפעם — וזה לא עולה לב. תחשוב שוב על המצב ונסה עוד פעם." />}
            </div>
          </div>
          {' '}{ok && spot.money && <p className="daily-money"><Labeled title="למה זה חשוב">{spot.money}</Labeled></p>}
          {/* round 9 decision: no "X% מהשחקנים בחרו" with numbers — there is no server, so no real players'
              data. Round 11 (item 3): instead, ONE fixed line after every answer (right or wrong) says so,
              so the screen never looks like a promised line is missing. */}
          {' '}<p className="daily-crowd">{S.daily.crowd}</p>
          {' '}{ok && <RuleBox type={spot.type} />}
          {ok
            ? <button className="big-btn" style={{ marginTop: 10 }} onClick={onExit}>חזרה להיום שלי</button>
            : <button className="big-btn" style={{ marginTop: 10 }} onClick={() => setPicked(null)}>לנסות שוב</button>}
          {ok && <p className="muted" style={{ textAlign: 'center', fontSize: 14 }}>אתגר חדש מחר, אחרי חצות.</p>}
        </>
      )}
    </div>
  )
}
