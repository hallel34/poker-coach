import { money, STAKE_LINE, gameDateLabel, recommendedStudyDay, STAKES, STAKE, SETTINGS, saveSettings, label, blindsLabel } from './stakes'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconPath, IconGift, IconTarget, IconCards, IconGrid, IconBolt, IconLock, IconCheck, IconChevron, IconBook, IconList, IconChecklist, IconSliders, IconPlay, IconTrophy, IconStar, IconFlame, IconHeart } from './Icons'
import type { CardT } from './poker'
import { RANK_HE, rankDisplay } from './poker'
import { IDEAS, ideaOf, spotTypesOfIdea } from './scenarios'
import { typesProgress, progressLabel } from './skills'
import type { IdeaId } from './scenarios'
import type { TrainerProgress } from './mastery'
import { loadTrainerProgress, saveTrainerProgress, masteryPct } from './mastery'
import type { GameState, PathNode } from './game'
import {
  PATH, nodeStates, nodeById, seedDoneFromMastery, emptyGame, loadGame, gameStored, saveGame,
  loseHeart, refillHearts, refreshHearts, awardCompletion, levelOf, todayKey, streakOf,
  EXAM_XP, TABLE_XP, FINISH_XP, currentNodeId, skippableIdea, skipIdea, recordLessonResult, clearSettledReinforcement, activeReinforcement,
} from './game'
import type { Level, Prefs } from './prefs'
import { loadPrefs, savePrefs, LEVEL_HE } from './prefs'
import { canSpeak } from './speech'
import Placement from './Placement'
import type { Journey } from './journey'
import { loadJourney, saveJourney, dailyOf, recordDaily, recordXp, answersBetween, recordAnswers, recordLesson, recordHand, recordExtraDecisions, newlyUnlocked, questProgress, weeklyChallenge, log, WEEK_XP, dueTypes } from './journey'
import type { Celebration } from './Journey'
import { ShopPage, CoinChip, StreakCalendar, PlayerHeader, GoalCard, DailyCard, CoachCard, QuestsCard, WeeklyCard, Celebrations, ProfilePage, achCelebration, reviewNote } from './Journey'
import { play, setSoundEnabled } from './sound'
import { IconUser, IconCalendar } from './Icons'
import { S } from './strings'
import { track, recentEvents, analyticsEnabled } from './analytics'
import { posthogConfigured, getConsent, setConsent, startPosthogIfAllowed, stopPosthog, getAnonId } from './posthog'
import type { TrackedEvent } from './analytics'
import { buildPathExam } from './exam'
import { earn, buy, applyFreezes, COINS } from './coins'
import { AccountCard, useCloudSync } from './Account'
import { streakUnit, N } from './hebrew'
import { BrandSheet, BrandLogo, BrandLoader, Bear } from './Brand'
import { Intro, introWanted } from './Motion'
import { dailySpot, DAILY_XP } from './daily'
// heavy screens load on first open (smaller first load)
const Table = lazy(() => import('./Table'))
const Lesson = lazy(() => import('./Lesson'))
import { GENTLE_LESSONS } from './scoring'
const Trainer = lazy(() => import('./Trainer'))
const DailyChallenge = lazy(() => import('./Trainer').then(m => ({ default: m.DailyChallenge })))
const Tools = { Quiz: lazy(() => import('./Tools').then(m => ({ default: m.Quiz }))), DayView: lazy(() => import('./Tools').then(m => ({ default: m.DayView }))),
  RangesPage: lazy(() => import('./Tools').then(m => ({ default: m.RangesPage }))), ChecklistPage: lazy(() => import('./Tools').then(m => ({ default: m.ChecklistPage }))),
  GlossaryPage: lazy(() => import('./Tools').then(m => ({ default: m.GlossaryPage }))), CheatSheetPage: lazy(() => import('./Tools').then(m => ({ default: m.CheatSheetPage }))),
  LessonsPage: lazy(() => import('./Tools').then(m => ({ default: m.LessonsPage }))) }

