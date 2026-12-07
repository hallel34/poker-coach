// "החבר'ה של ערב שישי" (2026-12-06): the Friday screen — the home-game ladder, the daily hand,
// the Friday group (a link, no server) and head to head on one phone. Lazy chunk.
// No money, no live table, no debt: chips are practice chips, the score is decision quality.
import { useEffect, useMemo, useState } from 'react'
import './friday.css'
import Table from '../Table'
import { CardView } from '../App'
import { parseCards, fmtILS } from '../scenarios'
import { withCards } from '../RichText'
import { STREET_HE } from '../hands'
import type { ScriptedHand } from '../hands'
import { hash32 } from '../daily'
import { RULE_BY_ID } from '../content/smartRules'
import { localNickname } from '../nick'
import { scheduleRevenge } from '../reminders'
import { play } from '../sound'
import { haptic } from '../haptics'
import type { CharId, Character, MatchState, LadderProgress } from './ladder'
import { LADDER, MATCH_HANDS, WIN_PCT, charById, newMatch, addDecision, addHand, matchOver, matchPct, matchWon, judge, shareLine, loadLadder, saveLadder, recordMatch, charState, revengeDue, revengeAt, ladderDone } from './ladder'
import type { DailyResult } from './daily'
import { Dialog } from '../Dialog'
import { Sep } from '../Stat'
import { dateKey, fridayHand, scoreChoices, reviewChoices, handRule, loadDaily, recordDaily, FRIDAY_DAILY_KEY, h2hHand, h2hCompare, crowdLine } from './daily'
import type { Group } from './group'
import { GROUP_KEY, FRIDAY, INVITE_LINE, newCode, cleanNick, groupLink, readGroupHash, mergeGroups, addMyResult, weeklyTable, myPlace, groupStat, gameDayLine, shareText, whatsappUrl, MAX_NICK } from './group'
import type { Face } from './places'
import { PLACES, ambienceLine, needsBreak, BREAK_LINE, faceFor, FACE_LABEL } from './places'

const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const set = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
const loadGroup = (): Group | null => { try { return JSON.parse(get(GROUP_KEY) ?? 'null') as Group | null } catch { return null } }
const saveGroup = (g: Group) => set(GROUP_KEY, JSON.stringify(g))
const appBase = () => (typeof location !== 'undefined' ? location.origin + location.pathname : '')
const DAY_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const SESSION_START = Date.now()
let breakShown = false

