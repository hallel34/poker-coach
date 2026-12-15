// Account card (stage ב): sign in to save progress in the cloud and play on any device.
// Shown only when the build is configured for Supabase (see src/cloud.ts). Guest play
// stays the default; nothing here is required.
import { useEffect, useState } from 'react'
import type { Account } from './cloud'
import { rememberNickname } from './nick'
import { bootStep } from './safeLoad'
import { S } from './strings'
import { cloudConfigured, googleEnabled, currentAccount, signInWithEmail, addEmail, signInWithGoogle, signOut, deleteAccount, setNickname, validNickname, syncOnSignIn, startAutoSync, onAuthChange } from './cloud'

// App-level: once a session exists, merge local ↔ cloud (once per sign-in) and keep saving.
export function useCloudSync(): void {
  useEffect(() => {
    if (!cloudConfigured()) return
    let stop: (() => void) | null = null
    let unsub: (() => void) | null = null
    const run = async () => {
      bootStep('sync') // round 11: in the background, after the first screen (never blocks it)
      const acc = await currentAccount().catch(() => null)
      stop?.(); stop = null
      if (!acc) return
      if (acc.nickname) rememberNickname(acc.nickname)
      const flag = `pokerbear-synced:${acc.id}`
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1')
        const choice = await syncOnSignIn(acc).catch(() => 'same' as const)
        // round 11: never a reload on its own (the start could look stuck): the app says
        // "התקדמות חדשה נטענה" and reloads when the player taps (App.tsx, 'pokerbear:cloud-progress')
        if (choice === 'download') { window.dispatchEvent(new Event('pokerbear:cloud-progress')); return }
      }
      stop = startAutoSync(acc.id)
    }
    void run()
    void onAuthChange(() => { void run() }).then(u => { unsub = u })
    return () => { stop?.(); unsub?.() }
  }, [])
}