function ScreenLoading() { return <div className="screen-loading"><BrandLoader /></div> }


const LS_KEY = 'poker-coach-progress-v1'
export interface Progress { drills: Record<string, { score: number; total: number }> }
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
      <div className="mascot-row ob-hello">
        <Bear pose="wave" size={84} eager />
        <div>
          <div className="setup-title">ברוך הבא ל־PokerBear. כמה אתה משחק פוקר?</div>
          <div className="setup-sub">ככה נדע כמה להסביר, ומה אפשר לדלג.</div>
        </div>
      </div>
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
      <AccountCard />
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

function SetupCard({ onMore, onBack, onDone }: { onMore: () => void; onBack?: () => void; onDone: () => void }) {
  const [hidden, setHiddenState] = useState(SETTINGS.dismissedSetup)
  const setHidden = (v: boolean) => { setHiddenState(v); if (v) onDone() }
  if (hidden) return null
  // Picking a stake does not close the card: the next step ("add a game date" / "later")
  // waits for a tap (user test 2026-12-01: it vanished on its own). A different stake
  // reloads (amounts are scaled once, at load) and the card comes back with it selected.
  const pick = (id: typeof STAKES[number]['id']) => { if (id !== STAKE.id) saveSettings({ stakes: id }) }
  return (
    <div className="setup-card">
      <div className="ob-head">
        {onBack && <button className="link-btn ob-back" onClick={onBack} aria-label={S.onboarding.changeLevel}><IconChevron size={16} className="flip" />{S.onboarding.back}</button>}
        <StepDots n={2} of={2} />
      </div>
      <div className="setup-title">כמה עולה כניסה אצלכם?</div>
      <div className="setup-sub">כל הסכומים בשיעורים יותאמו למשחק שלך. אפשר לשנות אחר כך בהגדרות.</div>
      <ul className="setup-defs">
        <li><b>כניסה:</b> הסכום שמשלמים בתחילת הערב, ומקבלים תמורתו צ׳יפים.</li>
        <li><b>הימורי חובה:</b> שני סכומים קטנים ששני שחקנים חייבים לשים לפני שמחלקים קלפים, כדי שיהיה על מה לשחק.</li>
      </ul>
      <StakeChoices onPick={pick} />
      <div className="setup-foot">
        <button className="link-btn setup-date" onClick={() => { saveSettings({ dismissedSetup: true }, false); onMore() }}>להוסיף תאריך משחק</button>
        <button className="link-btn muted setup-later" onClick={() => { saveSettings({ dismissedSetup: true }, false); setHidden(true) }}>אחר כך</button>
      </div>
    </div>
  )
}

// ---------- home: continue card + the path ----------
type Tab = 'path' | 'drill' | 'table' | 'tools'
type ToolView = 'ranges' | 'glossary' | 'cheatsheet' | 'lessons' | 'checklist' | 'drill' | 'settings' | 'shop'


