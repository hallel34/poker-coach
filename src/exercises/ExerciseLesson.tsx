import './exercises.css'
// The exercise lesson (stages 1 + 3): a run of exercise cards with one bottom button —
// "בדיקה" (off until there is an answer) → "המשך". After a check, a sheet slides up from the
// bottom: green "יפה!" (10 rotating lines) or red "כמעט" with the right answer, "הנקודה" in one
// line and "למה?" on tap. A spring progress bar with a combo flame on top, an ✕ that asks
// before leaving, the bear in the corner reacting, and hearts that only fall on a wrong
// decision. Out of hearts → "תרגל כדי להחזיר לב": one review card = one heart back.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '../Dialog'
import type { ComponentType } from 'react'
import type { PathNode } from '../game'
import type { Idea } from '../scenarios'
import { SCENARIOS } from '../scenarios'
import type { TrainerProgress } from '../mastery'
import { recordAnswer } from '../mastery'
import { CATEGORY_HE, describeScore } from '../poker'
import { play } from '../sound'
import { haptic } from '../haptics'
import { Bear } from '../Brand'
import type { BearPose } from '../Brand'
import { IconClose, IconFlame, IconHeart } from '../Icons'
import { heartCost } from '../heartPolicy'
import { N, plural } from '../hebrew'
import type { Exercise, ExerciseType, Session, Verdict } from './model'
import { startSession, current, applyVerdict, finished, progress01, praiseOf, CLOSE_LINE, MISS_LINE, NEAR_LINE, nearMiss, COMBO_AT, COMBO_GLOW, totalXp, accuracy, isPerfect, rngFrom } from './model'
import { buildLesson } from './plan'
import { variantOf as variantOfBase } from './gen'
import { whyFacts, whyLines } from '../why'
import { Labeled, Sep } from '../Stat'
import type { Position } from '../poker'
import { isRuleExercise, ruleVariant, rulesOfExercise } from '../content/smartExercises'
import { loadRuleProgress, saveRuleProgress, recordRuleAnswer } from '../content/ruleMastery'
// a rule exercise (כללי המשחק החכם) gets its retry from the rules generator
const variantOf = (e: Exercise, seed: number): Exercise => isRuleExercise(e) ? ruleVariant(e, seed) : variantOfBase(e, seed)
import type { BuildHandPayload, BuildHandAnswer, BetSizeAnswer, ActKind, DecisionPayload, WhoWinsPayload, WhoWinsAnswer, SeatPayload } from './gen'
import * as G from './grade'
import type { ExProps } from './ui/common'
import { ils } from './ui/common'
import BuildHand from './ui/BuildHand'
import BetSize from './ui/BetSize'
import Decision from './ui/Decision'
import Match from './ui/Match'
import PotOdds from './ui/PotOdds'
import WhoWins from './ui/WhoWins'
import OrderHands from './ui/OrderHands'
import FindOuts from './ui/FindOuts'
import FillBlank from './ui/FillBlank'
import SeatPick from './ui/SeatPick'
import SpotMistake from './ui/SpotMistake'
import SpeedRound from './SpeedRound'
import { setInLesson } from '../lessonGate'
import { jargonIn, textsOf, type Jargon } from '../content/jargon'
import LessonEnd from './LessonEnd'
import type { EndInfo } from './LessonEnd'
import type { ShareInput } from '../share'

