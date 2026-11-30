// Lesson / placement emblem = Bear, PokerBear's character (Brand.tsx). Thin wrapper
// so the existing screens keep their props: cheer → celebrate, sad (hearts out) →
// rest, idle → thumbs up (encouragement), wow → crown.
import { Bear } from './Brand'
import type { BearPose } from './Brand'
export type MascotMood = 'idle' | 'cheer' | 'sad' | 'wow'
const POSE: Record<MascotMood, BearPose> = { idle: 'thumbs', cheer: 'celebrate', sad: 'rest', wow: 'crown' }

export default function Mascot({ mood = 'idle', size = 64 }: { mood?: MascotMood; size?: number }) {
  return <Bear pose={POSE[mood]} size={Math.round(size * 1.9)} eager className="mascot-hero" />
}
