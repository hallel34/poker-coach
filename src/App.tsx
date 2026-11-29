import { money, STAKE_LINE, gameDateLabel, recommendedStudyDay, STAKES, STAKE, SETTINGS, saveSettings, label, blindsLabel } from './stakes'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { shuffleArr } from './shuffle'
import { CHEAT_SHEET, CHEAT_CREDIT, CHEAT_DISCLAIMER } from './cheatsheet'
import { withCards } from './RichText'
import { IconPath, IconTarget, IconCards, IconGrid, IconBolt, IconLock, IconCheck, IconChevron, IconBook, IconList, IconChecklist, IconSliders, IconPlay, IconClock } from './Icons'
import {
  DAYS, POT_ODDS_QUIZ, TABLE_SCENARIOS, FLOP_SCENARIOS, EXAM,
  GOLDEN_RULES, CHECKLIST, POSITIONS_ORDER, GLOSSARY,
} from './data'
import type { QuizQ } from './data'
import type { CardT, Position } from './poker'
import {
  RANK_CHARS, RANK_HE, handClass, handPlain, inOpenRange, facingRaiseAction,
  POSITION_HE, POSITION_PCT, randomHand, plainify, rankDisplay, classDisplay,
} from './poker'
import { drawGenerated, freshVariant, GEN_TEMPLATES, quizDisplay } from './quizgen'
// heavy screens load on first open (smaller first load)
const Table = lazy(() => import('./Table'))
const Lesson = lazy(() => import('./Lesson'))
const Trainer = lazy(() => import('./Trainer'))
function ScreenLoading() { return <div className="screen-loading" role="status">טוען…</div> }
import { IDEAS, ideaOf } from './scenarios'
import type { IdeaId } from './scenarios'
import type { TrainerProgress } from './mastery'
import { loadTrainerProgress, saveTrainerProgress, masteryPct } from './mastery'
import { spotTypesOfIdea } from './scenarios'
import type { GameState, PathNode } from './game'
import {
  PATH, nodeStates, nodeById, seedDoneFromMastery, emptyGame, loadGame, gameStored, saveGame,
  loseHeart, refillHearts, refreshHearts, awardCompletion, levelOf, todayKey, streakOf,
  EXAM_XP, TABLE_XP, FINISH_XP, currentNodeId, skippableIdea, skipIdea, PLACEMENT_QUESTIONS, recordLessonResult, clearSettledReinforcement, activeReinforcement,
} from './game'
import { ideaSkills, spotLabel, STATUS_HE, typesProgress, progressLabel } from './skills'
import type { Level, Prefs } from './prefs'
import { loadPrefs, savePrefs, LEVEL_HE } from './prefs'
import { canSpeak } from './speech'
import Placement from './Placement'
import type { Journey } from './journey'
import { loadJourney, saveJourney, answersBetween, recordAnswers, recordLesson, recordHand, newlyUnlocked, questProgress, weeklyChallenge, log, WEEK_XP, dueTypes } from './journey'
import type { Celebration } from './Journey'
import { PlayerHeader, CoachCard, QuestsCard, WeeklyCard, Celebrations, ProfilePage, achCelebration, reviewNote } from './Journey'
import { play, setSoundEnabled } from './sound'
import { IconUser, IconCalendar } from './Icons'
import { S } from './strings'
import { track, recentEvents, analyticsEnabled } from './analytics'
import { posthogConfigured, getConsent, setConsent, startPosthogIfAllowed, stopPosthog, getAnonId } from './posthog'
import type { TrackedEvent } from './analytics'
import { buildPathExam } from './exam'

// Shuffle question order AND option order, so a retry is never from memory.
function prepare(qs: QuizQ[]): QuizQ[] {
  return shuffleArr(qs).map(q => {
    const order = shuffleArr(q.options.map((_, i) => i))
    return { ...q, options: order.map(i => q.options[i]), answer: order.indexOf(q.answer) }
  })
}
// "A♠ K♦" -> "אס♠ ומלך♦" for scenario texts
function cardsPlain(text: string): string {
  return text.replace(/([AKQJT2-9])([♠♥♦♣])/g, (_m, r: string) => `${RANK_HE[RANK_CHARS.indexOf(r) + 2]}${_m[1]}`)
}

const LS_KEY = 'poker-coach-progress-v1'
interface Progress { drills: Record<string, { score: number; total: number }> }
function loadProgress(): Progress {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '{"drills":{}}') } catch { return { drills: {} } }
}

export function CardView({ c }: { c: CardT }) {
  const red = c.s === 'h' || c.s === 'd'
  const sym = { s: '♠', h: '♥', d: '♦', c: '♣' }[c.s]
  return <span className={`pcard${red ? ' red' : ''}`} role="img" aria-label={cardName(c)}><span aria-hidden="true">{rankDisplay(c.r)}</span><span aria-hidden="true">{sym}</span></span>
}
// "אס פיק", "10 לב" — the accessible name of a card
export function cardName(c: CardT): string { return `${RANK_HE[c.r]} ${S.cards.suit[c.s]}` }

function recommendedDay(): number {
  return recommendedStudyDay()
}

// The week's walk: one idea per day Sun–Thu, exam+checklist on Friday.
function recommendedIdea(): IdeaId | null {
  const rec = recommendedDay()
  return (['select', 'raise', 'weakace', 'reads', 'draws'] as IdeaId[])[rec - 1] ?? null
}

