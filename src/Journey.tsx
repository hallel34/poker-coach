// Journey UI (2026-11-29): the home's player header, "what to improve
// today", daily quests, the weekly challenge, the profile page and the
// achievement/quest celebrations. Data and rules live in journey.ts.
import { loadPrefs } from './prefs'
import { useEffect, useState } from 'react'
import type { Journey, CardBack, Felt, Avatar, Achievement } from './journey'
import { PRIZE_BACKS, PRIZE_FELTS, ACHIEVEMENTS, RANKS, questProgress, weeklyChallenge, dailyOf, goalProgress, GOAL_HE, monthGrid, coaching, ideaStats, weeklySeries, rankOf, owned, reviewAfter, skillKey } from './journey'
import type { GameState } from './game'
import { levelOf, streakOf, ideaStarted } from './game'
import type { TrainerProgress } from './mastery'
import { masteryPct, onTheWay } from './mastery'
import { IDEAS, ideaOf } from './scenarios'
import type { IdeaId } from './scenarios'
import { dailySpot, DAILY_XP } from './daily'
import type { ShareInput } from './share'
import { Eyebrow, Bear } from './Brand'
import { AchievementBurst } from './Motion'
import { streakUnit, plusXp, xpAmount, N, unitOf, joinText } from './hebrew'
import { StatTile, Sep, Said, PlusXp } from './Stat'
import { useDismiss } from './useDismiss'
import { S } from './strings'
import { SHOP, FREEZE_MAX } from './coins'
import { strengthLabel, showAsStrength } from './skills'
import type { DailyGoal } from './prefs'
import { DAILY_GOALS } from './prefs'
import { todayKey } from './game'
import { countFrame } from './motion'
import { AchIcon, IconFlame, IconBolt, IconHeart, IconUser, IconCheck, IconLock, IconGift, IconClock, IconTarget, IconSpeaker, IconMute, IconTrophy, IconShare, IconClose } from './Icons'

const AVATAR_SYM: Record<Avatar, string> = { spade: '♠', heart: '♥', diamond: '♦', club: '♣' }
export const CARDBACK_HE: Record<CardBack, string> = { midnight: 'חצות', ruby: 'אודם', emerald: 'אזמרגד', gold: 'זהב', frost: 'כפור', forest: 'יער', dune: 'מדבר', wave: 'ים', paws: 'כפות הדוב' }
export const FELT_HE: Record<Felt, string> = { emerald: 'ירוק אזמרגד', navy: 'כחול לילה', burgundy: 'בורדו', frost: 'כפור', forest: 'יער', dune: 'מדבר', wave: 'ים', slate: 'גרניט', royal: 'שחור מלכותי' }
const AVATAR_HE: Record<Avatar, string> = { spade: 'עלה', heart: 'לב', diamond: 'יהלום', club: 'תלתן' }