// ---------- a character's face (our own simple drawing) ----------
const SKIN: Record<CharId, [string, string]> = {
  dani: ['#e9b98f', '#6b4a2b'], ron: ['#f1c7a0', '#2f2a26'], avi: ['#d9a47a', '#8a8a8a'],
  sagi: ['#efc09a', '#b3271d'], dod: ['#d7a073', '#4b5a2a'], champ: ['#e5b088', '#c9a14a'],
}
export function CharFace({ id, face = 'calm', size = 56 }: { id: CharId; face?: Face; size?: number }) {
  const [skin, hair] = SKIN[id]
  const mouth = face === 'smile' ? 'M20 38 Q28 46 36 38' : face === 'sour' ? 'M20 42 Q28 36 36 42' : face === 'defeated' ? 'M21 42 Q28 38 35 42' : 'M21 40 L35 40'
  return (
    <svg className={`cf cf-${face}`} width={size} height={size} viewBox="0 0 56 56" role="img" aria-label={`${charById(id)!.name}, ${FACE_LABEL[face]}`}>
      <circle cx="28" cy="30" r="20" fill={skin} />
      {' '}<path d={id === 'dod' ? 'M8 24 Q28 4 48 24 L48 20 Q28 2 8 20 Z' : 'M9 26 Q12 8 28 8 Q44 8 47 26 Q40 16 28 16 Q16 16 9 26 Z'} fill={hair} />
      {' '}{id === 'champ' && <path d="M18 9 L22 2 L28 8 L34 2 L38 9 Z" fill="#f2c94c" />}
      {id === 'avi' && <rect x="15" y="26" width="26" height="6" rx="3" fill="#1d1d1d" opacity="0.85" />}
      {face === 'defeated'
        ? <><path d="M18 27 L24 31 M24 27 L18 31 M32 27 L38 31 M38 27 L32 31" stroke="#2b2b2b" strokeWidth="2" strokeLinecap="round" /></>
        : id !== 'avi' && <><circle cx="21" cy="29" r="2.4" fill="#2b2b2b" /><circle cx="35" cy="29" r="2.4" fill="#2b2b2b" /></>}
      <path d={mouth} stroke="#7a2b1f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}

// ---------- one scripted hand, decision by decision (daily hand, head to head) ----------
function HandPlay({ hand, title, onDone }: { hand: ScriptedHand; title: string; onDone: (choices: number[]) => void }) {
  const [choices, setChoices] = useState<number[]>([])
  const di = choices.length
  const d = hand.decisions[Math.min(di, hand.decisions.length - 1)]
  // a fixed order per hand (the same for everyone), not the scripted order
  const order = useMemo(() => d.actions.map((_, i) => i).sort((a, b) => hash32(`${hand.id}:${di}:${a}`) - hash32(`${hand.id}:${di}:${b}`)), [hand.id, di, d])
  const hero = parseCards(hand.hero)
  const board = d.board ? parseCards(d.board) : []
  const pick = (i: number) => {
    const next = [...choices, i]
    haptic('light')
    if (d.actions[i].end || next.length >= hand.decisions.length) onDone(next)
    else setChoices(next)
  }
  return (
    <div className="fr-play">
      <div className="fr-play-meta" role="group" aria-label={`${STREET_HE[d.street]} · ${title}`}><span className="street-pill" aria-hidden="true">{STREET_HE[d.street]}</span>{' '}<span aria-hidden="true">{title}</span></div>
      {' '}{di === 0 && <div className="fr-intro">{hand.intro.map((l, k) => <p key={k}>{withCards(l)}{' '}</p>)}</div>}
      <div className="fr-situation"><p className="q-text">{d.situation}</p></div>
      {' '}<div className="felt-box fr-felt">
        <div className="pot-line">בקופה: {fmtILS(d.potBefore)}{d.cost ? ` · כדי להישאר: ${fmtILS(d.cost)}` : ''}</div>
        {' '}<div className="felt-row">
          <div className="felt-hero"><div className="felt-hero-cards">{hero.map((c, k) => <CardView key={k} c={c} />)}</div>{' '}<div className="felt-label">היד שלך</div></div>
          {' '}{board.length > 0 && <div className="felt-board-wrap"><div className="felt-board">{board.map((c, k) => <CardView key={k} c={c} />)}</div>{' '}<div className="felt-label">על הלוח</div></div>}
        </div>
      </div>
      {' '}<div className="fr-actions">
        {order.map(i => <button key={`${di}-${i}`} className="opt-btn" onClick={() => pick(i)}>{d.actions[i].label}{' '}</button>)}
      </div>
    </div>
  )
}

// ---------- the daily hand ----------
function DailyHand({ group, onGroup, onBack }: { group: Group | null; onGroup: (g: Group) => void; onBack: () => void }) {
  const today = dateKey()
  const hand = useMemo(() => fridayHand(today), [today])
  const [all, setAll] = useState(() => loadDaily(get))
  const mine: DailyResult | undefined = all[today]
  const finish = (choices: number[]) => {
    const r: DailyResult = { date: today, handId: hand.id, choices, score: scoreChoices(hand, choices) }
    const next = recordDaily(all, r)
    set(FRIDAY_DAILY_KEY, JSON.stringify(next)); setAll(next)
    play(r.score >= 70 ? 'win' : 'tap')
    if (group?.me) { const g = addMyResult(group, group.me, { date: today, score: r.score, choices }); saveGroup(g); onGroup(g) }
  }
  if (!mine) return (
    <div className="fr-page">
      <h1 className="page">יד אחת ביום</h1>
      {' '}<p className="sub">אותה יד לכולם היום, וניסיון אחד. הציון הוא איכות ההחלטות, לא מי לקח את הקופה.</p>
      {' '}<HandPlay hand={hand} title={`היד של ${today.split('-').reverse().join('.')}`} onDone={finish} />
    </div>
  )
  const rev = reviewChoices(hand, mine.choices)
  const rule = handRule(hand)
  const stat = group ? groupStat(group, hand, today, mine.choices) : null
  const best = rev.find(r => !r.good) ?? rev[rev.length - 1]
  const bestAt = rev.indexOf(best)
  const crowd = crowdLine(hand, bestAt, today, mine.choices[bestAt])
  return (
    <div className="fr-page">
      <h1 className="page">יד אחת ביום</h1>
      {' '}<div className="fr-score" role="status"><b>{mine.score}</b><Sep t=" " /><span>מתוך 100</span></div>
      {' '}<p className="sub">{mine.score === 100 ? 'כל ההחלטות נכונות. ככה משחקים בערב שישי.' : 'היד של מחר מחכה. בינתיים, זה מה שכדאי לזכור:'}</p>
      {' '}<div className="fr-crowd">{crowd}</div>
      {' '}{stat && <div className="fr-stat">{stat}</div>}
      <div className="fr-best">
        <div className="fr-k">המהלך הטוב ביותר {best.street}</div>
        {' '}<p><b>{best.best}</b></p>
        {' '}<p>{best.why}</p>
      </div>
      {' '}<div className="fr-rule"><div className="fr-k">הכלל מהמודול</div>{' '}<p><b>{rule.title}</b></p>{' '}<p>{rule.line}</p></div>
      {' '}<ol className="fr-review">
        {rev.map((r, i) => <li key={i} className={r.good ? 'ok' : 'bad'}><b>{r.street}</b><Sep t=": " /><span>{r.mine ? `בחרת: ${r.mine}` : 'לא הגעת לכאן'}</span>{!r.good && <><Sep t=". " /><span>הטוב ביותר: {r.best}</span></>}{' '}</li>)}
      </ol>
      {' '}{group && <GroupShare group={group} label="שולחים את התוצאה לקבוצה" />}
      <button className="big-btn ghost" onClick={onBack}>חזרה לערב שישי</button>
    </div>
  )
}

function GroupShare({ group, label }: { group: Group; label: string }) {
  const [copied, setCopied] = useState(false)
  const link = groupLink(appBase(), group, dateKey())
  return (
    <div className="fr-share">
      <a className="big-btn fr-wa" href={whatsappUrl(shareText(link, group.code))} target="_blank" rel="noopener noreferrer">{label}</a>
      {' '}<button className="link-btn" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => {}) }}>{copied ? 'הקישור הועתק' : 'העתקת הקישור'}</button>
    </div>
  )
}

