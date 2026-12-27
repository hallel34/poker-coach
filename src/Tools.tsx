// Tools and practice-day screens (ranges, glossary, cheat sheet, checklist,
// study days, the generic quiz) — loaded on first open, not on the first visit.
import { buildGlossary } from './terms'
import { money, STAKE_LINE, gameDateLabel } from './stakes'
import { useMemo, useRef, useState } from 'react'
import { shuffleArr } from './shuffle'
import { CHEAT_SHEET, CHEAT_CREDIT, CHEAT_DISCLAIMER } from './cheatsheet'
import { withCards } from './RichText'
import {
  DAYS, POT_ODDS_QUIZ, TABLE_SCENARIOS, FLOP_SCENARIOS, EXAM,
  GOLDEN_RULES, CHECKLIST, POSITIONS_ORDER, GLOSSARY,
} from './data'
import type { QuizQ } from './data'
import type { CardT, Position } from './poker'
import {
  RANK_CHARS, RANK_HE, handClass, handPlain, inOpenRange, facingRaiseAction,
  POSITION_HE, POSITION_PCT, randomHand, plainify, classDisplay,
} from './poker'
import { drawGenerated, freshVariant, GEN_TEMPLATES, quizDisplay } from './quizgen'
import { CardView } from './App'
import type { Progress } from './App'
import { MarkText, IconCheck } from './Icons'
import { StartingHand } from './Numbers'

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

