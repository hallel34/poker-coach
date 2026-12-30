import { IN_APP } from './appMode'
import { Sep } from './Stat'
import { money, STAKE_LINE, gameDateLabel, recommendedStudyDay, STAKES, STAKE, SETTINGS, saveSettings, label, blindsLabel } from './stakes'
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useDismiss, takeOrphans } from './useDismiss'
import { lazyRetry, lastError, clearLastError, noteView, takeResumeView } from './safeLoad'
import { clearBackup, storageStatus, statusLine, exportCode, readCode, importCode, offerDue, offerDone, type StorageStatus } from './backup'
import { ErrorBoundary } from './ErrorBoundary'
import type { ReactNode } from 'react'
import { IconPath, IconGift, IconTarget, IconCards, IconGrid, IconBolt, IconLock, IconCheck, IconChevron, IconBook, IconList, IconChecklist, IconSliders, IconPlay, IconTrophy, IconStar, IconFlame, IconHeart } from './Icons'
import type { CardT } from './poker'
import { RANK_HE, rankDisplay } from './poker'
import { IDEAS, ideaOf, spotTypesOfIdea } from './scenarios'
import { typesProgress, progressLabel, backLabel, settledLine } from './skills'
import type { IdeaId } from './scenarios'
import type { TrainerProgress } from './mastery'
import { loadTrainerProgress, saveTrainerProgress, masteryPct, settleIdea, personalFocus, onTheWay } from './mastery'
import type { GameState, PathNode } from './game'
import {
  PATH, nodeStates, nodeById, ideaStarted, seedDoneFromMastery, emptyGame, loadGame, gameStored, saveGame,
  loseHeart, refillHearts, refreshHearts, minutesToNextHeart, MAX_HEARTS, awardCompletion, levelOf, todayKey, streakOf,
  EXAM_XP, TABLE_XP, FINISH_XP, CHESTS, CHALLENGE_HANDS, CHALLENGE_XP, REVIEW_AFTER_UNITS, chestState, challengeState, unitDone, markExtra, currentNodeId, skippableIdea, skipIdea, recordLessonResult, clearSettledReinforcement, activeReinforcement,
} from './game'
import type { Level, Prefs, DailyGoal } from './prefs'
import { loadPrefs, savePrefs, LEVEL_HE, TIME_GOALS, DEFAULT_GOAL } from './prefs'
import { canSpeak } from './speech'
import type { Journey } from './journey'
import { prizeChips, addTrophy, loadJourney, saveJourney, dailyOf, recordDaily, recordXp, answersBetween, recordAnswers, recordLesson, recordHand, recordExtraDecisions, newlyUnlocked, questProgress, goalProgress, GOAL_HE, weeklyChallenge, log, WEEK_XP, dueTypes } from './journey'
import type { Celebration } from './Journey'
import { ShopPage, CoinChip, StreakCalendar, PlayerHeader, GoalCard, DailyCard, CoachCard, QuestsCard, WeeklyCard, Celebrations, ProfilePage, achCelebration, reviewNote } from './Journey'
import { play, setSoundEnabled } from './sound'
import { IconUser, IconCalendar, IconChest, IconRepeat, IconJump, IconExternal, IconSpeaker, IconMute, IconClose } from './Icons'
import { S } from './strings'
import { track, recentEvents, analyticsEnabled } from './analytics'
import { posthogConfigured, getConsent, setConsent, startPosthogIfAllowed, stopPosthog, getAnonId } from './posthog'
import type { TrackedEvent } from './analytics'
import { buildPathExam } from './exam'
import { earn, buy, applyFreezes, freezeForStreak, COINS, PASS_ACCURACY, chipsNote } from './coins'
import type { ChipNote } from './coins'
import { AccountCard, useCloudSync } from './Account'
import { cloudConfigured } from './cloud'
import { streakUnit, N, kv } from './hebrew'
import { BrandSheet, BrandLogo, Bear } from './Brand'
import { Intro, introWanted } from './Motion'
import { dailySpot, DAILY_XP } from './daily'
// heavy screens load on first open (smaller first load)
const Table = lazy(() => lazyRetry(() => import('./Table'), 'Table'))
const Lesson = lazy(() => lazyRetry(() => import('./Lesson'), 'Lesson'))
const ExerciseLesson = lazy(() => lazyRetry(() => import('./exercises/ExerciseLesson'), 'ExerciseLesson'))
const RuleLesson = lazy(() => lazyRetry(() => import('./content/RuleLesson'), 'RuleLesson'))
const RulesPath = lazy(() => lazyRetry(() => import('./content/RulesPath'), 'RulesPath'))
import { ready as seasonReady } from './arena/season'
import type { CupId } from './arena/cup'
import type { ArenaView } from './arena/Arena'
import { reducedMotion } from './motion'
import { haptic } from './haptics'
import { askPermission, scheduleReminder } from './reminders'
import { GENTLE_LESSONS } from './scoring'
import { useInLesson } from './lessonGate'
const Trainer = lazy(() => lazyRetry(() => import('./Trainer'), 'Trainer'))
const Friday = lazy(() => lazyRetry(() => import('./friday/Friday'), 'Friday'))
const Arena = lazy(() => lazyRetry(() => import('./arena/Arena'), 'Arena'))
const SpeedRound = lazy(() => lazyRetry(() => import('./exercises/SpeedRound'), 'SpeedRound'))
const MyGame = lazy(() => lazyRetry(() => import('./pro/MyGame'), 'MyGame'))
const HandPage = lazy(() => lazyRetry(() => import('./pro/HandPage'), 'HandPage'))
const Lab = lazy(() => lazyRetry(() => import('./pro/Lab'), 'Lab'))
const LeagueCard = lazy(() => lazyRetry(() => import('./League'), 'League'))
const FridayBanner = lazy(() => lazyRetry(() => import('./friday/Friday'), 'Friday').then(m => ({ default: m.FridayBanner })))
// a Friday group link (#g=…) opens the Friday screen
const groupLinkOpened = () => typeof location !== 'undefined' && /[#&]g=/.test(location.hash)
const Placement = lazy(() => lazyRetry(() => import('./Placement'), 'Placement'))
const DailyChallenge = lazy(() => lazyRetry(() => import('./Trainer'), 'Trainer').then(m => ({ default: m.DailyChallenge })))
const Tools = { Quiz: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.Quiz }))), DayView: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.DayView }))),
  RangesPage: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.RangesPage }))), ChecklistPage: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.ChecklistPage }))),
  GlossaryPage: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.GlossaryPage }))), CheatSheetPage: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.CheatSheetPage }))),
  LessonsPage: lazy(() => lazyRetry(() => import('./Tools'), 'Tools').then(m => ({ default: m.LessonsPage }))) }

// round 6 (item 13): a skeleton of the screen instead of a "טוען…" line, and the heavy screens
// (table, tools, lessons) are fetched in the background once the first screen is up
function ScreenLoading() {
  return (
    <div className="screen-loading skel" role="status" aria-label="המסך נטען">
      <span className="skel-b w60" /><span className="skel-b w90" /><span className="skel-b tall" /><span className="skel-b w75" /><span className="skel-b w40" />
    </div>
  )
}
let warmed = false
function warmScreens() {
  if (warmed) return; warmed = true
  const go = () => { const quiet = () => { /* a failed preload is retried when the screen opens (safeLoad.ts) */ }; import('./Table').catch(quiet); import('./Tools').catch(quiet); import('./exercises/ExerciseLesson').catch(quiet); import('./content/RulesPath').catch(quiet) }
  const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
  if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 2500 }); else window.setTimeout(go, 1500)
}


const LS_KEY = 'poker-coach-progress-v1'
export interface Progress { drills: Record<string, { score: number; total: number }> }
function loadProgress(): Progress {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '{"drills":{}}') } catch { return { drills: {} } }
}