// ---------- the group ----------
function GroupPage({ group, onGroup, onBack }: { group: Group | null; onGroup: (g: Group) => void; onBack: () => void }) {
  const [nick, setNick] = useState(group?.me ?? localNickname() ?? '')
  const [day, setDay] = useState(group?.day ?? FRIDAY)
  const today = dateKey()
  const n = cleanNick(nick)
  if (!group || !group.me) return (
    <div className="fr-page">
      <h1 className="page">{group ? `קבוצה ${group.code}` : 'קבוצת ערב שישי'}</h1>
      {' '}<p className="sub">בלי כסף ובלי שולחן חי. כל החבר'ה משחקים את אותה יד יומית, ויש טבלה שבועית של הקבוצה.</p>
      {' '}<label className="fr-field"><span>הכינוי שלך בקבוצה</span>{' '}<input value={nick} maxLength={MAX_NICK} onChange={e => setNick(e.target.value)} placeholder="למשל: דנה" /></label>
      {' '}{!group && <label className="fr-field"><span>באיזה יום משחקים?</span>{' '}<select value={day} onChange={e => setDay(Number(e.target.value))}>{DAY_HE.map((d, i) => <option key={i} value={i}>{`יום ${d}`}</option>)}</select></label>}
      <button className="big-btn" disabled={!n} onClick={() => {
        const base: Group = group ?? { code: newCode(), day, results: [] }
        const mineToday = loadDaily(get)[today]
        const g = mineToday ? addMyResult(base, n, { date: today, score: mineToday.score, choices: mineToday.choices }) : { ...base, me: n }
        saveGroup(g); onGroup(g)
      }}>{group ? 'מצטרפים לקבוצה' : 'פותחים קבוצה'}</button>
      {' '}<p className="muted">הכינוי נשמר רק במכשיר הזה, ועובר לחברים רק בקישור ששולחים מכאן.</p>
      {' '}<button className="big-btn ghost" onClick={onBack}>חזרה</button>
    </div>
  )
  const table = weeklyTable(group, today)
  return (
    <div className="fr-page">
      <h1 className="page">קבוצה {group.code}</h1>
      {' '}<p className="sub">משחקים ביום {DAY_HE[group.day]}. הטבלה מתאפסת בכל יום ראשון.</p>
      {' '}<h2 className="fr-h2">גדולי השולחן השבוע</h2>
      {' '}{table.length === 0
        ? <p className="muted">עדיין אין תוצאות השבוע. משחקים את היד היומית ושולחים קישור.</p>
        : <ol className="fr-table">{table.map(r => <li key={r.nick} className={r.nick === group.me ? 'me' : ''}><span className="pl">{r.place}</span>{' '}<span className="nk">{r.nick}</span>{' '}<span className="sc">{r.total} נקודות</span>{' '}<span className="dy">{r.days === 1 ? 'יום אחד' : `${r.days} ימים`}</span>{' '}</li>)}</ol>}
      <p className="fr-invite">{INVITE_LINE}</p>
      {' '}<GroupShare group={group} label="שליחת הקישור לחבר'ה בוואטסאפ" />
      {' '}<p className="muted">כל חבר משחק את היד של היום, והקישור שהוא שולח בחזרה מעדכן את הטבלה אצלך.</p>
      {' '}<button className="big-btn ghost" onClick={onBack}>חזרה</button>
    </div>
  )
}