// ---------- generic quiz ----------
// Questions are (re)built by makeQuestions on every attempt: order and
// options are shuffled, and math questions are generated with new numbers.
function Quiz({ makeQuestions, onDone, cta }: { makeQuestions: () => QuizQ[]; onDone: (score: number, total: number) => void; cta?: string }) {
  const [attempt, setAttempt] = useState(0)
  const questions = useMemo(() => prepare(makeQuestions()), [attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const scoreRef = useRef(0)
  const [finished, setFinished] = useState(false)
  const [variant, setVariant] = useState<QuizQ | null>(null) // fresh same-idea question after a miss
  const [variantPicked, setVariantPicked] = useState<number | null>(null)
  const q = questions[i]

  const restart = () => { setAttempt(a => a + 1); setI(0); setPicked(null); setScore(0); scoreRef.current = 0; setFinished(false); setVariant(null); setVariantPicked(null) }

  if (finished) {
    return (
      <div className="score-end">
        <div className="big">{score}/{questions.length}</div>
        <p>{score >= questions.length * 0.8 ? 'מצוין — החומר יושב.' : score >= questions.length * 0.55 ? 'בסדר — שווה לעבור שוב על ההסברים.' : 'לא נורא — עברו שוב על השיעור ונסו שוב. השאלות והמספרים יתחלפו, אז הפעם זה יהיה מהבנה, לא מזיכרון.'}</p>
        <button className="big-btn" onClick={restart}>נסה שוב — שאלות חדשות</button>
      </div>
    )
  }

  const next = () => {
    setVariant(null); setVariantPicked(null); setPicked(null)
    if (i + 1 >= questions.length) { setFinished(true); onDone(scoreRef.current, questions.length) }
    else setI(i + 1)
  }

  const cur = variant ?? q
  const curPicked = variant ? variantPicked : picked
  const setCurPicked = variant ? setVariantPicked : setPicked

  return (
    <div>
      <div className="progress-line">שאלה {i + 1} מתוך {questions.length} · ניקוד: {score}{variant ? ' · שאלת תרגול נוספת — אותו רעיון, מספרים חדשים' : ''}</div>
      <div className="q-text">{withCards(quizDisplay(cur, cur.q))}</div>
      {cur.options.map((op, k) => (
        <button key={k} className={`opt-btn${curPicked !== null && k === cur.answer ? ' correct' : ''}${curPicked === k && k !== cur.answer ? ' wrong' : ''}`}
          disabled={curPicked !== null}
          onClick={() => { setCurPicked(k); if (!variant && k === cur.answer) { scoreRef.current += 1; setScore(scoreRef.current) } }}>
          {withCards(quizDisplay(cur, op))}
        </button>
      ))}
      {curPicked !== null && (
        <>
          <div className={`feedback ${curPicked === cur.answer ? 'good' : 'bad'}`}>{curPicked === cur.answer ? '✓ נכון. ' : '✗ לא הפעם. '}{withCards(quizDisplay(cur, cur.why))}</div>
          {!variant && curPicked !== cur.answer && cur.templateId && (
            <button className="big-btn secondary" style={{ marginTop: 10 }} onClick={() => { const v = freshVariant(cur.templateId!); if (v) { setVariant(prepare([v])[0]); setVariantPicked(null) } }}>
              עוד אחד כזה — אותו רעיון, מספרים חדשים
            </button>
          )}
          <button className="big-btn" style={{ marginTop: 10 }} onClick={next}>{i + 1 >= questions.length ? (cta || 'סיום') : 'הבא'}</button>
        </>
      )}
    </div>
  )
}

// ---------- preflop decision trainer (day 2) ----------
type PreScenario =
  | { kind: 'open'; pos: Position; hand: [CardT, CardT] }
  | { kind: 'facing'; raiser: Position; hand: [CardT, CardT] }

function genScenario(): PreScenario {
  const hand = randomHand()
  const pos = POSITIONS_ORDER[Math.floor(Math.random() * POSITIONS_ORDER.length)]
  if (Math.random() < 0.55) return { kind: 'open', pos, hand }
  const raiser = POSITIONS_ORDER[Math.floor(Math.random() * 3)] // early/mp/co/btn-ish
  return { kind: 'facing', raiser, hand }
}

function PreflopTrainer({ onDone }: { onDone: (score: number, total: number) => void }) {
  const TOTAL = 10
  const [round, setRound] = useState(0)
  const [sc, setSc] = useState<PreScenario>(() => genScenario())
  const [picked, setPicked] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)
  const cls = handClass(sc.hand[0], sc.hand[1])

  const correct: string = sc.kind === 'open'
    ? (inOpenRange(cls, sc.pos) ? 'open' : 'fold')
    : facingRaiseAction(cls, sc.raiser)
  const plain = handPlain(sc.hand[0], sc.hand[1])
  const explain: string = sc.kind === 'open'
    ? (inOpenRange(cls, sc.pos)
      ? `פותחים ל־30 צ׳יפים (₪3). ${plain} היא יד שמשחקים מהמקום הזה (${POSITION_PCT[sc.pos]}), אז לוקחים את ההובלה במקום לחכות.`
      : `מקפלים. ${plain} חלשה מדי למקום הזה — ולהיכנס רק ב־10 בלי להעלות זה לא פתרון: אתה מוותר על ההובלה ומזמין את כל השולחן פנימה.`)
    : (facingRaiseAction(cls, sc.raiser) === '3bet'
      ? `מעלים מעליו ל־90 צ׳יפים (₪9) (העלאה חוזרת). ${plain} היא מהידיים הכי חזקות שיש — איתן לא רק משלמים, איתן לוקחים כסף ומכריחים אותו להחליט.`
      : facingRaiseAction(cls, sc.raiser) === 'call'
        ? `משלמים עד 30 צ׳יפים (₪3) ונשארים ביד. ${plain} לא מספיק חזקה להעלאה חוזרת, אבל שווה לראות פלופ — במיוחד זוגות, שאם יפגעו בעוד אחד על הלוח יהפכו ליד חזקה ומוסתרת (סט).`
        : `מקפלים. מול מישהו שכבר העלה, ${plain} פשוט לא מספיק טובה — רוב הפעמים שתפגע במשהו, הוא כבר מחזיק משהו חזק יותר.`)

  const options = sc.kind === 'open'
    ? [{ k: 'open', t: 'פתיחה ל־30 צ׳יפים (₪3) — להמר ולהוביל את היד' }, { k: 'limp', t: 'רק להשלים ל־10 צ׳יפים (₪1), בלי להעלות' }, { k: 'fold', t: 'קיפול — לוותר על היד' }]
    : [{ k: '3bet', t: 'העלאה חוזרת ל־90 צ׳יפים (₪9) — להעלות מעליו' }, { k: 'call', t: 'קריאה — להשלים ל־30 צ׳יפים (₪3) ולהישאר ביד' }, { k: 'fold', t: 'קיפול — לוותר על היד' }]

  if (finished) {
    return (
      <div className="score-end">
        <div className="big">{score}/{TOTAL}</div>
        <p>{score >= 8 ? 'הטווחים יושבים בראש. ככה בדיוק משחקים בערב המשחק.' : 'חזרה על טבלת הטווחים וסיבוב נוסף יסדרו את זה.'}</p>
        <button className="big-btn" onClick={() => { setRound(0); setScore(0); setPicked(null); setSc(genScenario()); setFinished(false) }}>סיבוב נוסף</button>
      </div>
    )
  }
  return (
    <div>
      <div className="progress-line">החלטה {round + 1} מתוך {TOTAL} · ניקוד: {score}</div>
      <div style={{ textAlign: 'center', margin: '6px 0' }}>
        {sc.hand.map((c, k) => <CardView key={k} c={c} />)}
      </div>
      <div className="q-text" style={{ textAlign: 'center' }}>
        {sc.kind === 'open'
          ? <>אתה <b>{POSITION_HE[sc.pos]}</b>, ואף אחד עוד לא הימר. היד שלך: <b>{plain}</b>. מה עושים?</>
          : <>שחקן שיושב ב<b>{POSITION_HE[sc.raiser]}</b>{money(" פתח ל־30 צ׳יפים (₪3). היד שלך: ")}<b>{plain}</b>. מה עושים?</>}
      </div>
      {options.map(o => (
        <button key={o.k} className={`opt-btn${picked !== null && o.k === correct ? ' correct' : ''}${picked === o.k && o.k !== correct ? ' wrong' : ''}`}
          disabled={picked !== null}
          onClick={() => { setPicked(o.k); if (o.k === correct) setScore(s => s + 1) }}>
          {money(o.t)}
        </button>
      ))}
      {picked !== null && (
        <>
          <div className={`feedback ${picked === correct ? 'good' : 'bad'}`}>{picked === correct ? '✓ נכון. ' : '✗ לא הפעם. '}{money(explain)}</div>
          <button className="big-btn" style={{ marginTop: 10 }} onClick={() => {
            if (round + 1 >= TOTAL) { setFinished(true); onDone(score, TOTAL) }
            else { setRound(r => r + 1); setPicked(null); setSc(genScenario()) }
          }}>{round + 1 >= TOTAL ? 'סיום' : 'יד הבאה'}</button>
        </>
      )}
    </div>
  )
}

// ---------- flop scenarios (day 4) ----------
function FlopDrill({ onDone }: { onDone: (score: number, total: number) => void }) {
  const make = (): QuizQ[] => FLOP_SCENARIOS.map(s => ({
    q: cardsPlain(`${s.setup}\nהיד שלך: ${s.hand}${s.flop ? ` · הפלופ (שלושת הקלפים על הלוח): ${s.flop}` : ''}\n${s.q}`),
    options: s.options, answer: s.answer, why: s.why,
  }))
  return <Quiz makeQuestions={make} onDone={onDone} />
}

// ---------- ranges page ----------
function RangesPage() {
  const [pos, setPos] = useState<Position>('btn')
  const ranks = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]
  return (
    <div>
      <h1 className="page">טבלת טווחי פתיחה — אילו ידיים פותחים מכל מקום</h1>
      <div className="sub">{money("התאים הזהובים = ידיים שפותחים איתן ל־25–30 צ׳יפים (₪2.50–3) מהמקום הזה. איך קוראים יד: A = אס, K = מלך, Q = מלכה, J = נסיך, ו־10 הוא פשוט 10 (בטקסטים של פוקר באנגלית לפעמים כותבים T במקום 10 — אצלנו כתוב 10). האות הקטנה: s = שני הקלפים באותו צבע, o = לא באותו צבע. האלכסון (AA, KK...) = זוגות — ככה זוג עשיריות נכתב 1010; מעל האלכסון = באותו צבע; מתחת = לא באותו צבע. שורה תחתונה: ככל שאתה מדבר מאוחר יותר — פותחים יותר ידיים.")}</div>
      <div className="pos-tabs">
        {POSITIONS_ORDER.map(p => (
          <button key={p} className={pos === p ? 'on' : ''} onClick={() => setPos(p)}>
            {POSITION_HE[p]} · {POSITION_PCT[p]}
          </button>
        ))}
      </div>
      <div className="grid13">
        {ranks.map(r1 => ranks.map(r2 => {
          const cls = r1 === r2
            ? RANK_CHARS[r1 - 2] + RANK_CHARS[r2 - 2]
            : r1 > r2
              ? RANK_CHARS[r1 - 2] + RANK_CHARS[r2 - 2] + 's'
              : RANK_CHARS[r2 - 2] + RANK_CHARS[r1 - 2] + 'o'
          const inn = inOpenRange(cls, pos)
          return <div key={cls} className={`cell${inn ? ' in' : ''}${r1 === r2 ? ' pair' : ''}`}>{classDisplay(cls)}</div>
        }))}
      </div>
      <div className="lesson" style={{ marginTop: 14 }}>
        <h3>ואם אתה הביג בליינד?</h3>
        <p>{money("כבר שמת 10 צ׳יפים (₪1), אז אתה לא \"פותח\" — אתה מגן. אם כולם רק השלימו ל־10 צ׳יפים (₪1): עם יד חלשה פשוט עושים צ׳ק (דילוג) ורואים פלופ בחינם; עם יד חזקה באמת (זוג גבוה, אס־מלך וכדומה) מעלים ל־30 צ׳יפים (₪3). אם מישהו העלה ל־30 צ׳יפים (₪3): משלמים רק עם ידיים טובות באמת, כי להשלים עולה לך עוד 20 צ׳יפים (₪2) — יד בינונית לא שווה את זה.")}</p>
      </div>
      <div className="lesson" style={{ marginTop: 14 }}>
        <h3>{money("מול פתיחה של יריב (הוא פתח ל־30 צ׳יפים — ₪3)")}</h3>
        <p><b>{money("העלאה חוזרת מעליו (3־בט, ל־90–100 צ׳יפים — ₪9–10):")}</b> {plainify('QQ, KK, AA ו־AK')} תמיד. מול פותח שמדבר מאוחר (הכפתור או השני מהסוף) — גם {plainify('JJ ו־AQ')}.</p>
        <p><b>קריאה (לשלם ולהישאר):</b> {plainify('זוגות 22–TT (משחקים כדי לפגוע בשלישייה בפלופ), AJs, KQs')}. מול פותח מאוחר גם {plainify('ATs, KJs, QJs, JTs')}.</p>
        <p><b>קיפול:</b> כל השאר — ובמיוחד ידיים כמו {plainify('KQo או AJo')} מול פותח שדיבר ראשון. הוא חזק; אל תשלם 30 רק כדי "לראות".</p>
        <p><b>אם העלו מעליך בחזרה:</b> ממשיכים רק עם {plainify('JJ ומעלה ו־AK')}{money(". כל השאר — קיפול בלי כאב. פתחת, העלו מעליך, קיפלת: הפסדת 30 צ׳יפים (₪3). זה זול. להתעקש עלול לעלות 500 צ׳יפים (₪50).")}</p>
      </div>
    </div>
  )
}

