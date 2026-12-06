import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAnalyticsFromEnv } from './analytics'
import { startPosthogIfAllowed } from './posthog'
import './index.css'
import './applyStakes'
import App from './App.tsx'
import { ErrorBoundary } from './ErrorBoundary'
import { installErrorLog } from './safeLoad'

installErrorLog()
initAnalyticsFromEnv()
void startPosthogIfAllowed()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary full>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// Phase 3: works offline after the first visit (public/sw.js). Production builds only.
// Round 10: sw.js is never taken from the HTTP cache (updateViaCache 'none'), the browser checks it
// on every visit, and when a new worker takes over an open page (a deploy) the page reloads once,
// so it never runs new code next to files of the old build.
if (import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return // the first install: nothing old on the page
    try { if (sessionStorage.getItem('poker-coach-sw-reload') === __BUILD_ID__) return; sessionStorage.setItem('poker-coach-sw-reload', __BUILD_ID__) } catch { /* ignore */ }
    location.reload()
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { /* offline support is optional */ })
  })
}
