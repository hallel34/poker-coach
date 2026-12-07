import { Dialog } from './Dialog'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { shuffleArr } from './shuffle'
import type { ReactNode } from 'react'
import type { Idea } from './scenarios'
import { parseCards, fmtILS } from './scenarios'
import type { TrainerProgress } from './mastery'
import { recordAnswer, spotOf, isSettled } from './mastery'
import type { PathNode } from './game'
import { XP_PER_CORRECT, PERFECT_BONUS, MAX_HEARTS, CONTINUE_HEARTS, isFirstNodeOfIdea, lessonNeedsReinforcement } from './game'
import { spotLabel, skillStatus, STATUS_HE } from './skills'
import type { ScriptedHand, HandDecision, HandAction } from './hands'
import { STREET_HE, pickHandsForNode, findRetestHand, handTypes } from './hands'
import { CardView } from './App'
import Mascot from './Mascot'
import { IconCheck, IconX, IconClose, IconHeart, IconBook } from './Icons'
import SeatDiagram from './Seats'
import type { TermDef } from './terms'
import { withCards, TermText } from './RichText'
import { termsIn, TERMS } from './terms'
import { loadPrefs, savePrefs, termsToHint, markTermsSeen } from './prefs'
import { speak, stopSpeaking } from './speech'
import SpeakButton from './Speak'
import RuleBox from './RuleBox'
import HandDemo from './HandDemo'
import { demoForIdea, villainOf } from './demo'
import { equity, tableOdds, pairToEnd } from './equity'
import { madeHandName, ownPairLine } from './tableEngine'
import { EquityBar } from './Odds'
import { play, soundEnabled } from './sound'
import { CountUp, ShareButton } from './Journey'
import type { ShareInput } from './share'
import { S } from './strings'
import { plusXp, xpAmount, leadSentence, restAfterLead, N, joinText } from './hebrew'
import { scoreHand } from './scoring'
import { Sep, Said, PlusXp } from './Stat'

// "One fact per line" text: the first sentence carries the point; the
// rest opens on tap.
// A first sentence too short to explain anything ("הפעם ניצחת — במזל.")
// takes the next one with it.
const firstSentence = (s: string) => leadSentence(s)
const restOf = (s: string) => restAfterLead(s)

function Hearts({ n }: { n: number }) {
  return (
    <div className="hearts" aria-label={N.heart(n)}>
      <IconHeart size={18} />
      {' '}<span className="hearts-num">{n}</span>
    </div>
  )
}

interface PlayedRecord {
  decision: HandDecision
  action: HandAction
}

// ---------- the full-hand lesson player for one path node ----------
// v6 (user request, 2026-11-22): a lesson plays SCRIPTED FULL HANDS.
// The user picks an action and the hand simply continues — no verdict,
// no banner, no heart loss mid-hand. When the hand ends, a review walks
// every decision of the hand with its verdict and money line; only there
// are mastery, XP and hearts applied. A type missed in a hand is
// re-tested inside a LATER hand of the same lesson when one is available
// (never the same hand again), exactly like the old re-ask rule — one
// level up.
export interface LessonResult {
  correct: number
  decisions: number
  missedTypes: string[] // spot-types answered wrong at least once in this play
}