// ---------- checklist page ----------
function ChecklistPage() {
  const [checks, setChecks] = useState<Record<number, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('poker-coach-checklist') || '{}') } catch { return {} }
  })
  const toggle = (i: number) => {
    const n = { ...checks, [i]: !checks[i] }
    setChecks(n); localStorage.setItem('poker-coach-checklist', JSON.stringify(n))
  }
  return (
    <div>
      <h1 className="page">צ׳קליסט לערב המשחק{gameDateLabel() ? ` — ${gameDateLabel()}` : ''}</h1>
      <div className="sub">המשחק שלך: {STAKE_LINE()}.</div>
      <h3 style={{ color: 'var(--gold)' }}>חמשת כללי הזהב</h3>
      {GOLDEN_RULES.map((r, i) => <div key={i} className="gold-rule"><b>{i + 1}.</b> {withCards(plainify(r))}</div>)}
      <h3 style={{ color: 'var(--gold)', marginTop: 16 }}>לפני ובזמן המשחק</h3>
      {CHECKLIST.map((c, i) => (
        <label key={i} className="check-item">
          <input type="checkbox" checked={!!checks[i]} onChange={() => toggle(i)} />
          <span>{withCards(plainify(c))}</span>
        </label>
      ))}
    </div>
  )
}

// ---------- day view ----------
function DayView({ n, progress, save }: { n: number; progress: Progress; save: (key: string, score: number, total: number) => void }) {
  const day = DAYS[n - 1]
  const key = `day${n}`
  const best = progress.drills[key]
  return (
    <div>
      <h1 className="page">יום {n} · {day.title}</h1>
      <div className="sub">{day.dateLabel} · {day.minutes}{best ? ` · שיא בתרגיל: ${best.score}/${best.total}` : ''}</div>
      {day.lesson.map((s, i) => (
        <div key={i} className="lesson">
          <h3>{s.h}</h3>
          {s.body.map((p, k) => <p key={k}>{withCards(plainify(p))}</p>)}
        </div>
      ))}
      <div className="drill">
        <h3>{day.drillTitle}</h3>
        {day.drillKind === 'numbers' && <Quiz makeQuestions={() => drawGenerated(6)} onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'preflop' && <PreflopTrainer onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'potodds' && <Quiz makeQuestions={() => [...shuffleArr(POT_ODDS_QUIZ).slice(0, 5), ...drawGenerated(3, GEN_TEMPLATES.filter(g => ['pot-odds', 'outs-pct', 'outs-count'].includes(g.templateId)))]} onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'flop' && <FlopDrill onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'table' && <Quiz makeQuestions={() => TABLE_SCENARIOS} onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'exam' && <Quiz makeQuestions={() => shuffleArr(EXAM).slice(0, 15)} onDone={(s, t) => save(key, s, t)} cta="לסיום" />}
      </div>
      {n === 6 && (
        <div style={{ marginTop: 12 }}>
          <ChecklistPage />
        </div>
      )}
    </div>
  )
}

// ---------- glossary page ----------
function CheatSheetPage() {
  return (
    <div>
      <h1 className="page">דף עזר: המתמטיקה של פוקר</h1>
      <div className="sub">{CHEAT_DISCLAIMER}</div>
      {CHEAT_SHEET.map((sec, i) => (
        <section key={i} className="cheat-section">
          <h2 className="settings-h">{sec.h}</h2>
          {sec.items.map((it, k) => (
            <div key={k} className="lesson">
              <h3>{it.t}</h3>
              {it.p.map((line, j) => <p key={j}>{withCards(money(line))}</p>)}
            </div>
          ))}
        </section>
      ))}
      <div className="foot">{CHEAT_CREDIT}</div>
    </div>
  )
}

function GlossaryPage() {
  return (
    <div>
      <h1 className="page">מילון בקטנה</h1>
      <div className="sub">כל מילה של פוקר שתפגוש כאן — במשפט אחד פשוט. נתקעת על מילה בשיעור? היא פה.</div>
      {GLOSSARY.map((g, i) => (
        <div key={i} className="lesson">
          <h3>{g.term}</h3>
          <p>{g.plain}</p>
        </div>
      ))}
    </div>
  )
}


// ---------- the user's own game: stake level + next game date ----------
function StakeChoices({ onPick }: { onPick: (id: typeof STAKES[number]['id']) => void }) {
  return (
    <div className="stake-choices">
      {STAKES.map(s => (
        <button key={s.id} className={`stake-opt${s.id === STAKE.id ? ' on' : ''}`} onClick={() => onPick(s.id)} aria-pressed={s.id === STAKE.id}>
          <b>{label(s.buyIn)}</b>
          <span>הימורי חובה {blindsLabel(s)}</span>
        </button>
      ))}
    </div>
  )
}

