import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAnalyticsFromEnv } from './analytics'
import { startPosthogIfAllowed } from './posthog'
import './index.css'
import './applyStakes'
import App from './App.tsx'

initAnalyticsFromEnv()
void startPosthogIfAllowed()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