// ---------- head to head on one phone ----------
function HeadToHead({ onBack }: { onBack: () => void }) {
  const [seed] = useState(() => String(Date.now()))
  const hand = useMemo(() => h2hHand(seed), [seed])
  const [names, setNames] = useState(['', ''])
  const [phase, setPhase] = useState<'names' | 'a' | 'pass' | 'b' | 'end'>('names')
  const [a, setA] = useState<number[]>([])
  const [b, setB] = useState<number[]>([])
  const nm = (i: number) => cleanNick(names[i]) || `שחקן ${i + 1}`
  const [leaving, setLeaving] = useState(false)
  // round 8: leaving in the middle asks first, like leaving a lesson
  const exitBar = (
    <>
      <div className="fr-h2h-bar"><button type="button" className="link-btn fr-h2h-exit" onClick={() => setLeaving(true)}>יציאה</button></div>
      {leaving && (
        <div className="ex-confirm-back fr-confirm-back">
          <Dialog className="ex-confirm" labelledBy="h2h-exit-h" onClose={() => setLeaving(false)}>
            <h3 id="h2h-exit-h">לצאת מראש בראש?</h3>
            {' '}<p>ההחלטות של היד הזאת לא יישמרו.</p>
            {' '}<button className="big-btn" onClick={() => setLeaving(false)}>להמשיך לשחק</button>
            {' '}<button className="big-btn secondary" onClick={onBack}>לצאת</button>
          </Dialog>
        </div>
      )}
    </>
  )
  if (phase === 'names') return (
    <div className="fr-page">
      <h1 className="page">ראש בראש</h1>
      {' '}<p className="sub">שני שחקנים, טלפון אחד. כל אחד מחליט על אותה יד בלי לראות מה השני בחר. בסוף רואים מי צדק, ולמה.</p>
      {' '}{[0, 1].map(i => <label key={i} className="fr-field"><span>{`שחקן ${i + 1}`}</span>{' '}<input value={names[i]} maxLength={MAX_NICK} onChange={e => setNames(n => n.map((x, k) => (k === i ? e.target.value : x)))} /></label>)}
      <button className="big-btn" onClick={() => setPhase('a')}>מתחילים</button>
      {' '}<button className="big-btn ghost" onClick={onBack}>חזרה</button>
    </div>
  )
  if (phase === 'a') return <div className="fr-page">{exitBar}<HandPlay key="a" hand={hand} title={`התור של ${nm(0)}`} onDone={c => { setA(c); setPhase('pass') }} /></div>
  if (phase === 'pass') return (
    <div className="fr-page fr-pass">
      {exitBar}
      <h1 className="page">מעבירים את הטלפון</h1>
      {' '}<p className="sub">{`${nm(0)}: סיום. עכשיו התור של ${nm(1)}, בלי להציץ.`}</p>
      {' '}<button className="big-btn" onClick={() => setPhase('b')}>{`${nm(1)}, מתחילים`}</button>
    </div>
  )
  if (phase === 'b') return <div className="fr-page">{exitBar}<HandPlay key="b" hand={hand} title={`התור של ${nm(1)}`} onDone={c => { setB(c); setPhase('end'); play('win') }} /></div>
  const r = h2hCompare(hand, a, b)
  return (
    <div className="fr-page">
      <h1 className="page">{r.winner === 'tie' ? 'תיקו' : `הניצחון של ${nm(r.winner === 'a' ? 0 : 1)}`}</h1>
      {' '}<div className="fr-h2h-score" role="group" aria-label={`${nm(0)}: ${r.scoreA}, ${nm(1)}: ${r.scoreB}`}><span aria-hidden="true">{nm(0)}: {r.scoreA}</span>{' '}<span aria-hidden="true">{nm(1)}: {r.scoreB}</span></div>
      {' '}<ol className="fr-review">
        {r.rows.map((x, i) => (
          <li key={i}>
            <b>{x.street}</b>
            {' '}<div className={x.aGood ? 'ok' : 'bad'}>{`${nm(0)}: ${x.a ?? 'לא הגיע לכאן'}`}</div>
            {' '}<div className={x.bGood ? 'ok' : 'bad'}>{`${nm(1)}: ${x.b ?? 'לא הגיע לכאן'}`}</div>
            {' '}<div>{`הנכון: ${x.best}. ${x.why}`}</div>
          </li>
        ))}
      </ol>
      {' '}{(() => { const last = hand.decisions[hand.decisions.length - 1]; return last.street !== 'river' ? <p className="fr-note">{`היד נעצרת ב${STREET_NAME[last.street] ?? 'רחוב הזה'}: שם הייתה ההחלטה החשובה. את מה שקורה אחריה לא משחקים בתרגיל.`}</p> : null })()}
      {' '}<button className="big-btn ghost" onClick={onBack}>חזרה לערב שישי</button>
    </div>
  )
}
const STREET_NAME: Record<string, string> = { preflop: 'לפני הפלופ', flop: 'פלופ', turn: 'טרן', river: 'ריבר' }