// "How much do you play?" — the answer sets how much the lessons explain
// and whether a short check can skip an idea (prefs.ts, game.ts).
function LevelChoices({ value, onPick }: { value: Level | null; onPick: (l: Level) => void }) {
  return (
    <div className="level-opts">
      {(Object.keys(LEVEL_HE) as Level[]).map(l => (
        <button key={l} className={`level-opt${value === l ? ' on' : ''}`} aria-pressed={value === l} onClick={() => onPick(l)}>
          <b>{LEVEL_HE[l].title}</b>
          <span>{LEVEL_HE[l].sub}</span>
        </button>
      ))}
    </div>
  )
}

// Onboarding: two short steps on the home (level, then stake) with progress
// dots; the stake step can go back to change the level answer.
function StepDots({ n, of }: { n: number; of: number }) {
  return (
    <div className="ob-dots" role="img" aria-label={S.onboarding.step(n, of)}>
      {Array.from({ length: of }, (_, i) => <span key={i} className={i < n ? 'on' : ''} />)}
      <span className="ob-step">{S.onboarding.step(n, of)}</span>
    </div>
  )
}
function LevelCard({ onPick, value = null }: { onPick: (l: Level) => void; value?: Level | null }) {
  return (
    <div className="setup-card level-card">
      <StepDots n={1} of={2} />
      <div className="setup-title">כמה אתה משחק פוקר?</div>
      <div className="setup-sub">ככה נדע כמה להסביר, ומה אפשר לדלג.</div>
      <LevelChoices value={value} onPick={onPick} />
    </div>
  )
}

// Hebrew date entry: dd/mm/yyyy, right-aligned, plus a calendar button that
// opens the system date picker. Saves (ISO) only when the date is complete.
// Also accepts an ISO date typed or pasted.
function parseDateHe(v: string): string | null {
  const t = v.trim()
  let d: number, m: number, y: number
  const he = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t)
  if (he) { d = +he[1]; m = +he[2]; y = +he[3] } else if (iso) { y = +iso[1]; m = +iso[2]; d = +iso[3] } else return null
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
  const p = (x: number) => String(x).padStart(2, '0')
  return `${y}-${p(m)}-${p(d)}`
}
const isoToHe = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '')
function DateField({ value, onSave }: { value: string | null; onSave: (iso: string) => void }) {
  const [text, setText] = useState(isoToHe(value))
  const [bad, setBad] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const take = (v: string) => {
    setText(v)
    const iso = parseDateHe(v)
    setBad(v.length >= 8 && !iso)
    if (iso && iso !== value) onSave(iso)
  }
  return (
    <div className="date-field">
      <input className="date-input" dir="rtl" inputMode="numeric" placeholder={S.date.placeholder} aria-label={S.date.hint}
        value={text} onChange={e => take(e.target.value)} />
      <button type="button" className="icon-btn" aria-label={S.date.pick}
        onClick={() => { const el = picker.current; if (!el) return; try { el.showPicker() } catch { el.click() } }}>
        <IconCalendar size={19} />
      </button>
      <input ref={picker} type="date" className="date-native" tabIndex={-1} aria-hidden="true" value={value ?? ''}
        onChange={e => e.target.value && take(isoToHe(e.target.value))} />
      <div className={`date-hint${bad ? ' bad' : ''}`}>{bad ? S.date.invalid : S.date.hint}</div>
    </div>
  )
}

// Consent for usage data. Shown only in a build that has a PostHog key and
// only until the user answers. "No" is remembered; it can be changed in settings.
function ConsentCard() {
  const [answered, setAnswered] = useState(() => getConsent() !== null)
  if (!posthogConfigured() || answered) return null
  const answer = (c: 'yes' | 'no') => { setConsent(c); setAnswered(true); if (c === 'yes') void startPosthogIfAllowed().then(() => track('app_open', { returning: false })) }
  return (
    <section className="home-card consent-card" aria-labelledby="consent-h">
      <h3 id="consent-h" className="hc-h">{S.consent.title}</h3>
      <p className="hc-sub">{S.consent.body}</p>
      <div className="consent-actions">
        <button className="big-btn" onClick={() => answer('yes')}>{S.consent.yes}</button>
        <button className="big-btn secondary" onClick={() => answer('no')}>{S.consent.no}</button>
      </div>
    </section>
  )
}
function ConsentSetting() {
  const [on, setOn] = useState(() => getConsent() === 'yes')
  const [id, setId] = useState(() => getAnonId())
  const [copied, setCopied] = useState(false)
  if (!posthogConfigured()) return null
  const copy = async () => {
    if (!id) return
    try { await navigator.clipboard.writeText(id) } catch {
      const r = document.createRange(); const el = document.getElementById('anon-id'); if (el) { r.selectNodeContents(el); const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(r) }
    }
    setCopied(true); window.setTimeout(() => setCopied(false), 2000)
  }
  return (
    <>
      <label className="toggle-row">
        <input type="checkbox" checked={on} onChange={e => { const v = e.target.checked; setOn(v); setConsent(v ? 'yes' : 'no'); if (v) void startPosthogIfAllowed().then(() => setId(getAnonId())); else void stopPosthog() }} />
        <span>{S.consent.setting}</span>
      </label>
      <div className="anon-id-box">
        <div className="aid-title">{S.consent.idTitle}</div>
        {id ? (
          <>
            <div className="aid-row"><code id="anon-id" dir="ltr">{id}</code><button className="big-btn secondary aid-copy" onClick={copy}>{copied ? S.consent.copied : S.consent.copy}</button></div>
            <div className="aid-help">{S.consent.idHelp}</div>
          </>
        ) : <div className="aid-help">{S.consent.noId}</div>}
      </div>
    </>
  )
}

function SettingsPage({ prefs, onPrefs }: { prefs: Prefs; onPrefs: (p: Prefs) => void }) {
  const pick = (id: typeof STAKES[number]['id']) => { if (id !== STAKE.id) saveSettings({ stakes: id, dismissedSetup: true }) }
  return (
    <div>
      <h1 className="page">המשחק שלי</h1>
      <h3 className="settings-h">כמה אתה משחק?</h3>
      <LevelChoices value={prefs.level} onPick={l => { track('onboarding_level', { level: l }); onPrefs({ ...prefs, level: l }) }} />
      <label className="toggle-row">
        <input type="checkbox" checked={prefs.showOdds !== false} onChange={e => onPrefs({ ...prefs, showOdds: e.target.checked })} />
        <span>להציג אחוזים: כמה צריך לנצח, וסיכויי הניצחון בסוף היד</span>
      </label>
      {canSpeak() && (
        <label className="toggle-row">
          <input type="checkbox" checked={prefs.autoSpeak} onChange={e => onPrefs({ ...prefs, autoSpeak: e.target.checked })} />
          <span>להקריא בקול כל מצב בשיעור</span>
        </label>
      )}
      <ConsentSetting />
      <div className="sub">כל הסכומים בשיעורים יותאמו לגובה המשחק שלך. ההחלטות והאחוזים זהים בכל הרמות.</div>
      <h3 className="settings-h">כמה עולה כניסה אצלכם?</h3>
      <StakeChoices onPick={pick} />
      <h3 className="settings-h">מתי המשחק הבא?</h3>
      <div className="sub">לא חובה. עם תאריך, המפה מסמנת איזה שיעור מתאים להיום, והצ׳קליסט מוכן לערב עצמו.</div>
      <div className="date-row">
        <DateField value={SETTINGS.gameDate} onSave={iso => saveSettings({ gameDate: iso, dismissedSetup: true })} />
        {SETTINGS.gameDate && <button className="link-btn" onClick={() => saveSettings({ gameDate: null })}>בלי תאריך</button>}
      </div>
    </div>
  )
}

