// The lesson / placement emblem is now Spade, POKIO's mascot (Brand.tsx).
// Kept as a thin wrapper so existing screens keep their props.
import { Spade } from './Brand'
export type MascotMood = 'idle' | 'cheer' | 'sad' | 'wow'

export default function Mascot({ mood = 'idle', size = 64 }: { mood?: MascotMood; size?: number }) {
  return <Spade mood={mood} size={Math.round(size * 1.25)} />
}
