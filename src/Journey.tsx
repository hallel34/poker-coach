// Journey UI (2026-11-29): the home's player header, "what to improve
// today", daily quests, the weekly challenge, the profile page and the
// achievement/quest celebrations. Data and rules live in journey.ts.
import { useEffect, useState } from 'react'
import type { Journey, CardBack, Felt, Avatar, Achievement } from './journey'
import { ACHIEVEMENTS, questProgress, weeklyChallenge, coaching, ideaStats, weeklySeries, rankOf, owned, reviewAfter, skillKey } from './journey'
import type { GameState } from './game'
import { levelOf, streakOf } from './game'
import type { TrainerProgress } from './mastery'
import { masteryPct } from './mastery'
import { IDEAS, ideaOf } from './scenarios'
import type { IdeaId } from './scenarios'
import { AchIcon, IconFlame, IconBolt, IconHeart, IconUser, IconCheck, IconLock, IconGift, IconClock, IconTarget, IconSpeaker, IconMute, IconTrophy } from './Icons'

const AVATAR_SYM: Record<Avatar, string> = { spade: '♠', heart: '♥', diamond: '♦', club: '♣' }
const CARDBACK_HE: Record<CardBack, string> = { midnight: 'חצות', ruby: 'אודם', emerald: 'אזמרגד', gold: 'זהב' }
const FELT_HE: Record<Felt, string> = { emerald: 'ירוק אזמרגד', navy: 'כחול לילה', burgundy: 'בורדו' }
const AVATAR_HE: Record<Avatar, string> = { spade: 'עלה', heart: 'לב', diamond: 'יהלום', club: 'תלתן' }