// ---------- a ladder match at the practice table ----------
function Match({ c, onEnd, onQuit }: { c: Character; onEnd: (m: MatchState) => void; onQuit: () => void }) {
  const [m, setM] = useState(() => newMatch(c.id))
  const [face, setFace] = useState<Face>('calm')
  const place = PLACES[LADDER.findIndex(x => x.id === c.id)]
  const over = matchOver(m)
  const brk = needsBreak(SESSION_START, Date.now(), breakShown)
  if (brk) breakShown = true
  const strip = (
    <div className="fr-strip" role="status" aria-live="polite">
      <CharFace id={c.id} face={face} size={44} />
      {' '}<div className="fr-strip-t">
        <b>{c.name}</b>{' '}<span>{`${place.name} · החלטות טובות ${m.good} מתוך ${m.total}`}</span>
        {' '}<span className="fr-amb">{brk ? BREAK_LINE : m.hands >= 4 ? c.tell : ambienceLine(place, m.hands)}</span>
      </div>
    </div>
  )
  return (
    <Table match={{
      villain: c.seat, title: `מול ${c.name}`, handNo: m.hands + 1, of: MATCH_HANDS, over, strip,
      onDecision: s => setM(x => addDecision(x, judge(c.id, s))),
      onHandEnd: e => {
        setFace(faceFor(e.charFolded ? 'folded' : e.charWon ? (e.showdown ? 'won' : 'bluff-won') : 'lost'))
        setM(x => addHand(x))
      },
      onExit: () => (over ? onEnd(m) : onQuit()),
    }} />
  )
}