type State = { kind: 'loading' } | { kind: 'out' } | { kind: 'sent'; email: string; linked?: boolean } | { kind: 'in'; acc: Account }
export function AccountCard() {
  const [st, setSt] = useState<State>({ kind: 'loading' })
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [nick, setNick] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const refresh = async () => {
    const acc = await currentAccount().catch(() => null)
    setSt(acc ? { kind: 'in', acc } : { kind: 'out' })
    if (acc) setNick(acc.nickname ?? '')
    if (acc?.nickname) rememberNickname(acc.nickname)
  }
  useEffect(() => { if (cloudConfigured()) void refresh() }, [])
  if (!cloudConfigured()) return null

  return (
    <section className="home-card account-card" aria-labelledby="acc-h">
      <h3 id="acc-h" className="hc-h">החשבון שלי</h3>
      {st.kind === 'loading' && <p className="hc-sub">טוען…</p>}

      {st.kind === 'out' && (
        <>
          <p className="hc-sub">עכשיו אתה משחק כאורח: ההתקדמות נשמרת רק במכשיר הזה. עם חשבון היא נשמרת בענן, ואפשר להמשיך מכל מכשיר. ההתקדמות שכבר יש לך עוברת לחשבון.</p>
          {googleEnabled() && <button className="big-btn secondary acc-google" onClick={() => void signInWithGoogle()}>כניסה עם Google</button>}
          <form className="acc-email" noValidate onSubmit={async e => {
            e.preventDefault(); setErr('')
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErr('כתובת המייל לא נראית תקינה.'); return }
            const r = await signInWithEmail(email)
            if (r.ok) setSt({ kind: 'sent', email: email.trim() }); else setErr('לא הצלחנו לשלוח את הקישור. אפשר לנסות שוב בעוד דקה.')
          }}>
            <label className="sr-only" htmlFor="acc-mail">כתובת מייל</label>
            <input id="acc-mail" className="acc-input" type="email" inputMode="email" autoComplete="email" dir="ltr" placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} />
            <button className="big-btn" type="submit">שלחו לי קישור כניסה</button>
          </form>
          {err && <p className="acc-err" role="alert">{err}</p>}
          <p className="hc-how">בלי סיסמה: שולחים לך למייל קישור, ולחיצה עליו מכניסה אותך. אנחנו שומרים את המייל רק לכניסה.</p>
        </>
      )}

      {st.kind === 'sent' && (
        <>
          {st.linked
            ? <p className="hc-sub">{S.guestAccount.sent(st.email)}</p>
            : <p className="hc-sub">שלחנו קישור כניסה ל־<bdi dir="ltr">{st.email}</bdi>. פתח את המייל במכשיר הזה ולחץ על הקישור.</p>}
          <button className="link-btn" onClick={() => setSt({ kind: 'out' })}>למייל אחר</button>
        </>
      )}

      {st.kind === 'in' && (
        <>
          {st.acc.anon
            ? <>
                <p className="hc-sub">{S.guestAccount.sub}</p>
                <form className="acc-email" noValidate onSubmit={async e => {
                  e.preventDefault(); setErr('')
                  const mail = email.trim()
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setErr('כתובת המייל לא נראית תקינה.'); return }
                  const r = await addEmail(mail).catch(() => ({ ok: false, taken: false }))
                  if (r.ok) { setSt({ kind: 'sent', email: mail, linked: true }); return }
                  // the email already has an account: sign in to it (this device's progress merges in)
                  if (r.taken && (await signInWithEmail(mail)).ok) { setSt({ kind: 'sent', email: mail }); return }
                  setErr('לא הצלחנו לשלוח את הקישור. אפשר לנסות שוב בעוד דקה.')
                }}>
                  <label className="sr-only" htmlFor="acc-mail">כתובת מייל</label>
                  <input id="acc-mail" className="acc-input" type="email" inputMode="email" autoComplete="email" dir="ltr" placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} />
                  <button className="big-btn" type="submit">{S.guestAccount.add}</button>
                </form>
              </>
            : <p className="hc-sub">מחובר{st.acc.email ? <> כ־<bdi dir="ltr">{st.acc.email}</bdi></> : null}. ההתקדמות נשמרת בענן אוטומטית.</p>}
          <form className="acc-nick" onSubmit={async e => {
            e.preventDefault(); setErr('')
            if (!validNickname(nick)) { setErr('כינוי: 2 עד 24 תווים, בלי קישורים.'); return }
            setErr((await setNickname(st.acc.id, nick)) ? '' : 'לא הצלחנו לשמור את הכינוי.')
            void refresh()
          }}>
            <label htmlFor="acc-nick" className="acc-k">הכינוי שלך בליגה</label>
            <input id="acc-nick" className="acc-input" maxLength={24} value={nick} onChange={e => setNick(e.target.value)} />
            <button className="big-btn secondary" type="submit">לשמור</button>
          </form>
          {err && <p className="acc-err" role="alert">{err}</p>}
          <div className="acc-actions">
            {!st.acc.anon && <button className="link-btn" onClick={async () => { await signOut(); try { localStorage.setItem('pokerbear-autojoin', String(Date.now())) } catch { /* private mode */ } setSt({ kind: 'out' }) }}>יציאה מהחשבון</button>}
            {!confirmDel
              ? <button className="link-btn acc-danger" onClick={() => setConfirmDel(true)}>מחיקת החשבון</button>
              : <span className="acc-confirm">
                  <span>למחוק את החשבון ואת ההתקדמות שבענן? אי אפשר לבטל. ההתקדמות במכשיר הזה נשארת.</span>
                  <button className="big-btn acc-danger-btn" onClick={async () => { const r = await deleteAccount(); if (r.ok) { setConfirmDel(false); setSt({ kind: 'out' }) } else setErr('המחיקה לא הצליחה. נסה שוב.') }}>כן, למחוק</button>
                  <button className="link-btn" onClick={() => setConfirmDel(false)}>ביטול</button>
                </span>}
          </div>
        </>
      )}
    </section>
  )
}
