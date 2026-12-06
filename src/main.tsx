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
if (import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support is optional */ }) })
}