function MatchResult({ c, m, onBack }: { c: Character; m: MatchState; onBack: () => void }) {
  const won = matchWon(m)
  const line = shareLine(m)
  const rule = RULE_BY_ID[c.ruleId]
  useEffect(() => { play(won ? 'win' : 'tap'); if (won) haptic('success') }, [won])
  const share = async () => {
    const text = `${line}\n${appBase()}`
    try { if (navigator.share) { await navigator.share({ text }); return } } catch { return }
    window.open(whatsappUrl(text), '_blank', 'noopener')
  }
  return (
    <Dialog className="fr-page" labelledBy="fr-result-h" onClose={onBack}>
      <div className={`fr-card${won ? ' won' : ''}`}>
        <CharFace id={c.id} face={won ? 'defeated' : 'smile'} size={72} />
        {' '}<div className="fr-card-t" id="fr-result-h">{line}</div>
        {' '}<div className="fr-card-s">{`${matchPct(m)}% החלטות טובות · צריך ${WIN_PCT}%`}</div>
      </div>
      {' '}<p className="sub">{won ? `${c.name} מובס. הוא נשאר על השביל, והבא כבר מחכה.` : `${c.name} ניצח הפעם. הוא יחזור בעוד יומיים לנקמה.`}</p>
      {' '}<div className="fr-rule"><div className="fr-k">הכלל נגד {c.name}</div>{' '}<p><b>{rule?.title}</b></p>{' '}<p>{rule?.rule}</p></div>
      {' '}{m.notes.length > 0 && <ul className="fr-notes">{m.notes.slice(0, 3).map(n => <li key={n}>{n}{' '}</li>)}</ul>}
      <button className="big-btn" onClick={() => { void share() }}>שיתוף התוצאה</button>
      {' '}<button className="big-btn ghost" onClick={onBack}>חזרה לשביל</button>
    </Dialog>
  )
}

// ---------- the home of Friday ----------
type Sub = { k: 'home' } | { k: 'intro'; id: CharId } | { k: 'match'; id: CharId } | { k: 'result'; id: CharId; m: MatchState } | { k: 'daily' } | { k: 'group' } | { k: 'h2h' }