export default function Lesson({ node, idea, trainerProgress, onTrainerSave, hearts, onLoseHeart, onRefillHearts, onComplete, onExit, onPractice, onNext, nextTitle, reviewNote, streakMilestone = null, onShare, gentleSizing = false, onUntypedDecisions }: {
  reviewNote?: (type: string) => string | null
  streakMilestone?: number | null
  onShare?: () => ShareInput // brief task 1: share card for this lesson (App knows XP, streak, level)
  node: PathNode
  idea: Idea
  trainerProgress: TrainerProgress
  onTrainerSave: (p: TrainerProgress) => void
  hearts: number
  onLoseHeart: () => void
  onRefillHearts: (n?: number) => void
  gentleSizing?: boolean // 'never played' + lessons 1–3: no heart for a bet-size miss
  onUntypedDecisions?: (decisions: number, correct: number) => void
  onComplete: (xpGain: number, result: LessonResult) => void
  onExit: () => void
  onPractice: () => void // quick drill of this idea (missed types come first)
  onNext: () => void // the next lesson on the path (or the map when none)
  nextTitle: string | null
}) {
  const firstNode = isFirstNodeOfIdea(node)
  const progressRef = useRef(trainerProgress)
  const [queue, setQueue] = useState<ScriptedHand[]>(() => pickHandsForNode(idea.id, node.types ?? [], progressRef.current))
  const [handIdx, setHandIdx] = useState(0)
  const [stepIdx, setStepIdx] = useState(0)
  const [history, setHistory] = useState<string[]>(() => queue[0]?.intro ?? [])
  const [records, setRecords] = useState<PlayedRecord[]>([])
  // a short "right decision" flash when the hand continues (only the right
  // action continues a scripted hand, so this reveals nothing new)
  const [flash, setFlash] = useState(0)
  useEffect(() => {
    if (!flash) return
    const t = window.setTimeout(() => setFlash(0), 1500)
    return () => window.clearTimeout(t)
  }, [flash])
  const [phase, setPhase] = useState<'intro' | 'play' | 'review' | 'heartsout' | 'complete'>(
    hearts <= 0 ? 'heartsout' : firstNode ? 'intro' : 'play',
  )
  const [heartsLeft, setHeartsLeft] = useState(hearts)
  const [stats, setStats] = useState({ decisions: 0, correct: 0, wrong: 0 })
  const statsRef = useRef({ decisions: 0, correct: 0 })
  const [xp, setXp] = useState(0)
  const xpRef = useRef(0)
  const [lastHand, setLastHand] = useState<{ xp: number; wrong: number; correct: number; finalPot: number; hearts: number; lucky: boolean; forgiven: number } | null>(null)
  const [termPop, setTermPop] = useState<TermDef | null>(null)
  const completedRef = useRef(false)
  const missedRef = useRef<Set<string>>(new Set()) // types missed in THIS lesson
  const retestedRef = useRef<Set<string>>(new Set()) // types already given a retest hand

  const screenRef = useRef<HTMLDivElement>(null)
  // In the fixed play/review layout the middle region scrolls: a new
  // decision scrolls it to its end (the situation for THIS decision), a
  // review opens at its top (the result first).
  const playScrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    screenRef.current?.scrollTo(0, 0)
    const el = playScrollRef.current
    if (el) el.scrollTop = phase === 'play' ? el.scrollHeight : 0
  }, [stepIdx, handIdx, phase])
  const shell = (inner: ReactNode, fit = false) => (
    <div className={`lesson-screen${fit ? ' fit' : ''}`} ref={screenRef}>
      <main className="lesson-inner">{inner}</main>
    </div>
  )

  const hand = queue[handIdx]
  const decision = hand?.decisions[stepIdx]
  // Answer buttons are shuffled per decision presentation: the scripted
  // data always lists the correct action first, so array order must never
  // reach the screen. A restart bumps dealNonce for a fresh order.
  // Correctness and hand flow follow the chosen ACTION OBJECT, never its index.
  const [dealNonce, setDealNonce] = useState(0)
  const shownActions = useMemo(() => (decision ? shuffleArr(decision.actions) : []), [decision, dealNonce]) // eslint-disable-line react-hooks/exhaustive-deps

  // Learner prefs (level, narration, terms already explained). Read once.
  const prefsRef = useRef(loadPrefs())
  // New terms in this decision get a one-line explanation under the
  // situation — a few times each, depending on the level (prefs.ts).
  const hintKeys = useMemo(() => {
    if (!decision) return []
    return termsToHint(prefsRef.current, termsIn([decision.situation, ...decision.actions.map(a => a.label)]).map(x => x.key))
  }, [decision])
  useEffect(() => {
    if (!hintKeys.length) return
    prefsRef.current = markTermsSeen(prefsRef.current, hintKeys)
    savePrefs(prefsRef.current)
  }, [hintKeys])
  useEffect(() => {
    if (phase === 'play' && decision && prefsRef.current.autoSpeak) void speak(decision.situation)
    return () => stopSpeaking()
  }, [decision, phase])
  // Less text on screen: the hand's story so far is folded by default,
  // and each review line opens to its full explanation on tap.
  const [histOpen, setHistOpen] = useState(false)
  const [openWhy, setOpenWhy] = useState<Set<number>>(new Set())
  useEffect(() => { setHistOpen(false); setOpenWhy(new Set()) }, [handIdx])
  const demo = useMemo(() => demoForIdea(idea.id), [idea.id])
  const showOdds = prefsRef.current.showOdds !== false
  // TV-style percentages in the review: the opponent's real cards against
  // yours, at the moment of each decision.
  const reviewVillain = useMemo(() => (phase === 'review' && hand ? villainOf(hand, records[records.length - 1]?.action.end) : null), [phase, hand, records])
  const reviewEq = useMemo(() => {
    if (!reviewVillain || !hand || !showOdds) return []
    const hero = parseCards(hand.hero), vil = parseCards(reviewVillain.cards)
    return records.map(r => { try { return equity(hero, vil, r.decision.board ? parseCards(r.decision.board) : []) } catch { return null } })
  }, [reviewVillain, hand, records, showOdds])
  const termPopup = termPop && (
        <div className="term-pop-backdrop" onClick={() => setTermPop(null)}>
          <div className="term-pop" role="dialog" aria-label={termPop.label} onClick={e => e.stopPropagation()}>
            <div className="term-pop-title">{termPop.label}</div>
            {' '}<div className="term-pop-def">{termPop.def}</div>
            {' '}<button className="big-btn term-pop-btn" onClick={() => setTermPop(null)}>הבנתי</button>
          </div>
        </div>
      )

  const startHand = (idx: number, q: ScriptedHand[]) => {
    setFlash(0)
    setHandIdx(idx)
    setStepIdx(0)
    setRecords([])
    setHistory(q[idx]?.intro ?? [])
    setLastHand(null)
  }

  // The hand just ended: apply mastery, XP and hearts NOW (at the review),
  // then show the review. Also extend the queue with a retest hand when a
  // type was missed and an unplayed hand of this idea tests it.
  const finalizeHand = (recs: PlayedRecord[]) => {
    const sc = scoreHand(recs, { gentleSizing })
    const { correct, wrong } = sc
    for (const r of recs) {
      if (!r.action.correct && r.decision.type) missedRef.current.add(r.decision.type)
      if (r.decision.type) {
        progressRef.current = recordAnswer(progressRef.current, idea.id, r.decision.type, r.action.correct)
      }
    }
    onTrainerSave(progressRef.current)
    const xpHand = correct * XP_PER_CORRECT + (wrong === 0 && recs.length > 0 ? PERFECT_BONUS : 0)
    xpRef.current += xpHand
    setXp(xpRef.current)
    if (sc.untyped.decisions) onUntypedDecisions?.(sc.untyped.decisions, sc.untyped.correct)
    for (let i = 0; i < sc.hearts; i++) onLoseHeart()
    setHeartsLeft(h => h - sc.hearts)
    setStats(s => ({ decisions: s.decisions + recs.length, correct: s.correct + correct, wrong: s.wrong + wrong }))
    statsRef.current = { decisions: statsRef.current.decisions + recs.length, correct: statsRef.current.correct + correct }
    const lastStepPot = recs.length ? hand.startPot + recs.reduce((acc, r) => acc + r.action.heroAdds + r.action.villainAdds, 0) : hand.startPot
    setLastHand({ xp: xpHand, wrong, correct, finalPot: lastStepPot, hearts: sc.hearts, lucky: sc.luckyWin, forgiven: sc.forgivenSizing })

    // Retest extension: only when this was the last queued hand.
    if (handIdx + 1 >= queue.length && queue.length < 6) {
      const wanted = [...missedRef.current].filter(t => !retestedRef.current.has(t))
      const streakOnes = (node.types ?? []).filter(t => {
        const sp = spotOf(progressRef.current, idea.id, t)
        return !isSettled(sp) && sp.streak === 1 && !missedRef.current.has(t)
      })
      const want = wanted.length ? wanted : streakOnes
      if (want.length) {
        const used = new Set(queue.map(h => h.id))
        const extra = findRetestHand(idea.id, want, used)
        if (extra) {
          for (const t of handTypes(extra)) if (want.includes(t)) retestedRef.current.add(t)
          setQueue(q => [...q, extra])
        }
      }
    }
    setPhase('review')
  }

  const choose = (action: HandAction) => {
    if (phase !== 'play' || !hand || !decision) return
    const recs = [...records, { decision, action }]
    setRecords(recs)
    play(action.correct ? 'correct' : 'wrong')
    if (action.correct && !action.end) setFlash(f => f + 1)
    // a fresh decision starts with nothing focused or pressed
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    const lines = [...history, ...action.lines, ...(action.end ? action.end.lines : [])]
    setHistory(lines)
    if (action.end) finalizeHand(recs)
    else setStepIdx(s => s + 1)
  }

  const finish = () => {
    if (completedRef.current) return
    completedRef.current = true
    onComplete(xpRef.current, { ...statsRef.current, missedTypes: [...missedRef.current] })
    play('win')
    buzz([30, 40, 60])
    setPhase('complete')
  }

  const reviewContinue = () => {
    if (heartsLeft <= 0) { setPhase('heartsout'); return }
    if (handIdx + 1 < queue.length) { startHand(handIdx + 1, queue); setPhase('play') }
    else finish()
  }

  // out of hearts: keep everything done so far and carry on from the same place
  const continueAfterHearts = () => {
    onRefillHearts(CONTINUE_HEARTS)
    setHeartsLeft(h => Math.max(h, CONTINUE_HEARTS))
    if (!lastHand) { setPhase(firstNode ? 'intro' : 'play'); return }
    if (handIdx + 1 < queue.length) { startHand(handIdx + 1, queue); setPhase('play') }
    else finish()
  }

  const restart = () => {
    onRefillHearts()
    setHeartsLeft(MAX_HEARTS)
    completedRef.current = false
    missedRef.current = new Set()
    retestedRef.current = new Set()
    xpRef.current = 0
    setXp(0)
    setStats({ decisions: 0, correct: 0, wrong: 0 })
    statsRef.current = { decisions: 0, correct: 0 }
    const fresh = pickHandsForNode(idea.id, node.types ?? [], progressRef.current)
    setDealNonce(n => n + 1)
    setQueue(fresh)
    startHand(0, fresh)
    setPhase('play')
  }

  const topBar = (frac: number) => (
    <div className="lesson-top">
      <button className="x-btn" onClick={onExit} aria-label="סגור"><IconClose size={22} /></button>
      {' '}<div className="pbar-track"><div className="pbar-fill" style={{ width: `${Math.min(100, Math.round(frac * 100))}%` }} /></div>
      {' '}<Hearts n={heartsLeft} /><Sep t=". " />{' '}
    </div>
  )

  // ----- intro (first node of an idea only) -----
  if (phase === 'intro') {
    return shell(
      <div className="lesson-intro">
        {topBar(0)}
        <h1 className="page">רעיון {idea.letter} · {idea.title}</h1>
        {' '}<p className="intro-tagline">{idea.tagline}</p>
        {' '}{demo && (
          <>
            <h3 className="intro-h">צפה ביד אחת, משוחקת נכון</h3>
            {' '}<HandDemo demo={demo} autoSpeak={prefsRef.current.autoSpeak} showOdds={showOdds} />
          </>
        )}
        {' '}<details className="intro-more">
          <summary>הרעיון במילים</summary>
          {' '}{idea.explain.map((line, i) => <p key={i}><TermText text={line} onTerm={setTermPop} /></p>)}
          {' '}<SpeakButton text={idea.explain.join('\n')} />
        </details>
        {' '}<p className="intro-how">משחקים ידיים שלמות. ההסבר מגיע בסוף כל יד.</p>
        {' '}<button className="big-btn" onClick={() => { stopSpeaking(); setPhase(heartsLeft <= 0 ? 'heartsout' : 'play') }}>התחל שיעור</button>
        {termPopup}
      </div>,
    )
  }

  // ----- hearts out -----
  if (phase === 'heartsout') {
    return shell(
      <div className="pause-screen">
        <Mascot mood="sad" size={64} />
        {' '}<h2>נגמרו הלבבות</h2>
        {' '}<p>{S.hearts.outBody(CONTINUE_HEARTS)}</p>
        {' '}<button className="big-btn hearts-continue" onClick={continueAfterHearts}>{S.hearts.continue}</button>
        {' '}<button className="big-btn secondary" style={{ marginTop: 8 }} onClick={onExit}>חזרה למסלול</button>
      </div>,
    )
  }

  // ----- lesson complete -----
  // The per-spot-type breakdown is the main content; XP is a footnote.
  // Below REINFORCE_BELOW the lesson still completes (the next one is open)
  // — the screen names what to strengthen and offers practice OR moving on.
  if (phase === 'complete') {
    const reinforce = lessonNeedsReinforcement(stats.correct, stats.decisions)
    const missed = missedRef.current
    const rows = (node.types ?? []).map(type => ({ type, status: skillStatus(progressRef.current, idea.id, type, missed.has(type)) }))
    const order = { missed: 0, progress: 1, new: 2, mastered: 3 } as const
    rows.sort((x, y) => order[x.status] - order[y.status])
    const toStrengthen = rows.filter(r => r.status === 'missed')
    return shell(
      <Dialog className="pause-screen complete-screen" labelledBy="complete-h" onClose={onExit}>
        {!reinforce && <Confetti />}
        <Mascot mood="cheer" size={44} />
        {' '}<h2 id="complete-h">השיעור הושלם</h2>
        {' '}{streakMilestone && (
          <div className="streak-milestone" role="status">
            <span className="sm-flame" aria-hidden="true">{streakMilestone}</span>
            {' '}<span><b>{S.complete.streakMilestone(streakMilestone)}</b>{' '}<span>{S.complete.streakSub}</span></span>
          </div>
        )}
        {' '}<p className="complete-line">
          <b>{stats.correct}/{stats.decisions}</b> החלטות נכונות
          {nextTitle && ' · השיעור הבא פתוח'}
        </p>
        {' '}{reinforce && toStrengthen.length > 0 && (
          <p className="reinforce-intro">כדאי לחזק {toStrengthen.length === 1 ? 'נקודה אחת' : `${toStrengthen.length} נקודות`} מהשיעור. הן יחזרו עם קלפים אחרים — עכשיו בתרגול, או בשיעורים הבאים.</p>
        )}
        {' '}{stats.wrong === 0 && <p className="perfect-line">שיעור מושלם — כל ההחלטות נכונות!</p>}

        <h3 className="skills-h">הנקודות בשיעור הזה</h3>
        {' '}<ul className="skill-list">
          {rows.map(r => (
            <li key={r.type} className={`skill-row ${r.status}`}>
              <span className={`skill-mark ${r.status}`} aria-hidden="true">{r.status === 'mastered' || r.status === 'progress' ? <IconCheck size={13} /> : r.status === 'missed' ? <IconX size={13} /> : null}</span>
              {' '}<span className="skill-name">{spotLabel(r.type)}</span>
              {' '}<span className="skill-state">{r.status === 'missed' ? 'טעית כאן — כדאי לחזק' : r.status === 'progress' ? S.complete.answeredRight : STATUS_HE[r.status]}</span>
            </li>
          ))}
        </ul>
        {' '}{rows.some(r => r.status === 'progress') && <p className="settle-note">{S.complete.settleNote}</p>}
        {xp > 0 && <div className="xp-line"><bdi dir="ltr">+<CountUp value={xp} /> XP</bdi></div>}
        {onShare && <ShareButton make={onShare} />}

        {/* the same three buttons, same words and styles, in both endings: one gold
            primary, then "replay" and the other way on (owner, 2026-12-01) */}
        {/* pinned to the bottom so the way on is always on the first screen (390×844, user test
            2026-12-01); the points list scrolls above it */}
        <div className="complete-dock">
          {reinforce
            ? <button className="big-btn" onClick={onPractice}>לתרגל את הנקודות האלה עכשיו</button>
            : nextTitle
              ? <button className="big-btn next-lesson-cta" onClick={onNext}>{S.complete.next(nextTitle)}</button>
              : <button className="big-btn" onClick={onExit}>{S.complete.home}</button>}
          <button className="big-btn secondary" onClick={restart}>{S.complete.replay}</button>
          {reinforce
            ? <button className="big-btn secondary" onClick={nextTitle ? onNext : onExit}>{nextTitle ? S.complete.next(nextTitle) : S.complete.home}</button>
            : nextTitle && <button className="big-btn secondary" onClick={onExit}>{S.complete.home}</button>}
        </div>
      </Dialog>,
    )
  }

  if (!hand) return shell(<div className="pause-screen"><p>אין ידיים לשיעור הזה.</p><button className="big-btn" onClick={onExit}>חזרה למסלול</button></div>)

  // ----- hand review -----
  // Play and review share one fixed-height layout (Change 2): the history
  // scrolls in the middle, while the decision's table state and the action
  // dock sit in normal flow at the bottom — nothing is ever drawn over them.
  if (phase === 'review') {
    const end = records[records.length - 1]?.action.end
    const won = end?.winner === 'hero'
    const good = records.filter(r => r.action.correct).length
    return shell(
      <div className="lesson-play play-layout">
        {topBar((handIdx + 1) / queue.length)}
        <div className="play-scroll" ref={playScrollRef}>
          <div className={`hand-result ${won ? 'won' : 'lost'}`}>
            <div className="hand-result-kicker">{hand.title}</div>
            {' '}<div className="hand-result-title">{won ? `לקחת את הקופה — ${fmtILS(lastHand?.finalPot ?? 0)}` : 'היד הלכה ליריב'}</div>
            {' '}{end?.showdown && end.villainHand && (
              <div className="hand-result-sub">בחשיפה: {end.villainName ? `${end.villainName} עם ` : ''}{withCards(end.villainHand)}</div>
            )}
            {' '}{reviewVillain && !end?.showdown && showOdds && <div className="hand-result-sub">הקלפים שהיו ל{reviewVillain.name}: {withCards(reviewVillain.cards)}</div>}
            <div className="hand-result-score"><b>{good}/{records.length}</b> החלטות נכונות</div>
          </div>

          <div className="review-h-row">
            <h3 className="review-h">ההחלטות שלך ביד</h3>
            {' '}<SpeakButton text={records.map(r => `${r.action.correct ? 'נכון' : 'לא נכון'}: ${r.action.label}. ${firstSentence(r.action.why)}`).join('\n')} />
          </div>
          {' '}{lastHand?.lucky && (
            <div className="lucky-card" role="note">
              <b>{S.result.luckyTitle}</b>
              <Sep t=". " /><span>{S.result.luckyBody}</span>
            </div>
          )}
          {' '}{lastHand && !lastHand.lucky && lastHand.forgiven > 0 && <p className="forgiven-note">{S.result.forgivenSizing}</p>}
          <ol className="review-list">
            {records.map((r, i) => (
              <li key={i} className={`review-item ${r.action.correct ? 'ok' : 'bad'}`}>
                <Said as="div" className="review-head" text={joinText([r.action.correct ? 'נכון' : 'לא נכון', r.action.label, STREET_HE[r.decision.street]])}>
                  <span className={`review-mark ${r.action.correct ? 'ok' : 'bad'}`}>{r.action.correct ? <IconCheck size={14} /> : <IconX size={14} />}</span>
                  {' '}<span className="review-pick">{r.action.label}</span>
                  {' '}<span className="street-chip">{STREET_HE[r.decision.street]}</span>
                </Said>
                {' '}{reviewEq[i] && <EquityBar eq={reviewEq[i]!} name={reviewVillain!.name} label="הסיכוי לנצח באותו רגע" />}
                <div className="review-why">{firstSentence(r.action.why)}</div>
                {' '}{r.decision.type && <div className={`review-skill ${r.action.correct ? 'ok' : 'bad'}`}>
                  <span>הנקודה: {spotLabel(r.decision.type)}</span>
                  {' '}{!r.action.correct && reviewNote?.(r.decision.type) && <><Sep t=". " /><span className="review-next">{reviewNote(r.decision.type)}</span></>}
                </div>}
                <RuleBox type={r.decision.type} folded />
                {' '}{openWhy.has(i) ? (
                  <>
                    {restOf(r.action.why) && <div className="review-why">{restOf(r.action.why)}</div>}
                    <div className="review-money">{r.action.money}</div>
                  </>
                ) : (
                  <button type="button" className="review-more" onClick={() => setOpenWhy(s => new Set(s).add(i))}>עוד הסבר</button>
                )}
              </li>
            ))}
          </ol>
          {' '}{handIdx === 0 && <p className="hand-result-note">התוצאה של יד אחת היא גם מזל. מה שנמדד כאן הוא ההחלטות שלך לאורך היד.</p>}
          {/* round 11 (item 13): one sentence — "+5 XP מהיד הזאת. ירד לב אחד." (it was "מהיד הזאתירדו 1 לב") */}
          <Said as="div" className="hand-score" text={joinText([`${plusXp(lastHand?.xp ?? 0)} מהיד הזאת.`, lastHand && lastHand.hearts > 0 && `${S.hearts.lost(Number(lastHand.hearts))}.`, lastHand && lastHand.wrong === 0 && `כל ההחלטות נכונות — בונוס ${xpAmount(PERFECT_BONUS)}.`])}>
            <span className="hand-score-xp"><PlusXp n={lastHand?.xp ?? 0} /> מהיד הזאת.</span>
            {' '}{lastHand && lastHand.hearts > 0 && <span className="hand-score-hearts">{S.hearts.lost(Number(lastHand.hearts))}.</span>}
            {lastHand && lastHand.wrong === 0 && <>{' '}<span className="hand-score-perfect">כל ההחלטות נכונות — בונוס {xpAmount(PERFECT_BONUS)}.</span></>}
          </Said>
        </div>

        <div className="play-fixed">
          <div className="action-dock">
            <button className="big-btn" onClick={reviewContinue}>
              {heartsLeft <= 0 ? 'המשך' : handIdx + 1 < queue.length ? 'ליד הבאה' : 'לסיום השיעור'}
            </button>
          </div>
        </div>
      </div>,
      true,
    )
  }

  // ----- play -----
  const heroCards = parseCards(hand.hero)
  const boardCards = decision.board ? parseCards(decision.board) : []
  const frac = queue.length ? (handIdx + stepIdx / Math.max(1, hand.decisions.length)) / queue.length : 0
  const odds = showOdds ? tableOdds(heroCards, boardCards, decision.cost, decision.potBefore) : null
  // round 13 (item 5): a pair of your own or better is a made hand, not a draw ("סיכוי לשפר")
  const madeNow = showOdds ? madeHandName(heroCards, boardCards) : null
  const madeNowEnd = madeNow && ownPairLine(heroCards, boardCards) === madeNow ? pairToEnd(heroCards, boardCards) : null
  const kindOf = (label: string) => (label.startsWith('קיפול') ? 'act-fold' : /העלאה|הימור|אול/.test(label) ? 'act-raise' : 'act-call')
  const heroBlock = (
    <div className="felt-hero">
      <div className="felt-hero-cards">{heroCards.map((c, k) => <CardView key={k} c={c} />)}</div>
      {' '}<div className="felt-label">היד שלך</div>
    </div>
  )
  return shell(
    <div className="lesson-play play-layout">
      {topBar(frac)}
      {flash > 0 && <div key={flash} className="decision-flash" aria-live="polite"><IconCheck size={18} />החלטה נכונה · <PlusXp n={XP_PER_CORRECT} /></div>}
      <div className="play-scroll" ref={playScrollRef}>
        <Said as="div" className="hand-meta" text={joinText([STREET_HE[decision.street], `יד ${handIdx + 1} מתוך ${queue.length}`])}>
          <span className="street-pill">{STREET_HE[decision.street]}</span>
          {' '}<span className="hand-count">יד {handIdx + 1} מתוך {queue.length}</span>
        </Said>
        {' '}<h1 className="hand-title">{hand.title}</h1>
        {' '}{history.length > 0 && (
          <button type="button" className="hh-toggle" aria-expanded={histOpen} onClick={() => setHistOpen(o => !o)}>
            {histOpen ? 'להסתיר את מה שקרה עד עכשיו' : `מה קרה ביד עד עכשיו (${history.length})`}
          </button>
        )}
        {' '}{histOpen && (
          <ol className="hand-history">
            {history.map((l, i) => <li key={i} className="hh-line">{withCards(l)}</li>)}
          </ol>
        )}
        {' '}<div className="situation-card">
          <div className="q-text"><TermText text={decision.situation} onTerm={setTermPop} /></div>
          {' '}<SpeakButton text={decision.situation} />
        </div>
        {' '}{hintKeys.length > 0 && (
          <ul className="term-hints" aria-label="מילים חדשות">
            {hintKeys.map(k => { const d = TERMS.find(x => x.key === k)!; return (
              <li key={k}><button type="button" className="term-hint" onClick={() => setTermPop(d)} aria-label={`מילה חדשה: ${d.label}. ${d.short}`}><IconBook size={16} className="th-ic" /><span><b>{d.label}</b> — {d.short}</span></button></li>
            ) })}
          </ul>
        )}
      </div>

      <div className="play-fixed">
        <div className={`felt-box${decision.seats ? ' with-seats' : ''}`}>
          <div className="pot-line"><TermText text={`בקופה: ${fmtILS(decision.potBefore)}`} onTerm={setTermPop} /></div>
          {' '}<div className="felt-row">
            {heroBlock}
            {decision.seats
              ? <SeatDiagram seats={decision.seats} />
              : boardCards.length > 0 && (
                <div className="felt-board-wrap">
                  <div className="felt-board">{boardCards.map((c, k) => <CardView key={k} c={c} />)}</div>
                  {' '}<div className="felt-label">על הלוח</div>
                </div>
              )}
          </div>
        </div>
        {' '}<div className="action-dock">
          <div className="dock-meta">
            <span>{decision.cost ? <>כדי להישאר ביד: <b>{fmtILS(decision.cost)}</b>{' '}{odds?.price != null && <> · צריך לנצח <b>{odds.price}%</b></>}</> : 'אין הימור מולך'}<Sep /></span>
            {' '}{madeNow
              ? <span className="odds-made">{madeNow}{madeNowEnd !== null && <> · עד הסוף <b>{madeNowEnd}%</b></>}</span>
              : odds && odds.improveNext !== null
              ? <span className="odds-improve">סיכוי לשפר: <b>{odds.improveNext}%</b>{' '}{odds.improveRiver !== null && <> · עד הסוף <b>{odds.improveRiver}%</b></>}</span>
              : <span className="muted">ההסבר בסוף היד</span>}
          </div>
          {' '}{shownActions.map(a => (<Fragment key={`${handIdx}-${stepIdx}-${a.label}`}>{' '}
            <button key={`${handIdx}-${stepIdx}-${a.label}`} className={`opt-btn ${kindOf(a.label)}`} onClick={() => choose(a)}>
              <span className="act-dot" aria-hidden="true" />{a.label}
            </button></Fragment>
          ))}
        </div>
      </div>

      {termPopup}
    </div>,
    true,
  )
}

// A light, short confetti burst (CSS only, ~20 pieces; off under reduced motion).
function Confetti() {
  const colors = ['#e2b85f', '#4cc78a', '#ef5f50', '#5aa9e6', '#fbe7ae']
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 20 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 7) * 0.06}s`, ['--dx' as string]: `${((i * 53) % 60) - 30}px`, ['--rot' as string]: `${(i * 71) % 360}deg` }} />
      ))}
    </div>
  )
}

// A short haptic tap where supported (guards navigator.vibrate; never under
// reduced motion; follows the sound setting so "quiet" means quiet).
function buzz(pattern: number[]): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    if (!soundEnabled()) return
    navigator.vibrate(pattern)
  } catch { /* unsupported */ }
}