function SetupCard({ onMore, onBack }: { onMore: () => void; onBack?: () => void }) {
  const [hidden, setHidden] = useState(SETTINGS.dismissedSetup)
  if (hidden) return null
  const pick = (id: typeof STAKES[number]['id']) => {
    if (id !== STAKE.id) saveSettings({ stakes: id, dismissedSetup: true })
    else { saveSettings({ dismissedSetup: true }, false); setHidden(true) }
  }
  return (
    <div className="setup-card">
      <div className="ob-head">
        {onBack && <button className="link-btn ob-back" onClick={onBack} aria-label={S.onboarding.changeLevel}><IconChevron size={16} className="flip" />{S.onboarding.back}</button>}
        <StepDots n={2} of={2} />
      </div>
      <div className="setup-title">כמה עולה כניסה אצלכם?</div>
      <div className="setup-sub">כל הסכומים בשיעורים יותאמו למשחק שלך.</div>
      <StakeChoices onPick={pick} />
      <div className="setup-foot">
        <button className="link-btn" onClick={onMore}>להוסיף תאריך משחק</button>
        <button className="link-btn muted" onClick={() => { saveSettings({ dismissedSetup: true }, false); setHidden(true) }}>אחר כך</button>
      </div>
    </div>
  )
}

// ---------- home: continue card + the path ----------
type Tab = 'path' | 'drill' | 'table' | 'tools'
type ToolView = 'ranges' | 'glossary' | 'cheatsheet' | 'lessons' | 'checklist' | 'drill' | 'settings'

function Ring({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring" aria-label={`${pct}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" />
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  )
}

