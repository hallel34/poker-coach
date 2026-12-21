// The players' faces (our own simple drawings), used in the Friday ladder, at the table and in the cups.
// Moved out of friday/Friday.tsx (2026-12-21) so the table does not pull the Friday screen in.
import type { CharId } from './friday/ladder'
import { charById } from './friday/ladder'
import type { Face } from './friday/places'
import { FACE_LABEL } from './friday/places'

type FaceId = CharId | 'yossi'
const SKIN: Record<FaceId, [string, string]> = {
  dani: ['#e9b98f', '#6b4a2b'], ron: ['#f1c7a0', '#2f2a26'], avi: ['#d9a47a', '#8a8a8a'],
  sagi: ['#efc09a', '#b3271d'], dod: ['#d7a073', '#4b5a2a'], champ: ['#e5b088', '#c9a14a'], yossi: ['#d99f72', '#1f1a17'],
}
function Drawing({ id, face, size, label }: { id: FaceId; face: Face; size: number; label?: string }) {
  const [skin, hair] = SKIN[id]
  const mouth = face === 'smile' ? 'M20 38 Q28 46 36 38' : face === 'sour' ? 'M20 42 Q28 36 36 42' : face === 'defeated' ? 'M21 42 Q28 38 35 42' : 'M21 40 L35 40'
  return (
    <svg className={`cf cf-${face}`} width={size} height={size} viewBox="0 0 56 56" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <circle cx="28" cy="30" r="20" fill={skin} />
      {' '}<path d={id === 'dod' ? 'M8 24 Q28 4 48 24 L48 20 Q28 2 8 20 Z' : 'M9 26 Q12 8 28 8 Q44 8 47 26 Q40 16 28 16 Q16 16 9 26 Z'} fill={hair} />
      {' '}{id === 'champ' && <path d="M18 9 L22 2 L28 8 L34 2 L38 9 Z" fill="#f2c94c" />}
      {id === 'yossi' && <path d="M12 35 Q13 50 28 50 Q43 50 44 35 Q40 44 28 44 Q16 44 12 35 Z" fill={hair} />}
      {id === 'avi' && <rect x="15" y="26" width="26" height="6" rx="3" fill="#1d1d1d" opacity="0.85" />}
      {face === 'defeated'
        ? <><path d="M18 27 L24 31 M24 27 L18 31 M32 27 L38 31 M38 27 L32 31" stroke="#2b2b2b" strokeWidth="2" strokeLinecap="round" /></>
        : id !== 'avi' && <><circle cx="21" cy="29" r="2.4" fill="#2b2b2b" /><circle cx="35" cy="29" r="2.4" fill="#2b2b2b" /></>}
      <path d={mouth} stroke="#7a2b1f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}
export function CharFace({ id, face = 'calm', size = 56 }: { id: CharId; face?: Face; size?: number }) {
  return <Drawing id={id} face={face} size={size} label={`${charById(id)!.name}, ${FACE_LABEL[face]}`} />
}
const BY_SEAT: Record<string, FaceId> = { 'דני': 'dani', 'רון': 'ron', 'אבי': 'avi', 'יוסי': 'yossi', 'שגיא': 'sagi', 'הדוד': 'dod', 'האלוף': 'champ' }
export const hasFace = (seat: string): boolean => seat in BY_SEAT
// a seat's face by its name; decoration only (the name is always written next to it)
export function SeatFace({ seat, face = 'calm', size = 34 }: { seat: string; face?: Face; size?: number }) {
  const id = BY_SEAT[seat]
  return id ? <Drawing id={id} face={face} size={size} /> : null
}
