import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAnalyticsFromEnv } from './analytics'
import { startPosthogIfAllowed } from './posthog'
import '@fontsource/heebo/400.css'
import '@fontsource/heebo/500.css'
import '@fontsource/heebo/700.css'
import '@fontsource/heebo/800.css'
import '@fontsource/suez-one/400.css'
import '@fontsource/karantina/700.css'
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