function PathHome({ game, trainerProgress, recIdea, onNode, onTool, prefs, onPrefs, onPlacement, journey, onProfile, onDrill }: {
  journey: Journey
  onProfile: () => void
  onDrill: (idea: IdeaId) => void
  prefs: Prefs
  onPrefs: (p: Prefs) => void
  onPlacement: (idea: IdeaId) => void
  game: GameState
  trainerProgress: TrainerProgress
  recIdea: IdeaId | null
  onNode: (n: PathNode) => void
  onTool: (v: ToolView) => void
}) {
  const [lockMsg, setLockMsg] = useState(false)
  const [openSkills, setOpenSkills] = useState<IdeaId | null>(null)
  const [editLevel, setEditLevel] = useState(false)
  const states = nodeStates(game.doneNodes)
  const reinf = activeReinforcement(game, trainerProgress)
  const lvl = levelOf(game.xp)
  const tapLocked = () => {
    setLockMsg(true)
    setTimeout(() => setLockMsg(false), 2600)
  }
  const curIdx = states.indexOf('current')
  const cur = curIdx >= 0 ? PATH[curIdx] : null
  const curIdea = cur?.kind === 'idea' ? ideaOf(cur.idea!) : null
  const ideaNodes = (id: IdeaId) => PATH.filter(n => n.kind === 'idea' && n.idea === id)
  const doneCount = game.doneNodes.length
  const lvlPct = lvl.next ? Math.round(100 * lvl.intoLevel / lvl.span) : 100

  const renderNode = (node: PathNode, n: number) => {
    // The practice table is always open (it is open from the tab bar too):
    // before its turn on the path it is shown as "open", with a hint.
    const st0 = states[PATH.indexOf(node)]
    const freeTable = node.kind === 'table' && st0 === 'locked'
    const st = freeTable ? 'open' : st0
    const open = () => (st === 'locked' ? tapLocked() : onNode(node))
    return (
      <div key={node.id} className={`node-row ${st}`} onClick={open} role="presentation">
        <button className={`pnode ${st}`} aria-label={node.title} onClick={e => { e.stopPropagation(); open() }}>
          {st === 'done' ? <IconCheck size={16} /> : st === 'locked' ? <IconLock size={15} /> : n}
        </button>
        <div className="node-text">
          <div className="node-label">{node.title}</div>
          <div className="node-status">
            {st === 'done' ? 'הושלם' : st === 'current' ? 'הבא בתור' : st === 'open' ? 'פתוח · מומלץ אחרי יום 3' : 'נעול'}
            {node.types && st !== 'locked' && <span className="node-mastery">{progressLabel(typesProgress(trainerProgress, node.idea!, node.types))}</span>}
            {st === 'current' && <span className="node-reward">+{node.types ? node.types.length * 10 + 10 : 20} XP</span>}
            {reinf[node.id] && <span className="reinforce-tag">כדאי לחזק</span>}
          </div>
        </div>
        {st !== 'locked' && <IconChevron size={18} className="node-chev" />}
      </div>
    )
  }

  return (
    <>
      <h1 className="sr-only">מאמן הפוקר — המסלול שלך</h1>
      <PlayerHeader game={game} tp={trainerProgress} j={journey} onProfile={onProfile} />

      <div className="home-grid">
      <div className="home-hero">
      {cur ? (
        <section className="continue-card">
          <div className="cc-top">
            <span className="cc-eyebrow">{curIdea ? `רעיון ${curIdea.letter} · ${curIdea.dayLabel}` : 'הגמר'}</span>
            <span className="cc-count">{doneCount}/{PATH.length} שלבים</span>
          </div>
          <h2 className="cc-title">{curIdea ? curIdea.title : cur.title}</h2>
          <p className="cc-sub">{curIdea ? `${cur.title} מתוך ${ideaNodes(curIdea.id).length} · ידיים מלאות, הסבר בסוף כל יד` : 'משחק אימון, מבחן מסכם והצ׳קליסט לערב המשחק'}</p>
          <div className="cc-meta">
            <span><IconClock size={15} />{cur.types ? `כ־${Math.max(3, Math.round(cur.types.length * 1.5))} דקות` : 'כ־5 דקות'}</span>
            <span><IconBolt size={15} />{cur.types ? `עד +${cur.types.length * 10 + 10} XP` : '+20 XP'}</span>
            <span className="cc-pct">{Math.round(100 * doneCount / PATH.length)}% מהמסלול</span>
          </div>
          <div className="cc-progress"><span style={{ width: `${Math.round(100 * doneCount / PATH.length)}%` }} /></div>
          <button className="big-btn continue-btn" onClick={() => onNode(cur)}>
            <IconPlay size={16} />{doneCount === 0 ? 'התחל את השיעור הראשון' : `המשך: ${cur.title}`}
          </button>
        </section>
      ) : (
        <section className="continue-card done">
          <h2 className="cc-title">כל המסלול הושלם</h2>
          <p className="cc-sub">אפשר לחזור לכל שיעור, או להתאמן בתרגול המהיר ובשולחן האימון.</p>
        </section>
      )}

      <ConsentCard />
      {/* onboarding questions sit under the main action (T3): the CTA stays above the fold */}
      {prefs.level === null || editLevel
        ? <LevelCard value={prefs.level} onPick={l => { setEditLevel(false); track('onboarding_level', { level: l }); onPrefs({ ...prefs, level: l }) }} />
        : <SetupCard onMore={() => onTool('settings')} onBack={() => setEditLevel(true)} />}

      {(() => {
        const skip = skippableIdea(game.doneNodes)
        if (!skip || prefs.level === null || prefs.level === 'new') return null
        const it = ideaOf(skip)
        return (
          <section className="skip-card">
            <div>
              <div className="skip-title">כבר מכיר את "{it.title}"?</div>
              <div className="skip-sub">{PLACEMENT_QUESTIONS} שאלות קצרות. מספיק לענות נכון על רובן, ומדלגים לרעיון הבא.</div>
            </div>
            <button className="big-btn secondary skip-btn" onClick={() => onPlacement(skip)}>לבדיקה</button>
          </section>
        )
      })()}

      <div className="level-line">
        <span>{lvl.level.title}</span>
        <div className="level-bar"><span style={{ width: `${lvlPct}%` }} /></div>
        <span className="muted">{lvl.next ? `עוד ${lvl.next.min - game.xp} XP` : 'רמה אחרונה'}</span>
      </div>

      </div>

      <aside className="home-side">
        <CoachCard j={journey} onDrill={onDrill} />
        <QuestsCard j={journey} />
        <WeeklyCard j={journey} onDrill={onDrill} />
      </aside>

      <div className="home-path">
      {lockMsg && <div className="lock-msg">השיעור הזה נפתח אחרי שמסיימים את השיעור שלפניו.</div>}

      <h3 className="section-h">המסלול</h3>
      {IDEAS.map(idea => {
        const types = spotTypesOfIdea(idea.id)
        const prog = typesProgress(trainerProgress, idea.id, types)
        const pct = prog.pct
        return (
          <section key={idea.id} className="path-section" data-idea={idea.id}>
            <div className="section-banner">
              <div className="sb-letter" aria-hidden="true">{idea.letter}</div>
              <div className="sb-main">
                <div className="sb-title">{idea.title}</div>
                <div className="sb-sub">{idea.dayLabel} · {progressLabel(prog)}{idea.id === recIdea && <span className="rec-tag">היום שלך</span>}</div>
              </div>
              <Ring pct={pct} />
            </div>
            <button className="skills-toggle" aria-expanded={openSkills === idea.id} onClick={() => setOpenSkills(o => (o === idea.id ? null : idea.id))}>
              <span>מה יושב ומה עוד לא</span>
              {(() => { const n = ideaNodes(idea.id).filter(x => reinf[x.id]).length; return n > 0 && <span className="reinforce-tag">{n === 1 ? 'שיעור אחד לחזק' : `${n} שיעורים לחזק`}</span> })()}
              <IconChevron size={16} className={`node-chev${openSkills === idea.id ? ' open' : ''}`} />
            </button>
            {openSkills === idea.id && (
              <ul className="skill-list compact">
                {ideaSkills(trainerProgress, idea.id).sort((x, y) => ['missed', 'progress', 'new', 'mastered'].indexOf(x.status) - ['missed', 'progress', 'new', 'mastered'].indexOf(y.status)).map(r => (
                  <li key={r.type} className={`skill-row ${r.status}`}>
                    <span className={`skill-mark ${r.status}`} aria-hidden="true">{r.status === 'mastered' ? <IconCheck size={13} /> : null}</span>
                    <span className="skill-name">{spotLabel(r.type)}</span>
                    <span className="skill-state">{STATUS_HE[r.status]}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="node-list">
              {ideaNodes(idea.id).map((n, k) => renderNode(n, k + 1))}
            </div>
          </section>
        )
      })}

      <section className="path-section final">
        <div className="section-banner">
          <div className="sb-letter" aria-hidden="true">ו</div>
          <div className="sb-main">
            <div className="sb-title">הגמר — מוכן לערב המשחק</div>
            <div className="sb-sub">משחק אימון, מבחן מסכם והצ׳קליסט{gameDateLabel() ? ` · ${gameDateLabel()}` : ''}</div>
          </div>
        </div>
        <div className="node-list">
          {PATH.filter(n => n.kind !== 'idea').map((n, k) => renderNode(n, k + 1))}
        </div>
      </section>
      </div>
      </div>
    </>
  )
}

function ToolsPage({ onTool }: { onTool: (v: ToolView) => void }) {
  const tools: { v: ToolView; title: string; sub: string; icon: ReactNode }[] = [
    { v: 'ranges', title: 'טבלת טווחים', sub: 'אילו ידיים פותחים מכל מקום בשולחן', icon: <IconGrid /> },
    { v: 'glossary', title: 'מילון בקטנה', sub: 'כל מונח במשפט אחד פשוט', icon: <IconBook /> },
    { v: 'cheatsheet', title: 'דף עזר: המתמטיקה של פוקר', sub: 'אילו ידיים, כלל 2–4, סוגי שחקנים, מחיר מול סיכוי', icon: <IconTarget /> },
    { v: 'checklist', title: 'צ׳קליסט לערב המשחק', sub: 'כללי הזהב וההחלטות לפני שמתיישבים', icon: <IconChecklist /> },
    { v: 'lessons', title: 'השיעורים המלאים', sub: 'ההסברים המלאים מאחורי כל רעיון', icon: <IconList /> },
    { v: 'settings', title: 'המשחק שלי', sub: `${STAKE_LINE()}${gameDateLabel() ? ` · ${gameDateLabel()}` : ''}`, icon: <IconSliders /> },
  ]
  return (
    <div>
      <h1 className="page">כלים</h1>
      <div className="tool-list">
        {tools.map(x => (
          <button key={x.v} className="tool-btn" onClick={() => onTool(x.v)}>
            <span className="tool-ic">{x.icon}</span>
            <span className="tool-text"><span className="tool-title">{x.title}</span><span className="tool-sub">{x.sub}</span></span>
            <IconChevron size={18} className="node-chev" />
          </button>
        ))}
      </div>
      <div className="foot">{money('האימון הוא על כסף דמיוני. במשחק האמיתי: תקציב מקסימום 3 כניסות (₪150), הוחלט מראש — ואין הבטחה לרווח, רק פחות טעויות.')}</div>
    </div>
  )
}

function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const tabs: { k: Tab; label: string; icon: ReactNode }[] = [
    { k: 'path', label: 'מסלול', icon: <IconPath /> },
    { k: 'drill', label: 'תרגול מהיר', icon: <IconTarget /> },
    { k: 'table', label: 'שולחן', icon: <IconCards /> },
    { k: 'tools', label: 'כלים', icon: <IconGrid /> },
  ]
  return (
    <nav className="tabbar" aria-label="ניווט ראשי">
      {tabs.map(x => (
        <button key={x.k} className={`tab-btn${tab === x.k ? ' on' : ''}`} aria-current={tab === x.k ? 'page' : undefined} onClick={() => onTab(x.k)}>
          {x.icon}<span>{x.label}</span>
        </button>
      ))}
    </nav>
  )
}

// ---------- app ----------
type View = { kind: 'path' } | { kind: 'lesson'; nodeId: string } | { kind: 'lessons' } | { kind: 'day'; n: number } | { kind: 'table' } | { kind: 'exam' } | { kind: 'ranges' } | { kind: 'checklist' } | { kind: 'glossary' } | { kind: 'cheatsheet' } | { kind: 'drill' } | { kind: 'drillIdea'; idea: IdeaId; focus?: string[] } | { kind: 'profile' } | { kind: 'settings' } | { kind: 'tools' } | { kind: 'placement'; idea: IdeaId }

export default function App() {
  const [view, setView] = useState<View>({ kind: 'path' })
  // Android / browser back: every inner screen adds one history entry; back
  // goes one level up (backOf). Root tabs leave the app as usual.
  const pushed = useRef(0)
  const fromPop = useRef(false)
  const skipPop = useRef(0)
  const isRoot = (k: View['kind']) => k === 'path' || k === 'drill' || k === 'table' || k === 'tools'
  const backOf = (v: View): View => v.kind === 'day' ? { kind: 'lessons' }
    : v.kind === 'drillIdea' ? { kind: 'drill' }
      : v.kind === 'lesson' || v.kind === 'exam' || v.kind === 'placement' || v.kind === 'profile' ? { kind: 'path' }
        : isRoot(v.kind) ? v : { kind: 'tools' }
  const viewKey = JSON.stringify(view)
  useEffect(() => {
    if (fromPop.current) { fromPop.current = false; return }
    if (!isRoot(view.kind)) { history.pushState({ pc: pushed.current + 1 }, ''); pushed.current++ }
    else if (pushed.current > 0) { skipPop.current++; history.go(-pushed.current); pushed.current = 0 }
  }, [viewKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onPop = () => {
      if (skipPop.current > 0) { skipPop.current--; return }
      pushed.current = Math.max(0, pushed.current - 1)
      setView(v => { const b = backOf(v); if (b !== v) fromPop.current = true; return b })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const goBack = (fallback: View) => { if (pushed.current > 0) history.back(); else setView(fallback) }
  const [progress, setProgress] = useState<Progress>(loadProgress)
  const [trainerProgress, setTrainerProgress] = useState<TrainerProgress>(loadTrainerProgress)
  const [game, setGame] = useState<GameState>(() => {
    if (!gameStored()) {
      // First run of the game shell: seed the path from v3 mastery so
      // already-mastered ideas start completed. Mastery data itself is
      // left exactly as it was.
      const seeded = { ...emptyGame(), doneNodes: seedDoneFromMastery(loadTrainerProgress()) }
      saveGame(seeded)
      return seeded
    }
    return loadGame()
  })
  const [journey, setJourney] = useState<Journey>(() => loadJourney(game, trainerProgress))
  const updateJourney = (fn: (j: Journey) => Journey) => {
    setJourney(prev => {
      const next = fn(prev)
      if (next !== prev) saveJourney(next)
      return next
    })
  }
  const tpRef = useRef(trainerProgress)
  const [celebs, setCelebs] = useState<Celebration[]>([])
  const awarded = useRef<Set<string>>(new Set())
  useEffect(() => { setSoundEnabled(journey.sound) }, [journey.sound])
  useEffect(() => {
    const el = document.documentElement
    el.dataset.cardback = journey.look.cardBack
    el.dataset.felt = journey.look.felt
  }, [journey.look.cardBack, journey.look.felt])
  // Rewards: achievements, finished daily quests and the weekly challenge.
  // Each reward is granted once (the journey records it; the ref guards a
  // double effect run before that state lands).
  useEffect(() => {
    const now = new Date()
    const gain: Celebration[] = []
    const newAch = newlyUnlocked({ j: journey, g: game, tp: trainerProgress, now }).filter(a => !awarded.current.has(`ach:${a.id}`))
    const qs = questProgress(journey, now).filter(q => q.done && !q.claimed && !awarded.current.has(`q:${now.toDateString()}:${q.quest.id}`))
    const w = weeklyChallenge(journey, now)
    const weekNew = w.done && !w.claimed && !awarded.current.has(`w:${journey.week.key}`)
    if (!newAch.length && !qs.length && !weekNew) return
    let xp = 0
    for (const a of newAch) { awarded.current.add(`ach:${a.id}`); xp += a.xp; gain.push(achCelebration(a)) }
    for (const q of qs) { awarded.current.add(`q:${now.toDateString()}:${q.quest.id}`); xp += q.quest.xp; gain.push({ id: `q:${q.quest.id}`, kind: 'quest', title: q.quest.title, sub: '', xp: q.quest.xp, icon: 'check' }) }
    if (weekNew) { awarded.current.add(`w:${journey.week.key}`); xp += WEEK_XP; gain.push({ id: `w:${journey.week.key}`, kind: 'week', title: ideaOf(w.idea).title, sub: 'אתגר השבוע הושלם', xp: WEEK_XP, icon: 'trophy' }) }
    updateJourney(j => {
      let n = j
      for (const a of newAch) if (!n.unlocked[a.id]) n = log({ ...n, unlocked: { ...n.unlocked, [a.id]: todayKey(now) } }, `הישג חדש: ${a.title}`)
      if (qs.length) {
        const key = todayKey(now)
        const done = n.quests.day === key ? n.quests.done : []
        n = { ...n, quests: { day: key, done: [...new Set([...done, ...qs.map(q => q.quest.id)])] } }
      }
      if (weekNew) n = log({ ...n, week: { ...n.week, done: true } }, `אתגר השבוע הושלם: ${ideaOf(w.idea).title}`)
      return n
    })
    updateGame(g => ({ ...g, xp: g.xp + xp }))
    setCelebs(c => [...c, ...gain])
    play(newAch.length ? 'unlock' : 'correct')
  }, [journey, game, trainerProgress]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { track('app_open', { returning: journey.counters.dec > 0 || game.doneNodes.length > 0 }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const updatePrefs = (p: Prefs) => { setPrefs(p); savePrefs(p) }
  const rec = recommendedDay()
  const recIdea = recommendedIdea()
  void rec

  const updateGame = (fn: (g: GameState) => GameState) => {
    setGame(prev => {
      const next = fn(prev)
      if (next !== prev) saveGame(next)
      return next
    })
  }
  // Hearts refill at midnight even when the app stays open (an installed
  // PWA can live in the background for days): re-check the day every
  // minute and whenever the app comes back to the foreground.
  // refreshHearts returns the same object on the same day -> no save.
  useEffect(() => {
    const tick = () => updateGame(g => refreshHearts(g))
    const onVisible = () => { if (document.visibilityState === 'visible') tick() }
    const id = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const completeNodeOnce = (nodeId: string, xpGain: number) =>
    updateGame(g => (g.doneNodes.includes(nodeId) ? g : awardCompletion(g, nodeId, xpGain)))

  const saveTrainer = (p: TrainerProgress, checkOnly = false) => {
    const prev = tpRef.current
    tpRef.current = p
    if (analyticsEnabled()) for (const a of answersBetween(prev, p, journey)) track('decision_answered', { correct: a.ok, idea: a.idea, spot_type: a.type, source: checkOnly ? 'placement' : view.kind === 'lesson' ? 'lesson' : 'drill' })
    updateJourney(j => recordAnswers(j, answersBetween(prev, p, j), new Date(), checkOnly))
    setTrainerProgress(p)
    saveTrainerProgress(p)
    updateGame(g => clearSettledReinforcement(g, p))
  }
  // The node the path offers next (the first one not done yet).
  const nextNode = (): PathNode | null => {
    const id = currentNodeId(game.doneNodes)
    return id ? nodeById(id) : null
  }

  const save = (key: string, score: number, total: number) => {
    setProgress(prev => {
      const old = prev.drills[key]
      if (old && old.score >= score) return prev
      const next = { drills: { ...prev.drills, [key]: { score, total } } }
      localStorage.setItem(LS_KEY, JSON.stringify(next))
      return next
    })
  }

  const openNode = (node: PathNode) => {
    if (node.kind === 'idea') track('lesson_start', { node: node.id, idea: node.idea })
    if (node.kind === 'idea') setView({ kind: 'lesson', nodeId: node.id })
    else if (node.kind === 'table') setView({ kind: 'table' })
    else if (node.kind === 'exam') setView({ kind: 'exam' })
    else { completeNodeOnce('finish', FINISH_XP); setView({ kind: 'checklist' }) }
  }

  // A lesson is a clean, self-contained full-screen view: NOTHING from
  // the home/path screen (logo bar, back link, footer) is in the DOM
  // while it is open — the lesson's own ✕ / progress / hearts header is
  // the only header on screen.
  if (view.kind === 'lesson') {
    const node = nodeById(view.nodeId)
    return (
      <>
      <Suspense fallback={<ScreenLoading />}>
      <Lesson
        key={node.id}
        node={node}
        idea={ideaOf(node.idea!)}
        trainerProgress={trainerProgress}
        onTrainerSave={saveTrainer}
        hearts={game.hearts}
        onLoseHeart={() => updateGame(g => { const n = loseHeart(g); track('heart_lost', { hearts_left: n.hearts }); if (n.hearts === 0 && g.hearts > 0) track('hearts_empty', { node: node.id }); return n })}
        onRefillHearts={() => updateGame(g => refillHearts(g))}
        onComplete={(gain, r) => { track('lesson_complete', { node: node.id, idea: node.idea, correct: r.correct, decisions: r.decisions }); updateGame(g => recordLessonResult(awardCompletion(g, node.id, gain), node.id, r.correct, r.decisions, r.missedTypes)); updateJourney(j => recordLesson(j, `${ideaOf(node.idea!).title} · ${node.title}`, r.correct, r.decisions)) }}
        reviewNote={type => reviewNote(journey, node.idea!, type)}
        streakMilestone={(() => { const st = streakOf(game); return [3, 7, 14, 30].includes(st) && (journey.days[todayKey()]?.lessons ?? 0) === 1 ? st : null })()}
        onExit={() => setView({ kind: 'path' })}
        onPractice={() => setView({ kind: 'drillIdea', idea: node.idea! })}
        onNext={() => { const nx = nextNode(); if (nx) openNode(nx); else setView({ kind: 'path' }) }}
        nextTitle={nextNode()?.title ?? null}
      />
      </Suspense>
      <Celebrations items={celebs} onDone={id => setCelebs(c => c.filter(x => x.id !== id))} />
      </>
    )
  }

  const tab: Tab = view.kind === 'path' || view.kind === 'exam' || view.kind === 'placement' || view.kind === 'profile' ? 'path'
    : view.kind === 'drill' || view.kind === 'drillIdea' ? 'drill'
      : view.kind === 'table' ? 'table' : 'tools'
  const atRoot = isRoot(view.kind)
  const toPath = view.kind === 'exam' || view.kind === 'placement' || view.kind === 'profile'
  const backTo: View = view.kind === 'day' ? { kind: 'lessons' } : toPath ? { kind: 'path' } : { kind: 'tools' }
  const backLabel = view.kind === 'day' ? 'השיעורים המלאים' : toPath ? 'המסלול' : 'כלים'

  return (
    <main className={`app${view.kind === 'path' || view.kind === 'profile' ? ' wide' : ''}`}>
      <header className="topbar">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true">♠</span>
          <span className="logo-name">מאמן הפוקר<small>{STAKE_LINE()}</small></span>
        </div>
        <div className="topbar-end">
          {gameDateLabel() && <div className="chip-badge">המשחק: {gameDateLabel()}</div>}
          {view.kind !== 'profile' && <button className="icon-btn" onClick={() => setView({ kind: 'profile' })} aria-label="הפרופיל שלי"><IconUser size={20} /></button>}
        </div>
      </header>

      {!atRoot && view.kind !== 'drillIdea' && (
        <button className="back-btn" onClick={() => goBack(backTo)}><IconChevron size={16} className="flip" />{backLabel}</button>
      )}

      {view.kind === 'path' && (
        <PathHome
          prefs={prefs}
          onPrefs={updatePrefs}
          onPlacement={idea => setView({ kind: 'placement', idea })}
          game={game}
          trainerProgress={trainerProgress}
          recIdea={recIdea}
          onNode={openNode}
          onTool={v => setView({ kind: v })}
          journey={journey}
          onProfile={() => setView({ kind: 'profile' })}
          onDrill={idea => setView({ kind: 'drillIdea', idea, focus: dueTypes(journey, idea) })}
        />
      )}
      {view.kind === 'profile' && (
        <ProfilePage game={game} tp={trainerProgress} j={journey}
          onLook={look => updateJourney(j => ({ ...j, look }))}
          onSound={on => updateJourney(j => ({ ...j, sound: on }))} />
      )}
      {view.kind === 'tools' && <ToolsPage onTool={v => { track('tool_open', { tool: v }); setView({ kind: v }) }} />}

      {view.kind === 'lessons' && (
        <>
          <h1 className="page">השיעורים המלאים</h1>
          <div className="sub">התוכנית המקורית של ששת הימים — למי שרוצה לקרוא את ההסברים המלאים מאחורי הרעיונות. האימון עצמו נמצא במסך הבית.</div>
          <div className="day-list">
            {DAYS.map(d => {
              const best = progress.drills[`day${d.n}`]
              const done = best && best.score >= best.total * 0.7
              return (
                <button key={d.n} className={`day-card${done ? ' done' : ''}`} onClick={() => setView({ kind: 'day', n: d.n })}>
                  <div className="day-num">{done ? '✓' : d.n}</div>
                  <div>
                    <div className="t">{d.title}{d.n === rec && <span className="rec-tag">היום שלך</span>}</div>
                    <div className="s">{d.dateLabel} · {d.minutes} · {d.drillTitle}{best ? ` · שיא: ${best.score}/${best.total}` : ''}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </>
      )}

      {view.kind === 'day' && <DayView n={view.n} progress={progress} save={save} />}
      {view.kind === 'table' && (<><h1 className="page">שולחן אימון</h1><Suspense fallback={<ScreenLoading />}><Table returning={journey.counters.hands > 0} onHandDone={() => { completeNodeOnce('table', TABLE_XP); updateJourney(j => recordHand(j)) }} sound={{ on: journey.sound, toggle: () => updateJourney(j => ({ ...j, sound: !j.sound })) }} /></Suspense></>)}
      {view.kind === 'exam' && (
        <>
          <h1 className="page">מבחן מסכם</h1>
          <div className="sub">15 מצבים מהשולחן, 3 מכל רעיון. סיום המבחן משלים את השלב במפה.</div>
          <div className="drill">
            <h3>המבחן</h3>
            <Quiz makeQuestions={() => buildPathExam()} onDone={() => completeNodeOnce('exam', EXAM_XP)} cta="לסיום" />
          </div>
        </>
      )}
      {view.kind === 'drill' && (
        <>
          <h1 className="page">תרגול מהיר</h1>
          <div className="sub">המצבים הקצרים, אחד אחד, עם הסבר מיד אחרי כל החלטה. השיעורים במפה משחקים ידיים מלאות; כאן מתאמנים על נקודה אחת בכל פעם.</div>
          <div className="day-list">
            {IDEAS.map(idea => {
              const pct = masteryPct(trainerProgress, idea.id)
              return (
                <button key={idea.id} className="day-card" onClick={() => setView({ kind: 'drillIdea', idea: idea.id })}>
                  <div className="day-num">{idea.letter}</div>
                  <div>
                    <div className="t">{idea.title}</div>
                    <div className="s">{idea.dayLabel} · שליטה: {pct}%</div>
                  </div>
                </button>
              )
            })}
          </div>
        </>
      )}
      {view.kind === 'drillIdea' && (
        <Suspense fallback={<ScreenLoading />}>
        <Trainer
          key={`${view.idea}|${(view.focus ?? []).join(',')}`}
          focusTypes={view.focus}
          idea={ideaOf(view.idea)}
          progress={trainerProgress}
          onSave={saveTrainer}
          onBack={() => setView({ kind: 'drill' })}
        />
        </Suspense>
      )}
      {view.kind === 'ranges' && <RangesPage />}
      {view.kind === 'checklist' && <ChecklistPage />}
      {view.kind === 'glossary' && <GlossaryPage />}
      {view.kind === 'cheatsheet' && <CheatSheetPage />}
      {view.kind === 'settings' && <SettingsPage prefs={prefs} onPrefs={updatePrefs} />}
      {view.kind === 'placement' && (
        <Placement
          key={view.idea}
          idea={ideaOf(view.idea)}
          progress={trainerProgress}
          onSave={p => saveTrainer(p, true)}
          onPass={() => updateGame(g => skipIdea(g, view.idea))}
          onStartLesson={() => { const nx = nextNode(); if (nx) openNode(nx); else setView({ kind: 'path' }) }}
          onExit={() => setView({ kind: 'path' })}
        />
      )}

      <TabBar tab={tab} onTab={k => setView({ kind: k })} />
      <Celebrations items={celebs} onDone={id => setCelebs(c => c.filter(x => x.id !== id))} />
      <DebugPanel />
    </main>
  )
}

// Internal analytics debug panel: open the app with #debug (only shows events
// when the build has VITE_ANALYTICS=debug). Not linked from the UI.
function DebugPanel() {
  const [open, setOpen] = useState(() => typeof location !== 'undefined' && location.hash === '#debug')
  const [events, setEvents] = useState<TrackedEvent[]>([])
  useEffect(() => {
    const onHash = () => setOpen(location.hash === '#debug')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    if (!open) return
    setEvents(recentEvents())
    const id = window.setInterval(() => setEvents(recentEvents()), 1000)
    return () => window.clearInterval(id)
  }, [open])
  if (!open) return null
  return (
    <div className="debug-panel" dir="ltr" role="log" aria-label="analytics debug">
      <div className="dbg-head"><b>analytics {analyticsEnabled() ? 'ON (debug)' : 'OFF'}</b> · {events.length} events<button onClick={() => { location.hash = '' }}>close</button></div>
      <ol>{events.slice().reverse().map((e, i) => <li key={i}><code>{new Date(e.t).toLocaleTimeString('en-GB')}</code> <b>{e.name}</b> {JSON.stringify(e.props)}</li>)}</ol>
    </div>
  )
}
