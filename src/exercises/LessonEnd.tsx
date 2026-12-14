// Lesson end (stage 4): at most three short screens, each skippable with a tap.
//  1. the bear celebrates; three cards come in one after the other — XP (counts up),
//     accuracy (a ring fills), time. 100% → a "שיעור מושלם" badge and light confetti in brand colours.
//  2. the streak: the flame with "+1" (only on the first lesson of the day).
//  3. the daily goal ring and the quests finished, each with an animated check.
// Then "המשך" (and "סבב מהיר" when offered).
import { useEffect, useState } from 'react'
import { Sep } from '../Stat'
import { Dialog } from '../Dialog'
import type { Idea } from '../scenarios'
import { Bear } from '../Brand'
import { IconFlame, IconCheck } from '../Icons'
import { N } from '../hebrew'
import { reducedMotion, countFrame } from '../motion'
import { play } from '../sound'
import { haptic } from '../haptics'
import type { LessonResult } from './ExerciseLesson'
import { ShareButton } from '../Journey'
import type { ShareInput } from '../share'
import { PASS_ACCURACY } from '../coins' // below it: no chips, and "כדאי לנסות שוב" instead of "completed"

export interface EndInfo {
  streak: number
  streakUp: boolean // the first lesson today moved the streak
  goal: { value: number; target: number; label: string }
  quests: { title: string; done: boolean }[]
  chips?: { total: number; line: string } | null // round 14 (item 3): what this lesson paid to the shop, by reason
}