export function CardView({ c }: { c: CardT }) {
  const red = c.s === 'h' || c.s === 'd'
  const sym = { s: '♠', h: '♥', d: '♦', c: '♣' }[c.s]
  // round 12 (item 5): a real space after each card, so two cards never read as one word
  return <><span className={`pcard${red ? ' red' : ''}`} role="img" aria-label={cardName(c)}><span aria-hidden="true">{rankDisplay(c.r)}</span>{' '}<span aria-hidden="true">{sym}</span></span><Sep t=" " /></>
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
          {' '}<span>הימורי חובה {blindsLabel(s)}</span>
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
          {' '}<span>{LEVEL_HE[l].sub}</span>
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
      {' '}<span className="ob-step">{S.onboarding.step(n, of)}</span>
    </div>
  )
}
function LevelCard({ onPick, value = null, goal, onGoal }: { onPick: (l: Level) => void; value?: Level | null; goal: DailyGoal; onGoal: (g: DailyGoal) => void }) {
  return (
    <div className="setup-card level-card">
      <StepDots n={1} of={2} />
      {' '}<div className="mascot-row ob-hello">
        <Bear pose="wave" size={84} eager />
        {' '}<div>
          <div className="setup-title">ברוך הבא ל־PokerBear. כמה אתה משחק פוקר?</div>
          {' '}<div className="setup-sub">ככה נדע כמה להסביר, ומה אפשר לדלג.</div>
        </div>
      </div>
      {/* the daily goal, by time (stage 6): preselected "רגיל", one tap to change */}
      <div className="ob-goal" role="radiogroup" aria-label="כמה זמן ביום?">
        <span className="ob-goal-q">כמה זמן ביום?</span>
        {' '}{TIME_GOALS.map(g => (
          <button key={g} type="button" role="radio" aria-checked={goal === g} className={`goal-chip${goal === g ? ' on' : ''}`} onClick={() => onGoal(g)}>
            <b>{g === 'easy' ? 'קל' : g === 'regular' ? 'רגיל' : 'רציני'}</b><Sep t=" · " /><span>{g === 'easy' ? '5 דק׳' : g === 'regular' ? '10 דק׳' : '20 דק׳'}</span>
          </button>
        ))}
      </div>
      {' '}<LevelChoices value={value} onPick={onPick} />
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
      {' '}<input ref={picker} type="date" className="date-native" tabIndex={-1} aria-hidden="true" value={value ?? ''}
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
      {' '}<p className="hc-sub">{S.consent.body}</p>
      {' '}<div className="consent-actions">
        <button className="big-btn" onClick={() => answer('yes')}>{S.consent.yes}</button>
        {' '}<button className="big-btn secondary" onClick={() => answer('no')}>{S.consent.no}</button>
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
        {' '}<span>{S.consent.setting}</span>
      </label>
      {' '}<div className="anon-id-box">
        <div className="aid-title">{S.consent.idTitle}</div>
        {' '}{id ? (
          <>
            <div className="aid-row"><code id="anon-id" dir="ltr">{id}</code><button className="big-btn secondary aid-copy" onClick={copy}>{copied ? S.consent.copied : S.consent.copy}</button></div>
            {' '}<div className="aid-help">{S.consent.idHelp}</div>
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
      <h1 className="page">הגדרות</h1>
      {' '}<AccountCard />
      {' '}<h3 className="settings-h">כמה אתה משחק?</h3>
      {' '}<LevelChoices value={prefs.level} onPick={l => { track('onboarding_level', { level: l }); onPrefs({ ...prefs, level: l }) }} />
      {' '}<label className="toggle-row">
        <input type="checkbox" checked={prefs.showOdds !== false} onChange={e => onPrefs({ ...prefs, showOdds: e.target.checked })} />
        {' '}<span>להציג אחוזים: כמה צריך לנצח, וסיכויי הניצחון בסוף היד</span>
      </label>
      {' '}<div className="toggle-row reminder-row">
        <label><input type="checkbox" checked={!!prefs.reminder} onChange={async e => { if (e.target.checked) { const ok = await askPermission(); onPrefs({ ...prefs, reminder: ok ? (prefs.reminder ?? '20:00') : null }) } else onPrefs({ ...prefs, reminder: null }) }} />
        {' '}<span>תזכורת יומית מהדוב</span></label>
        {' '}{prefs.reminder && <input type="time" className="acc-input reminder-time" value={prefs.reminder} onChange={e => onPrefs({ ...prefs, reminder: e.target.value || '20:00' })} aria-label="שעת התזכורת" />}
      </div>
      {' '}<label className="toggle-row">
        <input type="checkbox" checked={prefs.botSpeed === 'fast'} onChange={e => onPrefs({ ...prefs, botSpeed: e.target.checked ? 'fast' : 'normal' })} />
        {' '}<span>מהירות בוטים בשולחן: מהיר (בלי זמן חשיבה)</span>
      </label>
      {' '}<label className="toggle-row">
        <input type="checkbox" checked={prefs.tapOnly === true} onChange={e => onPrefs({ ...prefs, tapOnly: e.target.checked })} />
        {' '}<span>תרגילים בהקשה בלבד, בלי גרירה והחלקה (מופעל לבד כשהמכשיר מבקש פחות תנועה)</span>
      </label>
      {' '}{canSpeak() && (
        <label className="toggle-row">
          <input type="checkbox" checked={prefs.autoSpeak} onChange={e => onPrefs({ ...prefs, autoSpeak: e.target.checked })} />
          {' '}<span>להקריא בקול כל מצב בשיעור</span>
        </label>
      )}
      {' '}<ConsentSetting />
      {' '}<div className="sub">כל הסכומים בשיעורים יותאמו לגובה המשחק שלך. ההחלטות והאחוזים זהים בכל הרמות.</div>
      {' '}<h3 className="settings-h">כמה עולה כניסה אצלכם?</h3>
      {' '}<StakeChoices onPick={pick} />
      {' '}<h3 className="settings-h">מתי המשחק הבא?</h3>
      {' '}<div className="sub">לא חובה. עם תאריך, המפה מסמנת איזה שיעור מתאים להיום, והצ׳קליסט מוכן לערב עצמו.</div>
      {' '}<div className="date-row">
        <DateField value={SETTINGS.gameDate} onSave={iso => saveSettings({ gameDate: iso, dismissedSetup: true })} />
        {' '}{SETTINGS.gameDate && <button className="link-btn" onClick={() => saveSettings({ gameDate: null })}>בלי תאריך</button>}
      </div>
      {' '}<ProgressBackup />
      {' '}<ResetProgress />
      {' '}<LastErrorBox />
    </div>
  )
}

// Round 14 (P0 item 2): progress opened at 0 in the test browsers three rounds running. The settings
// say when the progress was last saved, whether the browser keeps the storage, and which build runs —
// so a wipe (saved long ago / not kept) can be told from a read that failed. And a backup code: the
// whole progress as one line of text, to keep or to move to another phone. Nothing leaves the device.
// Final round (P0): the browser would not promise to keep this site's storage — offer the backup code once
function PersistOffer() {
  const [due, setDue] = useState(offerDue)
  const [code, setCode] = useState('')
  useEffect(() => { const on = () => setDue(offerDue()); window.addEventListener('pb-persist-offer', on); return () => window.removeEventListener('pb-persist-offer', on) }, [])
  if (!due) return null
  const copy = async () => { const c = exportCode(); setCode(c); offerDone(); try { await navigator.clipboard.writeText(c) } catch { /* shown to copy by hand */ } }
  return (
    <section className="persist-offer card" role="region" aria-labelledby="persist-offer-h">
      <h3 id="persist-offer-h" className="settings-h">שומרים את ההתקדמות בצד</h3>
      {' '}<p className="sub">הדפדפן לא הבטיח לשמור את ההתקדמות במכשיר הזה. קוד גיבוי אחד, בהודעה לעצמך, מחזיר הכול גם אם משהו יימחק.</p>
      {code
        ? <>{' '}<textarea className="backup-code" readOnly value={code} rows={3} aria-label="קוד הגיבוי" onFocus={e => e.currentTarget.select()} />{' '}<button type="button" className="big-btn secondary persist-offer-close" onClick={() => setDue(false)}>סיימתי</button></>
        : <>{' '}<button type="button" className="big-btn persist-offer-copy" onClick={() => { void copy() }}>העתק קוד גיבוי</button>{' '}<button type="button" className="big-btn secondary persist-offer-later" onClick={() => { offerDone(); setDue(false) }}>לא עכשיו</button></>}
    </section>
  )
}

function ProgressBackup() {
  const [st, setSt] = useState<StorageStatus | null>(null)
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirm, setConfirm] = useState<number | null>(null)
  useEffect(() => { let live = true; void storageStatus().then(s => { if (live) setSt(s) }); return () => { live = false } }, [])
  const build = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev'
  const make = async () => {
    const c = exportCode(); setCode(c); setCopied(false)
    try { await navigator.clipboard.writeText(c); setCopied(true) } catch { /* the code is shown to copy by hand */ }
  }
  const check = () => {
    const r = readCode(paste)
    if (!r.ok) { setMsg({ ok: false, text: r.why }); setConfirm(null); return }
    setMsg(null); setConfirm(r.xp)
  }
  const restore = async () => {
    const r = await importCode(paste)
    if (!r.ok) { setMsg({ ok: false, text: r.why }); setConfirm(null); return }
    setMsg({ ok: true, text: `שוחזר: ${r.xp} XP. טוען מחדש…` })
    setTimeout(() => location.assign(location.pathname), 600)
  }
  return (
    <section className="backup-box" aria-labelledby="backup-h">
      <h3 className="settings-h" id="backup-h">גיבוי התקדמות</h3>
      {' '}<p className="sub storage-diag" data-testid="storage-diag">{st ? statusLine(st, build) : `נשמר לאחרונה: … · BUILD ${build}`}</p>
      {' '}<p className="sub">קוד הגיבוי הוא כל ההתקדמות שלך בשורה אחת. שומרים אותו בצד (למשל בהודעה לעצמך), ומשחזרים ממנו בטלפון חדש או אם ההתקדמות נמחקה. הוא לא נשלח לשום מקום.</p>
      {' '}<button type="button" className="big-btn secondary backup-make" onClick={() => { void make() }}>העתק קוד גיבוי</button>
      {code && <>
        {' '}<p className="sub backup-copied" role="status">{copied ? 'הקוד הועתק. אפשר להדביק אותו בהודעה לעצמך.' : 'סמן את הקוד והעתק אותו.'}</p>
        {' '}<textarea className="backup-code" readOnly value={code} rows={3} aria-label="קוד הגיבוי" onFocus={e => e.currentTarget.select()} />
      </>}
      {' '}<label className="sub backup-paste-label" htmlFor="backup-paste">שחזור: הדבק כאן קוד גיבוי</label>
      {' '}<textarea id="backup-paste" className="backup-paste" rows={2} value={paste} onChange={e => { setPaste(e.target.value); setConfirm(null); setMsg(null) }} placeholder="PB1-…" />
      {' '}{confirm === null
        ? <button type="button" className="big-btn secondary backup-check" disabled={!paste.trim()} onClick={check}>שחזר מהקוד</button>
        : <>
          <p className="sub">{`ההתקדמות במכשיר הזה תוחלף בזו שבקוד (${confirm} XP).`}</p>
          {' '}<button type="button" className="big-btn backup-restore" onClick={() => { void restore() }}>כן, לשחזר</button>
          {' '}<button type="button" className="link-btn" onClick={() => setConfirm(null)}>ביטול</button>
        </>}
      {msg && <>{' '}<p className={`sub backup-msg${msg.ok ? '' : ' bad'}`} role="status">{msg.text}</p></>}
    </section>
  )
}

// Round 9 (item 12): start over, on this device only. Two confirmations. Accounts / cloud keys are
// not touched (the account card has its own controls).
function ResetProgress() {
  const [step, setStep] = useState(0)
  const reset = async () => {
    await clearBackup() // round 13: the IndexedDB copy of the progress
    try { Object.keys(localStorage).filter(k => k.startsWith('poker-coach') || k.startsWith('passivo.') || k.startsWith('pokerbear')).forEach(k => localStorage.removeItem(k)) } catch { /* ignore */ }
    try { sessionStorage.clear() } catch { /* ignore */ }
    location.assign(location.pathname)
  }
  return (
    <section className="reset-box" aria-labelledby="reset-h">
      <h3 className="settings-h" id="reset-h">להתחיל מחדש</h3>
      {' '}{step === 0 && <button type="button" className="big-btn secondary reset-1" onClick={() => setStep(1)}>איפוס התקדמות</button>}
      {step === 1 && <>
        <p className="sub">כל ההתקדמות במכשיר הזה תימחק: שיעורים, XP, לבבות, רצף, צ׳יפים והחלטות. אי אפשר לבטל.</p>
        {' '}<button type="button" className="big-btn secondary reset-2" onClick={() => setStep(2)}>כן, למחוק</button>
        {' '}<button type="button" className="link-btn" onClick={() => setStep(0)}>ביטול</button>
      </>}
      {step === 2 && <>
        <p className="sub">בטוח? זה הצעד האחרון.</p>
        {' '}<button type="button" className="big-btn danger reset-3" onClick={() => { void reset() }}>למחוק הכול ולהתחיל מחדש</button>
        {' '}<button type="button" className="link-btn" onClick={() => setStep(0)}>ביטול</button>
      </>}
    </section>
  )
}

// Round 9 (P0 c): the last error on this device, for debugging. Stays on the device.
function LastErrorBox() {
  const [e, setE] = useState(lastError)
  if (!e) return null
  return (
    <section className="last-error" aria-labelledby="lasterr-h">
      <h3 className="settings-h" id="lasterr-h">התקלה האחרונה (לדיבאג)</h3>
      {' '}<p className="sub">{`${new Date(e.at).toLocaleString('he-IL')} · ${e.where}`}</p>
      {' '}<pre className="err-log">{e.message}</pre>
      {' '}<button type="button" className="link-btn" onClick={() => { clearLastError(); setE(null) }}>לנקות</button>
    </section>
  )
}

function SetupCard({ onMore, onBack, onDone, onSkip, simple = false }: { onMore: () => void; onBack?: () => void; onDone: () => void; onSkip?: () => void; simple?: boolean }) {
  const [hidden, setHiddenState] = useState(SETTINGS.dismissedSetup)
  const setHidden = (v: boolean) => { setHiddenState(v); if (v) onDone() }
  if (hidden) return null
  // Round 13 (item 11): picking the buy-in IS the answer — the card closes. A different stake is
  // saved with the card dismissed and reloads (amounts are scaled once, at load); the same one just
  // closes. (2026-12-01 it waited for "later"; the owner's call now: one tap ends the step.)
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
      {' '}<div className="setup-title">{simple ? 'על כמה כסף משחקים אצלכם?' : 'כמה עולה כניסה אצלכם?'}</div>
      {' '}<div className="setup-sub">{simple ? 'לא יודע? השאר ₪50. אפשר לשנות אחר כך בהגדרות (בלשונית כלים).' : 'כל הסכומים בשיעורים יותאמו למשחק שלך. אפשר לשנות אחר כך בהגדרות (בלשונית כלים).'}</div>
      {' '}{!simple && <ul className="setup-defs">
        <li><b>{'כניסה: '}</b>הסכום שמשלמים בתחילת הערב, ומקבלים תמורתו צ׳יפים.</li>
        {' '}<li><b>{'הימורי חובה: '}</b>שני סכומים קטנים ששני שחקנים חייבים לשים לפני שמחלקים קלפים, כדי שיהיה על מה לשחק.</li>
      </ul>}
      <StakeChoices onPick={pick} />
      {/* final round (default): a player who already plays can test out of the first lessons right here */}
      {' '}{onSkip && <div className="skip-card ob-skip"><span>כבר משחק? אפשר לדלג על מה שאתה כבר יודע.<Sep t=" " /></span>{' '}<button className="link-btn skip-btn" onClick={() => { saveSettings({ dismissedSetup: true }, false); setHidden(true); onSkip() }}>בדיקה קצרה ודילוג</button></div>}
      {' '}<div className="setup-foot">
        <button className="link-btn setup-date" onClick={() => { saveSettings({ dismissedSetup: true }, false); onMore() }}>להוסיף תאריך משחק</button>
        {' '}<button className="link-btn muted setup-later" onClick={() => { saveSettings({ dismissedSetup: true }, false); setHidden(true) }}>אחר כך</button>
      </div>
    </div>
  )
}

