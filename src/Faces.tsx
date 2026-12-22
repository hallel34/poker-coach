// The players at the table: our own 3D characters, made and rendered in tools/cast (Blender). Used in the
// Friday ladder, at the table and in the cups. Two sizes of every picture: a close-up for the small round
// avatars, and the full bust (transparent background) for the player cards.
import { useEffect } from 'react'
import type { CharId } from './friday/ladder'
import { charById } from './friday/ladder'
import type { Face } from './friday/places'
import { FACE_LABEL } from './friday/places'

type FaceId = CharId | 'yossi'
const URLS = import.meta.glob<string>('./cast/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })
const urlOf = (id: FaceId, face: Face, big: boolean) => URLS[`./cast/${id}-${face}${big ? '' : '-s'}.webp`]
const FACES: Face[] = ['calm', 'smile', 'sour', 'defeated']

function Portrait({ id, face, size, label }: { id: FaceId; face: Face; size: number; label?: string }) {
  const big = size > 60
  // the other moods are fetched ahead, so a face does not blink when it changes in the middle of a hand
  useEffect(() => { if (big) return; const t = window.setTimeout(() => { for (const f of FACES) new Image().src = urlOf(id, f, false) }, 800); return () => window.clearTimeout(t) }, [id, big])
  return (
    <span className={`cf cf-${face} c-${id}`} style={{ width: size, height: size }}>
      <img src={urlOf(id, face, big)} width={size} height={size} alt={label ?? ''} decoding="async" draggable={false} onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
    </span>
  )
}
export function CharFace({ id, face = 'calm', size = 56 }: { id: CharId; face?: Face; size?: number }) {
  return <Portrait id={id} face={face} size={size} label={`${charById(id)!.name}, ${FACE_LABEL[face]}`} />
}
const BY_SEAT: Record<string, FaceId> = { 'דני': 'dani', 'רון': 'ron', 'אבי': 'avi', 'יוסי': 'yossi', 'שגיא': 'sagi', 'הדוד': 'dod', 'האלוף': 'champ' }
export const hasFace = (seat: string): boolean => seat in BY_SEAT
// a seat's face by its name; decoration only (the name is always written next to it)
export function SeatFace({ seat, face = 'calm', size = 34 }: { seat: string; face?: Face; size?: number }) {
  const id = BY_SEAT[seat]
  return id ? <Portrait id={id} face={face} size={size} /> : null
}
// a player card: the full bust on the player's own colour, with the name and what he is known for
export function PlayerCard({ seat, nick }: { seat: string; nick?: string }) {
  const id = BY_SEAT[seat]
  if (!id) return null
  return (
    <div className={`pl-card c-${id}`}>
      <img src={urlOf(id, 'calm', true)} alt="" decoding="async" draggable={false} />
      {' '}<div className="pl-card-t"><b>{seat}<span className="sep-i" data-sep=":">{'\u00a0'}</span></b>{' '}{nick && <span>{nick}</span>}</div>
    </div>
  )
}