type AnyEx = Exercise<any, any> // eslint-disable-line @typescript-eslint/no-explicit-any
interface Kind { title: string; Comp: ComponentType<ExProps<any, any, any>>; grade: (ex: AnyEx, v: any) => Verdict; answerText: (ex: AnyEx) => string } // eslint-disable-line @typescript-eslint/no-explicit-any
const ACT_HE: Record<ActKind, string> = { fold: 'קיפול', call: 'קריאה', raise: 'העלאה' }
export const KINDS: Partial<Record<ExerciseType, Kind>> = {
  'build-hand': { title: 'בנה את היד', Comp: BuildHand, grade: G.gradeBuildHand, answerText: ex => { const e = ex as Exercise<BuildHandPayload, BuildHandAnswer>; return describeScore(e.answer.score, e.payload.hole, e.payload.board) } },
  'bet-size': { title: 'גודל ההימור', Comp: BetSize, grade: (ex, v) => G.gradeBetSize(ex, v, ex.payload.pot), answerText: ex => { const a = ex.answer as BetSizeAnswer; return `בין ${ils(a.lo)} ל־${ils(a.hi)}` } },
  'decision': { title: 'ההחלטה', Comp: Decision, grade: G.gradeDecision, answerText: ex => (ex.payload as DecisionPayload).labels[ex.answer as ActKind] ?? ACT_HE[ex.answer as ActKind] ?? String(ex.answer) },
  'match-terms': { title: 'התאם מושגים', Comp: Match, grade: (_ex, v) => G.gradeMatch(v), answerText: () => 'כל זוג: מילה וההסבר שלה' },
  'pot-odds': { title: 'קופה וסיכויים', Comp: PotOdds, grade: G.gradePotOdds, answerText: ex => `בערך ${ex.answer}%` },
  'who-wins': { title: 'מי מנצח?', Comp: WhoWins, grade: G.gradeWhoWins, answerText: ex => { const a = ex.answer as WhoWinsAnswer; return a === 'tie' ? 'תיקו' : (ex.payload as WhoWinsPayload).names[a === 'a' ? 0 : 1] } },
  'order-hands': { title: 'סדר את הידיים', Comp: OrderHands, grade: G.gradeOrder, answerText: ex => ex.explanation.point.replace(/^הסדר: /, '') },
  'find-outs': { title: 'מצא את הקלפים שעוזרים', Comp: FindOuts, grade: G.gradeOuts, answerText: ex => plural((ex.answer as string[]).length, 'קלף', 'קלפים') },
  'fill-blank': { title: 'השלם את הכלל', Comp: FillBlank, grade: G.gradeFill, answerText: ex => String(ex.answer) },
  'spot-mistake': { title: 'תפוס את הטעות', Comp: SpotMistake, grade: G.gradeMistake, answerText: ex => String(ex.answer) },
  'seat-pick': { title: 'עמדה בשולחן', Comp: SeatPick, grade: G.gradeSeat, answerText: ex => `כיסא ${(ex.answer as number) + 1}${(ex.payload as SeatPayload).button === ex.answer ? ' (הכפתור)' : ''}` },
}
void CATEGORY_HE
const SPOT_TYPES = new Set(SCENARIOS.map(s => s.type))

type Mood = 'idle' | 'think' | 'happy' | 'sad' | 'party'
const POSE: Record<Mood, BearPose> = { idle: 'wave', think: 'think', happy: 'thumbs', sad: 'rest', party: 'celebrate' }

export interface LessonResult { xp: number; correct: number; decisions: number; accuracy: number; perfect: boolean; seconds: number; missedTypes: string[]; bestCombo: number }

