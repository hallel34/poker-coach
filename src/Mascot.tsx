// A single clay poker chip, drawn flat in SVG. Used as a quiet emblem on
// the pause / lesson-complete screens. The mood only changes the inlay
// colour: brass when things went well, chip red when hearts ran out.
export type MascotMood = 'idle' | 'cheer' | 'sad' | 'wow'

export default function Mascot({ mood = 'idle', size = 64 }: { mood?: MascotMood; size?: number }) {
  const edge = mood === 'sad' ? '#a8433a' : '#1f5a45'
  const inlay = mood === 'sad' ? '#a8433a' : '#c6a15b'
  const inserts = Array.from({ length: 6 }, (_, i) => i * 60)
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="chip-emblem">
      <circle cx="50" cy="50" r="47" fill={edge} />
      {inserts.map(a => (
        <rect key={a} x="45" y="3" width="10" height="16" rx="1.5" fill="#ece5d6" transform={`rotate(${a} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="31" fill="none" stroke="#ece5d6" strokeWidth="1.5" strokeDasharray="3 4" />
      <circle cx="50" cy="50" r="25" fill={inlay} />
      <text x="50" y="58" textAnchor="middle" fontSize="22" fontFamily="'Frank Ruhl Libre', serif" fontWeight="700" fill="#1a1614">₪</text>
    </svg>
  )
}