function CountUp({ to, ms = 900 }: { to: number; ms?: number }) {
  const [v, setV] = useState(reducedMotion() ? to : 0)
  useEffect(() => {
    if (reducedMotion()) { setV(to); return }
    let t0 = -1, raf = 0 // the clock starts on the first frame, so elapsed time is never negative
    const tick = (t: number) => { if (t0 < 0) t0 = t; const e = t - t0; setV(countFrame(0, to, e, ms)); if (e < ms) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return <>{v}</>
}
function Ring({ pct, size = 64 }: { pct: number; size?: number }) {
  const r = size / 2 - 6, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="end-ring" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className="er-track" />
      {' '}<circle cx={size / 2} cy={size / 2} r={r} className="er-fill" style={{ strokeDasharray: c, ['--off' as string]: c * (1 - pct / 100), ['--c' as string]: c }} />
    </svg>
  )
}
const timeHe = (s: number) => (s < 60 ? `${s} שניות` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

export default function LessonEnd({ result, info, onNext, nextTitle, onExit, onSpeed, onShare, idea, lessonTitle, practice = false, onAgain }: {
  result: LessonResult; info: EndInfo; onNext?: () => void; nextTitle?: string | null; onExit: () => void; onSpeed?: () => void; onShare?: () => ShareInput; idea: Idea; lessonTitle?: string
  practice?: boolean // the quick drill: "התרגול", not "השיעור"
  onAgain?: () => void // the quick drill: "עוד סבב" as a secondary button next to "חזרה"
}) {
  const pass = result.accuracy >= PASS_ACCURACY
  const doneTitle = !pass ? 'כדאי לנסות שוב' : practice ? 'התרגול הושלם!' : 'השיעור הושלם!'
  const steps = ['score', ...(info.streakUp ? ['streak'] : []), 'goal'] as const
  const [i, setI] = useState(0)
  const step = steps[Math.min(i, steps.length - 1)]
  const last = i >= steps.length - 1
  useEffect(() => { if (step === 'streak') { play('combo'); haptic('success') } }, [step])
  const advance = () => { if (!last) setI(x => x + 1) }
  return (
    <Dialog className="ex-screen end" labelledBy="end-h" onClose={onExit} onClick={advance}>
      <div className="end-dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>
      {' '}{step === 'score' && (
        <section className="end-step" key="score">
          {result.perfect && !reducedMotion() && <div className="end-confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}</div>}
          <Bear pose={pass ? 'celebrate' : 'thumbs'} size={150} eager className="end-bear" />
          {' '}<h1 className="end-title" id="end-h">{doneTitle}</h1>
          {' '}<p className="end-sub">{lessonTitle ?? idea.title}<Sep t=". " /></p>
          {' '}{result.perfect && <div className="end-perfect">{practice ? 'תרגול מושלם' : 'שיעור מושלם'}<Sep t=". " /></div>}
          {' '}{pass && info.chips && <p className="end-chips" data-testid="end-chips">{info.chips.line}</p>}
          {' '}{!pass && <p className="end-nochips">מתחת ל־{PASS_ACCURACY}% דיוק אין צ׳יפים. עוד סבב, והנקודות יתחילו לשבת.</p>}
          {' '}<div className="end-cards">
            <div className="end-card xp" role="group" aria-label={`XP: ${result.xp}`} style={{ ['--d' as string]: 0 }}><span>XP<Sep t=": " /></span>{' '}<b dir="ltr">+<CountUp to={result.xp} /></b></div>
            {' '}<div className="end-card acc" role="group" aria-label={`דיוק: ${result.accuracy}%`} style={{ ['--d' as string]: 1 }}><span>דיוק<Sep t=": " /></span>{' '}<div className="end-ring-wrap"><Ring pct={result.accuracy} /><b dir="ltr">{result.accuracy}%</b></div></div>
            {' '}<div className="end-card time" role="group" aria-label={`זמן: ${timeHe(result.seconds)}`} style={{ ['--d' as string]: 2 }}><span>זמן<Sep t=": " /></span>{' '}<b dir="ltr">{timeHe(result.seconds)}</b></div>
          </div>
          {' '}<p className="end-line">{N.rightAnswer(result.correct)} מתוך {result.decisions}{result.bestCombo >= 3 ? ` · הרצף הכי ארוך: ${result.bestCombo}` : ''}.
            {/* round 11 (item 8): why "0% מהנקודות יושבות" after a perfect first session */}
            {pass && <><Sep t=" " />{' '}<span className="end-settle">נקודה &quot;יושבת&quot; אחרי תשובות נכונות בשני ימים שונים. מה שענית נכון היום יושב אחרי עוד תשובה נכונה ביום אחר.</span></>}</p>

        </section>
      )}
      {' '}{step === 'streak' && (
        <section className="end-step" key="streak">
          <div className="end-flame"><IconFlame size={96} /><span className="end-plus">+1</span></div>
          {' '}<h1 className="end-title" id="end-h" dir="rtl">{N.day(info.streak)} ברצף</h1>
          {' '}<p className="end-sub">שיעור אחד ביום שומר על הרצף. נתראה מחר!</p>
        </section>
      )}
      {' '}{step === 'goal' && (
        <section className="end-step" key="goal">
          <div className="end-goal"><Ring pct={Math.min(100, Math.round((100 * info.goal.value) / Math.max(1, info.goal.target)))} size={120} /><b dir="ltr">{info.goal.value}/{info.goal.target}</b></div>
          {' '}<h1 className="end-title sm" id="end-h">היעד היומי: {info.goal.label}</h1>
          {' '}<ul className="end-quests">
            {info.quests.map((q, k) => (
              <li key={k} className={q.done ? 'done' : ''} style={{ ['--d' as string]: k }}>
                <span className="eq-mark" aria-hidden="true">{q.done && <IconCheck size={14} />}</span>{' '}{q.title}
              </li>
            ))}
          </ul>
        </section>
      )}
      {' '}<div className="end-actions" onClick={e => e.stopPropagation()}>
        {!last
          ? <button className="big-btn" onClick={advance}>המשך</button>
          : <>
              {onAgain
                ? <><button className="big-btn next-lesson-cta" onClick={onExit}>חזרה למסלול</button>{' '}<button className="big-btn secondary" onClick={onAgain}>עוד סבב</button></>
                : <button className="big-btn next-lesson-cta" onClick={onNext ?? onExit}>{nextTitle ? `המשך: ${nextTitle}` : 'המשך'}</button>}
              {onShare && <ShareButton make={onShare} />}
              {onSpeed && <button className="big-btn secondary" onClick={onSpeed}>סבב מהיר בונוס · 60 שניות</button>}
            </>}
      </div>
    </Dialog>
  )
}