export function PlayerAvatar({ avatar, pct, size = 56 }: { avatar: Avatar; pct: number; size?: number }) {
  const r = (size - 6) / 2, c = 2 * Math.PI * r
  return (
    <span className={`p-avatar av-${avatar}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="pa-track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="pa-fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className="pa-sym" aria-hidden="true">{AVATAR_SYM[avatar]}</span>
    </span>
  )
}

// Animated number: counts up from the last shown value (respects reduced motion).
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (shown === value) return
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    const from = shown, start = performance.now(), dur = 700
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur)
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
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
  const rank = rankOf(tp)
  const streak = streakOf(game)
  return (
    <section className="player-card">
      <button className="pc-id" onClick={onProfile} aria-label="הפרופיל שלי">
        <PlayerAvatar avatar={j.look.avatar} pct={pct} />
        <span className="pc-text">
          <span className="pc-rank">{rank.title}</span>
          <span className="pc-level">{lvl.level.title} · {lvl.next ? `עוד ${lvl.next.min - game.xp} XP לרמה הבאה` : 'רמה אחרונה'}</span>
        </span>
        <span className="pc-profile"><IconUser size={18} />פרופיל</span>
      </button>
      <div className="stats-bar">
        <div className={`stat-pill${streak > 0 ? ' hot' : ''}`} title="ימים ברצף עם שיעור שהושלם">
          <IconFlame size={18} className="ic-flame" /><b>{streak}</b><span className="stat-sub">ימים ברצף</span>
        </div>
        <div className="stat-pill" title="נקודות ניסיון">
          <IconBolt size={18} className="ic-xp" /><b><CountUp value={game.xp} /> XP</b><span className="stat-sub">{lvl.level.title}</span>
        </div>
        <div className="stat-pill hearts-pill" title="לבבות — מתמלאים שוב בחצות">
          <IconHeart size={18} className="ic-heart" /><b>{game.hearts}</b><span className="stat-sub">לבבות</span>
        </div>
      </div>
    </section>
  )
}

// ---------- personalised: what to improve today ----------
export function CoachCard({ j, onDrill }: { j: Journey; onDrill: (idea: IdeaId) => void }) {
  const c = coaching(j)
  const anyData = ideaStats(j).some(s => s.seen > 0)
  if (!anyData) {
    return (
      <section className="home-card coach-card">
        <h3 className="hc-h"><IconTarget size={18} />מה כדאי לך לשפר היום?</h3>
        <p className="hc-sub">אחרי כמה החלטות ראשונות יופיעו כאן החוזקה שלך, הנקודה החלשה והתרגיל שמתאים לך היום.</p>
      </section>
    )
  }
  const trend = c.recent.thisWeek !== null && c.recent.lastWeek !== null ? c.recent.thisWeek - c.recent.lastWeek : null
  return (
    <section className="home-card coach-card">
      <h3 className="hc-h"><IconTarget size={18} />מה כדאי לך לשפר היום?</h3>
      <div className="coach-grid">
        <div className="cg-item good"><span className="cg-k">החוזקה שלך</span><b>{c.strongest ? ideaOf(c.strongest.idea).title : '—'}</b>{c.strongest && <span className="cg-v">{c.strongest.acc}% נכון</span>}</div>
        <div className="cg-item weak"><span className="cg-k">כדאי לחזק</span><b>{c.weakest ? ideaOf(c.weakest.idea).title : 'עוד מוקדם לדעת'}</b>{c.weakest && <span className="cg-v">{c.weakest.acc}% נכון</span>}</div>
        <div className="cg-item"><span className="cg-k">השבוע מול שבוע שעבר</span><b>{trend === null ? 'עוד אין מספיק החלטות' : trend > 0 ? `+${trend}% דיוק` : trend < 0 ? `${trend}% דיוק` : 'אותו דיוק'}</b></div>
      </div>
      {c.recommended ? (
        <button className="big-btn secondary coach-go" onClick={() => onDrill(c.recommended!.idea)}>
          <IconClock size={16} />חזרה מותאמת: {ideaOf(c.recommended.idea).title} · {c.recommended.due} {c.recommended.due === 1 ? 'נקודה' : 'נקודות'} שהגיע זמנן
        </button>
      ) : <p className="hc-sub">אין היום נקודות שהגיע זמן לחזור עליהן. אפשר להמשיך במסלול.</p>}
      <p className="hc-how">איך זה נבחר: כל נקודה שענית עליה נכון חוזרת אחרי יום, יומיים, 4, 8 ואז 16 יום. טעות מחזירה אותה מיד. התרגיל המומלץ הוא הרעיון עם הכי הרבה נקודות שהגיע זמנן.</p>
    </section>
  )
}

// ---------- D. daily quests ----------
export function QuestsCard({ j }: { j: Journey }) {
  const qs = questProgress(j)
  const doneN = qs.filter(q => q.done).length
  return (
    <section className="home-card quests-card">
      <h3 className="hc-h"><IconGift size={18} />משימות היום<span className="hc-count">{doneN}/{qs.length}</span></h3>
      <ul className="quest-list">
        {qs.map(({ quest, value, done }) => (
          <li key={quest.id} className={`quest${done ? ' done' : ''}`}>
            <span className="q-mark" aria-hidden="true">{done ? <IconCheck size={14} /> : null}</span>
            <span className="q-main">
              <span className="q-title">{quest.title}</span>
              <span className="q-bar" role="progressbar" aria-label={quest.title} aria-valuenow={value} aria-valuemin={0} aria-valuemax={quest.target}><span style={{ width: `${(100 * value) / quest.target}%` }} /></span>
            </span>
            <span className="q-side"><span className="q-num">{value}/{quest.target}</span><span className="q-xp">+{quest.xp} XP</span></span>
          </li>
        ))}
      </ul>
      <p className="hc-how">המשימות מתחלפות בחצות. החלטה נכונה על נקודה שכבר יושבת לא נספרת, כדי שהמשימה תלמד משהו.</p>
    </section>
  )
}

// ---------- E. weekly challenge ----------
export function WeeklyCard({ j, onDrill }: { j: Journey; onDrill: (idea: IdeaId) => void }) {
  const w = weeklyChallenge(j)
  const idea = ideaOf(w.idea)
  return (
    <section className={`home-card weekly-card${w.done ? ' done' : ''}`}>
      <div className="wk-top"><span className="wk-tag"><IconTrophy size={15} />אתגר השבוע</span><span className="wk-xp">+50 XP</span></div>
      <h3 className="wk-title">{idea.title}</h3>
      <p className="hc-sub">לענות נכון על {w.target} נקודות שונות מהרעיון הזה עד סוף השבוע.</p>
      <div className="wk-steps" role="img" aria-label={`${w.value} מתוך ${w.target}`}>
        {Array.from({ length: w.target }, (_, i) => <span key={i} className={i < w.value ? 'on' : ''} />)}
      </div>
      {!w.done && <button className="big-btn secondary" onClick={() => onDrill(w.idea)}>לתרגול הרעיון</button>}
      {w.done && <p className="wk-done"><IconCheck size={16} />האתגר הושלם. אתגר חדש ביום ראשון.</p>}
    </section>
  )
}

// ---------- celebrations ----------
export interface Celebration { id: string; kind: 'ach' | 'quest' | 'week'; title: string; sub: string; xp: number; icon: string }
export function Celebrations({ items, onDone }: { items: Celebration[]; onDone: (id: string) => void }) {
  const cur = items[0]
  useEffect(() => {
    if (!cur) return
    const t = window.setTimeout(() => onDone(cur.id), cur.kind === 'ach' ? 3600 : 2600)
    return () => window.clearTimeout(t)
  }, [cur?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null
  return (
    <div className="celebrate-wrap" aria-live="polite">
      <div key={cur.id} className={`celebrate cel-${cur.kind}`}>
        <span className="cel-icon"><AchIcon name={cur.icon} size={24} /></span>
        <span className="cel-text">
          <span className="cel-kicker">{cur.kind === 'ach' ? 'הישג חדש' : cur.kind === 'week' ? 'אתגר השבוע הושלם' : 'משימה הושלמה'}</span>
          <b>{cur.title}</b>
          {cur.sub && <span className="cel-sub">{cur.sub}</span>}
        </span>
        <span className="cel-xp">+{cur.xp} XP</span>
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
  const rank = rankOf(tp)
  const acc = j.counters.dec ? Math.round((100 * j.counters.ok) / j.counters.dec) : null
  const weeks = weeklySeries(j)
  const maxDec = Math.max(1, ...weeks.map(w => w.dec))
  const stats = ideaStats(j)
  const mine = owned(j)
  return (
    <div className="profile">
      <section className="profile-hero">
        <PlayerAvatar avatar={j.look.avatar} pct={pct} size={84} />
        <div>
          <h1 className="page">{rank.title}</h1>
          <div className="sub">{lvl.level.title} · {game.xp} XP{lvl.next ? ` · עוד ${lvl.next.min - game.xp} XP לרמה הבאה` : ''}</div>
          <div className="rank-line">דרגת מיומנות: {rank.done}/{rank.total} נקודות יושבות{rank.next ? ` · הדרגה הבאה "${rank.next.title}" ב־${rank.next.min}` : ''}</div>
        </div>
      </section>

      <div className="profile-stats">
        <div><b>{streakOf(game)}</b><span>ימים ברצף</span></div>
        <div><b>{j.counters.lessons}</b><span>שיעורים</span></div>
        <div><b>{j.counters.dec}</b><span>החלטות</span></div>
        <div><b>{acc === null ? '—' : `${acc}%`}</b><span>דיוק באימון</span></div>
        <div><b>{rank.done}/{rank.total}</b><span>נקודות יושבות</span></div>
        <div><b>{j.counters.hands}</b><span>ידיים בשולחן</span></div>
      </div>
      <p className="profile-note">הדיוק כאן הוא דיוק בהחלטות האימון. הוא לא רווח בשולחן אמיתי, ולא מבטיח רווח. במשחק אמיתי יש גם מזל, וגם יריבים שמשחקים אחרת.</p>

      <h2 className="settings-h">דיוק לפי רעיון</h2>
      <div className="chart-bars">
        {IDEAS.map(idea => {
          const s = stats.find(x => x.idea === idea.id)!
          const m = masteryPct(tp, idea.id)
          return (
            <div key={idea.id} className="cb-row">
              <span className="cb-label">{idea.title}</span>
              <span className="cb-track" role="img" aria-label={`דיוק ${s.acc ?? 0}%, שליטה ${m}%`}>
                <span className="cb-acc" style={{ width: `${s.acc ?? 0}%` }} />
                <span className="cb-mastery" style={{ insetInlineStart: `${m}%` }} />
              </span>
              <span className="cb-val">{s.acc === null ? '—' : `${s.acc}%`}</span>
            </div>
          )
        })}
        <div className="cb-legend"><span><i className="lg-acc" />דיוק</span><span><i className="lg-m" />שליטה (נקודות שיושבות)</span></div>
      </div>

      <h2 className="settings-h">התקדמות לפי שבוע</h2>
      {weeks.every(w => w.dec === 0) ? <p className="profile-note chart-empty">הגרף מתחיל להתמלא מההחלטה הבאה שלך: כל שבוע יראה כמה החלטות קיבלת וכמה מהן היו נכונות.</p> : <>
      <div className="chart-weeks" role="img" aria-label="החלטות ודיוק לפי שבוע">
        {weeks.map((w, i) => (
          <div key={i} className="cw-col">
            <span className="cw-acc">{w.acc === null ? '' : `${w.acc}%`}</span>
            <span className="cw-bar"><span style={{ height: `${(100 * w.dec) / maxDec}%` }}><span className="cw-ok" style={{ height: w.dec ? `${(100 * w.ok) / w.dec}%` : 0 }} /></span></span>
            <span className="cw-label">{w.label}</span>
          </div>
        ))}
      </div>
      <div className="cb-legend"><span><i className="lg-dec" />החלטות</span><span><i className="lg-acc" />מתוכן נכונות</span></div>
      </>}

      <h2 className="settings-h">הישגים · {Object.keys(j.unlocked).length}/{ACHIEVEMENTS.length}</h2>
      <div className="ach-grid">
        {ACHIEVEMENTS.map(a => {
          const got = !!j.unlocked[a.id]
          return (
            <div key={a.id} className={`ach${got ? ' got' : ''}`}>
              <span className="ach-icon">{got ? <AchIcon name={a.icon} /> : <IconLock size={18} />}</span>
              <b>{a.title}</b>
              <span className="ach-desc">{a.desc}</span>
              <span className="ach-xp">{got ? `הושג · +${a.xp} XP` : `+${a.xp} XP`}</span>
            </div>
          )
        })}
      </div>

      <h2 className="settings-h">התאמה אישית</h2>
      <p className="profile-note">פריטים נפתחים מהישגים. הם משנים רק את המראה, לא את המשחק.</p>
      <div className="look-row">
        <span className="look-k">דמות</span>
        {(['spade', 'heart', 'diamond', 'club'] as Avatar[]).map(a => {
          const has = mine.avatar.includes(a)
          return <button key={a} className={`look-opt av${j.look.avatar === a ? ' on' : ''}`} disabled={!has} aria-pressed={j.look.avatar === a} onClick={() => onLook({ ...j.look, avatar: a })} title={has ? AVATAR_HE[a] : 'נעול'}>{has ? AVATAR_SYM[a] : <IconLock size={14} />}</button>
        })}
      </div>
      <div className="look-row">
        <span className="look-k">גב קלפים</span>
        {(['midnight', 'ruby', 'emerald', 'gold'] as CardBack[]).map(b => {
          const has = mine.cardBack.includes(b)
          return <button key={b} className={`look-opt cb cb-${b}${j.look.cardBack === b ? ' on' : ''}`} disabled={!has} aria-pressed={j.look.cardBack === b} onClick={() => onLook({ ...j.look, cardBack: b })} title={has ? CARDBACK_HE[b] : 'נעול'}>{!has && <IconLock size={14} />}</button>
        })}
      </div>
      <div className="look-row">
        <span className="look-k">שולחן</span>
        {(['emerald', 'navy', 'burgundy'] as Felt[]).map(f => {
          const has = mine.felt.includes(f)
          return <button key={f} className={`look-opt fe fe-${f}${j.look.felt === f ? ' on' : ''}`} disabled={!has} aria-pressed={j.look.felt === f} onClick={() => onLook({ ...j.look, felt: f })} title={has ? FELT_HE[f] : 'נעול'}>{!has && <IconLock size={14} />}</button>
        })}
      </div>
      <label className="toggle-row"><input type="checkbox" checked={j.sound} onChange={e => onSound(e.target.checked)} />{j.sound ? <IconSpeaker size={18} /> : <IconMute size={18} />}צלילים בשולחן ובשיעורים</label>

      <h2 className="settings-h">פעילות אחרונה</h2>
      {j.activity.length === 0 ? <p className="profile-note">עוד אין פעילות. השיעור הראשון מחכה במסלול.</p> : (
        <ul className="activity">
          {j.activity.slice(0, 10).map((a, i) => <li key={i}><span>{a.text}</span><time>{new Date(a.t).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</time></li>)}
        </ul>
      )}
    </div>
  )
}

// One line for the lesson review: when this spot-type comes back.
export function reviewNote(j: Journey, idea: IdeaId, type: string): string | null {
  const m = j.skills[skillKey(idea, type)]
  if (!m) return null
  const d = reviewAfter(m)
  return d === 0 ? 'הנקודה הזאת תחזור בחזרה המותאמת של היום' : d === 1 ? 'הנקודה הזאת תחזור לחזרה מחר' : `הנקודה הזאת תחזור לחזרה בעוד ${d} ימים`
}
