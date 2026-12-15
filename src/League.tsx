// The weekly table with friends on the path (15.12.2026). Loaded on demand, only in builds with
// accounts (Supabase). Three faces:
//  - a guest who opened a friend's link: "<name> הזמין אותך לטבלה השבועית" + join
//  - any other guest with a finished lesson: the offer to compete + join
// Like Duolingo, a player is in the table from the first open: the card signs them in in the background,
// no email (Supabase anonymous sign-in), at most once a day if it fails. If that is switched off in
// Supabase, the guest cards stay, and their button falls back to the email sign-in in settings.
//  - signed in: this week's XP of the player and their friends, and "הזמנת חבר"
// When the database part is not there yet (supabase/league.sql not run), a signed-in player
// sees nothing new.
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentAccount, joinWithoutEmail, ensureProfile } from './cloud'
import { weekKey } from './journey'
import type { Journey } from './journey'
import type { GameState } from './game'
import { streakOf } from './game'
import { xpAmount } from './hebrew'
import { S } from './strings'
import {
  weekXp, rankRows, standingLine, resetLine, inviteText, inviteUrl, addFriendError,
  pendingInvite, clearInvite, fetchLeague, pushWeek, myInviteCode, addFriend, inviterName,
  claimWeekPrize, lastWeekKey, lastWeekLine, trophiesLine,
} from './league'
import type { Ranked } from './league'

const LATER_KEY = 'pokerbear-league-later'
const LATER_DAYS = 7
const DEFAULT_NICK = /^דוב \S+ \d{3}$/
function laterActive(): boolean {
  try { const t = Number(localStorage.getItem(LATER_KEY)); return t > 0 && Date.now() - t < LATER_DAYS * 86_400_000 } catch { return false }
}

// the background join: tried at most once a day (so a switched-off setting costs one request a day)
const AUTO_KEY = 'pokerbear-autojoin'
// Not in automated browsers (tests, scripts): they would make an account in the live project on every run.
function autoJoinDue(): boolean {
  if (navigator.webdriver) return false
  try { const t = Number(localStorage.getItem(AUTO_KEY)); return !(t > 0 && Date.now() - t < 86_400_000) } catch { return false }
}

function maybeSignedIn(): boolean {
  try { if (localStorage.getItem('pokerbear-auth')) return true } catch { /* private mode */ }
  return /access_token|[?&]code=/.test(location.hash + location.search)
}

type St = { kind: 'loading' } | { kind: 'guest' } | { kind: 'in'; rows: Ranked[] } | { kind: 'off' }