export default function Friday({ onExitMatch }: { onExitMatch?: () => void } = {}) {
  const [sub, setSub] = useState<Sub>({ k: 'home' })
  const [ladder, setLadder] = useState<LadderProgress>(() => loadLadder())
  const [group, setGroup] = useState<Group | null>(() => {
    // a group link opened here: merge it, then drop it from the address bar
    const fromLink = typeof location !== 'undefined' ? readGroupHash(location.hash) : null
    if (!fromLink) return loadGroup()
    const g = mergeGroups(loadGroup(), fromLink, dateKey())
    saveGroup(g)
    try { history.replaceState(history.state, '', location.pathname + location.search) } catch { /* ignore */ }
    return g
  })
  useEffect(() => { window.scrollTo?.(0, 0) }, [sub.k])
  const now = new Date()
  const today = dateKey(now)
  const playedToday = !!loadDaily(get)[today]

  if (sub.k === 'daily') return <DailyHand group={group} onGroup={setGroup} onBack={() => setSub({ k: 'home' })} />
  if (sub.k === 'group') return <GroupPage group={group} onGroup={setGroup} onBack={() => setSub({ k: 'home' })} />
  if (sub.k === 'h2h') return <HeadToHead onBack={() => setSub({ k: 'home' })} />
  if (sub.k === 'match') {
    const c = charById(sub.id)!
    return <Match c={c} onQuit={() => { onExitMatch?.(); setSub({ k: 'home' }) }} onEnd={m => {
      const p = recordMatch(ladder, m); saveLadder(p); setLadder(p)
      const at = revengeAt(p, c.id)
      if (at) void scheduleRevenge(c.revenge, at)
      onExitMatch?.(); setSub({ k: 'result', id: c.id, m })
    }} />
  }
  if (sub.k === 'result') return <MatchResult c={charById(sub.id)!} m={sub.m} onBack={() => setSub({ k: 'home' })} />
  if (sub.k === 'intro') {
    const c = charById(sub.id)!
    const i = LADDER.findIndex(x => x.id === c.id)
    const rule = RULE_BY_ID[c.ruleId]
    return (
      <div className="fr-page">
        <div className="fr-intro-card">
          <CharFace id={c.id} size={88} />
          {' '}<h1 className="page">{c.name}</h1>
          {' '}<div className="fr-nick">{c.nick} · {PLACES[i].name}</div>
        </div>
        {' '}<div className="fr-rule"><div className="fr-k">איך מנצחים אותו</div>{' '}<p>{c.howToWin}</p>{' '}<p className="muted">{`הכלל: ${rule?.title ?? ''}`}</p></div>
        {' '}<p className="sub">{`${MATCH_HANDS} ידיים בשולחן האימון. השחקנים האחרים יושבים ומקפלים, ההכרעה רק בינך לבין היריב. מנצחים ב־${WIN_PCT}% החלטות טובות, לא בצ׳יפים.`}</p>
        {' '}<button className="big-btn" onClick={() => setSub({ k: 'match', id: c.id })}>מתיישבים מול {c.name}</button>
        {' '}<button className="big-btn ghost" onClick={() => setSub({ k: 'home' })}>חזרה</button>
      </div>
    )
  }

  const due = revengeDue(ladder, now)
  const gd = gameDayLine(group, now, today)
  const place = group ? myPlace(group, today) : null
  const brk = needsBreak(SESSION_START, Date.now(), breakShown)
  return (
    <div className="fr-page fr-home">
      <h1 className="page">החבר'ה של ערב שישי</h1>
      {' '}<p className="sub">שולחן ביתי, שישה חבר'ה, וכלל אחד נגד כל אחד מהם. בלי כסף אמיתי.</p>
      {' '}{brk && <div className="fr-banner soft" onClick={() => { breakShown = true }}>{BREAK_LINE}</div>}
      {gd && <button className="fr-banner" onClick={() => setSub({ k: 'daily' })}>{gd}</button>}
      {due.map(c => <button key={c.id} className="fr-banner hot" onClick={() => setSub({ k: 'intro', id: c.id })}><CharFace id={c.id} face="smile" size={32} />{' '}<span>{c.revenge}</span></button>)}

      <h2 className="fr-h2">השביל</h2>
      {' '}<ol className="fr-ladder">
        {LADDER.map((c, i) => {
          const st = charState(ladder, c.id, now)
          const back = revengeAt(ladder, c.id)
          const days = back ? Math.max(1, Math.ceil((back.getTime() - now.getTime()) / 864e5)) : 0
          const can = st === 'open' || st === 'revenge'
          return (
            <li key={c.id} className={`fr-step s-${st}`}>
              <button className="fr-step-btn" disabled={!can} onClick={() => setSub({ k: 'intro', id: c.id })}
                aria-label={`${c.name}, ${c.nick}, ${PLACES[i].name}. ${st === 'beaten' ? 'ניצחת אותו' : st === 'locked' ? 'עוד לא נפתח' : st === 'waiting' ? `חוזר בעוד ${days === 1 ? 'יום' : `${days} ימים`}` : st === 'revenge' ? 'חזר לנקמה' : 'מחכה לך'}`}>
                <CharFace id={c.id} face={st === 'beaten' ? 'defeated' : st === 'revenge' ? 'smile' : 'calm'} size={52} />
                {' '}<span className="fr-step-t">
                  <b>{c.name}</b>{' '}<span>{c.nick}</span>{' '}<span className="fr-place">{PLACES[i].name}</span>
                </span>
                {' '}<span className="fr-tag">{st === 'beaten' ? 'מובס' : st === 'locked' ? 'מחכה בתור' : st === 'waiting' ? (days === 1 ? 'חוזר מחר' : `חוזר בעוד ${days} ימים`) : st === 'revenge' ? 'נקמה' : 'עכשיו'}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {' '}{ladderDone(ladder) && <div className="fr-banner">ניצחת את כל החבר'ה. הכתר של ערב שישי אצלך.</div>}

      <div className="fr-grid">
        <button className="tool-btn fr-tile" onClick={() => setSub({ k: 'daily' })}>
          <span className="tool-text"><span className="tool-title">יד אחת ביום<Sep /></span>{' '}<span className="tool-sub">{playedToday ? 'שיחקת היום. התוצאה והכלל מחכים.' : 'אותה יד לכולם, ניסיון אחד'}</span></span>
        </button>
        {' '}<button className="tool-btn fr-tile" onClick={() => setSub({ k: 'group' })}>
          <span className="tool-text"><span className="tool-title">{group ? `קבוצה ${group.code}` : 'קבוצת ערב שישי'}<Sep /></span>{' '}<span className="tool-sub">{place ? `מקום ${place.place} מתוך ${place.of} השבוע` : group ? 'הטבלה השבועית' : 'קוד, קישור לוואטסאפ וטבלה שבועית'}</span></span>
        </button>
        {' '}<button className="tool-btn fr-tile" onClick={() => setSub({ k: 'h2h' })}>
          <span className="tool-text"><span className="tool-title">ראש בראש<Sep /></span>{' '}<span className="tool-sub">שניים על טלפון אחד, אותה יד</span></span>
        </button>
      </div>
      {' '}<p className="muted fr-foot">בלי הרשמה, בלי פרסומות, בלי רכישות. הצ׳יפים לאימון בלבד.</p>
    </div>
  )
}

// A small line on the path: revenge or game day (lazy, so the main screen stays light).
export function FridayBanner({ onOpen }: { onOpen: () => void }) {
  const now = new Date()
  const ladder = loadLadder()
  const due = revengeDue(ladder, now)[0]
  const gd = gameDayLine(loadGroup(), now, dateKey(now))
  useEffect(() => {
    const next = LADDER.map(c => ({ c, at: revengeAt(ladder, c.id) })).filter(x => x.at && x.at.getTime() > Date.now()).sort((a, b) => a.at!.getTime() - b.at!.getTime())[0]
    if (next) void scheduleRevenge(next.c.revenge, next.at)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const text = due ? due.revenge : gd
  if (!text) return null
  return <button className="fr-banner fr-path-banner" onClick={onOpen}>{due && <CharFace id={due.id} face="smile" size={32} />}{' '}<span>{text}</span></button>
}
