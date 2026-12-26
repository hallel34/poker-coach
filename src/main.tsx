import './boot' // round 11: first — checks the save on this device before any screen reads it
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { initAnalyticsFromEnv } from './analytics'
import { startPosthogIfAllowed } from './posthog'
import './index.css'
import './applyStakes'
import App from './App.tsx'
import { ErrorBoundary } from './ErrorBoundary'
import { installErrorLog, autoReload, bootStep, bootRendered } from './safeLoad'
import { restoreIfEmpty } from './backup'
import { IN_APP } from './appMode'

if (IN_APP) void import('./native')

installErrorLog()
// A friend's invite link (?friend=CODE, League.tsx): kept on the device so it survives the email
// sign-in, and taken out of the address bar. Inline on purpose: league.ts loads with the path card.
try {
  const p = new URLSearchParams(location.search), code = p.get('friend')
  if (code) {
    if (/^[A-Za-z2-9]{7}$/.test(code.trim())) localStorage.setItem('pokerbear-invite', code.trim().toUpperCase())
    p.delete('friend'); const q = p.toString()
    history.replaceState(history.state, '', location.pathname + (q ? `?${q}` : '') + location.hash)
  }
} catch { /* private mode */ }
initAnalyticsFromEnv()
void startPosthogIfAllowed()
// Round 11: the first commit of the app (a screen, or the app's own error screen) tells the start-up
// watchdog (index.html) that the splash is gone. If the app never commits — something waits for ever —
// the watchdog shows its error screen after 8 s.
function FirstRender() {
  useEffect(() => { bootRendered() }, [])
  return null
}
// Round 13 (item 4): if this browser lost the game save, put it back from the IndexedDB copy first
// (≤ 1.5 s, only when localStorage has no progress), then render.
function render() {
  bootStep('render')
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary full>
        <App />
      </ErrorBoundary>
      <FirstRender />
    </StrictMode>,
  )
}
restoreIfEmpty().then(put => { if (put.length) bootStep('storage-restored', put.join(',')) }, () => {}).finally(render)

// Phase 3: works offline after the first visit (public/sw.js). Production builds only.
// Round 10: sw.js is never taken from the HTTP cache (updateViaCache 'none'), the browser checks it
// on every visit. Round 11: when a new worker takes over an open page (a deploy), the page reloads
// through the ONE reload function (safeLoad.ts): at most once per build per tab.
// (Not in the store app: its files are inside it, and an old cached copy would hide an update.)
if (!IN_APP && import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller
  bootStep('sw', hadController ? 'controlled' : 'no worker yet')
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return // the first install: nothing old on the page
    void autoReload('sw-update')
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { /* offline support is optional */ })
  })
}