export default function LeagueCard({ game, journey, onSignIn, onSettings, showGuest, onWeekResult }: {
  game: GameState; journey: Journey; onSignIn: () => void; onSettings: () => void; showGuest: boolean
  // last week's place was asked for: remember the week, and give the prize when it is new
  onWeekResult: (week: string, place: number | null, fresh: boolean) => void
}) {
  const [st, setSt] = useState<St>({ kind: 'loading' })
  const [note, setNote] = useState('')
  const [inviter, setInviter] = useState<string | null>(null)
  const [invite] = useState(pendingInvite)
  const [later, setLater] = useState(laterActive)
  const [sharing, setSharing] = useState(false)
  const [joining, setJoining] = useState(false)
  const code = useRef<string | null>(null)
  const [lastWeek, setLastWeek] = useState('')
  const asked = useRef(journey.prizeWeek)
  asked.current = journey.prizeWeek
  const xp = weekXp(journey.days)
  const streak = streakOf(game)

  const load = useCallback(async () => {
    // no saved session and no sign-in coming back in the address: a guest, without loading the accounts library
    let acc = maybeSignedIn() ? await currentAccount().catch(() => null) : null
    if (!acc && autoJoinDue()) {
      try { localStorage.setItem(AUTO_KEY, String(Date.now())) } catch { /* private mode */ }
      if (await joinWithoutEmail().catch(() => false)) acc = await currentAccount().catch(() => null)
    }
    if (!acc) { setSt({ kind: 'guest' }); return }
    const wk = weekKey()
    try {
      await ensureProfile(acc)
      await pushWeek(wk, weekXp(journey.days), streakOf(game))
      const pending = pendingInvite()
      if (pending) {
        try { const nick = await addFriend(pending); clearInvite(); setNote(S.league.added(nick)) }
        catch (e) {
          const msg = e instanceof Error ? e.message : ''
          if (/own code|no such code|too many/.test(msg)) clearInvite()
          setNote(addFriendError(msg))
        }
      }
      setSt({ kind: 'in', rows: rankRows(await fetchLeague(wk)) })
    } catch { setSt({ kind: 'off' }); return } // the database part is not there yet, or offline
    // a new week: last week's place, and its prize (once). No prizes part in the database yet: try again next time.
    const lw = lastWeekKey()
    if (asked.current !== lw) {
      try {
        const r = await claimWeekPrize(lw)
        asked.current = lw
        onWeekResult(lw, r?.place ?? null, !!r?.fresh)
        if (r) setLastWeek(lastWeekLine(r.place, r.players))
      } catch { /* not there yet, or offline */ }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load()
    const onShow = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  // new XP or a new streak day: send this week's score again (a short pause, then refresh the table)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (st.kind !== 'in') return
    const t = window.setTimeout(() => {
      const wk = weekKey()
      void pushWeek(wk, xp, streak).then(() => fetchLeague(wk)).then(rows => setSt({ kind: 'in', rows: rankRows(rows) })).catch(() => {})
    }, 1500)
    return () => window.clearTimeout(t)
  }, [xp, streak]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (st.kind !== 'guest' || !invite) return
    let alive = true
    void inviterName(invite).then(n => { if (alive) setInviter(n ?? null) }).catch(() => {})
    return () => { alive = false }
  }, [st.kind, invite])

  const share = async () => {
    setSharing(true)
    try {
      code.current ??= await myInviteCode()
      const text = inviteText(inviteUrl(location.origin + location.pathname, code.current))
      try { if (navigator.share) { await navigator.share({ text }); return } } catch { return }
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    } catch { setNote(S.league.shareFailed) } finally { setSharing(false) }
  }
  const join = async () => {
    setJoining(true)
    const ok = await joinWithoutEmail().catch(() => false)
    if (ok) await load(); else onSignIn()
    setJoining(false)
  }
  const putOff = () => { try { localStorage.setItem(LATER_KEY, String(Date.now())) } catch { /* private mode */ } setLater(true) }

  if (st.kind === 'loading' || st.kind === 'off') return null
  if (st.kind === 'guest') {
    if (later || (!invite && !showGuest)) return null
    return (
      <section className="home-card league-card" aria-labelledby="league-h">
        <h3 id="league-h" className="hc-h">{invite ? S.league.invitedTitle(inviter) : S.league.guestTitle}</h3>
        {' '}<p className="hc-sub">{invite ? S.league.invitedSub : S.league.guestSub}</p>
        {' '}<div className="consent-actions">
          <button className="big-btn" onClick={join} disabled={joining}>{S.league.join}</button>
          {' '}<button className="big-btn secondary" onClick={putOff}>{S.league.later}</button>
        </div>
        {' '}<button className="link-btn" onClick={onSignIn}>{S.league.haveAccount}</button>
      </section>
    )
  }
  const rows = st.rows
  const me = rows.find(r => r.me)
  const shown = rows.slice(0, 5)
  if (me && !shown.includes(me)) shown.push(me)
  const alone = rows.length < 2
  return (
    <section className="home-card league-card" aria-labelledby="league-h">
      <h3 id="league-h" className="hc-h">{S.league.title}</h3>
      {' '}<p className="hc-sub">{resetLine()}</p>
      {' '}{note && <p className="league-note" role="status">{note}</p>}
      {' '}<ol className="league-list">
        {shown.map(r => (
          <li key={r.id} className={r.me ? 'me' : undefined}>
            <span className="lg-rank">{r.rank}</span>
            {' '}<span className="lg-name">{r.nickname}{r.me ? ` ${S.league.you}` : ''}</span>
            {' '}<span className="lg-xp">{xpAmount(r.xp)}</span>
          </li>
        ))}
      </ol>
      {' '}<p className="hc-sub">{alone ? S.league.alone : standingLine(rows)}</p>
      {' '}{lastWeek && <p className="hc-sub league-last">{lastWeek}</p>}
      {' '}{trophiesLine(journey.trophies) && <p className="hc-sub league-trophies">{trophiesLine(journey.trophies)}</p>}
      {' '}{me && DEFAULT_NICK.test(me.nickname) && <p className="hc-how">{S.league.nickHint}{' '}<button className="link-btn" onClick={onSettings}>{S.league.nickBtn}</button></p>}
      {' '}<button className="big-btn" onClick={share} disabled={sharing}>{S.league.invite}</button>
    </section>
  )
}