// ---------- home: continue card + the path ----------
// the "in progress" ring around the current lesson: how much of its points are on the way / settled
function ProgressRing({ pct }: { pct: number }) {
  const r = 50, c = 2 * Math.PI * r
  return (
    <svg className="zz-ring" viewBox="0 0 108 108" aria-hidden="true">
      <circle cx="54" cy="54" r={r} className="zr-track" />
      {' '}<circle cx="54" cy="54" r={r} className="zr-fill" style={{ strokeDasharray: c, strokeDashoffset: c * (1 - pct / 100) }} />
    </svg>
  )
}
type Tab = 'path' | 'drill' | 'table' | 'arena' | 'tools'
type ToolView = 'ranges' | 'glossary' | 'cheatsheet' | 'lessons' | 'checklist' | 'drill' | 'settings' | 'shop' | 'handsList'


function PathHome({ game, trainerProgress, onNode, onTool, prefs, onPrefs, journey, onToday, onPlacement, fromNode, onChest, onChallenge, onReview, onWeekResult }: {
  onWeekResult: (week: string, place: number | null, fresh: boolean) => void
  fromNode?: string // the lesson just finished: its next node opens with an animation
  onChest: (id: string) => void
  onChallenge: (idea: IdeaId) => void
  onReview: () => void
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
  // closing the first-visit card makes the page shorter, and the browser kept the scroll so the page
  // landed on unit 2 (review 2026-12-12). Bring the current lesson back into view instead.
  const afterSetup = () => { setSetupDone(true); requestAnimationFrame(() => curRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' })) }
  // back from a finished lesson: the next node opens with an animation (once)
  const fromIdx = fromNode ? PATH.findIndex(n => n.id === fromNode) : -1
  const unlocking = fromIdx >= 0 && game.doneNodes.includes(fromNode!) && states[fromIdx + 1] === 'current'
  useEffect(() => { if (unlocking) { play('node'); haptic('success') } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // bring the current lesson into view only if it is below the first screen (never during onboarding)
  useEffect(() => {
    const el = curRef.current
    if (!el || onboarding) return
    if (el.getBoundingClientRect().bottom > innerHeight - 90) el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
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
      <Fragment key={node.id}>
      <div ref={isCur ? curRef : undefined} data-lesson={node.kind === 'idea' ? node.id : undefined} className={`zz-node ${st}${isCur && unlocking ? ' unlocking' : ''}`} style={{ ['--zz-off' as string]: `${off}px` }}>
        {isCur && (
          <div className="zz-bubble">
            <span className="zz-title">{node.title}</span>
            {' '}<button className="big-btn continue-btn" onClick={open}><IconPlay size={15} />{game.doneNodes.length === 0 ? 'התחל' : 'המשך'}</button>
            {' '}{skip && node.idea === skip && !onboarding && (
              <div className="skip-card zz-skip">
                <span>כבר מכיר את "{ideaOf(skip).title}"?</span>
                {' '}<button className="link-btn skip-btn" onClick={() => onPlacement(skip)}>בדיקה קצרה ודילוג</button>
              </div>
            )}
          </div>
        )}
        {' '}{isCur && node.kind === 'idea' && <ProgressRing pct={typesProgress(trainerProgress, node.idea!, node.types ?? []).pct} />}
        {isCur && <span className="zz-mascot" aria-hidden="true" style={{ ['--side' as string]: off >= 0 ? -1 : 1 }}><Bear pose="wave" size={64} /></span>}
        <button className={`pnode ${st}`} aria-label={`${node.title}${st === 'done' ? ' — הושלם' : st === 'locked' ? ' — נעול' : ''}`} onClick={open}>
          {st === 'done' ? <IconCheck size={26} /> : st === 'locked' ? <IconLock size={22} /> : node.kind === 'table' ? <IconCards size={26} /> : node.kind === 'exam' ? <IconTrophy size={26} /> : <IconStar size={26} />}
          {reinf[node.id] && <span className="zz-flag" aria-label="כדאי לחזק" />}
        </button>
        {' '}{!isCur && (
          <span className="zz-label" aria-hidden="true">
            {node.title}
            {' '}<small>{st === 'done' ? 'הושלם' : st === 'open' ? (playedEarly ? 'שיחקת · פתוח תמיד' : 'פתוח תמיד') : st === 'locked' ? 'נעול' : ''}</small>
          </span>
        )}
      </div>
      {/* round 4: the first-visit questions sit in the flow right after the current node, in
          their own stacking context (the next nodes and the bear drew over the card) */}
      {isCur && onboardingCard}
      </Fragment>
    )
  }
  // new players: the two short questions sit right under the first lesson's start button (T3:
  // the first lesson is one tap away and stays on the first screen)
  const onboardingCard = onboarding ? (
    <div className="zz-onboarding" role="region" aria-label="היכרות קצרה">
      {prefs.level === null || editLevel
        ? <LevelCard value={prefs.level} goal={prefs.dailyGoal ?? DEFAULT_GOAL} onGoal={g => onPrefs({ ...prefs, dailyGoal: g })} onPick={l => {
            setEditLevel(false); track('onboarding_level', { level: l }); onPrefs({ ...prefs, level: l, dailyGoal: prefs.dailyGoal ?? DEFAULT_GOAL })
            // "never played" gets the same step 2 in a simple version (round 3: it used to vanish)
          }} />
        : <SetupCard simple={prefs.level === 'new'} onSkip={skip0 && prefs.level !== null && prefs.level !== 'new' ? () => onPlacement(skip0) : undefined} onMore={() => onTool('settings')} onBack={() => setEditLevel(true)} onDone={afterSetup} />}
    </div>
  ) : null
  const qs = questProgress(journey)
  const questsLeft = qs.filter(q => !q.done).length
  return (
    <>
      <h1 className="sr-only">PokerBear — המסלול שלך</h1>
      {' '}<HomeStats game={game} questsLeft={questsLeft} onToday={onboarding ? undefined : onToday} journey={journey} goal={prefs.dailyGoal ?? 'lesson'} />
      {' '}<ConsentCard />
      {' '}{cloudConfigured() && !onboarding && <Suspense fallback={null}><LeagueCard game={game} journey={journey} showGuest={game.doneNodes.length > 0} onSignIn={() => onTool('settings')} onSettings={() => onTool('settings')} onWeekResult={onWeekResult} /></Suspense>}
      {' '}{lockMsg && <div className="lock-msg" role="status">השיעור הזה נפתח אחרי שמסיימים את השיעור שלפניו.</div>}
      <div className="zz-path">
        {IDEAS.map((idea, ui) => {
          const started = PATH.some(n => n.kind === 'idea' && n.idea === idea.id && game.doneNodes.includes(n.id))
          // one skip offer at a time (review 2026-12-12: it showed in three places at once): the setup card
          // has it during the first visit, the current lesson's bubble after that, and the unit icon only elsewhere
          const canJump = prefs.level !== null && prefs.level !== 'new' && !onboarding && idea.id !== skip && !started && masteryPct(trainerProgress, idea.id) < 100
          const ch = challengeState(game, idea.id)
          return (
            <section key={idea.id} className={`zz-section unit-${ui}`} data-idea={idea.id}>
              {' '}<div className="zz-banner">
                <span className="zz-letter" aria-hidden="true">{ui + 1}</span>
                {' '}{(() => { const tpu = typesProgress(trainerProgress, idea.id, spotTypesOfIdea(idea.id)); return <span className="zz-bt" role="group" aria-label={`יחידה ${ui + 1}: ${idea.title}. ${progressLabel(tpu)}${tpu.back > 0 ? `. ${backLabel(tpu.back)}` : ''}`}><span aria-hidden="true">{kv(`יחידה ${ui + 1}`, idea.title)}</span>{' '}<small className="zz-sub" aria-hidden="true">{progressLabel(tpu)}</small>{tpu.back > 0 && <>{' '}<small className="zz-back" aria-hidden="true" title="טעות מחזירה נקודה לחזרה, ותשובה נכונה מחזירה אותה לדרך"><IconRepeat size={13} />{' '}{backLabel(tpu.back)}</small></>}</span> })()}
                {' '}{canJump && <button className="zz-jump" onClick={() => onPlacement(idea.id)} aria-label={`בדיקה קצרה ודילוג על יחידה ${ui + 1}`}><IconJump size={22} /></button>}
              </div>
              {' '}{ideaNodes(idea.id).map(renderNode)}
              <div className={`zz-node extra challenge ${ch}`} style={{ ['--zz-off' as string]: `${OFFS[pos++ % OFFS.length]}px` }}>
                <button className={`pnode ${ch === 'done' ? 'done' : ch === 'ready' ? 'open' : 'locked'}`} onClick={() => (ch === 'locked' ? tapLocked() : onChallenge(idea.id))} aria-label={`אתגר היחידה: ${CHALLENGE_HANDS} ידיים מול הבוטים${ch === 'done' ? ' — הושלם' : ch === 'locked' ? ' — נעול' : ''}`}>
                  {ch === 'done' ? <IconCheck size={26} /> : <IconCards size={26} />}
                </button>
                {' '}<span className="zz-label" aria-hidden="true">אתגר היחידה{' '}<small>{ch === 'done' ? 'הושלם' : ch === 'ready' ? `${CHALLENGE_HANDS} ידיים מול הבוטים` : 'נעול'}</small></span>
              </div>
              {' '}{CHESTS.filter(c => c.afterUnit === ui).map(c => {
                const cs = chestState(game, c, IDEAS.map(i => i.id))
                return (
                  <div key={c.id} className={`zz-node extra chest ${cs}`} style={{ ['--zz-off' as string]: `${OFFS[pos++ % OFFS.length]}px` }}>
                    <button className={`pnode chest-btn ${cs}`} onClick={() => (cs === 'ready' ? onChest(c.id) : cs === 'locked' ? tapLocked() : undefined)} aria-label={`תיבת אוצר${cs === 'opened' ? ' — נפתחה' : cs === 'locked' ? ' — נעולה' : ' — אפשר לפתוח'}`}>
                      <IconChest size={30} />
                    </button>
                    {' '}<span className="zz-label" aria-hidden="true">תיבת אוצר{' '}<small>{cs === 'opened' ? 'נפתחה' : cs === 'ready' ? 'הקש לפתיחה' : 'נעולה'}</small></span>
                  </div>
                )
              })}
              {REVIEW_AFTER_UNITS.includes(ui) && (
                <div className={`zz-node extra review ${unitDone(game.doneNodes, idea.id) ? 'open' : 'locked'}`} style={{ ['--zz-off' as string]: `${OFFS[pos++ % OFFS.length]}px` }}>
                  <button className={`pnode ${unitDone(game.doneNodes, idea.id) ? 'open' : 'locked'}`} onClick={() => (unitDone(game.doneNodes, idea.id) ? onReview() : tapLocked())} aria-label="חזרה מרווחת: הנקודות שהגיע הזמן לחזור עליהן">
                    <IconRepeat size={26} />
                  </button>
                  {' '}<span className="zz-label" aria-hidden="true">חזרה{' '}<small>{unitDone(game.doneNodes, idea.id) ? 'מה שהגיע הזמן לחזור עליו' : 'נעול'}</small></span>
                </div>
              )}
            </section>
          )
        })}
        <section className="zz-section final">
          {' '}<div className="zz-banner"><span className="zz-letter" aria-hidden="true"><IconTrophy size={18} /></span>{' '}<span>יחידה 6: הגמר — מוכן לערב המשחק</span></div>
          {' '}{PATH.filter(n => n.kind !== 'idea').map(renderNode)}
        </section>
      </div>
    </>
  )
}

// the small row on top of the path: streak (opens the month), hearts, today's tasks
function HomeStats({ game, questsLeft, onToday, journey, goal }: { game: GameState; questsLeft: number; onToday?: () => void; journey: Journey; goal: DailyGoal }) {
  const streak = streakOf(game)
  const [cal, setCal] = useState(false)
  const [tip, setTip] = useState<'hearts' | 'xp' | null>(null)
  const closeTip = useDismiss(tip !== null, () => setTip(null))
  const gp = goalProgress(goal, journey)
  const todayXp = journey.days[todayKey()]?.xp ?? 0
  const gpct = Math.min(100, Math.round((100 * gp.value) / Math.max(1, gp.target)))
  return (
    <div className="home-stats-row">
      {cal && <StreakCalendar days={[...game.lessonDays, ...(game.frozenDays ?? [])]} streak={streak} onClose={() => setCal(false)} />}
      <button className={`hs-pill streak-btn${streak > 0 ? ' hot' : ''}`} onClick={() => setCal(true)} aria-haspopup="dialog" aria-label={`${streak} ${streakUnit(streak)} — לוח החודש`}>
        <IconFlame size={20} className="ic-flame" /><b>{streak}</b>{' '}<span className="stat-sub sr-only">{streakUnit(streak)}</span>
      </button>
      {' '}<button className="hs-pill hearts" aria-label={`${N.heart(game.hearts)} — הסבר`} aria-expanded={tip === 'hearts'} onClick={() => setTip(t => (t === 'hearts' ? null : 'hearts'))}><IconHeart size={20} className="ic-heart" /><b>{game.hearts}</b></button>
      {' '}<button className="hs-pill xp" aria-label={`${game.xp} XP, היעד היומי ${gp.value} מתוך ${gp.target} — הסבר`} aria-expanded={tip === 'xp'} onClick={() => setTip(t => (t === 'xp' ? null : 'xp'))}>
        <span className="hs-goal" style={{ ['--g' as string]: `${gpct * 3.6}deg` }} aria-hidden="true"><IconBolt size={16} className="ic-xp" /></span>{' '}<b>{game.xp} XP</b>
      </button>
      {' '}{tip && (
        <div className="hs-tip" role="dialog" aria-label={tip === 'hearts' ? 'לבבות' : 'XP והיעד היומי'} onClick={closeTip}>
          <button type="button" className="hs-tip-x" aria-label="סגירה" onClick={e => { e.stopPropagation(); closeTip() }}><IconClose size={18} /></button>
          {tip === 'hearts'
            ? <><b>{N.heart(game.hearts)}<Sep t=". " /></b>{' '}<span>כלל אחד: כל טעות מורידה לב אחד (בהתאמת מושגים הזוג השגוי הראשון חינם), ומזל אף פעם לא מוריד לב. נגמרו? תשובה נכונה אחת בתרגיל חזרה מחזירה לב. לב חדש מגיע כל 30 דקות{minutesToNextHeart(game) !== null ? ` (הבא בעוד ${minutesToNextHeart(game)} דקות)` : ''}, ובכל יום חדש הלבבות מתמלאים.</span></>
            : <><b>{kv('היום', `${todayXp} XP`)} · {kv('היעד', `${GOAL_HE[goal].title} (${gp.value}/${gp.target})`)}</b>{' '}<span>XP מקבלים על כל תשובה נכונה, עם בונוס על רצף ועל שיעור מושלם. סך הכול: {game.xp} XP.</span></>}
        </div>
      )}
      {' '}{onToday && (<>{' '}
        <button className="hs-pill today-btn" onClick={onToday} aria-label={questsLeft ? `היום שלי — ${questsLeft === 1 ? 'משימה אחת פתוחה' : `${questsLeft} משימות פתוחות`}` : 'היום שלי'}>
          <IconGift size={20} /><span className="hs-label" aria-hidden="true">היום</span>{' '}{questsLeft > 0 && <span className="hs-badge" aria-hidden="true"><Sep t=" · " />{questsLeft}</span>}
        </button>
      </>)}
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
      {' '}<PlayerHeader game={game} tp={trainerProgress} j={journey} onProfile={onProfile} />
      {' '}<GoalCard j={journey} goal={prefs.dailyGoal} onGoal={g => onPrefs({ ...prefs, dailyGoal: g })} />
      {' '}<DailyCard j={journey} onOpen={onDaily} />
      {' '}<QuestsCard j={journey} />
      {' '}<CoachCard j={journey} onDrill={onDrill} flagged={[...new Set(PATH.filter(n => reinf[n.id] && n.idea).map(n => n.idea!))]} studied={IDEAS.filter(i => ideaStarted(game.doneNodes, i.id)).map(i => i.id)} />
      {' '}<WeeklyCard j={journey} onDrill={onDrill} onShare={() => ({ kind: 'week', ideaTitle: ideaOf(weeklyChallenge(journey).idea).title, xp: game.xp, streak: streakOf(game) })} />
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
    { v: 'handsList', title: 'ידיים מלאות', sub: 'משחקים יד שלמה, רחוב אחרי רחוב, עם ניתוח בסוף', icon: <IconCards /> },
    { v: 'shop', title: 'החנות', sub: 'מה אפשר לקנות בצ׳יפים של PokerBear', icon: <IconGift /> },
    { v: 'settings', title: 'הגדרות', sub: `${STAKE_LINE()}${gameDateLabel() ? ` · ${gameDateLabel()}` : ''}`, icon: <IconSliders /> },
  ]
  return (
    <div>
      <h1 className="page">כלים</h1>
      {' '}<div className="tool-list">
        {tools.map(x => (
          <button key={x.v} className="tool-btn" onClick={() => onTool(x.v)}>
            <span className="tool-ic">{x.icon}</span>
            {' '}<span className="tool-text"><span className="tool-title">{x.title}<Sep after={x.title} /></span>{' '}<span className="tool-sub">{x.sub}</span></span>
            {' '}<IconChevron size={18} className="node-chev" />
          </button>
        ))}
        {/* brief task 6: the owner's companion app for running the home game (chip count + settle-up). Opens outside the app. */}
        {/* Not in the store app: it settles real money between friends, and the store app is about play money only. */}
        {!IN_APP && <a className="tool-btn tool-ext" href="https://pokernash.surge.sh" target="_blank" rel="noopener noreferrer">
          <span className="tool-ic"><IconCards /></span>
          {' '}<span className="tool-text"><span className="tool-title">{S.tools.nashTitle}<Sep after={S.tools.nashTitle} /></span>{' '}<span className="tool-sub">{S.tools.nashSub}{' '}<span className="sr-only">{S.tools.opensOutside}</span></span></span>
          {' '}<span className="tool-ext-tag" aria-hidden="true"><IconExternal /></span>
        </a>}
      </div>
      {' '}<div className="foot">{money('האימון הוא על כסף דמיוני. במשחק האמיתי: תקציב מקסימום 3 כניסות (₪150), הוחלט מראש — ואין הבטחה לרווח, רק פחות טעויות.')}</div>
      {IN_APP && <>{' '}<p className="foot"><a href="/privacy.html">{S.tools.privacy}</a></p></>}
    </div>
  )
}

function TabBar({ tab, onTab, prize }: { tab: Tab; onTab: (t: Tab) => void; prize: boolean }) {
  const tabs: { k: Tab; label: string; icon: ReactNode }[] = [
    { k: 'path', label: 'מסלול', icon: <IconPath /> },
    { k: 'drill', label: 'תרגול מהיר', icon: <IconTarget /> },
    { k: 'table', label: 'שולחן', icon: <IconCards /> },
    { k: 'arena', label: 'זירה', icon: <IconTrophy /> },
    { k: 'tools', label: 'כלים', icon: <IconGrid /> },
  ]
  return (
    <nav className="tabbar" aria-label="ניווט ראשי">
      {tabs.map(x => (
        <button key={x.k} className={`tab-btn${tab === x.k ? ' on' : ''}`} aria-current={tab === x.k ? 'page' : undefined} onClick={() => onTab(x.k)}
          aria-label={x.k === 'arena' && prize ? 'זירה, פרס מחכה לך' : undefined}>
          {x.icon}<span>{x.label}</span>{x.k === 'arena' && prize && <i className="tab-dot" aria-hidden="true" />}
        </button>
      ))}
    </nav>
  )
}

// ---------- app ----------
type View = { kind: 'path'; from?: string } | { kind: 'table'; challenge?: IdeaId } | { kind: 'lesson'; nodeId: string } | { kind: 'ruleLesson'; lessonId: string } | { kind: 'hands'; nodeId: string } | { kind: 'handsList' } | { kind: 'lessons' } | { kind: 'day'; n: number } | { kind: 'exam' } | { kind: 'ranges' } | { kind: 'checklist' } | { kind: 'glossary' } | { kind: 'cheatsheet' } | { kind: 'drill' } | { kind: 'drillIdea'; idea: IdeaId; focus?: string[] } | { kind: 'profile' } | { kind: 'settings' } | { kind: 'tools' } | { kind: 'placement'; idea: IdeaId } | { kind: 'daily' } | { kind: 'shop' } | { kind: 'today' } | { kind: 'friday' } | { kind: 'speed' } | { kind: 'arena' } | { kind: 'season' } | { kind: 'trophies' } | { kind: 'cup'; id: CupId } | { kind: 'myGame' } | { kind: 'myHand'; id: number } | { kind: 'lab'; hand?: number }

export default function App() {
  if (typeof location !== 'undefined' && location.hash === '#brand') return <BrandSheet />
  return <PokioApp />
}

function PokioApp() {
  useCloudSync()
  // round 11: progress downloaded from the account is shown after a reload the player chooses
  const [cloudNew, setCloudNew] = useState(false)
  useEffect(() => { const on = () => setCloudNew(true); window.addEventListener('pokerbear:cloud-progress', on); return () => window.removeEventListener('pokerbear:cloud-progress', on) }, [])
  const [intro, setIntro] = useState(introWanted)
  // round 13: after a recovery reload (a screen file came back broken) the same screen opens again
  const [view, setView] = useState<View>(() => {
    const back = takeResumeView()
    if (back) { try { const v = JSON.parse(back) as View; if (v && typeof v.kind === 'string') return v } catch { /* ignore */ } }
    return groupLinkOpened() ? { kind: 'friday' } : { kind: 'path' }
  })
  useEffect(() => { warmScreens() }, [])
  const [challengeHands, setChallengeHands] = useState(0)
  useEffect(() => { if (view.kind === 'table') setChallengeHands(0) }, [view.kind]) // eslint-disable-line react-hooks/exhaustive-deps
  // Android / browser back: every inner screen adds one history entry; back
  // goes one level up (backOf). Root tabs leave the app as usual.
  const pushed = useRef(0)
  const fromPop = useRef(false)
  const skipPop = useRef(0)
  const [ruleLock, setRuleLock] = useState<string | null>(null)
  const isRoot = (k: View['kind']) => k === 'path' || k === 'drill' || k === 'table' || k === 'arena' || k === 'tools'
  const backOf = (v: View): View => v.kind === 'day' ? { kind: 'lessons' }
    : v.kind === 'hands' ? { kind: 'handsList' }
    : v.kind === 'drillIdea' ? { kind: 'drill' }
      : v.kind === 'daily' ? { kind: 'today' }
      : v.kind === 'myGame' ? { kind: 'table' }
      : v.kind === 'myHand' ? { kind: 'myGame' }
      : v.kind === 'speed' || v.kind === 'lab' ? { kind: 'drill' }
      : v.kind === 'cup' || v.kind === 'season' || v.kind === 'trophies' ? { kind: 'arena' }
      : v.kind === 'lesson' || v.kind === 'exam' || v.kind === 'placement' || v.kind === 'profile' || v.kind === 'today' || v.kind === 'friday' ? { kind: 'path' }
        : isRoot(v.kind) ? v : { kind: 'tools' }
  const viewKey = JSON.stringify(view)
  noteView(viewKey)
  useEffect(() => {
    if (fromPop.current) { fromPop.current = false; return }
    // a dialog that a button inside it just closed left its history entry: reuse it / step over it
    const orphan = takeOrphans()
    if (!isRoot(view.kind)) { history[orphan > 0 ? 'replaceState' : 'pushState']({ pc: pushed.current + 1 }, ''); pushed.current++; if (orphan > 1) { skipPop.current++; history.go(-(orphan - 1)) } }
    else if (pushed.current + orphan > 0) { skipPop.current++; history.go(-(pushed.current + orphan)); pushed.current = 0 }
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
  // Every screen opens at its top; back returns to where the player was. The browser keeps one scroll for the whole
  // page, so a tab used to open in the middle after scrolling another one. A layout effect: screens that then bring
  // their current item into view (the path, the season) still do.
  const scrolls = useRef<Record<string, number>>({}), scrollKey = useRef(viewKey)
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const on = () => { scrolls.current[scrollKey.current] = window.scrollY }
    window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on)
  }, [])
  useLayoutEffect(() => {
    if (scrollKey.current === viewKey) return
    scrollKey.current = viewKey
    window.scrollTo?.({ top: fromPop.current ? scrolls.current[viewKey] ?? 0 : 0, behavior: 'instant' })
  }, [viewKey])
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
  const inLesson = useInLesson() // round 5: quest toasts wait for the lesson / speed-round summary
  const [celebs, setCelebs] = useState<Celebration[]>([])
  const [placementOver, setPlacementOver] = useState(false) // celebrations wait until the skip check ends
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
    if (weekNew) { awarded.current.add(`w:${journey.week.key}`); xp += WEEK_XP; gain.push({ id: `w:${journey.week.key}`, kind: 'week', title: ideaOf(w.idea).title, sub: '' /* round 12 (item 7): the kicker already says it */, xp: WEEK_XP, icon: 'trophy' }) }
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
    for (const a of newAch) labelXp(a.xp, 'על הישג')
    for (const q of qs) labelXp(q.quest.xp, 'על משימת היום')
    if (weekNew) labelXp(WEEK_XP, 'על אתגר השבוע')
    updateGame(g => ({ ...g, xp: g.xp + xp }))
    setCelebs(c => [...c, ...gain])
    play(newAch.length ? 'unlock' : 'correct')
  }, [journey, game, trainerProgress]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { track('app_open', { returning: journey.counters.dec > 0 || game.doneNodes.length > 0 }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const updatePrefs = (p: Prefs) => { setPrefs(p); savePrefs(p) }
  useEffect(() => { void scheduleReminder(prefs.reminder ?? null, () => { try { return (JSON.parse(localStorage.getItem('poker-coach-journey-v1') ?? 'null')?.days?.[todayKey()]?.lessons ?? 0) > 0 } catch { return false } }) }, [prefs.reminder]) // eslint-disable-line react-hooks/exhaustive-deps
  const rec = recommendedDay()
  void rec

  // ---- round 4: chips for a lesson or a practice round are held until it ends, and paid only at
  // ≥ 60% accuracy (a round with 3 mistakes out of 4 paid chips and XP before) ----
  const coinSession = useRef<{ coins: number; right: number; total: number; settled?: boolean; parts?: ChipNote[] } | null>(null)
  // round 14 (item 3): the chips a finished lesson paid, by reason, for its end screen
  const lastChips = useRef<{ total: number; line: string } | null>(null)
  const xpSettled = useRef(0)
  // round 12 (item 14): every wallet addition is shown with its reason; additions within a moment share one note
  const chipBuf = useRef<ChipNote[]>([])
  // round 13 (item 8): where the next XP comes from (an achievement, the table…), for the chips note
  const xpWhy = useRef<{ xp: number; why: string; at: number }[]>([])
  const labelXp = (xp: number, why: string) => { if (xp > 0) xpWhy.current.push({ xp, why, at: Date.now() }) }
  const chipTimer = useRef<number | null>(null)
  // quiet: paid without a note (round 13 addendum item 4: the table's +5 per hand is announced on the
  // first hand of a visit only; after that the hand summary keeps a running total instead)
  const payChips = (n: number, why: string, quiet = false) => {
    if (n <= 0) return
    updateJourney(j => ({ ...j, wallet: earn(j.wallet, n) }))
    if (quiet) return
    chipBuf.current.push({ n, why })
    if (chipTimer.current) window.clearTimeout(chipTimer.current)
    chipTimer.current = window.setTimeout(() => {
      const note = chipsNote(chipBuf.current); chipBuf.current = []; chipTimer.current = null
      if (note) setCelebs(cs => [...cs, { id: `chips:${Date.now()}`, kind: 'quest', title: note.title, sub: note.sub, xp: 0, icon: 'gift' }])
    }, 900)
  }
  const earnCoins = (n: number, why = 'על XP חדש') => {
    if (n <= 0) return
    // after a session was paid (the end screen), its late bonuses are paid at once, not held
    if (coinSession.current && !coinSession.current.settled) { coinSession.current.coins += n; (coinSession.current.parts ??= []).push({ n, why: why === 'על XP חדש' ? 'על XP' : why }) }
    else payChips(n, why)
  }
  // round 10 (decision): the 60-second run counts in the profile — the decisions count, and each
  // answer in "דיוק לפי רעיון" under its card's idea. It still costs no heart and gives no chips.
  const countSpeed = (list: { idea?: string; ok: boolean }[]) => {
    const by = new Map<string | undefined, { dec: number; ok: number }>()
    for (const a of list) { const x = by.get(a.idea) ?? { dec: 0, ok: 0 }; x.dec++; if (a.ok) x.ok++; by.set(a.idea, x) }
    updateJourney(j => [...by].reduce((acc, [idea, x]) => recordExtraDecisions(acc, x.dec, x.ok, new Date(), idea), j))
  }
  const tallyAnswers = (right: number, total: number) => { if (coinSession.current) { coinSession.current.settled = false; coinSession.current.right += right; coinSession.current.total += total } }
  // a finished lesson/round: pay its chips (incl. the completion XP's) at ≥ 60%, then start afresh
  const finishCoinSession = (accuracy: number, xp: number) => {
    const c = coinSession.current
    xpSettled.current += xp
    const coins = (c?.coins ?? 0) + COINS.perXp * xp
    // round 14 (item 3): the same chips, by reason — "+167 צ׳יפים לחנות · 155 על XP · 12 על תשובות נכונות"
    // on the end screen and in the note (XP first). Under 60% nothing is paid and the screen says so.
    const parts: ChipNote[] = [...(c?.parts ?? []), { n: COINS.perXp * xp, why: 'על XP' }]
    const note = chipsNote([...parts.filter(x => x.why === 'על XP'), ...parts.filter(x => x.why !== 'על XP')])
    lastChips.current = accuracy >= PASS_ACCURACY && note ? { total: note.total, line: `${note.title} · ${note.sub}` } : null
    if (accuracy >= PASS_ACCURACY && coins > 0) for (const x of parts) payChips(x.n, x.why)
    if (c) coinSession.current = { coins: 0, right: 0, total: 0, settled: true }
  }
  const sessionKey = view.kind === 'lesson' ? `lesson:${view.nodeId}` : view.kind === 'ruleLesson' ? `rules:${view.lessonId}` : view.kind === 'drillIdea' ? `drill:${view.idea}` : null
  useEffect(() => {
    if (!sessionKey) return
    coinSession.current = { coins: 0, right: 0, total: 0 }
    lastChips.current = null
    return () => {
      // left before the end: pay what was earned only if the answers so far reach 60%
      const c = coinSession.current; coinSession.current = null
      if (c && c.coins > 0 && c.total > 0 && (100 * c.right) / c.total >= PASS_ACCURACY) payChips(c.coins, 'על התשובות הנכונות בסבב שעזבת')
    }
  }, [sessionKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // XP earned per day (daily goal): every XP gain, whatever its source, is added to today
  const seenXp = useRef(game.xp)
  useEffect(() => {
    const gain = game.xp - seenXp.current
    seenXp.current = game.xp
    if (gain <= 0) return
    // XP a finished session already paid its chips for (or withheld them, under 60%) is not paid twice
    const paid = Math.min(gain, xpSettled.current); xpSettled.current -= paid
    updateJourney(j => recordXp(j, gain))
    // round 13 (item 8): each part of the gain is paid under its own reason ("30 על הישג"), so the
    // note that collects them reads "+35 צ׳יפים לחנות · 5 על תרגול · 30 על הישג"
    let left = gain - paid
    const now = Date.now()
    xpWhy.current = xpWhy.current.filter(x => now - x.at < 3000)
    while (left > 0 && xpWhy.current.length) {
      const x = xpWhy.current[0], take = Math.min(left, x.xp)
      earnCoins(COINS.perXp * take, x.why); left -= take; x.xp -= take
      if (x.xp <= 0) xpWhy.current.shift()
    }
    earnCoins(COINS.perXp * left)
  }, [game.xp]) // eslint-disable-line react-hooks/exhaustive-deps
  // every 7 days in a row earns a streak freeze (stage 6, 2026-12-02)
  useEffect(() => {
    const st = streakOf(game)
    const r = freezeForStreak(journey.wallet, st)
    if (!r.earned) return
    updateJourney(j => ({ ...j, wallet: freezeForStreak(j.wallet, st).wallet }))
    setCelebs(c => [...c, { id: `freeze-earned:${st}`, kind: 'quest', title: 'הרווחת הקפאת רצף', sub: `${N.day(st)} ברצף. אם תפספס יום, ההקפאה תשמור על הרצף.`, xp: 0, icon: 'flame' }])
  }, [game.lessonDays.length]) // eslint-disable-line react-hooks/exhaustive-deps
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
      return next
    })
    if (!checkOnly) { const ans = answersBetween(prev, p, journey); const ok = ans.filter(a => a.ok).length; tallyAnswers(ok, ans.length); earnCoins(COINS.perCorrect * ok, 'על תשובות נכונות') }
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
    const idea = ideaOf(node.idea!)
    return (
      <ErrorBoundary resetKey={viewKey} onHome={() => setView({ kind: 'path' })}>
      <>
      <Suspense fallback={<ScreenLoading />}>
      <ExerciseLesson
        key={node.id}
        node={node}
        idea={idea}
        trainerProgress={trainerProgress}
        onTrainerSave={saveTrainer}
        onUntypedDecisions={(dec, ok) => { updateJourney(j => recordExtraDecisions(j, dec, ok, new Date(), idea.id)); tallyAnswers(ok, dec); earnCoins(COINS.perCorrect * ok, 'על תשובות נכונות') }}
        hearts={game.hearts}
        gentleSizing={prefs.level === 'new' && PATH.filter(n => n.kind === 'idea').indexOf(node) < GENTLE_LESSONS}
        tapOnly={prefs.tapOnly === true || reducedMotion()}
        onLoseHeart={() => updateGame(g => { const n = loseHeart(g); track('heart_lost', { hearts_left: n.hearts }); if (n.hearts === 0 && g.hearts > 0) track('hearts_empty', { node: node.id }); return n })}
        onRefillHearts={n => updateGame(g => refillHearts(g, new Date(), Math.min(MAX_HEARTS, g.hearts + n)))}
        onComplete={r => { track('lesson_complete', { node: node.id, idea: node.idea, correct: r.correct, decisions: r.decisions }); finishCoinSession(r.accuracy, r.xp); updateGame(g => recordLessonResult(awardCompletion(g, node.id, r.xp), node.id, r.correct, r.decisions, r.missedTypes)); updateJourney(j => recordLesson(j, `${idea.title} · ${node.title}`, r.correct, r.decisions)) }}
        onShare={() => {
          const st = streakOf(game)
          const leveled = levelOf(game.xp).level.title !== levelOf(lessonStartXp.current).level.title
          return leveled ? { kind: 'level', levelTitle: levelOf(game.xp).level.title, xp: game.xp, streak: st }
            : (st === 7 || st === 30) && (journey.days[todayKey()]?.lessons ?? 0) === 1 ? { kind: 'streak', xp: game.xp, streak: st }
              : { kind: 'lesson', lessonTitle: node.title, ideaTitle: idea.title, xp: game.xp, streak: st }
        }}
        onBonusXp={xp => updateGame(g => ({ ...g, xp: g.xp + xp }))}
        onSpeedDecisions={countSpeed}
        endInfo={() => ({
          streak: streakOf(game),
          streakUp: (journey.days[todayKey()]?.lessons ?? 0) === 1,
          goal: { ...goalProgress(prefs.dailyGoal ?? 'lesson', journey), label: GOAL_HE[prefs.dailyGoal ?? 'lesson'].title },
          quests: questProgress(journey).map(q => ({ title: q.quest.title, done: q.done })),
          chips: lastChips.current,
        })}
        onExit={() => setView({ kind: 'path', from: node.id })}
        onNext={() => setView({ kind: 'path', from: node.id })}
        nextTitle={nextNode()?.title ?? null}
      />
      </Suspense>
      {/* achievements and quest toasts wait until the lesson is over (they covered the lesson header) */}
      </>
      </ErrorBoundary>
    )
  }

  // a lesson of "כללי המשחק החכם" (2026-12-05): the same full-screen lesson, rule exercises inside
  if (view.kind === 'ruleLesson') {
    const lessonId = view.lessonId
    return (
      <ErrorBoundary resetKey={viewKey} onHome={() => setView({ kind: 'path' })}>
      <Suspense fallback={<ScreenLoading />}>
      <RuleLesson
        key={lessonId}
        lessonId={lessonId}
        idea={ideaOf(IDEAS[0].id)}
        trainerProgress={trainerProgress}
        onTrainerSave={saveTrainer}
        onUntypedDecisions={(dec, ok) => { updateJourney(j => recordExtraDecisions(j, dec, ok)); tallyAnswers(ok, dec); earnCoins(COINS.perCorrect * ok, 'על תשובות נכונות') }}
        hearts={game.hearts}
        tapOnly={prefs.tapOnly === true || reducedMotion()}
        onLoseHeart={() => updateGame(g => loseHeart(g))}
        onRefillHearts={n => updateGame(g => refillHearts(g, new Date(), Math.min(MAX_HEARTS, g.hearts + n)))}
        onComplete={r => { finishCoinSession(r.accuracy, r.xp); updateGame(g => ({ ...g, xp: g.xp + r.xp })); updateJourney(j => recordLesson(j, 'כללי המשחק החכם', r.correct, r.decisions)) }}
        endInfo={() => ({
          streak: streakOf(game),
          streakUp: (journey.days[todayKey()]?.lessons ?? 0) === 1,
          goal: { ...goalProgress(prefs.dailyGoal ?? 'lesson', journey), label: GOAL_HE[prefs.dailyGoal ?? 'lesson'].title },
          quests: questProgress(journey).map(q => ({ title: q.quest.title, done: q.done })),
          chips: lastChips.current,
        })}
        onExit={() => setView({ kind: 'path', from: lessonId })}
        onNext={() => setView({ kind: 'path', from: lessonId })}
      />
      </Suspense>
      </ErrorBoundary>
    )
  }

  // the full scripted hands (the earlier lesson player), one tap away in the tools
  if (view.kind === 'hands') {
    const node = nodeById(view.nodeId)
    return (
      <ErrorBoundary resetKey={viewKey} onHome={() => setView({ kind: 'path' })}>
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
        onUntypedDecisions={(dec, ok) => { updateJourney(j => recordExtraDecisions(j, dec, ok, new Date(), node.idea)); tallyAnswers(ok, dec); earnCoins(COINS.perCorrect * ok, 'על תשובות נכונות') }}
        onComplete={(gain, r) => { updateGame(g => ({ ...recordLessonResult(g, node.id, r.correct, r.decisions, r.missedTypes), xp: g.xp + gain })); updateJourney(j => recordLesson(j, `ידיים מלאות · ${ideaOf(node.idea!).title}`, r.correct, r.decisions)) }}
        reviewNote={type => reviewNote(journey, node.idea!, type)}
        onShare={() => {
          const st = streakOf(game)
          const leveled = levelOf(game.xp).level.title !== levelOf(lessonStartXp.current).level.title
          return leveled ? { kind: 'level', levelTitle: levelOf(game.xp).level.title, xp: game.xp, streak: st }
            : (st === 7 || st === 30) && (journey.days[todayKey()]?.lessons ?? 0) === 1 ? { kind: 'streak', xp: game.xp, streak: st }
              : { kind: 'lesson', lessonTitle: node.title, ideaTitle: ideaOf(node.idea!).title, xp: game.xp, streak: st }
        }}
        streakMilestone={(() => { const st = streakOf(game); return [3, 7, 14, 30].includes(st) && (journey.days[todayKey()]?.lessons ?? 0) === 1 ? st : null })()}
        onExit={() => setView({ kind: 'handsList' })}
        onPractice={() => setView({ kind: 'drillIdea', idea: node.idea! })}
        onNext={() => setView({ kind: 'handsList' })}
        nextTitle={null}
      />
      </Suspense>
      {' '}<Celebrations items={celebs} onDone={id => setCelebs(c => c.filter(x => x.id !== id))} />
      </>
      </ErrorBoundary>
    )
  }

  const inArena = view.kind === 'arena' || view.kind === 'cup' || view.kind === 'season' || view.kind === 'trophies'
  const tab: Tab = view.kind === 'path' || view.kind === 'exam' || view.kind === 'placement' || view.kind === 'profile' || view.kind === 'daily' || view.kind === 'today' || view.kind === 'friday' ? 'path'
    : view.kind === 'drill' || view.kind === 'drillIdea' || view.kind === 'lab' ? 'drill'
      : view.kind === 'table' || view.kind === 'myGame' || view.kind === 'myHand' ? 'table' : inArena ? 'arena' : 'tools'
  const atRoot = isRoot(view.kind)
  const toPath = view.kind === 'exam' || view.kind === 'placement' || view.kind === 'profile' || view.kind === 'daily' || view.kind === 'today' || view.kind === 'friday'
  const backTo: View = view.kind === 'myGame' ? { kind: 'table' } : view.kind === 'myHand' ? { kind: 'myGame' } : view.kind === 'lab' ? { kind: 'drill' } : view.kind === 'day' ? { kind: 'lessons' } : view.kind === 'daily' ? { kind: 'today' } : toPath ? { kind: 'path' } : inArena ? { kind: 'arena' } : { kind: 'tools' }
  const backLabel = view.kind === 'myGame' ? 'שולחן אימון' : view.kind === 'myHand' ? S.pro.entry : view.kind === 'lab' ? 'תרגול מהיר' : view.kind === 'day' ? 'השיעורים המלאים' : view.kind === 'daily' ? 'היום שלי' : toPath ? 'המסלול' : inArena ? 'הזירה' : 'כלים'

  return (
    <main className={`app${view.kind === 'path' || view.kind === 'profile' || view.kind === 'myGame' ? ' wide' : ''}`}>
      {intro && <Intro onDone={() => setIntro(false)} />}
      {cloudNew && (
        <div className="cloud-new" role="status">
          <span>התקדמות חדשה נטענה מהחשבון שלך.</span>
          {' '}<button type="button" className="big-btn small" onClick={() => location.reload()}>להציג אותה</button>
        </div>
      )}
      <header className="topbar">
        <div className="logo">
          <BrandLogo size={40} />
          {' '}<span className="logo-stake">{STAKE_LINE().split(' · ').map((x, i) => <Fragment key={x}>{i > 0 && <span className="ls-dot">{' · '}</span>}<span className="ls-part">{x}</span></Fragment>)}</span>
        </div>
        {' '}<div className="topbar-end">
          {gameDateLabel() && <div className="chip-badge">המשחק: {gameDateLabel()}</div>}
          <button className="icon-btn sound-toggle" onClick={() => updateJourney(j => ({ ...j, sound: !j.sound }))} aria-pressed={journey.sound} aria-label={journey.sound ? 'השתקת צלילים' : 'הפעלת צלילים'}>{journey.sound ? <IconSpeaker size={19} /> : <IconMute size={19} />}</button>
          {' '}<CoinChip coins={journey.wallet.coins} onClick={() => setView({ kind: 'shop' })} />
          {' '}{view.kind !== 'profile' && <button className="icon-btn" onClick={() => setView({ kind: 'profile' })} aria-label="הפרופיל שלי"><IconUser size={20} /></button>}
        </div>
      </header>
      {/* round 9: a screen that fails shows "משהו השתבש" here; the header and the tab bar stay */}
      <ErrorBoundary resetKey={viewKey} onHome={() => setView({ kind: 'path' })}>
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
          onPlacement={idea => { setPlacementOver(false); setView({ kind: 'placement', idea }) }}
          fromNode={view.from}
          onChest={id => {
            const c = CHESTS.find(x => x.id === id)!
            updateGame(g => markExtra(g, id, c.xp)); updateJourney(j => ({ ...j, wallet: earn(j.wallet, c.coins) }))
            play('unlock'); haptic('success')
            setCelebs(cs => [...cs, { id: `chest:${id}`, kind: 'quest', title: 'פתחת תיבת אוצר!', sub: `${c.coins} צ׳יפים לחנות`, xp: c.xp, icon: 'gift' }])
          }}
          onWeekResult={(week, place, fresh) => {
            const chips = fresh ? prizeChips(place) : 0
            updateJourney(j => (j.prizeWeek === week ? j : { ...j, prizeWeek: week, ...(chips && place ? { wallet: earn(j.wallet, chips), trophies: addTrophy(j.trophies, place) } : {}) }))
            if (!chips || !place) return
            play('unlock'); haptic('success')
            setCelebs(cs => [...cs, { id: `league:${week}`, kind: 'quest', title: S.league.prizeTitle(place), sub: S.league.prizeSub(chips), xp: 0, icon: 'trophy' }])
          }}
          onChallenge={idea => setView({ kind: 'table', challenge: idea })}
          onReview={() => { const due = IDEAS.map(i => ({ i: i.id, n: dueTypes(journey, i.id).length })).sort((a, b) => b.n - a.n)[0]; setView({ kind: 'drillIdea', idea: due.i, focus: dueTypes(journey, due.i) }) }}
        />
     
      )}
      {/* review 2026-12-12: the title and the line under it are two sentences for a reader ("ערב שישי. ראש בראש"), not a list */}
      {/* Friday (2026-12-06): the home-game ladder, the daily hand, head to head and the group.
          Round 9 (item 7): a new user sees the card too, locked, with when it opens */}
      {view.kind === 'path' && <PersistOffer />}
      {view.kind === 'path' && ((game.doneNodes.length > 0 || game.xp > 0) ? (
        <Suspense fallback={null}>
          <FridayBanner onOpen={() => setView({ kind: 'friday' })} />
          <button className="tool-btn friday-entry" onClick={() => setView({ kind: 'friday' })}>
            <span className="tool-ic"><IconCards /></span>
            {' '}<span className="tool-text"><span className="tool-title">החבר'ה של ערב שישי<Sep t=". " /></span>{' '}<span className="tool-sub">{IN_APP ? S.fridayInApp.open : "שישה חבר'ה, יד יומית, ראש בראש וקבוצה עם החברים"}</span></span>
            {' '}<IconChevron size={18} className="node-chev" />
          </button>
        </Suspense>
      ) : (
        <button className="tool-btn friday-entry locked" disabled aria-disabled="true">
          <span className="tool-ic"><IconLock size={20} /></span>
          {' '}<span className="tool-text"><span className="tool-title">החבר'ה של ערב שישי<Sep t=". " /></span>{' '}<span className="tool-sub">{IN_APP ? S.fridayInApp.locked : 'ראש בראש, יד יומית וקבוצה עם החברים · נפתח אחרי השיעור הראשון'}</span></span>
        </button>
      ))}
      {' '}{view.kind === 'friday' && <Suspense fallback={<ScreenLoading />}><Friday /></Suspense>}
      {/* the smart rules open after the first lesson (not during the first-run questions) */}
      {view.kind === 'path' && (game.doneNodes.length > 0 || game.xp > 0) && (
        <Suspense fallback={null}>
          {ruleLock && <div className="lock-msg" role="status">{ruleLock}</div>}
          <RulesPath onLesson={id => setView({ kind: 'ruleLesson', lessonId: id })} onLocked={m => { setRuleLock(m); window.setTimeout(() => setRuleLock(null), 2600) }} />
        </Suspense>
      )}
      {' '}{view.kind === 'today' && (
        <TodayPage game={game} trainerProgress={trainerProgress} prefs={prefs} onPrefs={updatePrefs} journey={journey}
          onProfile={() => setView({ kind: 'profile' })}
          onDrill={idea => setView({ kind: 'drillIdea', idea, focus: dueTypes(journey, idea) })}
          onDaily={() => setView({ kind: 'daily' })} />
      )}
      {' '}{view.kind === 'profile' && (
        <ProfilePage game={game} tp={trainerProgress} j={journey}
          onLook={look => updateJourney(j => ({ ...j, look }))}
          onSound={on => updateJourney(j => ({ ...j, sound: on }))} />
      )}
      {' '}{inArena && (
        <Suspense fallback={<ScreenLoading />}>
          <Arena page={view.kind as 'arena' | 'cup' | 'season' | 'trophies'} cupId={view.kind === 'cup' ? view.id : null} game={game} journey={journey} onJourney={updateJourney}
            go={(v: ArenaView) => setView(v)} onBack={() => goBack({ kind: 'arena' })} onFriday={() => setView({ kind: 'friday' })} onPath={() => setView({ kind: 'path' })}
            onDecision={(ok, idea) => updateJourney(j => recordExtraDecisions(j, 1, ok ? 1 : 0, new Date(), idea))}
            sound={{ on: journey.sound, toggle: () => updateJourney(j => ({ ...j, sound: !j.sound })) }} />
        </Suspense>
      )}
      {' '}{view.kind === 'tools' && <ToolsPage onTool={v => { track('tool_open', { tool: v }); setView({ kind: v }) }} />}

      {view.kind === 'handsList' && (
        <div>
          <h1 className="page">ידיים מלאות</h1>
          {' '}<div className="sub">יד שלמה מהחלוקה ועד הסוף, עם ניתוח של כל ההחלטות שלך.</div>
          {' '}<div className="hands-list">
            {PATH.filter(n => n.kind === 'idea').map(n => (
              <button key={n.id} className="tool-btn hands-node" onClick={() => setView({ kind: 'hands', nodeId: n.id })}>
                <span className="tool-ic"><IconCards /></span>
                {' '}<span className="tool-text"><span className="tool-title">{ideaOf(n.idea!).title}<Sep /></span>{' '}<span className="tool-sub">{n.title}</span></span>
                {' '}<IconChevron size={18} className="node-chev" />
              </button>
            ))}
          </div>
        </div>
      )}
      {' '}{view.kind === 'lessons' && <Suspense fallback={<ScreenLoading />}><Tools.LessonsPage progress={progress} rec={rec} onDay={n => setView({ kind: 'day', n })} /></Suspense>}

      {view.kind === 'day' && <Suspense fallback={<ScreenLoading />}><Tools.DayView n={view.n} progress={progress} save={save} /></Suspense>}
      {view.kind === 'table' && (<><h1 className="page">{view.challenge ? 'אתגר היחידה' : 'שולחן אימון'}</h1>
        {' '}{view.challenge && (
          <div className={`challenge-strip${challengeHands >= CHALLENGE_HANDS ? ' done' : ''}`} role="status" aria-live="polite">
            <b>{challengeHands >= CHALLENGE_HANDS ? 'האתגר הושלם!' : `${Math.min(challengeHands, CHALLENGE_HANDS)} מתוך ${CHALLENGE_HANDS} ידיים מלאות`}</b>
            {' '}<span>{ideaOf(view.challenge).title} · יד נספרת כשנשארים בה עד הפלופ</span>
            {' '}<span className="cs-dots" aria-hidden="true">{Array.from({ length: CHALLENGE_HANDS }, (_, i) => <i key={i} className={i < challengeHands ? 'on' : ''} />)}</span>
          </div>
        )}
        {' '}<Suspense fallback={<ScreenLoading />}><Table onMyGame={() => setView({ kind: 'myGame' })} goal={view.challenge ? { done: challengeHands, of: CHALLENGE_HANDS } : undefined} returning={journey.counters.hands > 0} onDecision={(ok, idea) => updateJourney(j => recordExtraDecisions(j, 1, ok ? 1 : 0, new Date(), idea))} onHandDone={(nth = 1) => {
          if (!game.doneNodes.includes('table')) labelXp(TABLE_XP, 'על היד המלאה הראשונה'); completeNodeOnce('table', TABLE_XP); updateJourney(j => recordHand(j)); payChips(COINS.perHand, 'על תרגול', nth > 1)
          if (view.challenge) {
            const idea = view.challenge
            setChallengeHands(h => {
              const n = h + 1
              if (n === CHALLENGE_HANDS) {
                updateGame(g => markExtra(g, `challenge:${idea}`, CHALLENGE_XP)); play('unlock'); haptic('success')
                setCelebs(cs => [...cs, { id: `challenge:${idea}`, kind: 'quest', title: 'אתגר היחידה הושלם!', sub: ideaOf(idea).title, xp: CHALLENGE_XP, icon: 'trophy' }])
              }
              return n
            })
          }
        }} sound={{ on: journey.sound, toggle: () => updateJourney(j => ({ ...j, sound: !j.sound })) }} /></Suspense></>)}
      {' '}{view.kind === 'myGame' && <Suspense fallback={<ScreenLoading />}><MyGame onHand={id => setView({ kind: 'myHand', id })} onLab={() => setView({ kind: 'lab' })} onTable={() => setView({ kind: 'table' })} /></Suspense>}
      {' '}{view.kind === 'myHand' && <Suspense fallback={<ScreenLoading />}><HandPage id={view.id} onPractise={() => setView({ kind: 'lab', hand: view.id })} onGone={() => setView({ kind: 'myGame' })} /></Suspense>}
      {' '}{view.kind === 'lab' && <Suspense fallback={<ScreenLoading />}><Lab start={view.hand ? { kind: 'mine', hand: view.hand } : undefined} onDrill={() => setView({ kind: 'drill' })} onDecision={(ok, idea) => updateJourney(j => recordExtraDecisions(j, 1, ok ? 1 : 0, new Date(), idea))} /></Suspense>}
      {' '}{view.kind === 'exam' && (
        <>
          <h1 className="page">מבחן מסכם</h1>
          {' '}<div className="sub">15 מצבים מהשולחן, 3 מכל רעיון. סיום המבחן משלים את השלב במפה.</div>
          {' '}<div className="drill">
            <h3>המבחן</h3>
            {' '}<Suspense fallback={<ScreenLoading />}><Tools.Quiz makeQuestions={() => buildPathExam()} onDone={() => completeNodeOnce('exam', EXAM_XP)} cta="לסיום" /></Suspense>
          </div>
        </>
      )}
      {' '}{view.kind === 'drill' && (
        <>
          <h1 className="page">תרגול מהיר</h1>
          {' '}<div className="sub">המצבים הקצרים, אחד אחד, עם הסבר מיד אחרי כל החלטה. השיעורים במפה משחקים ידיים מלאות; כאן מתאמנים על נקודה אחת בכל פעם.</div>
          {' '}<div className="day-list">
            {(() => {
              // "חיזוק אישי": the points this player misses most, in one short round (Phase 3)
              const f = personalFocus(trainerProgress, IDEAS.map(i => i.id))
              if (!f) return null
              const idea = ideaOf(f.idea)
              return (
                <button className="day-card personal-drill" onClick={() => setView({ kind: 'drillIdea', idea: f.idea, focus: f.types })}>
                  <div className="day-num"><IconTarget size={24} /></div>
                  {' '}<div>
                    <div className="t">חיזוק אישי</div>
                    {' '}<div className="s">{`${f.types.length === 1 ? 'הנקודה שהכי קשה לך עכשיו' : `${N.point(f.types.length)} שהכי קשות לך עכשיו`} · ${idea.title}`}</div>
                  </div>
                </button>
              )
            })()}
            {IDEAS.map(idea => {
              const pct = masteryPct(trainerProgress, idea.id)
              const way = onTheWay(trainerProgress, idea.id) // round 11: right today, they sit after one more day
              return (
                <button key={idea.id} className="day-card" aria-label={`${idea.letter}. ${idea.title}. ${idea.dayLabel} · ${settledLine(pct, way)}`} onClick={() => setView({ kind: 'drillIdea', idea: idea.id })}>
                  <div className="day-num">{idea.letter}<Sep t=". " /></div>
                  {' '}<div>
                    <div className="t">{idea.title}<Sep t=". " /></div>
                    {' '}<div className="s">{`${idea.dayLabel} · ${settledLine(pct, way)}`}</div>
                  </div>
                </button>
              )
            })}
            {' '}<button className="day-card lab-entry" onClick={() => setView({ kind: 'lab' })}>
              <div className="day-num"><IconCards size={24} /></div>
              {' '}<div><div className="t">{S.pro.lab}<Sep t=". " /></div>{' '}<div className="s">{S.pro.labSub}</div></div>
            </button>
            {' '}{/* round 8 (decision a): the 60-second run is a real entry here (after the drill cards), not only a lesson-end bonus */}
            <button className="day-card speed-entry" onClick={() => setView({ kind: 'speed' })}>
              <div className="day-num"><IconFlame size={24} /></div>
              {' '}<div>
                <div className="t">סבב מהיר · 60 שניות</div>
                {' '}<div className="s">החלטות ברצף: 3 נכונות ברצף נותנות ×2, ו־6 נותנות ×3</div>
              </div>
            </button>
          </div>
        </>
      )}
      {' '}{view.kind === 'daily' && (() => {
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
          onBack={() => setView({ kind: 'path' })}
          onUntypedDecisions={(dec, ok) => { updateJourney(j => recordExtraDecisions(j, dec, ok, new Date(), view.idea)); tallyAnswers(ok, dec); earnCoins(COINS.perCorrect * ok, 'על תשובות נכונות') }}
          onXp={xp => updateGame(g => ({ ...g, xp: g.xp + xp }))}
          onFinish={finishCoinSession}
          endInfo={() => ({
            streak: streakOf(game),
            streakUp: false,
            goal: { ...goalProgress(prefs.dailyGoal ?? 'lesson', journey), label: GOAL_HE[prefs.dailyGoal ?? 'lesson'].title },
            quests: questProgress(journey).map(q => ({ title: q.quest.title, done: q.done })),
            chips: lastChips.current,
          })}
        />
        </Suspense>
      )}
      {' '}{view.kind === 'speed' && <Suspense fallback={<ScreenLoading />}><SpeedRound tapOnly={false} onDecisions={countSpeed} onDone={xp => { if (xp > 0) updateGame(g => ({ ...g, xp: g.xp + xp })); goBack({ kind: 'drill' }) }} /></Suspense>}
      {' '}{view.kind === 'ranges' && <Suspense fallback={<ScreenLoading />}><Tools.RangesPage /></Suspense>}
      {view.kind === 'checklist' && <Suspense fallback={<ScreenLoading />}><Tools.ChecklistPage /></Suspense>}
      {view.kind === 'glossary' && <Suspense fallback={<ScreenLoading />}><Tools.GlossaryPage /></Suspense>}
      {view.kind === 'cheatsheet' && <Suspense fallback={<ScreenLoading />}><Tools.CheatSheetPage /></Suspense>}
      {view.kind === 'settings' && <SettingsPage prefs={prefs} onPrefs={updatePrefs} />}
      {view.kind === 'shop' && <ShopPage j={journey} onBuy={id => updateJourney(j => { const r = buy(j.wallet, id); return r.ok ? { ...j, wallet: r.wallet } : j })} onWear={look => updateJourney(j => ({ ...j, look }))} />}
      {view.kind === 'placement' && (
        <Suspense fallback={<ScreenLoading />}><Placement
          key={view.idea}
          tapOnly={prefs.tapOnly === true || reducedMotion()}
          onOver={() => setPlacementOver(true)}
          idea={ideaOf(view.idea)}
          progress={trainerProgress}
          onSave={p => saveTrainer(p)}
          onPass={(right, total) => { const st = settleIdea(tpRef.current, view.idea); tpRef.current = st; setTrainerProgress(st); saveTrainerProgress(st); updateGame(g => skipIdea(g, view.idea)); updateJourney(j => recordLesson(j, `בדיקה ודילוג: ${ideaOf(view.idea).title}`, right, total)) }}
          onStartLesson={() => { const nx = nextNode(); if (nx) openNode(nx); else setView({ kind: 'path' }) }}
          onExit={() => setView({ kind: 'path' })}
        /></Suspense>
      )}

      <TabBar tab={tab} prize={seasonReady(journey).length > 0} onTab={k => setView({ kind: k })} />
      </ErrorBoundary>
      {/* round 3: no celebration over the skip check's cards — they wait for its result screen */}
      <Celebrations items={(view.kind === 'placement' && !placementOver) || inLesson ? [] : celebs} toastOnly={view.kind === 'table' || view.kind === 'friday' || view.kind === 'cup'} onDone={id => setCelebs(c => c.filter(x => x.id !== id))} />
      {' '}<DebugPanel />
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
      {' '}<button className="dbg-share-btn" onClick={async () => {
        // dev check (brief task 1): render the share card for every kind
        const { shareCardBlob } = await import('./share')
        const kinds = [
          { kind: 'lesson', lessonTitle: 'שיעור 2', ideaTitle: 'לא כל יד משחקים', xp: 140, streak: 3 },
          { kind: 'streak', xp: 520, streak: 7 },
          { kind: 'week', ideaTitle: 'מתי שווה לשלם על הקלף הבא', xp: 800, streak: 12 },
          { kind: 'level', levelTitle: 'רמה 5', xp: 1000, streak: 30 },
        ] as const
        const urls = await Promise.all(kinds.map(async k => URL.createObjectURL(await shareCardBlob({ ...k }))))
        setShareUrls(urls)
      }}>share cards</button>
      {' '}{shareUrls.length > 0 && <div className="dbg-share">{shareUrls.map(u => <img key={u} src={u} alt="share card" />)}</div>}
      <ol>{events.slice().reverse().map((e, i) => <li key={i}><code>{new Date(e.t).toLocaleTimeString('en-GB')}</code> <b>{e.name}</b> {JSON.stringify(e.props)}</li>)}</ol>
    </div>
  )
}
