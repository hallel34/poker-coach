// Round 9 (P0): "משהו השתבש" instead of an empty green page. Two levels:
//  - app level (main.tsx): anything at all → a full screen with "חזרה למסלול" (reloads to the path)
//  - screen level (App.tsx): one screen failed → the header and tab bar stay, "חזרה למסלול" goes home.
// A screen boundary resets when the screen changes (resetKey).
import { Component } from 'react'
import type { ReactNode, ErrorInfo } from 'react'
import { recordError, isChunkError, hardReload, autoReload } from './safeLoad'

interface Props { children: ReactNode; onHome?: () => void; resetKey?: string; full?: boolean }
interface State { error: unknown; key?: string }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey }
  static getDerivedStateFromError(error: unknown): Partial<State> { return { error } }
  static getDerivedStateFromProps(p: Props, s: State): Partial<State> | null {
    return p.resetKey !== s.key ? { key: p.resetKey, error: null } : null
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    recordError(error, `render${info.componentStack ? `: ${info.componentStack.split('\n').filter(Boolean)[0]?.trim()}` : ''}`)
    console.error('[PokerBear] screen error', error)
    // files of two builds mixed → clear the service worker + caches and reload (one automatic reload per build per tab)
    if (isChunkError(error)) void autoReload('render-chunk', { clear: true })
  }
  render() {
    if (!this.state.error) return this.props.children
    const chunk = isChunkError(this.state.error)
    const home = () => { if (this.props.onHome) { this.setState({ error: null }); this.props.onHome() } else location.assign(location.pathname) }
    return (
      <div className={`err-screen${this.props.full ? ' full' : ''}`} role="alert">
        <h1 className="page">משהו השתבש</h1>
        {' '}<p>{chunk ? 'לא הצלחנו לטעון את המסך הזה. כנראה החיבור נחלש לרגע, או שיצאה גרסה חדשה.' : 'קרתה תקלה במסך הזה. ההתקדמות שלך שמורה.'}</p>
        {' '}<button type="button" className="big-btn" onClick={home}>חזרה למסלול</button>
        {' '}<button type="button" className="big-btn secondary" onClick={() => { void hardReload(true) }}>לרענן</button>
      </div>
    )
  }
}
