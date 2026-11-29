import { money } from './stakes'
import type { SeatInfo } from './scenarios'

// Mini top-down table diagram for preflop spots: 7 seats on an oval.
// Canonical seats (speaking order before the flop): 0 first to speak,
// 1 second, 2 middle, 3 second from the end, 4 last to speak,
// 5 small blind, 6 big blind. The layout is rotated so the hero always
// sits at the bottom; the opponent who acted is marked with his name;
// the two blinds carry their shekel amounts.
export default function SeatDiagram({ seats }: { seats: SeatInfo }) {
  const slotPos = (seat: number) => {
    const slot = (seat - seats.hero + 7) % 7
    const ang = ((90 + slot * (360 / 7)) * Math.PI) / 180
    return { x: 160 + 118 * Math.cos(ang), y: 94 + 60 * Math.sin(ang) }
  }
  const blindLabel = (seat: number) => (seat === 5 ? money('₪0.50') : seat === 6 ? money('₪1') : null)

  return (
    <div className="seat-diagram" aria-label="מפת מקומות בשולחן">
      <svg viewBox="0 0 320 188" width="100%" role="img">
        <defs>
          <radialGradient id="feltg" cx="50%" cy="38%" r="72%"><stop offset="0%" stopColor="#2f8a62" /><stop offset="55%" stopColor="#1d6447" /><stop offset="100%" stopColor="#0c3727" /></radialGradient>
          <linearGradient id="railg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3a2a1c" /><stop offset="100%" stopColor="#160f09" /></linearGradient>
          <filter id="seatsh" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity="0.55" /></filter>
        </defs>
        <ellipse cx="160" cy="94" rx="128" ry="66" fill="url(#railg)" />
        <ellipse cx="160" cy="94" rx="120" ry="58" fill="url(#feltg)" stroke="#e2b85f" strokeOpacity="0.45" strokeWidth="1.2" />
        <ellipse cx="160" cy="94" rx="96" ry="40" fill="none" stroke="#fbe7ae" strokeOpacity="0.18" strokeWidth="1" strokeDasharray="3 4" />
        {[0, 1, 2, 3, 4, 5, 6].map(seat => {
          const { x, y } = slotPos(seat)
          const isHero = seat === seats.hero
          const isVillain = seat === seats.villain
          const blind = blindLabel(seat)
          return (
            <g key={seat}>
              <circle
                filter="url(#seatsh)"
                cx={x} cy={y} r={isHero ? 17 : 14}
                fill={isHero ? '#e2b65c' : isVillain ? '#ef5a50' : '#16463a'}
                stroke={isHero ? '#fff4d6' : isVillain ? '#ffd9d6' : '#ffffff26'}
                strokeWidth="2"
              />
              {isHero && (
                <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#1b1405">אתה</text>
              )}
              {isVillain && seats.villainName && (
                <text x={x} y={y + 26} textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">{seats.villainName}</text>
              )}
              {blind && (
                <text x={x} y={y + (isVillain ? 38 : 26)} textAnchor="middle" fontSize="9.5" fill="#ffffffaa">{blind}</text>
              )}
            </g>
          )
        })}
      </svg>
      <div className="seat-caption">השולחן מלמעלה: אתה בזהב{seats.villainName ? ` · ${seats.villainName} באדום` : ''} · {money('₪0.50')} ו־{money('₪1')} הם הימורי החובה</div>
    </div>
  )
}
