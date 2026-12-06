import { Sep } from './Stat'
import type { Equity } from './equity'

// TV-style win bar: your share on one side, the opponent's on the other,
// ties in the middle when they matter.
export function EquityBar({ eq, name, label }: { eq: Equity; name: string; label?: string }) {
  return (
    <div className="eq" role="img" aria-label={`${label ?? ''} אתה ${eq.hero}%, ${name} ${eq.villain}%${eq.tie ? `, תיקו ${eq.tie}%` : ''}`}>
      {label && <div className="eq-label">{label}</div>}
      <div className="eq-names"><span className="eq-you">אתה <b>{eq.hero}%</b></span>{' '}<Sep /><span className="eq-them">{name} <b>{eq.villain}%</b></span></div>
      {' '}<div className="eq-track" aria-hidden="true">
        <span className="eq-hero" style={{ width: `${eq.hero}%` }} />
        {' '}{eq.tie > 0 && <span className="eq-tie" style={{ width: `${eq.tie}%` }} />}
        <span className="eq-villain" style={{ width: `${eq.villain}%` }} />
      </div>
    </div>
  )
}
