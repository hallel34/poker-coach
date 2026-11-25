import { useEffect, useState } from 'react'
import { canSpeak, speak, stopSpeaking } from './speech'
import { IconSpeaker, IconStop } from './Icons'

// A small "read aloud" button. Hidden when the device has no speech engine.
export default function SpeakButton({ text, label = 'הקרא' }: { text: string; label?: string }) {
  const [on, setOn] = useState(false)
  useEffect(() => () => { if (on) stopSpeaking() }, [on])
  useEffect(() => { setOn(false) }, [text])
  if (!canSpeak()) return null
  const toggle = () => {
    if (on) { stopSpeaking(); setOn(false); return }
    setOn(true)
    void speak(text).then(() => setOn(false))
  }
  return (
    <button type="button" className={`speak-btn${on ? ' on' : ''}`} onClick={toggle} aria-label={on ? 'עצור הקראה' : label}>
      {on ? <IconStop size={16} /> : <IconSpeaker size={16} />}
      <span>{on ? 'עצור' : label}</span>
    </button>
  )
}