// ---------- generic quiz ----------
// Questions are (re)built by makeQuestions on every attempt: order and
// options are shuffled, and math questions are generated with new numbers.
export function Quiz({ makeQuestions, onDone, cta }: { makeQuestions: () => QuizQ[]; onDone: (score: number, total: number) => void; cta?: string }) {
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
        {' '}<p>{score >= questions.length * 0.8 ? 'מצוין — החומר יושב.' : score >= questions.length * 0.55 ? 'בסדר — שווה לעבור שוב על ההסברים.' : 'לא נורא — עברו שוב על השיעור ונסו שוב. השאלות והמספרים יתחלפו, אז הפעם זה יהיה מהבנה, לא מזיכרון.'}</p>
        {' '}<button className="big-btn" onClick={restart}>נסה שוב — שאלות חדשות</button>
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
      {' '}<div className="q-text">{withCards(quizDisplay(cur, cur.q))}</div>
      {' '}{cur.options.map((op, k) => (
        <button key={k} className={`opt-btn${curPicked !== null && k === cur.answer ? ' correct' : ''}${curPicked === k && k !== cur.answer ? ' wrong' : ''}`}
          disabled={curPicked !== null}
          onClick={() => { setCurPicked(k); if (!variant && k === cur.answer) { scoreRef.current += 1; setScore(scoreRef.current) } }}>
          {withCards(quizDisplay(cur, op))}
        </button>
      ))}
      {curPicked !== null && (
        <>
          <div className={`feedback ${curPicked === cur.answer ? 'good' : 'bad'}`}><MarkText text={curPicked === cur.answer ? '✓ נכון.' : '✗ לא הפעם.'} />{' '}{withCards(quizDisplay(cur, cur.why))}</div>
          {' '}{!variant && curPicked !== cur.answer && cur.templateId && (
            <button className="big-btn secondary" style={{ marginTop: 10 }} onClick={() => { const v = freshVariant(cur.templateId!); if (v) { setVariant(prepare([v])[0]); setVariantPicked(null) } }}>
              עוד אחד כזה — אותו רעיון, מספרים חדשים
            </button>
          )}
          {' '}<button className="big-btn" style={{ marginTop: 10 }} onClick={next}>{i + 1 >= questions.length ? (cta || 'סיום') : 'הבא'}</button>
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
        {' '}<p>{score >= 8 ? 'הטווחים יושבים בראש. ככה בדיוק משחקים בערב המשחק.' : 'חזרה על טבלת הטווחים וסיבוב נוסף יסדרו את זה.'}</p>
        {' '}<button className="big-btn" onClick={() => { setRound(0); setScore(0); setPicked(null); setSc(genScenario()); setFinished(false) }}>סיבוב נוסף</button>
      </div>
    )
  }
  return (
    <div>
      <div className="progress-line">החלטה {round + 1} מתוך {TOTAL} · ניקוד: {score}</div>
      {' '}<div style={{ textAlign: 'center', margin: '6px 0' }}>
        {sc.hand.map((c, k) => <CardView key={k} c={c} />)}
      </div>
      {' '}<div className="q-text" style={{ textAlign: 'center' }}>
        {sc.kind === 'open'
          ? <>אתה <b>{POSITION_HE[sc.pos]}</b>, ואף אחד עוד לא הימר. היד שלך: <b>{plain}</b>. מה עושים?</>
          : <>שחקן שיושב ב<b>{POSITION_HE[sc.raiser]}</b>{' '}{money(" פתח ל־30 צ׳יפים (₪3). היד שלך: ")}<b>{plain}</b>. מה עושים?</>}
      </div>
      {' '}{options.map(o => (
        <button key={o.k} className={`opt-btn${picked !== null && o.k === correct ? ' correct' : ''}${picked === o.k && o.k !== correct ? ' wrong' : ''}`}
          disabled={picked !== null}
          onClick={() => { setPicked(o.k); if (o.k === correct) setScore(s => s + 1) }}>
          {money(o.t)}
        </button>
      ))}
      {picked !== null && (
        <>
          <div className={`feedback ${picked === correct ? 'good' : 'bad'}`}><MarkText text={picked === correct ? '✓ נכון.' : '✗ לא הפעם.'} />{' '}{money(explain)}</div>
          {' '}<button className="big-btn" style={{ marginTop: 10 }} onClick={() => {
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
export function RangesPage() {
  const [pos, setPos] = useState<Position>('btn')
  const [picked, setPicked] = useState('AKs')
  const ranks = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]
  return (
    <div>
      <h1 className="page">טבלת טווחי פתיחה — אילו ידיים פותחים מכל מקום</h1>
      {' '}<div className="sub">{money("התאים הירוקים = ידיים שפותחים איתן ל־25–30 צ׳יפים (₪2.50–3) מהמקום הזה. איך קוראים יד: A = אס, K = מלך, Q = מלכה, J = נסיך, ו־10 הוא פשוט 10 (בטקסטים של פוקר באנגלית לפעמים כותבים T במקום 10 — אצלנו כתוב 10). האות הקטנה: s = שני הקלפים באותו צבע, o = לא באותו צבע. האלכסון (AA, KK...) = זוגות — ככה זוג עשיריות נכתב 1010; מעל האלכסון = באותו צבע; מתחת = לא באותו צבע. שורה תחתונה: ככל שאתה מדבר מאוחר יותר — פותחים יותר ידיים.")}</div>
      {' '}<div className="pos-tabs">
        {POSITIONS_ORDER.map(p => (
          <button key={p} className={pos === p ? 'on' : ''} onClick={() => setPos(p)}>
            {POSITION_HE[p]} · {POSITION_PCT[p]}
          </button>
        ))}
      </div>
      {' '}<div className="range-legend" role="list" aria-label="מקרא">
        <span role="listitem"><i className="lg-in" aria-hidden="true" />פותחים</span>
        {' '}<span role="listitem"><i className="lg-out" aria-hidden="true" />מקפלים</span>
        {' '}<span role="listitem"><i className="lg-pair" aria-hidden="true" />זוג (מסגרת זהובה)</span>
      </div>
      {' '}<div className="grid13" role="group" aria-label="טבלת הידיים">
        {ranks.map(r1 => ranks.map(r2 => {
          const cls = r1 === r2
            ? RANK_CHARS[r1 - 2] + RANK_CHARS[r2 - 2]
            : r1 > r2
              ? RANK_CHARS[r1 - 2] + RANK_CHARS[r2 - 2] + 's'
              : RANK_CHARS[r2 - 2] + RANK_CHARS[r1 - 2] + 'o'
          const inn = inOpenRange(cls, pos)
          return <button type="button" key={cls} aria-pressed={picked === cls} onClick={() => setPicked(cls)} aria-label={`${classDisplay(cls)}: ${inn ? 'פותחים' : 'מקפלים'}`} className={`cell${inn ? ' in' : ''}${r1 === r2 ? ' pair' : ''}${picked === cls ? ' sel' : ''}`}>{classDisplay(cls)}</button>
        }))}
      </div>
      {' '}<StartingHand cls={picked} />
      {' '}<div className="lesson" style={{ marginTop: 14 }}>
        <h3>ואם אתה הביג בליינד?</h3>
        {' '}<p>{money("כבר שמת 10 צ׳יפים (₪1), אז אתה לא \"פותח\" — אתה מגן. אם כולם רק השלימו ל־10 צ׳יפים (₪1): עם יד חלשה פשוט עושים צ׳ק (דילוג) ורואים פלופ בחינם; עם יד חזקה באמת (זוג גבוה, אס־מלך וכדומה) מעלים ל־30 צ׳יפים (₪3). אם מישהו העלה ל־30 צ׳יפים (₪3): משלמים רק עם ידיים טובות באמת, כי להשלים עולה לך עוד 20 צ׳יפים (₪2) — יד בינונית לא שווה את זה.")}</p>
      </div>
      {' '}<div className="lesson" style={{ marginTop: 14 }}>
        <h3>{money("מול פתיחה של יריב (הוא פתח ל־30 צ׳יפים — ₪3)")}</h3>
        {' '}<p><b>{money("העלאה חוזרת מעליו (3־בט, ל־90–100 צ׳יפים — ₪9–10): ")}</b>{plainify('QQ, KK, AA ו־AK')} תמיד. מול פותח שמדבר מאוחר (הכפתור או השני מהסוף) — גם {plainify('JJ ו־AQ')}.</p>
        {' '}<p><b>{'קריאה (לשלם ולהישאר): '}</b>{plainify('זוגות 22–TT (משחקים כדי לפגוע בשלישייה בפלופ), AJs, KQs')}. מול פותח מאוחר גם {plainify('ATs, KJs, QJs, JTs')}.</p>
        {' '}<p><b>{'קיפול: '}</b>כל השאר — ובמיוחד ידיים כמו {plainify('KQo או AJo')} מול פותח שדיבר ראשון. הוא חזק; אל תשלם 30 רק כדי "לראות".</p>
        {' '}<p><b>{'אם העלו מעליך בחזרה: '}</b>ממשיכים רק עם {plainify('JJ ומעלה ו־AK')}{money(". כל השאר — קיפול בלי כאב. פתחת, העלו מעליך, קיפלת: הפסדת 30 צ׳יפים (₪3). זה זול. להתעקש עלול לעלות 500 צ׳יפים (₪50).")}</p>
      </div>
    </div>
  )
}

// ---------- checklist page ----------
export function ChecklistPage() {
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
      {' '}<div className="sub">המשחק שלך: {STAKE_LINE()}.</div>
      {' '}<h3 style={{ color: 'var(--gold)' }}>חמשת כללי הזהב</h3>
      {' '}{GOLDEN_RULES.map((r, i) => <div key={i} className="gold-rule"><b>{`${i + 1}. `}</b>{withCards(plainify(r))}</div>)}
      {' '}<h3 style={{ color: 'var(--gold)', marginTop: 16 }}>לפני ובזמן המשחק</h3>
      {' '}{CHECKLIST.map((c, i) => (
        <label key={i} className="check-item">
          <input type="checkbox" checked={!!checks[i]} onChange={() => toggle(i)} />
          {' '}<span>{withCards(plainify(c))}</span>
        </label>
      ))}
    </div>
  )
}

// ---------- day view ----------
export function DayView({ n, progress, save }: { n: number; progress: Progress; save: (key: string, score: number, total: number) => void }) {
  const day = DAYS[n - 1]
  const key = `day${n}`
  const best = progress.drills[key]
  return (
    <div>
      <h1 className="page">יום {n} · {day.title}</h1>
      {' '}<div className="sub">{day.dateLabel} · {day.minutes}{best ? ` · שיא בתרגיל: ${best.score}/${best.total}` : ''}</div>
      {' '}{day.lesson.map((s, i) => (
        <div key={i} className="lesson">
          <h3>{s.h}</h3>
          {' '}{s.body.map((p, k) => <p key={k}>{withCards(plainify(p))}</p>)}
        </div>
      ))}
      <div className="drill">
        <h3>{day.drillTitle}</h3>
        {' '}{day.drillKind === 'numbers' && <Quiz makeQuestions={() => drawGenerated(6)} onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'preflop' && <PreflopTrainer onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'potodds' && <Quiz makeQuestions={() => [...shuffleArr(POT_ODDS_QUIZ).slice(0, 5), ...drawGenerated(3, GEN_TEMPLATES.filter(g => ['pot-odds', 'outs-pct', 'outs-count'].includes(g.templateId)))]} onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'flop' && <FlopDrill onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'table' && <Quiz makeQuestions={() => TABLE_SCENARIOS} onDone={(s, t) => save(key, s, t)} />}
        {day.drillKind === 'exam' && <Quiz makeQuestions={() => shuffleArr(EXAM).slice(0, 15)} onDone={(s, t) => save(key, s, t)} cta="לסיום" />}
      </div>
      {' '}{n === 6 && (
        <div style={{ marginTop: 12 }}>
          <ChecklistPage />
        </div>
      )}
    </div>
  )
}

// ---------- glossary page ----------
export function CheatSheetPage() {
  return (
    <div>
      <h1 className="page">דף עזר: המתמטיקה של פוקר</h1>
      {' '}<div className="sub">{CHEAT_DISCLAIMER}</div>
      {' '}{CHEAT_SHEET.map((sec, i) => (
        <section key={i} className="cheat-section">
          <h2 className="settings-h">{sec.h}</h2>
          {' '}{sec.items.map((it, k) => (
            <div key={k} className="lesson">
              <h3>{it.t}</h3>
              {' '}{it.p.map((line, j) => <p key={j}>{withCards(money(line))}</p>)}
            </div>
          ))}
        </section>
      ))}
      <div className="foot">{CHEAT_CREDIT}</div>
    </div>
  )
}

export function GlossaryPage() {
  return (
    <div>
      <h1 className="page">מילון בקטנה</h1>
      {' '}<div className="sub">כל מילה של פוקר שתפגוש כאן — במשפט אחד פשוט. נתקעת על מילה בשיעור? היא פה.</div>
      {' '}{buildGlossary(GLOSSARY).map((g, i) => (
        <div key={i} className="lesson">
          <h3>{g.term}</h3>
          {' '}<p>{g.plain}</p>
        </div>
      ))}
    </div>
  )
}


// the original six-day plan, read-only ("השיעורים המלאים")
export function LessonsPage({ progress, rec, onDay }: { progress: Progress; rec: number; onDay: (n: number) => void }) {
  return (
    <>
      <h1 className="page">השיעורים המלאים</h1>
      {' '}<div className="sub">התוכנית המקורית של ששת הימים — למי שרוצה לקרוא את ההסברים המלאים מאחורי הרעיונות. האימון עצמו נמצא במסך הבית.</div>
      {' '}<div className="day-list">
        {DAYS.map(d => {
          const best = progress.drills[`day${d.n}`]
          const done = best && best.score >= best.total * 0.7
          return (
            <button key={d.n} className={`day-card${done ? ' done' : ''}`} onClick={() => onDay(d.n)}>
              <div className="day-num">{done ? <IconCheck size={16} /> : d.n}</div>
              {' '}<div>
                <div className="t">{d.title}{d.n === rec && <>{' '}<span className="rec-tag">היום שלך</span></>}</div>
                {' '}<div className="s">{d.dateLabel} · {d.minutes} · {d.drillTitle}{best ? ` · שיא: ${best.score}/${best.total}` : ''}</div>
              </div>
            </button>
          )
        })}
      </div>
    </>
  )
}