export default function ExerciseLesson({ node, idea, trainerProgress, onTrainerSave, onUntypedDecisions, hearts, onLoseHeart, onRefillHearts, onComplete, onExit, onNext, nextTitle, endInfo, onShare, onBonusXp, onSpeedDecisions, noHearts = false, finishable = false, isDrill = false, title, tapOnly = false, exercises }: {
  node: PathNode
  idea: Idea
  trainerProgress: TrainerProgress
  onTrainerSave: (p: TrainerProgress) => void
  onUntypedDecisions: (dec: number, ok: number) => void
  hearts: number
  onLoseHeart: () => void
  onRefillHearts: (n: number) => void
  onComplete: (r: LessonResult) => void
  onExit: () => void
  onNext?: () => void
  nextTitle?: string | null
  onShare?: () => ShareInput
  onBonusXp?: (xp: number) => void // the speed round after the lesson
  onSpeedDecisions?: (list: { idea?: string; ok: boolean }[]) => void // round 10: its answers count in the profile
  noHearts?: boolean // the quick drill: practice, no hearts
  finishable?: boolean // a "סיים" button that ends early with a summary (the quick drill)
  isDrill?: boolean // round 4: the quick drill says "התרגול", ends with "חזרה למסלול" + "עוד סבב"
  title?: string
  endInfo: () => EndInfo // read after the lesson is saved: streak, daily goal, quests
  tapOnly?: boolean
  gentleSizing?: boolean // round 6: no longer used — one heart rule (heartPolicy.ts)
  exercises?: Exercise[] // tests / special lessons
}) {
  const plan = useMemo(() => exercises ?? buildLesson(node.idea!, node.types ?? [], Date.now()), []) // eslint-disable-line react-hooks/exhaustive-deps
  const [s, setS] = useState<Session>(() => startSession(plan))
  const [value, setValue] = useState<unknown>(null)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [why, setWhy] = useState(false)
  const [mood, setMood] = useState<Mood>('idle')
  // the bear reacts for a moment (right / wrong / a combo of 5), then rests again (round 3)
  const moodTimer = useRef<number | null>(null)
  const react = (m: Mood) => { setMood(m); if (moodTimer.current) clearTimeout(moodTimer.current); moodTimer.current = window.setTimeout(() => setMood('idle'), 1000) }
  const [comboMsg, setComboMsg] = useState<string | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [heartsLeft, setHeartsLeft] = useState(hearts)
  const [practice, setPractice] = useState<Exercise | null>(null) // the review card that wins a heart back
  const [done, setDone] = useState<LessonResult | null>(null)
  const [speed, setSpeed] = useState(false)
  const [speedOver, setSpeedOver] = useState(false)
  // rewards wait while a card or the speed round is on screen; they show on the summary
  useEffect(() => { setInLesson(!done || (speed && !speedOver)) }, [done, speed, speedOver])
  useEffect(() => () => setInLesson(false), [])
  const [cardKey, setCardKey] = useN()
  // round 8: a stray second tap on "המשך" never grades the next card — the main button ignores taps
  // in the first 400ms after a card (or its sheet) appears
  const shownAt = useRef(Date.now())
  useEffect(() => { shownAt.current = Date.now() }, [cardKey, verdict])
  const tp = useRef(trainerProgress)
  const seed = useRef(1 + Math.floor(Math.random() * 1e6))
  const t0 = useRef(Date.now())
  const checks = useRef(0)
  const extra = useRef({ dec: 0, ok: 0 }) // the heart-back practice cards also count (one source of stats)
  const progressRef = useRef<HTMLDivElement>(null)

  // the card just checked stays on screen (with its sheet) until "המשך"
  const [checked, setChecked] = useState<Exercise | null>(null)
  const ex = checked ?? practice ?? current(s)
  // automated test runs only: the browser tests read the current card to answer it
  if (typeof navigator !== 'undefined' && navigator.webdriver) (window as unknown as { __pbEx?: unknown }).__pbEx = ex
  const kind = ex ? KINDS[ex.type] : undefined
  // round 5: a poker word is explained the first time it shows up in this lesson
  const jargonSeen = useRef(new Set<string>())
  const jargonOf = useRef(new Map<string, Jargon[]>())
  if (ex && !jargonOf.current.has(ex.id)) {
    const fresh = jargonIn(textsOf([ex.prompt, ex.payload])).filter(j => !jargonSeen.current.has(j.key)).slice(0, 2)
    fresh.forEach(j => jargonSeen.current.add(j.key))
    jargonOf.current.set(ex.id, fresh)
  }
  const tips = ex ? jargonOf.current.get(ex.id) ?? [] : []

  useEffect(() => { if (value !== null && verdict === null) setMood('think') }, [value, verdict])
  useEffect(() => () => { if (moodTimer.current) clearTimeout(moodTimer.current) }, [])

  const record = (e: Exercise, right: boolean) => {
    if (isRuleExercise(e)) {
      let p = loadRuleProgress()
      for (const id of rulesOfExercise(e)) p = recordRuleAnswer(p, id, e.type, right)
      saveRuleProgress(p)
    }
    if (e.idea && SPOT_TYPES.has(e.conceptId)) { tp.current = recordAnswer(tp.current, e.idea as Idea['id'], e.conceptId, right); onTrainerSave(tp.current) }
    else onUntypedDecisions(1, right ? 1 : 0)
  }

  const check = () => {
    if (!ex || !kind || value === null || verdict) return
    const v = kind.grade(ex as AnyEx, value)
    setVerdict(v); setChecked(ex); checks.current++
    const right = v === 'correct'
    record(ex, right)
    if (right) { play('ding'); haptic('light'); react('happy') } else { play('low'); haptic('error'); react('sad') }
    if (practice) { extra.current = { dec: extra.current.dec + 1, ok: extra.current.ok + (right ? 1 : 0) }; return }
    // matching already took its heart the moment the second wrong pair was tapped (round 5)
    const { session, attempt } = applyVerdict(s, v, e => variantOf(e, seed.current++), 0)
    if (attempt.combo === COMBO_AT || attempt.combo === COMBO_GLOW || (attempt.combo > COMBO_GLOW && attempt.combo % 5 === 0)) {
      setComboMsg(`${attempt.combo} ברצף!`); play('combo'); if (attempt.combo >= COMBO_GLOW) react('party'); window.setTimeout(() => setComboMsg(null), 1600)
    }
    if (!noHearts && attempt.heart) { onLoseHeart(); setHeartsLeft(h => Math.max(0, h - 1)) } // round 6: one rule (heartPolicy.ts), no beginner exception
    setS(session)
  }

  // matching: the first wrong pair is free; every wrong pair after it costs one heart at once
  const matchMistake = (n: number) => {
    if (heartCost({ kind: 'wrong-pair', n }) === 0 || noHearts || practice) return
    onLoseHeart(); setHeartsLeft(h => Math.max(0, h - 1))
  }

  const next = () => {
    if (!verdict) return
    setWhy(false); setValue(null); setMood('idle'); setChecked(null)
    if (practice) {
      if (verdict === 'correct') { onRefillHearts(1); setHeartsLeft(h => Math.max(h, 1)); setPractice(null) }
      else setPractice(variantOf(practice, seed.current++))
      setVerdict(null); setCardKey(); return
    }
    setVerdict(null)
    if (finished(s)) { end(); return }
    if (!noHearts && heartsLeft <= 0) { setPractice(variantOf(s.queue[0], seed.current++)); setCardKey(); return }
    setCardKey(); play('card')
  }
  function end() {
    {
      const correct = s.attempts.filter(a => a.verdict === 'correct').length + extra.current.ok
      const decisions = s.attempts.length + extra.current.dec
      const r: LessonResult = { xp: totalXp(s), correct, decisions, accuracy: extra.current.dec ? Math.round((100 * correct) / decisions) : accuracy(s), perfect: isPerfect(s), seconds: Math.round((Date.now() - t0.current) / 1000), missedTypes: s.missed.filter(c => SPOT_TYPES.has(c)), bestCombo: s.bestCombo }
      onComplete(r); play('win'); haptic('success'); setMood('party'); setDone(r)
    }
  }

  // Enter / Space = the bottom button (keyboard)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Enter' && !confirmExit && !done) { if (verdict) next(); else check() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  if (speed) return <SpeedRound tapOnly={tapOnly} onOver={() => setSpeedOver(true)} onDecisions={onSpeedDecisions} onDone={xp => { if (xp > 0) onBonusXp?.(xp); (onNext ?? onExit)() }} />
  if (done) return <LessonEnd result={done} info={endInfo()} onShare={onShare} onSpeed={onBonusXp ? () => setSpeed(true) : undefined} onNext={onNext} nextTitle={nextTitle} onExit={onExit} idea={idea} lessonTitle={isDrill ? undefined : `${node.title} · ${idea.title}`} practice={isDrill} onAgain={isDrill ? onNext : undefined} />

  const p = progress01(s)
  const glow = s.combo >= COMBO_GLOW
  const sheet = verdict && ex && kind
  const right = verdict === 'correct'
  return (
    <div className="ex-screen" role="dialog" aria-label={title ?? `שיעור: ${idea.title} · ${node.title}`}>
      <header className="ex-top">
        <button className="ex-x" onClick={() => setConfirmExit(true)} aria-label={isDrill ? 'יציאה מהתרגול' : 'יציאה מהשיעור'}><IconClose size={22} /></button>
        {' '}<div className={`ex-bar${glow ? ' glow' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} aria-label={isDrill ? 'ההתקדמות בתרגול' : 'ההתקדמות בשיעור'} ref={progressRef}>
          <span className="ex-bar-fill" style={{ transform: `scaleX(${Math.max(0.02, p)})` }} />
          {' '}{s.combo >= COMBO_AT && <span className="ex-flame" style={{ insetInlineStart: `calc(${Math.max(2, p * 100)}% - 12px)` }} aria-hidden="true"><IconFlame size={20} /></span>}
        </div>
        {' '}{finishable && s.attempts.length > 0 && <button className="ex-finish" onClick={() => { setChecked(null); setVerdict(null); end() }}>סיים</button>}
        {!noHearts && <>{' '}<span className="ex-hearts" role="img" aria-label={N.heart(heartsLeft)}><IconHeart size={20} className="ic-heart" /><b>{heartsLeft}</b></span></>}
      </header>
      {/* round 13 addendum (item 8): with 0 hearts the lesson is in "get a heart back" mode — said as a bar
          under the header that stays put, not a card that scrolls away */}
      {practice && <>{' '}<div className="ex-practice-note ex-mode-bar" role="status"><div className="pn-title"><b>מצב החזרת לב · תשובה נכונה = לב<Sep t=". " /></b></div>{' '}<div className="pn-desc">אחרי תשובה נכונה ממשיכים מאותה נקודה בשיעור.</div></div></>}
      {' '}{comboMsg && <div className="ex-combo" role="status">{comboMsg}</div>}

      {' '}<main className="ex-body" tabIndex={0} aria-label="התרגיל">
        {ex && kind ? (
          <section key={`${cardKey}-${ex.id}`} className="ex-card-wrap" aria-live="polite">
            <div className="ex-kind">{kind.title}{ex.variantOf ? ' · חוזרים על זה' : ''}</div>
            {' '}<h2 className="ex-prompt">{ex.prompt}</h2>
            {tips.length > 0 && <>{' '}<p className="ex-jargon" role="note">{tips.map((j, k) => <Fragment key={j.key}>{k > 0 && ' · '}<b>{j.word}</b>{' = '}{j.short}</Fragment>)}</p></>}
            {' '}<kind.Comp ex={ex as AnyEx} locked={!!verdict} verdict={verdict} onChange={setValue} tapOnly={tapOnly} onMistake={matchMistake} />
          </section>
        ) : null}
      </main>
      {' '}
      <div className="ex-mascot" aria-hidden="true"><Bear key={mood} pose={POSE[mood]} size={50} eager className={`mood-${mood}`} /></div>

      {' '}<footer className={`ex-foot${sheet ? ` sheet ${right ? 'good' : verdict === 'close' ? 'close' : 'bad'}` : ''}`}>
        {sheet && (
          <div className="ex-sheet" role="status" aria-live="assertive" tabIndex={0}>
            <div className="ex-sheet-h">{right ? praiseOf(ex, checks.current + s.done) : verdict === 'close' ? CLOSE_LINE : nearMiss(ex, value) ? NEAR_LINE : MISS_LINE}<Sep t=". " /></div>
            {' '}{!right && <>{' '}<div className="ex-sheet-answer"><Labeled title="התשובה הנכונה">{kind.answerText(ex as AnyEx)}</Labeled><Sep t=". " /></div></>}
            {' '}<div className="ex-sheet-point"><Labeled title="הנקודה">{ex.explanation.point}</Labeled></div>
            {' '}{!right && ruleMistake(ex) && (
              <div className="ex-sheet-why ex-rule-miss">
                <p><Labeled title="הטעות הנפוצה">{ruleMistake(ex)!.mistake}</Labeled></p>
                {' '}<p><Labeled title="למה">{ruleMistake(ex)!.why}</Labeled></p>
              </div>
            )}
            {' '}{why ? (
              <div className="ex-sheet-why">
                <p><Labeled title="הכלל">{ex.explanation.rule}</Labeled></p>
                {' '}{ex.explanation.whenDifferent && <>{' '}<p><Labeled title="מתי זה אחרת">{ex.explanation.whenDifferent}</Labeled></p></>}
                {whyOf(ex).map(l => <Fragment key={l}>{' '}<p className="ex-why-fact">{l}</p></Fragment>)}
              </div>
            ) : <button type="button" className="ex-why-btn" onClick={() => setWhy(true)}>למה?</button>}
          </div>
        )}
        {' '}<button className={`big-btn ex-main${verdict ? (right ? ' good' : ' bad') : ''}`} disabled={!verdict && value === null} onClick={() => { if (verdict) { if (Date.now() - shownAt.current >= 400) next() } else check() }}>
          {verdict ? 'המשך' : 'בדיקה'}
        </button>
      </footer>

      {confirmExit && (
        <div className="ex-confirm-back">
          <Dialog className="ex-confirm" labelledBy="exit-h" onClose={() => setConfirmExit(false)}>
            <Bear pose="rest" size={70} />
            {' '}<h3 id="exit-h">{isDrill ? 'לצאת מהתרגול?' : 'לצאת מהשיעור?'}</h3>
            {' '}<p>{isDrill ? 'תאבד את ההתקדמות בתרגול הזה.' : 'תאבד את ההתקדמות בשיעור הזה.'}</p>
            {' '}<button className="big-btn" onClick={() => setConfirmExit(false)}>להמשיך ללמוד</button>
            {' '}<button className="big-btn secondary ex-leave" onClick={onExit}>לצאת</button>
          </Dialog>
        </div>
      )}
    </div>
  )
}
function useN(): [number, () => void] { const [n, setN] = useState(0); return [n, () => setN(x => x + 1)] }
export { rngFrom }

// a smart-rule exercise carries the rule's common mistake and its reason (smartExercises.ts)
function ruleMistake(ex: Exercise): { mistake: string; why: string } | null {
  const e = ex.explanation as Exercise['explanation'] & { mistake?: string; why?: string }
  return e.mistake && e.why ? { mistake: e.mistake, why: e.why } : null
}

// Phase 3: the numbers behind a decision card (pot odds % and ratio, the seat when it has one)
function whyOf(ex: Exercise): string[] {
  const y = ex.payload as { pot?: number; toCall?: number; call?: number; pos?: Position }
  if (ex.type !== 'decision' && ex.type !== 'pot-odds') return []
  // a decision card: only the price of the call (its tap), never the cost of a raise
  const pot = y.pot ?? 0, call = ex.type === 'pot-odds' ? y.call ?? 0 : y.toCall ?? 0
  if (!(pot > 0 && call > 0) && !y.pos) return []
  return whyLines(whyFacts({ pos: y.pos, pot, call }))
}