export function PlayerAvatar({ avatar, pct, size = 56 }: { avatar: Avatar; pct: number; size?: number }) {
  const r = (size - 6) / 2, c = 2 * Math.PI * r
  return (
    <span className={`p-avatar av-${avatar}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="pa-track" />
        {' '}<circle cx={size / 2} cy={size / 2} r={r} className="pa-fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {' '}<span className="pa-sym" aria-hidden="true">{AVATAR_SYM[avatar]}</span>
    </span>
  )
}

// Animated number: counts up from the last shown value (respects reduced motion).
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (shown === value) return
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    const from = shown, dur = 700
    let start = -1, raf = 0 // the clock starts on the first frame, so elapsed time is never negative
    const step = (t: number) => {
      if (start < 0) start = t
      const e = t - start
      setShown(countFrame(from, value, e, dur))
      if (e < dur) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return <>{shown}</>
}

// ---------- A. player header ----------
export function PlayerHeader({ game, tp, j, onProfile }: { game: GameState; tp: TrainerProgress; j: Journey; onProfile: () => void }) {
  const lvl = levelOf(game.xp)
  const pct = lvl.next ? Math.round((100 * lvl.intoLevel) / lvl.span) : 100
  const rank = rankOf(tp, loadPrefs().level)
  const streak = streakOf(game)
  const [cal, setCal] = useState(false)
  return (
    <section className="player-card">
      {cal && <StreakCalendar days={game.lessonDays} streak={streak} onClose={() => setCal(false)} />}
      <button className="pc-id" onClick={onProfile} aria-label="הפרופיל שלי">
        <PlayerAvatar avatar={j.look.avatar} pct={pct} />
        {' '}<span className="pc-text">
          <span className="pc-rank">{rank.title}</span>
          {/* round 14 (item 4): "מתחילרמה 2" — the reader joins flex items with nothing between them */}
          <Sep t=" · " />{' '}<span className="pc-level">{lvl.level.title} · {lvl.next ? `עוד ${xpAmount(lvl.next.min - game.xp)} לרמה הבאה` : 'רמה אחרונה'}</span>
        </span>
        {/* round 13 (item 9): "לרמה הבאהפרופיל" — a real ". " for anything that reads the text without the layout */}
        <Sep t=". " />{' '}<span className="pc-profile"><IconUser size={18} />פרופיל</span>
      </button>
      {' '}<div className="stats-bar">
        <button className={`stat-pill streak-btn${streak > 0 ? ' hot' : ''}`} title="ימים ברצף עם שיעור שהושלם — לחיצה פותחת את לוח החודש" aria-haspopup="dialog" aria-label={joinText([`${streak} ${streakUnit(streak)}`, 'לוח החודש'])} onClick={() => setCal(true)}>
          <IconFlame size={18} className="ic-flame" /><b>{streak}</b>{' '}<span className="stat-sub">{streakUnit(streak)}</span>{' '}<span className="sr-only">· לוח החודש</span>
        </button>
        {' '}<Said as="div" className="stat-pill" title="נקודות ניסיון" text={joinText([`${game.xp} XP`, lvl.level.title])}>
          <IconBolt size={18} className="ic-xp" /><b className={game.xp >= 10000 ? "xp-long" : undefined}><CountUp value={game.xp} />{" "}{' '}<small className="stat-unit">XP</small></b>{' '}<span className="stat-sub">{lvl.level.title}</span>
        </Said>
        {' '}<div className="stat-pill hearts-pill" role="group" aria-label={N.heart(game.hearts)} title="לבבות — לב חדש כל 30 דקות, ומלא בכל יום חדש">
          <IconHeart size={18} className="ic-heart" /><b aria-hidden="true">{game.hearts}</b>{' '}<span className="stat-sub" aria-hidden="true">לבבות</span>{' '}<span className="sr-only">{N.heart(game.hearts)}</span>
        </div>
      </div>
    </section>
  )
}

// ---------- personalised: what to improve today ----------
export function CoachCard({ j, onDrill, flagged = [], studied }: { j: Journey; onDrill: (idea: IdeaId) => void; flagged?: IdeaId[]; studied?: IdeaId[] }) {
  // round 12 (item 12): an idea whose lessons are still locked got its numbers at the table
  const title = (id: IdeaId) => <>{ideaOf(id).title}{studied && !studied.includes(id) && <>{' '}<small className="cg-from">· מהשולחן</small></>}</>
  const c = coaching(j)
  // one label model (review #5b): a flagged idea is never shown as "your strength"; it is the weak point
  const isFlagged = (id: IdeaId) => flagged.includes(id)
  const strong = c.strongest && showAsStrength(c.strongest.acc, isFlagged(c.strongest.idea)) ? c.strongest : null
  const weak = c.weakest ?? (c.strongest && !strong ? c.strongest : null)
  const anyData = ideaStats(j).some(s => s.seen > 0)
  if (!anyData) {
    return (
      <section className="home-card coach-card">
        <Eyebrow>המאמן של PokerBear</Eyebrow>
        {' '}<div className="mascot-row">
          <Bear pose="think" size={84} />
          {' '}<div>
            <h3 className="hc-h">מה כדאי לך לשפר היום?</h3>
            {' '}<p className="hc-sub">אחרי כמה החלטות ראשונות יופיעו כאן החוזקה שלך, הנקודה החלשה והתרגיל שמתאים לך היום.</p>
          </div>
        </div>
      </section>
    )
  }
  const trend = c.recent.thisWeek !== null && c.recent.lastWeek !== null ? c.recent.thisWeek - c.recent.lastWeek : null
  return (
    <section className="home-card coach-card">
      <Eyebrow>המאמן של PokerBear</Eyebrow>
      {' '}<h3 className="hc-h"><IconTarget size={18} />מה כדאי לך לשפר היום?</h3>
      {' '}<div className="coach-grid">
        <div className="cg-item good" role="paragraph"><span className="cg-k">החוזקה שלך<Sep t=": " /></span>{' '}<b>{strong ? title(strong.idea) : 'עוד אין רעיון שיושב חזק'}</b>{strong && <><Sep t=" · " />{' '}<span className="cg-v">{strengthLabel(strong.acc!, false)}</span></>}</div>
        {' '}<div className="cg-item weak" role="paragraph"><span className="cg-k">כדאי לחזק<Sep t=": " /></span>{' '}<b>{weak ? title(weak.idea) : 'עוד מוקדם לדעת'}</b>{weak && <><Sep t=" · " />{' '}<span className="cg-v">{strengthLabel(weak.acc!, true)}</span></>}</div>
        {' '}<div className="cg-item" role="paragraph"><span className="cg-k">השבוע מול שבוע שעבר<Sep t=": " /></span>{' '}<b>{trend === null ? 'עוד אין מספיק החלטות' : trend > 0 ? `+${trend}% דיוק` : trend < 0 ? `${trend}% דיוק` : 'אותו דיוק'}</b></div>
      </div>
      {/* round 12 (item 11): a weak 64% right after a 92% lesson — this is the running total */}
      {' '}<p className="hc-how cg-note">האחוזים כאן מצטברים מכל ההחלטות שלך: בשיעורים, בתרגול ובשולחן. לא רק מהשיעור האחרון.</p>
      {' '}{c.recommended ? (
        <button className="big-btn secondary coach-go" onClick={() => onDrill(c.recommended!.idea)}>
          <IconClock size={16} />חזרה מותאמת: {ideaOf(c.recommended.idea).title} · {c.recommended.due} {c.recommended.due === 1 ? 'נקודה' : 'נקודות'} שהגיע זמנן
        </button>
      ) : <p className="hc-sub">אין היום נקודות שהגיע זמן לחזור עליהן. אפשר להמשיך במסלול.</p>}
      {' '}<p className="hc-how">איך זה נבחר: כל נקודה שענית עליה נכון חוזרת אחרי יום, יומיים, 4, 8 ואז 16 יום. טעות מחזירה אותה מיד. התרגיל המומלץ הוא הרעיון עם הכי הרבה נקודות שהגיע זמנן.</p>
    </section>
  )
}

// ---------- D. daily quests ----------
export function QuestsCard({ j }: { j: Journey }) {
  const qs = questProgress(j)
  const doneN = qs.filter(q => q.done).length
  return (
    <section className="home-card quests-card">
      <Eyebrow>משימות יומיות</Eyebrow>
      {' '}<h3 className="hc-h"><IconGift size={18} />משימות היום<Sep t=" " />{' '}<span className="hc-count">{doneN}/{qs.length}</span></h3>
      {' '}<ul className="quest-list">
        {qs.map(({ quest, value, done }) => (
          <li key={quest.id} className={`quest${done ? ' done' : ''}`}>
            <span className="q-mark" aria-hidden="true">{done ? <IconCheck size={14} /> : null}</span>
            {' '}<span className="q-main">
              <span className="q-title">{quest.title}</span>
              {' '}<span className="q-bar" role="progressbar" aria-label={quest.title} aria-valuenow={value} aria-valuemin={0} aria-valuemax={quest.target}><span style={{ width: `${(100 * value) / quest.target}%` }} /></span>
            </span>
            {' '}<span className="q-side"><span className="q-num">{value}/{quest.target}<Sep t=" · " /></span>{' '}<PlusXp className="q-xp" n={quest.xp} /></span>
          </li>
        ))}
      </ul>
      {' '}<p className="hc-how">המשימות מתחלפות בחצות. החלטה נכונה על נקודה שכבר יושבת לא נספרת, כדי שהמשימה תלמד משהו.</p>
    </section>
  )
}

// ---------- E. weekly challenge ----------
export function WeeklyCard({ j, onDrill, onShare }: { j: Journey; onDrill: (idea: IdeaId) => void; onShare?: () => ShareInput }) {
  const w = weeklyChallenge(j)
  const idea = ideaOf(w.idea)
  return (
    <section className={`home-card weekly-card${w.done ? ' done' : ''}`}>
      <Eyebrow>אתגרי פוקר</Eyebrow>
      {' '}<div className="wk-top"><span className="wk-tag"><IconTrophy size={15} />אתגר השבוע<Sep t=" · " /></span>{' '}<PlusXp className="wk-xp" n={50} /></div>
      {' '}<h3 className="wk-title">{idea.title}</h3>
      {' '}<p className="hc-sub">לענות נכון על {N.point(w.target)} שונות מהרעיון הזה עד סוף השבוע.</p>
      {' '}<div className="wk-steps" role="img" aria-label={`${w.value} מתוך ${w.target}`}>
        {Array.from({ length: w.target }, (_, i) => <span key={i} className={i < w.value ? 'on' : ''} />)}
      </div>
      {' '}{!w.done && <button className="big-btn secondary" onClick={() => onDrill(w.idea)}>לתרגול הרעיון</button>}
      {w.done && <p className="wk-done"><IconCheck size={16} />האתגר הושלם. אתגר חדש ביום ראשון.</p>}
      {w.done && onShare && <ShareButton make={onShare} className="link-btn share-link" />}
    </section>
  )
}

// Daily challenge card (brief task 3): one point a day, the same for everyone.
export function DailyCard({ j, onOpen }: { j: Journey; onOpen: () => void }) {
  const d = dailyOf(j)
  const spot = dailySpot(todayKey())
  const idea = ideaOf(spot.idea)
  return (
    <section className={`home-card daily-card${d.done ? ' done' : ''}`}>
      <Eyebrow>אתגרי פוקר</Eyebrow>
      {' '}<div className="wk-top"><span className="wk-tag"><IconTarget size={15} />אתגר היום<Sep t=" · " /></span>{' '}<PlusXp className="wk-xp" n={DAILY_XP} /></div>
      {' '}<h3 className="wk-title">{idea.title}</h3>
      {' '}{!d.done && <p className="hc-sub">נקודה אחת, אותה לכולם היום. טעות לא עולה לב.</p>}
      {!d.done && <button className="big-btn secondary daily-go" onClick={onOpen}>לאתגר של היום</button>}
      {d.done && <p className="wk-done"><IconCheck size={16} />הושלם. אתגר חדש מחר, אחרי חצות.</p>}
    </section>
  )
}

// ---------- streak calendar (brief task 2): days with a finished lesson ----------
const MONTHS_HE = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
const WEEKDAYS_HE = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש']
export function StreakCalendar({ days, streak, onClose }: { days: string[]; streak: number; onClose: () => void }) {
  const close = useDismiss(true, onClose) // round 6: X, Escape and Android back all close it
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const active = new Set(days)
  const today = todayKey(now)
  const shift = (k: number) => setYm(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() } })
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth()
  const inMonth = monthGrid(ym.y, ym.m).flat().filter((k): k is string => !!k && active.has(k)).length
  return (
    <div className="cal-backdrop" onClick={close} role="presentation">
      <div className="cal-sheet" role="dialog" aria-modal="true" aria-label="לוח הרצף" onClick={e => e.stopPropagation()}>
        <div className="cal-head">
          <button className="cal-nav" onClick={() => shift(-1)} aria-label="החודש הקודם">›</button>
          {' '}<div className="cal-title">{MONTHS_HE[ym.m]} {ym.y}</div>
          {' '}<button className="cal-nav" onClick={() => shift(1)} disabled={isCurrent} aria-label="החודש הבא">‹</button>
        </div>
        {' '}<div className="cal-grid" role="grid">
          {WEEKDAYS_HE.map(w => <div key={w} className="cal-wd" role="columnheader" aria-label={`יום ${w}׳`}>{w}</div>)}
          {' '}{monthGrid(ym.y, ym.m).flat().map((k, i) => k
            ? <div key={k} role="gridcell" className={`cal-day${active.has(k) ? ' on' : ''}${k === today ? ' today' : ''}`} aria-label={`${Number(k.slice(8))} ${MONTHS_HE[ym.m]}${active.has(k) ? ' — שיעור הושלם' : ''}${k === today ? ' (היום)' : ''}`}>{Number(k.slice(8))}</div>
            : <div key={`x${i}`} className="cal-day empty" aria-hidden="true" />)}
        </div>
        {' '}<p className="cal-sum"><IconFlame size={16} /> רצף נוכחי: {streak} {streak === 1 ? 'יום' : 'ימים'} · החודש: {inMonth} {inMonth === 1 ? 'יום' : 'ימים'} עם שיעור</p>
        {' '}<button className="big-btn secondary" onClick={close}>סגירה</button>
      </div>
    </div>
  )
}

// ---------- my goal for today (brief task 2) ----------
// "לצבור 30 XP": keep "30 XP" in reading order inside Hebrew text
const isoXp = (t: string) => t.split(/(\d+ XP)/).map((part, i) => (i % 2 ? <bdi key={i} dir="ltr">{part}</bdi> : part))
export function GoalCard({ j, goal, onGoal }: { j: Journey; goal: DailyGoal | null; onGoal: (g: DailyGoal | null) => void }) {
  if (!goal) {
    return (
      <section className="home-card goal-card">
        <h3 className="hc-h">היעד שלי להיום</h3>
        {' '}<p className="hc-sub">יעד קטן ביום בונה הרגל. בוחרים פעם אחת, ומתחלף רק אם תרצה.</p>
        {' '}<div className="goal-opts">
          {DAILY_GOALS.map(g => <button key={g} className="goal-opt" onClick={() => onGoal(g)}>{isoXp(GOAL_HE[g].title)}</button>)}
        </div>
      </section>
    )
  }
  const p = goalProgress(goal, j)
  const pct = Math.round((100 * p.value) / p.target)
  const r = 19, c = 2 * Math.PI * r
  return (
    <section className={`home-card goal-card${p.done ? ' done' : ''}`}>
      <div className="goal-row">
        <svg width="48" height="48" viewBox="0 0 48 48" className="ring goal-ring" role="img" aria-label={`${p.value} מתוך ${p.target}`}>
          <circle cx="24" cy="24" r={r} className="ring-track" />
          {' '}<circle cx="24" cy="24" r={r} className="ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 24 24)" />
        </svg>
        {' '}<div className="goal-text">
          <div className="hc-h goal-h">היעד שלי להיום</div>
          {' '}<div className="hc-sub">{isoXp(GOAL_HE[goal].title)} · <bdi dir="ltr">{p.value}/{p.target}</bdi></div>
        </div>
        {' '}<button className="link-btn goal-change" onClick={() => onGoal(null)}>לשנות</button>
      </div>
      {' '}{p.done && <p className="wk-done"><IconCheck size={16} />עמדת ביעד של היום. יעד חדש מתחיל בחצות.</p>}
    </section>
  )
}

// "שתף" (brief task 1): makes the PNG card on demand and shares it, or saves it
// where sharing files is not supported.
export function ShareButton({ make, className = 'big-btn secondary share-btn' }: { make: () => ShareInput; className?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'downloaded' | 'error'>('idle')
  const go = async () => {
    setState('busy')
    try {
      const { shareOrDownload } = await import('./share')
      const r = await shareOrDownload(make())
      setState(r === 'downloaded' ? 'downloaded' : 'idle')
    } catch { setState('error') }
  }
  return (
    <>
      <button className={className} onClick={go} disabled={state === 'busy'}><IconShare size={17} />{state === 'busy' ? 'מכין תמונה…' : 'שתף את ההישג'}</button>
      {' '}{state === 'downloaded' && <p className="share-note" role="status">התמונה נשמרה במכשיר — אפשר לשלוח אותה בוואטסאפ.</p>}
      {state === 'error' && <p className="share-note" role="status">לא הצלחנו להכין את התמונה. אפשר לנסות שוב.</p>}
    </>
  )
}

// ---------- celebrations ----------
export interface Celebration { id: string; kind: 'ach' | 'quest' | 'week'; title: string; sub: string; xp: number; icon: string }
export const TOAST_MS = 2500
// round 8: at the table an achievement is a toast (3 s), never a modal over "יד הבאה"
export function Celebrations({ items, onDone, toastOnly = false }: { items: Celebration[]; onDone: (id: string) => void; toastOnly?: boolean }) {
  const cur = items[0]
  const modal = cur?.kind === 'ach' && !toastOnly
  useEffect(() => {
    if (!cur) return
    if (modal) return // the achievement moment closes itself (4 s), on tap, X, Escape or back
    const t = window.setTimeout(() => onDone(cur.id), cur.kind === 'ach' ? 3000 : TOAST_MS)
    return () => window.clearTimeout(t)
  }, [cur?.id, modal]) // eslint-disable-line react-hooks/exhaustive-deps
  // round 11 (item 5): the toast closes like every dialog — its X, or Escape (when no dialog is open
  // above it; the dialog takes Escape first)
  useEffect(() => {
    if (!cur || modal) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) { e.preventDefault(); onDone(cur.id) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cur?.id, modal]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null
  if (modal) return <AchievementBurst key={cur.id} title={cur.title} sub={cur.sub} xp={cur.xp} onDone={() => onDone(cur.id)} />
  return (
    <div className={`celebrate-wrap${toastOnly ? ' at-table' : ''}`} aria-live="polite">
      <div key={cur.id} className={`celebrate cel-${cur.kind}`}>
        <button type="button" className="cel-x" aria-label="סגירה" onClick={() => onDone(cur.id)}><IconClose size={18} /></button>
        <span className="cel-icon"><AchIcon name={cur.icon} size={24} /></span>
        {' '}<Said className="cel-text" text={joinText([cur.kind === 'ach' ? 'הישג חדש!' : cur.kind === 'week' ? 'אתגר השבוע הושלם' : 'משימה הושלמה', cur.title, cur.sub !== KICK[cur.kind] && cur.sub, cur.xp > 0 && plusXp(cur.xp)])}>
          <span className="cel-kicker">{cur.kind === 'ach' ? 'הישג חדש!' : cur.kind === 'week' ? 'אתגר השבוע הושלם' : 'משימה הושלמה'}</span>
          {' '}<b>{cur.title}</b>
          {' '}{cur.sub && cur.sub !== KICK[cur.kind] && <span className="cel-sub">{cur.sub}</span>}
        </Said>
        {' '}{cur.xp > 0 && <span className="cel-xp" aria-hidden="true"><PlusXp n={cur.xp} /></span>}
      </div>
    </div>
  )
}
export function achCelebration(a: Achievement): Celebration {
  const reward = a.reward ? (a.reward.kind === 'cardBack' ? `נפתח גב קלפים: ${CARDBACK_HE[a.reward.id]}` : a.reward.kind === 'felt' ? `נפתח שולחן: ${FELT_HE[a.reward.id]}` : `נפתחה דמות: ${AVATAR_HE[a.reward.id]}`) : a.desc
  return { id: `ach:${a.id}`, kind: 'ach', title: a.title, sub: reward, xp: a.xp, icon: a.icon }
}

// ---------- profile ----------
export function ProfilePage({ game, tp, j, onLook, onSound }: {
  game: GameState; tp: TrainerProgress; j: Journey
  onLook: (look: Journey['look']) => void; onSound: (on: boolean) => void
}) {
  const lvl = levelOf(game.xp)
  const pct = lvl.next ? Math.round((100 * lvl.intoLevel) / lvl.span) : 100
  const rank = rankOf(tp, loadPrefs().level)
  const way = IDEAS.reduce((a, i) => a + onTheWay(tp, i.id), 0) // round 12 (item 11): right once, they sit after a second day
  const acc = j.counters.dec ? Math.round((100 * j.counters.ok) / j.counters.dec) : null
  const weeks = weeklySeries(j)
  const maxDec = Math.max(1, ...weeks.map(w => w.dec))
  const stats = ideaStats(j)
  const mine = owned(j)
  return (
    <div className="profile">
      <section className="profile-hero">
        <PlayerAvatar avatar={j.look.avatar} pct={pct} size={84} />
        {' '}<div>
          <h1 className="page">{rank.title}</h1>
          {' '}<div className="sub" role="paragraph">{lvl.level.title} · {xpAmount(game.xp)}{lvl.next ? ` · עוד ${xpAmount(lvl.next.min - game.xp)} לרמה הבאה` : ''}</div>
          {/* round 13 (item 10): before any point sits, the rank is the opening one (from the onboarding answer) */}
          {rank.done === 0
            ? <>{' '}<div className="rank-line" role="paragraph">דרגת פתיחה: {rank.title}{rank.fromLevel ? ' (לפי מה שבחרת בהתחלה)' : ''}. נקודות יושבות מעלות אותה מכאן.</div></>
            : <>
              {' '}<div className="rank-line" role="paragraph">דרגת מיומנות: {rank.done} מתוך {rank.total} נקודות יושבות{rank.next ? ` · הדרגה הבאה "${rank.next.title}" ב־${rank.next.min}` : ''}</div>
              {rank.fromLevel && <>{' '}<div className="rank-line" role="paragraph">הדרגה ההתחלתית לפי מה שבחרת בהתחלה. נקודות יושבות מעלות אותה מכאן.</div></>}
            </>}
        </div>
      </section>

      <div className="profile-stats">
        <StatTile value={streakOf(game)} label={streakUnit(streakOf(game))} />
        {' '}<StatTile value={j.counters.lessons} label={unitOf(j.counters.lessons, 'שיעור', 'שיעורים')} />
        {' '}<StatTile value={j.counters.dec} label={unitOf(j.counters.dec, 'החלטה', 'החלטות')} />
        {' '}<StatTile value={acc === null ? '—' : `${acc}%`} label="דיוק באימון" />
        {' '}<StatTile className="tile-frac" value={`${rank.done} מתוך ${rank.total}`} label={`נקודות יושבות · ${N.point(way)} בדרך`} />
        {' '}<StatTile value={j.counters.hands} label={unitOf(j.counters.hands, 'יד שהגיעה לפלופ', 'ידיים שהגיעו לפלופ')} />
      </div>
      {' '}<h2 className="settings-h">הדרגה שלך</h2>
      {' '}<ol className="league" aria-label="דרגות המיומנות">
        {[...RANKS, { min: rank.total, title: 'מאסטר PokerBear' }].map((r, i, all) => {
          const reached = i <= rank.idx
          const current = i === rank.idx // round 11: the same step as the title above (rankOf)
          const byLevel = i > rank.earned && i <= rank.idx && i < all.length - 1
          const need = byLevel ? 'לפי הרמה שבחרת בהתחלה' : r.min === 1 ? 'נקודה אחת יושבת' : `${r.min} נקודות יושבות`
          return (
            <li key={r.title} className={`lg-tier${reached ? ' reached' : ''}${current ? ' current' : ''}`} aria-current={current ? 'step' : undefined}
              aria-label={`${i + 1}. ${r.title}, ${need}${current ? ', הדרגה שלך' : ''}`}>
              <span className="lg-num" aria-hidden="true">{i + 1}</span>{' '}<b aria-hidden="true">{r.title}</b>{' '}<span className="lg-min" aria-hidden="true">{need}</span>{' '}
            </li>
          )
        })}
      </ol>
      {' '}<p className="league-note">הדרגה עולה לפי מספר הנקודות שיושבות לך בראש (שתי תשובות נכונות ברצף). אין כאן דירוג מול שחקנים אחרים.</p>
      {' '}<p className="profile-note">הדיוק כאן הוא דיוק בהחלטות האימון. הוא לא רווח בשולחן אמיתי, ולא מבטיח רווח. במשחק אמיתי יש גם מזל, וגם יריבים שמשחקים אחרת.</p>

      {' '}<h2 className="settings-h">דיוק לפי רעיון</h2>
      {' '}<div className="chart-bars">
        <div role="list" className="cb-rows">{IDEAS.map(idea => {
          const s = stats.find(x => x.idea === idea.id)!
          const m = masteryPct(tp, idea.id)
          return (
            <div key={idea.id} className="cb-row" role="listitem">
              <span className="cb-label">{idea.title}{!ideaStarted(game.doneNodes, idea.id) && s.acc !== null && <>{' '}<small className="cg-from">· מהשולחן</small></>}</span>
              {' '}<span className="cb-track" role="img" aria-label={s.acc === null && m <= 0 && onTheWay(tp, idea.id) <= 0 ? 'עוד אין נתונים' : `${s.acc === null ? 'עוד אין נתוני דיוק' : `דיוק ${s.acc}%`}, ${m > 0 ? `${m}% מהנקודות יושבות` : 'עוד אין נקודות יושבות'}${onTheWay(tp, idea.id) > 0 ? `, ${N.point(onTheWay(tp, idea.id))} בדרך` : ''}`}>
                <span className="cb-acc" style={{ width: `${s.acc ?? 0}%` }} />
                {' '}<span className="cb-mastery" style={{ insetInlineStart: `${m}%` }} />
              </span>
              {' '}<span className="cb-val">{s.acc === null ? 'עוד אין נתונים' : `${s.acc}%`}<Sep t=" " /></span>
            </div>
          )
        })}</div>
        <Sep t=" " /><div className="cb-legend"><span><i className="lg-acc" />דיוק<Sep /></span>{' '}<span><i className="lg-m" />נקודות יושבות</span></div>
        <Sep t=" " /><p className="profile-note">{S.stats.explain}</p>
      </div>

      {' '}<h2 className="settings-h">התקדמות לפי שבוע</h2>
      {' '}{weeks.every(w => w.dec === 0) ? <p className="profile-note chart-empty">הגרף מתחיל להתמלא מההחלטה הבאה שלך: כל שבוע יראה כמה החלטות קיבלת וכמה מהן היו נכונות.</p> : <>
      <div className="chart-weeks" role="img" aria-label="החלטות ודיוק לפי שבוע">
        {weeks.map((w, i) => (
          <div key={i} className="cw-col">
            <span className="cw-acc">{w.acc === null ? '' : `${w.acc}%`}</span>
            {' '}<span className="cw-bar"><span style={{ height: `${(100 * w.dec) / maxDec}%` }}><span className="cw-ok" style={{ height: w.dec ? `${(100 * w.ok) / w.dec}%` : 0 }} /></span></span>
            {' '}<span className="cw-label">{w.label}</span>
          </div>
        ))}
      </div>
      {' '}<Sep t=" " /><div className="cb-legend"><span><i className="lg-dec" />החלטות<Sep /></span>{' '}<span><i className="lg-acc" />מתוכן נכונות</span></div>
      </>}

      {' '}<h2 className="settings-h">הישגים · {Object.keys(j.unlocked).length}/{ACHIEVEMENTS.length}</h2>
      {' '}<div className="ach-grid">
        {ACHIEVEMENTS.map(a => {
          const got = !!j.unlocked[a.id]
          return (
            <div key={a.id} className={`ach${got ? ' got' : ''}`}>
              <span className="ach-icon">{got ? <AchIcon name={a.icon} /> : <IconLock size={18} />}</span>
              {/* round 12 (item 8): one sentence for the reader, no separate "." nodes */}
              {' '}<span className="sr-only">{`${joinText([a.title, a.desc, got ? `הושג · ${plusXp(a.xp)}` : plusXp(a.xp)], '. ')}.\u00a0`}</span>
              <b aria-hidden="true">{a.title}</b>
              {' '}<span className="ach-desc" aria-hidden="true">{a.desc}</span>
              {' '}<span className="ach-xp" aria-hidden="true">{got ? <>הושג · <PlusXp n={a.xp} /></> : <PlusXp n={a.xp} />}</span>{' '}
            </div>
          )
        })}
      </div>

      {' '}<h2 className="settings-h">התאמה אישית</h2>
      {' '}<p className="profile-note">פריטים נפתחים מהישגים, בזירה או בחנות, בצ׳יפים שצוברים מהלימוד. הם משנים רק את המראה, לא את המשחק.</p>
      {' '}<div className="look-row">
        <span className="look-k">דמות</span>
        {' '}{(['spade', 'heart', 'diamond', 'club'] as Avatar[]).map(a => {
          const has = mine.avatar.includes(a)
          return <button key={a} className={`look-opt av${j.look.avatar === a ? ' on' : ''}`} disabled={!has} aria-pressed={j.look.avatar === a} onClick={() => onLook({ ...j.look, avatar: a })} title={has ? AVATAR_HE[a] : 'נעול'}>{has ? AVATAR_SYM[a] : <IconLock size={14} />}</button>
        })}
      </div>
      {' '}<div className="look-row">
        <span className="look-k">גב קלפים</span>
        {' '}{(['midnight', 'ruby', 'emerald', 'gold', ...PRIZE_BACKS.filter(b => mine.cardBack.includes(b))] as CardBack[]).map(b => {
          const has = mine.cardBack.includes(b)
          return <button key={b} className={`look-opt cb cb-${b}${j.look.cardBack === b ? ' on' : ''}`} disabled={!has} aria-pressed={j.look.cardBack === b} onClick={() => onLook({ ...j.look, cardBack: b })} title={has ? CARDBACK_HE[b] : 'נעול'}>{!has && <IconLock size={14} />}</button>
        })}
      </div>
      {' '}<div className="look-row">
        <span className="look-k">שולחן</span>
        {' '}{(['emerald', 'navy', 'burgundy', ...PRIZE_FELTS.filter(f => mine.felt.includes(f))] as Felt[]).map(f => {
          const has = mine.felt.includes(f)
          return <button key={f} className={`look-opt fe fe-${f}${j.look.felt === f ? ' on' : ''}`} disabled={!has} aria-pressed={j.look.felt === f} onClick={() => onLook({ ...j.look, felt: f })} title={has ? FELT_HE[f] : 'נעול'}>{!has && <IconLock size={14} />}</button>
        })}
      </div>
      {' '}<label className="toggle-row"><input type="checkbox" checked={j.sound} onChange={e => onSound(e.target.checked)} />{j.sound ? <IconSpeaker size={18} /> : <IconMute size={18} />}צלילים בשולחן ובשיעורים</label>

      {' '}<h2 className="settings-h">פעילות אחרונה</h2>
      {' '}{j.activity.length === 0 ? <p className="profile-note">עוד אין פעילות. השיעור הראשון מחכה במסלול.</p> : (
        <ul className="activity">
          {j.activity.slice(0, 10).map((a, i) => <li key={i}><span>{a.text}</span>{' '}<Sep t=" · " /><time>{new Date(a.t).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</time>{' '}</li>)}
        </ul>
      )}
    </div>
  )
}

// One line for the lesson review: when this spot-type comes back.
const KICK: Record<string, string> = { ach: 'הישג חדש!', week: 'אתגר השבוע הושלם', quest: 'משימה הושלמה' }

export function reviewNote(j: Journey, idea: IdeaId, type: string): string | null {
  const m = j.skills[skillKey(idea, type)]
  if (!m) return null
  const d = reviewAfter(m)
  return d === 0 ? 'הנקודה הזאת תחזור בחזרה המותאמת של היום' : d === 1 ? 'הנקודה הזאת תחזור לחזרה מחר' : `הנקודה הזאת תחזור לחזרה בעוד ${d} ימים`
}

// ---------- PokerBear chips: header counter + the shop (stage א) ----------
export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="coin-ic">
      <circle cx="12" cy="12" r="10" fill="#D9AD55" stroke="#9C7428" strokeWidth="1.5" />
      {' '}<circle cx="12" cy="12" r="6.5" fill="none" stroke="#7A5A1C" strokeWidth="1.2" strokeDasharray="2 2" />
      {' '}<path d="M12 7.2 C13.2 9 15.3 10.2 15.3 12.1 A1.9 1.9 0 0 1 12.6 13.8 L13.3 16.3 H10.7 L11.4 13.8 A1.9 1.9 0 0 1 8.7 12.1 C8.7 10.2 10.8 9 12 7.2 Z" fill="#171B1B" />
    </svg>
  )
}
export function CoinChip({ coins, onClick }: { coins: number; onClick: () => void }) {
  return <button className="coin-chip" onClick={onClick} aria-label={`${N.chip(coins)} — לחנות`}><CoinIcon /><b>{coins}</b></button>
}
const LOOK_PREVIEW: Record<string, string> = { heart: '♥', diamond: '♦', club: '♣' }
export function ShopPage({ j, onBuy, onWear }: { j: Journey; onBuy: (id: string) => void; onWear: (look: Journey['look']) => void }) {
  const mine = owned(j)
  const w = j.wallet
  return (
    <div className="shop">
      <h1 className="page">החנות</h1>
      {' '}<StatTile className="shop-balance" icon={<CoinIcon size={26} />} value={w.coins} label="צ׳יפים של PokerBear" />
      {' '}<p className="profile-note">צוברים צ׳יפים מלימוד: 1 על כל XP, 1 על כל תשובה נכונה, 5 על כל יד בשולחן שהגיעה לפלופ. הצ׳יפים הם כסף של משחק בלבד — אי אפשר לקנות אותם, למכור אותם או להמיר אותם לכסף או לפרסים.</p>
      {' '}<ul className="shop-list">
        {SHOP.map(it => {
          const has = it.kind === 'freeze' ? false : it.kind === 'cardBack' ? mine.cardBack.includes(it.value) : it.kind === 'felt' ? mine.felt.includes(it.value) : mine.avatar.includes(it.value)
          const worn = it.kind !== 'freeze' && j.look[it.kind] === it.value
          const full = it.kind === 'freeze' && w.freezes >= FREEZE_MAX
          const short = w.coins < it.price
          return (
            <li key={it.id} className={`shop-item${has ? ' owned' : ''}`}>
              <span className={`shop-prev ${it.kind === 'cardBack' ? `look-opt cb cb-${it.value}` : it.kind === 'felt' ? `look-opt fe fe-${it.value}` : it.kind === 'avatar' ? 'av' : 'fz'}`} aria-hidden="true">
                {it.kind === 'avatar' ? LOOK_PREVIEW[it.value] : it.kind === 'freeze' ? <IconFlame size={20} /> : null}
              </span>
              {' '}{(() => { const sub = it.kind === 'freeze' ? `שומרת על הרצף ביום שלא הספקת שיעור. יש לך ${w.freezes} מתוך ${FREEZE_MAX}.` : has ? 'שלך' : 'משנה רק את המראה'; return (
                <Said className="shop-text" text={joinText([it.title, sub], '. ')}>
                  <b>{it.title}</b>
                  {' '}<small>{sub}</small>
                </Said>) })()}
              {' '}{has
                ? (worn ? <span className="shop-tag">בשימוש</span> : <button className="big-btn secondary shop-btn" onClick={() => { if (it.kind !== 'freeze') onWear({ ...j.look, [it.kind]: it.value }) }}>ללבוש</button>)
                : <button className="big-btn shop-btn" disabled={short || full} onClick={() => onBuy(it.id)} aria-label={`לקנות ${it.title} ב־${it.price} צ׳יפים`}>
                    {full ? 'מלא' : <><CoinIcon size={16} />{' '}{it.price}</>}
                  </button>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