function PathHome({ game, trainerProgress, onNode, onTool, prefs, onPrefs, journey, onToday, onPlacement }: {
  journey: Journey
  onToday: () => void
  onPlacement: (idea: IdeaId) => void
  prefs: Prefs
  onPrefs: (p: Prefs) => void
  game: GameState
  trainerProgress: TrainerProgress
  onNode: (n: PathNode) => void
  onTool: (v: ToolView) => void
}) {
  // The home is just the path (Duolingo-style), plus a small row of stats. Everything
  // else — goal, daily challenge, coach, quests, weekly, skip-test — is one tap away on
  // the "today" screen (owner, 2026-12-01: "too much before the lessons").
  const [lockMsg, setLockMsg] = useState(false)
  const [setupDone, setSetupDone] = useState(SETTINGS.dismissedSetup)
  const hasHistory = game.doneNodes.length > 0 || game.xp > 0 || Object.keys(trainerProgress).length > 0 || Object.keys(journey.skills ?? {}).length > 0
  const onboarding = (prefs.level === null || !setupDone) && !hasHistory
  const [editLevel, setEditLevel] = useState(false)
  const states = nodeStates(game.doneNodes)
  const reinf = activeReinforcement(game, trainerProgress)
  const tapLocked = () => { setLockMsg(true); setTimeout(() => setLockMsg(false), 2600) }
  const ideaNodes = (id: IdeaId) => PATH.filter(n => n.kind === 'idea' && n.idea === id)
  // experienced players can test out of the current idea (not for beginners, not once started)
  const skip0 = skippableIdea(game.doneNodes, id => masteryPct(trainerProgress, id) >= 100)
  const skip = skip0 && prefs.level !== null && prefs.level !== 'new' ? skip0 : null
  const curRef = useRef<HTMLDivElement | null>(null)
  // bring the current lesson into view only if it is below the first screen (never during onboarding)
  useEffect(() => {
    const el = curRef.current
    if (!el || onboarding) return
    if (el.getBoundingClientRect().bottom > innerHeight - 90) el.scrollIntoView({ block: 'center' })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // a gentle zigzag: horizontal offset per position in the whole path
  const OFFS = [0, 44, 66, 44, 0, -44, -66, -44]
  let pos = 0
  const renderNode = (node: PathNode) => {
    const st0 = states[PATH.indexOf(node)]
    // the practice table is always open (it is also a tab). Before the path reaches it, it
    // shows as "open" even if a hand was already played — never a gold check among locks.
    const idx = PATH.indexOf(node), cur = states.indexOf('current')
    const ahead = cur >= 0 && idx > cur
    const playedEarly = node.kind === 'table' && ahead && st0 === 'done'
    const st = node.kind === 'table' && (st0 === 'locked' || playedEarly) ? 'open' : st0
    const open = () => (st === 'locked' ? tapLocked() : onNode(node))
    const off = OFFS[pos++ % OFFS.length]
    const isCur = st === 'current'
    return (
      <div key={node.id} ref={isCur ? curRef : undefined} className={`zz-node ${st}`} style={{ ['--zz-off' as string]: `${off}px` }}>
        {isCur && (
          <div className="zz-bubble">
            <span className="zz-title">{node.title}</span>
            <button className="big-btn continue-btn" onClick={open}><IconPlay size={15} />{game.doneNodes.length === 0 ? 'התחל' : 'המשך'}</button>
            {skip && node.idea === skip && (
              <div className="skip-card zz-skip">
                <span>כבר מכיר את "{ideaOf(skip).title}"?</span>
                <button className="link-btn skip-btn" onClick={() => onPlacement(skip)}>בדיקה קצרה ודילוג</button>
              </div>
            )}
          </div>
        )}
        <button className={`pnode ${st}`} aria-label={`${node.title}${st === 'done' ? ' — הושלם' : st === 'locked' ? ' — נעול' : ''}`} onClick={open}>
          {st === 'done' ? <IconCheck size={26} /> : st === 'locked' ? <IconLock size={22} /> : node.kind === 'table' ? <IconCards size={26} /> : node.kind === 'exam' ? <IconTrophy size={26} /> : <IconStar size={26} />}
          {reinf[node.id] && <span className="zz-flag" aria-label="כדאי לחזק" />}
        </button>
        {!isCur && (
          <span className="zz-label" aria-hidden="true">
            {node.title}
            <small>{st === 'done' ? 'הושלם' : st === 'open' ? (playedEarly ? 'שיחקת · פתוח תמיד' : 'פתוח תמיד') : st === 'locked' ? 'נעול' : ''}</small>
          </span>
        )}
        {isCur && onboardingCard}
      </div>
    )
  }
  // new players: the two short questions sit right under the first lesson's start button (T3:
  // the first lesson is one tap away and stays on the first screen)
  const onboardingCard = onboarding ? (
    <div className="zz-onboarding">
      {prefs.level === null || editLevel
        ? <LevelCard value={prefs.level} onPick={l => {
            setEditLevel(false); track('onboarding_level', { level: l }); onPrefs({ ...prefs, level: l })
            // "never played": no stake question — the reference game (₪50, ₪0.50/₪1) until changed in settings
            if (l === 'new') { if (STAKE.id !== 's50') saveSettings({ stakes: 's50', dismissedSetup: true }); else { saveSettings({ dismissedSetup: true }, false); setSetupDone(true) } }
          }} />
        : <SetupCard onMore={() => onTool('settings')} onBack={() => setEditLevel(true)} onDone={() => setSetupDone(true)} />}
    </div>
  ) : null
  const qs = questProgress(journey)
  const questsLeft = qs.filter(q => !q.done).length
  return (
    <>
      <h1 className="sr-only">PokerBear — המסלול שלך</h1>
      <HomeStats game={game} questsLeft={questsLeft} onToday={onboarding ? undefined : onToday} />
      <ConsentCard />
      {lockMsg && <div className="lock-msg" role="status">השיעור הזה נפתח אחרי שמסיימים את השיעור שלפניו.</div>}
      <div className="zz-path">
        {IDEAS.map(idea => (
          <section key={idea.id} className="zz-section" data-idea={idea.id}>
            <div className="zz-banner"><span className="zz-letter" aria-hidden="true">{idea.letter}</span><span className="zz-bt"><span>{idea.title}</span><small className="zz-sub">{progressLabel(typesProgress(trainerProgress, idea.id, spotTypesOfIdea(idea.id)))}</small></span></div>
            {ideaNodes(idea.id).map(renderNode)}
          </section>
        ))}
        <section className="zz-section final">
          <div className="zz-banner"><span className="zz-letter" aria-hidden="true"><IconTrophy size={18} /></span><span>הגמר — מוכן לערב המשחק</span></div>
          {PATH.filter(n => n.kind !== 'idea').map(renderNode)}
        </section>
      </div>
    </>
  )
}

// the small row on top of the path: streak (opens the month), hearts, today's tasks
function HomeStats({ game, questsLeft, onToday }: { game: GameState; questsLeft: number; onToday?: () => void }) {
  const streak = streakOf(game)
  const [cal, setCal] = useState(false)
  return (
    <div className="home-stats-row">
      {cal && <StreakCalendar days={[...game.lessonDays, ...(game.frozenDays ?? [])]} streak={streak} onClose={() => setCal(false)} />}
      <button className={`hs-pill streak-btn${streak > 0 ? ' hot' : ''}`} onClick={() => setCal(true)} aria-haspopup="dialog" aria-label={`${streak} ${streakUnit(streak)} — לוח החודש`}>
        <IconFlame size={20} className="ic-flame" /><b>{streak}</b><span className="stat-sub sr-only">{streakUnit(streak)}</span>
      </button>
      <span className="hs-pill hearts" aria-label={N.heart(game.hearts)}><IconHeart size={20} className="ic-heart" /><b>{game.hearts}</b></span>
      <span className="hs-pill xp"><IconBolt size={20} className="ic-xp" /><b>{game.xp} XP</b></span>
      {onToday && (
        <button className="hs-pill today-btn" onClick={onToday} aria-label={questsLeft ? `היום שלי — ${questsLeft === 1 ? 'משימה אחת פתוחה' : `${questsLeft} משימות פתוחות`}` : 'היום שלי'}>
          <IconGift size={20} /><span className="hs-label">היום</span>{questsLeft > 0 && <span className="hs-badge">{questsLeft}</span>}
        </button>
      )}
    </div>
  )
}

// "today": everything that used to sit on the home (goal, daily challenge, coach,
// quests, weekly, the player card). The skip-test stays on the path, under the start button.
function TodayPage({ game, trainerProgress, prefs, onPrefs, journey, onProfile, onDrill, onDaily }: {
  game: GameState; trainerProgress: TrainerProgress; prefs: Prefs; onPrefs: (p: Prefs) => void; journey: Journey
  onProfile: () => void; onDrill: (idea: IdeaId) => void; onDaily: () => void
}) {
  const reinf = activeReinforcement(game, trainerProgress)
  return (
    <div className="today">
      <h1 className="page">היום שלי</h1>
      <PlayerHeader game={game} tp={trainerProgress} j={journey} onProfile={onProfile} />
      <GoalCard j={journey} goal={prefs.dailyGoal} onGoal={g => onPrefs({ ...prefs, dailyGoal: g })} />
      <DailyCard j={journey} onOpen={onDaily} />
      <QuestsCard j={journey} />
      <CoachCard j={journey} onDrill={onDrill} flagged={[...new Set(PATH.filter(n => reinf[n.id] && n.idea).map(n => n.idea!))]} />
      <WeeklyCard j={journey} onDrill={onDrill} onShare={() => ({ kind: 'week', ideaTitle: ideaOf(weeklyChallenge(journey).idea).title, xp: game.xp, streak: streakOf(game) })} />
    </div>
  )
}

function ToolsPage({ onTool }: { onTool: (v: ToolView) => void }) {
  const tools: { v: ToolView; title: string; sub: string; icon: ReactNode }[] = [
    { v: 'ranges', title: 'טבלת טווחים', sub: 'אילו ידיים פותחים מכל מקום בשולחן', icon: <IconGrid /> },
    { v: 'glossary', title: 'מילון בקטנה', sub: 'כל מונח במשפט אחד פשוט', icon: <IconBook /> },
    { v: 'cheatsheet', title: 'דף עזר: המתמטיקה של פוקר', sub: 'אילו ידיים, כלל 2–4, סוגי שחקנים, מחיר מול סיכוי', icon: <IconTarget /> },
    { v: 'checklist', title: 'צ׳קליסט לערב המשחק', sub: 'כללי הזהב וההחלטות לפני שמתיישבים', icon: <IconChecklist /> },
    { v: 'lessons', title: 'השיעורים המלאים', sub: 'ההסברים המלאים מאחורי כל רעיון', icon: <IconList /> },
    { v: 'shop', title: 'החנות', sub: 'מה אפשר לקנות בצ׳יפים של PokerBear', icon: <IconGift /> },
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
        {/* brief task 6: the owner's companion app for running the home game (chip count + settle-up). Opens outside the app. */}
        <a className="tool-btn tool-ext" href="https://pokernash.surge.sh" target="_blank" rel="noopener noreferrer">
          <span className="tool-ic"><IconCards /></span>
          <span className="tool-text"><span className="tool-title">{S.tools.nashTitle}</span><span className="tool-sub">{S.tools.nashSub}</span></span>
          <span className="tool-ext-tag" aria-hidden="true">↗</span>
          <span className="sr-only">{S.tools.opensOutside}</span>
        </a>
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
type View = { kind: 'path' } | { kind: 'lesson'; nodeId: string } | { kind: 'lessons' } | { kind: 'day'; n: number } | { kind: 'table' } | { kind: 'exam' } | { kind: 'ranges' } | { kind: 'checklist' } | { kind: 'glossary' } | { kind: 'cheatsheet' } | { kind: 'drill' } | { kind: 'drillIdea'; idea: IdeaId; focus?: string[] } | { kind: 'profile' } | { kind: 'settings' } | { kind: 'tools' } | { kind: 'placement'; idea: IdeaId } | { kind: 'daily' } | { kind: 'shop' } | { kind: 'today' }

export default function App() {
  if (typeof location !== 'undefined' && location.hash === '#brand') return <BrandSheet />
  return <PokioApp />
}

function PokioApp() {
  useCloudSync()
  const [intro, setIntro] = useState(introWanted)
  const [view, setView] = useState<View>({ kind: 'path' })
  // Android / browser back: every inner screen adds one history entry; back
  // goes one level up (backOf). Root tabs leave the app as usual.
  const pushed = useRef(0)
  const fromPop = useRef(false)
  const skipPop = useRef(0)
  const isRoot = (k: View['kind']) => k === 'path' || k === 'drill' || k === 'table' || k === 'tools'
  const backOf = (v: View): View => v.kind === 'day' ? { kind: 'lessons' }
    : v.kind === 'drillIdea' ? { kind: 'drill' }
      : v.kind === 'daily' ? { kind: 'today' }
      : v.kind === 'lesson' || v.kind === 'exam' || v.kind === 'placement' || v.kind === 'profile' || v.kind === 'today' ? { kind: 'path' }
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
  void rec

  // XP earned per day (daily goal): every XP gain, whatever its source, is added to today
  const seenXp = useRef(game.xp)
  useEffect(() => {
    const gain = game.xp - seenXp.current
    seenXp.current = game.xp
    if (gain > 0) updateJourney(j => recordXp({ ...j, wallet: earn(j.wallet, COINS.perXp * gain) }, gain))
  }, [game.xp]) // eslint-disable-line react-hooks/exhaustive-deps
  // streak freeze: on open, held freezes cover missed days so the streak survives (stage א)
  useEffect(() => {
    const r = applyFreezes(journey.wallet, [...game.lessonDays, ...(game.frozenDays ?? [])], new Date())
    if (!r.frozen.length) return
    updateGame(g => ({ ...g, frozenDays: [...(g.frozenDays ?? []), ...r.frozen].slice(-60) }))
    updateJourney(j => ({ ...j, wallet: { ...j.wallet, freezes: r.wallet.freezes } }))
    setCelebs(c => [...c, { id: `freeze:${r.frozen.join(',')}`, kind: 'quest', title: 'הקפאת רצף נוצלה', sub: r.frozen.length === 1 ? 'פספסת יום אחד — הרצף נשמר' : `פספסת ${r.frozen.length} ימים — הרצף נשמר`, xp: 0, icon: 'flame' }])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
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
    updateJourney(j => {
      const answers = answersBetween(prev, p, j)
      const next = recordAnswers(j, answers, new Date(), checkOnly)
      return checkOnly ? next : { ...next, wallet: earn(next.wallet, COINS.perCorrect * answers.filter(a => a.ok).length) }
    })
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

  const lessonStartXp = useRef(0) // level-up check for the share card
  const openNode = (node: PathNode) => {
    lessonStartXp.current = game.xp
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
        onRefillHearts={(n?: number) => updateGame(g => refillHearts(g, new Date(), n))}
        gentleSizing={prefs.level === 'new' && PATH.filter(n => n.kind === 'idea').indexOf(node) < GENTLE_LESSONS}
        onUntypedDecisions={(dec, ok) => updateJourney(j => { const n = recordExtraDecisions(j, dec, ok); return { ...n, wallet: earn(n.wallet, COINS.perCorrect * ok) } })}
        onComplete={(gain, r) => { track('lesson_complete', { node: node.id, idea: node.idea, correct: r.correct, decisions: r.decisions }); updateGame(g => recordLessonResult(awardCompletion(g, node.id, gain), node.id, r.correct, r.decisions, r.missedTypes)); updateJourney(j => recordLesson(j, `${ideaOf(node.idea!).title} · ${node.title}`, r.correct, r.decisions)) }}
        reviewNote={type => reviewNote(journey, node.idea!, type)}
        onShare={() => {
          const st = streakOf(game)
          const leveled = levelOf(game.xp).level.title !== levelOf(lessonStartXp.current).level.title
          return leveled ? { kind: 'level', levelTitle: levelOf(game.xp).level.title, xp: game.xp, streak: st }
            : (st === 7 || st === 30) && (journey.days[todayKey()]?.lessons ?? 0) === 1 ? { kind: 'streak', xp: game.xp, streak: st }
              : { kind: 'lesson', lessonTitle: node.title, ideaTitle: ideaOf(node.idea!).title, xp: game.xp, streak: st }
        }}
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

  const tab: Tab = view.kind === 'path' || view.kind === 'exam' || view.kind === 'placement' || view.kind === 'profile' || view.kind === 'daily' || view.kind === 'today' ? 'path'
    : view.kind === 'drill' || view.kind === 'drillIdea' ? 'drill'
      : view.kind === 'table' ? 'table' : 'tools'
  const atRoot = isRoot(view.kind)
  const toPath = view.kind === 'exam' || view.kind === 'placement' || view.kind === 'profile' || view.kind === 'daily' || view.kind === 'today'
  const backTo: View = view.kind === 'day' ? { kind: 'lessons' } : view.kind === 'daily' ? { kind: 'today' } : toPath ? { kind: 'path' } : { kind: 'tools' }
  const backLabel = view.kind === 'day' ? 'השיעורים המלאים' : view.kind === 'daily' ? 'היום שלי' : toPath ? 'המסלול' : 'כלים'

  return (
    <main className={`app${view.kind === 'path' || view.kind === 'profile' ? ' wide' : ''}`}>
      {intro && <Intro onDone={() => setIntro(false)} />}
      <header className="topbar">
        <div className="logo">
          <BrandLogo size={40} />
          <span className="logo-stake">{STAKE_LINE()}</span>
        </div>
        <div className="topbar-end">
          {gameDateLabel() && <div className="chip-badge">המשחק: {gameDateLabel()}</div>}
          <CoinChip coins={journey.wallet.coins} onClick={() => setView({ kind: 'shop' })} />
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
          game={game}
          trainerProgress={trainerProgress}
          onNode={openNode}
          onTool={v => setView({ kind: v })}
          journey={journey}
          onToday={() => setView({ kind: 'today' })}
          onPlacement={idea => setView({ kind: 'placement', idea })}
        />
      )}
      {view.kind === 'today' && (
        <TodayPage game={game} trainerProgress={trainerProgress} prefs={prefs} onPrefs={updatePrefs} journey={journey}
          onProfile={() => setView({ kind: 'profile' })}
          onDrill={idea => setView({ kind: 'drillIdea', idea, focus: dueTypes(journey, idea) })}
          onDaily={() => setView({ kind: 'daily' })} />
      )}
      {view.kind === 'profile' && (
        <ProfilePage game={game} tp={trainerProgress} j={journey}
          onLook={look => updateJourney(j => ({ ...j, look }))}
          onSound={on => updateJourney(j => ({ ...j, sound: on }))} />
      )}
      {view.kind === 'tools' && <ToolsPage onTool={v => { track('tool_open', { tool: v }); setView({ kind: v }) }} />}

      {view.kind === 'lessons' && <Suspense fallback={<ScreenLoading />}><Tools.LessonsPage progress={progress} rec={rec} onDay={n => setView({ kind: 'day', n })} /></Suspense>}

      {view.kind === 'day' && <Suspense fallback={<ScreenLoading />}><Tools.DayView n={view.n} progress={progress} save={save} /></Suspense>}
      {view.kind === 'table' && (<><h1 className="page">שולחן אימון</h1><Suspense fallback={<ScreenLoading />}><Table returning={journey.counters.hands > 0} onHandDone={() => { completeNodeOnce('table', TABLE_XP); updateJourney(j => { const n = recordHand(j); return { ...n, wallet: earn(n.wallet, COINS.perHand) } }) }} sound={{ on: journey.sound, toggle: () => updateJourney(j => ({ ...j, sound: !j.sound })) }} /></Suspense></>)}
      {view.kind === 'exam' && (
        <>
          <h1 className="page">מבחן מסכם</h1>
          <div className="sub">15 מצבים מהשולחן, 3 מכל רעיון. סיום המבחן משלים את השלב במפה.</div>
          <div className="drill">
            <h3>המבחן</h3>
            <Suspense fallback={<ScreenLoading />}><Tools.Quiz makeQuestions={() => buildPathExam()} onDone={() => completeNodeOnce('exam', EXAM_XP)} cta="לסיום" /></Suspense>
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
                    <div className="s">{idea.dayLabel} · {pct}% מהנקודות יושבות</div>
                  </div>
                </button>
              )
            })}
          </div>
        </>
      )}
      {view.kind === 'daily' && (() => {
        const spot = dailySpot(todayKey())
        return (
          <Suspense fallback={<ScreenLoading />}>
            <DailyChallenge key={spot.id} spot={spot} idea={ideaOf(spot.idea)} done={dailyOf(journey).done}
              onAnswer={ok => {
                const r = recordDaily(journey, ok)
                updateJourney(() => r.j)
                if (r.first) { updateGame(g => ({ ...g, xp: g.xp + DAILY_XP })); play('correct') }
              }}
              onExit={() => setView({ kind: 'today' })} />
          </Suspense>
        )
      })()}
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
      {view.kind === 'ranges' && <Suspense fallback={<ScreenLoading />}><Tools.RangesPage /></Suspense>}
      {view.kind === 'checklist' && <Suspense fallback={<ScreenLoading />}><Tools.ChecklistPage /></Suspense>}
      {view.kind === 'glossary' && <Suspense fallback={<ScreenLoading />}><Tools.GlossaryPage /></Suspense>}
      {view.kind === 'cheatsheet' && <Suspense fallback={<ScreenLoading />}><Tools.CheatSheetPage /></Suspense>}
      {view.kind === 'settings' && <SettingsPage prefs={prefs} onPrefs={updatePrefs} />}
      {view.kind === 'shop' && <ShopPage j={journey} onBuy={id => updateJourney(j => { const r = buy(j.wallet, id); return r.ok ? { ...j, wallet: r.wallet } : j })} onWear={look => updateJourney(j => ({ ...j, look }))} />}
      {view.kind === 'placement' && (
        <Placement
          key={view.idea}
          idea={ideaOf(view.idea)}
          progress={trainerProgress}
          onSave={p => saveTrainer(p)}
          onPass={(right, total) => { updateGame(g => skipIdea(g, view.idea)); updateJourney(j => recordLesson(j, `בדיקה ודילוג: ${ideaOf(view.idea).title}`, right, total)) }}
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
  const [shareUrls, setShareUrls] = useState<string[]>([])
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
      <button className="dbg-share-btn" onClick={async () => {
        // dev check (brief task 1): render the share card for every kind
        const { shareCardBlob } = await import('./share')
        const kinds = [
          { kind: 'lesson', lessonTitle: 'שיעור 2', ideaTitle: 'לא כל יד משחקים', xp: 140, streak: 3 },
          { kind: 'streak', xp: 520, streak: 7 },
          { kind: 'week', ideaTitle: 'מתי שווה לשלם על הקלף הבא', xp: 800, streak: 12 },
          { kind: 'level', levelTitle: 'שחקן חושב', xp: 1000, streak: 30 },
        ] as const
        const urls = await Promise.all(kinds.map(async k => URL.createObjectURL(await shareCardBlob({ ...k }))))
        setShareUrls(urls)
      }}>share cards</button>
      {shareUrls.length > 0 && <div className="dbg-share">{shareUrls.map(u => <img key={u} src={u} alt="share card" />)}</div>}
      <ol>{events.slice().reverse().map((e, i) => <li key={i}><code>{new Date(e.t).toLocaleTimeString('en-GB')}</code> <b>{e.name}</b> {JSON.stringify(e.props)}</li>)}</ol>
    </div>
  )
}
