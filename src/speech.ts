// Read-aloud with the device's own speech engine (Web Speech API): free,
// offline-capable, no server. speechText() turns app text into something a
// Hebrew voice reads well (cards, shekel amounts, dashes) — pure and tested.
const RANK_HE: Record<string, string> = {
  A: 'אס', K: 'מלך', Q: 'מלכה', J: 'נסיך', T: 'עשר', '10': 'עשר', '9': 'תשע', '8': 'שמונה',
  '7': 'שבע', '6': 'שש', '5': 'חמש', '4': 'ארבע', '3': 'שלוש', '2': 'שתיים',
}
const SUIT_HE: Record<string, string> = { '♠': 'עלה', '♥': 'לב', '♦': 'יהלום', '♣': 'תלתן' }

function amountHe(v: string): string {
  const n = Number(v)
  if (n === 0.5) return 'חצי שקל'
  if (n === 1) return 'שקל אחד'
  if (Number.isInteger(n)) return `${n} שקלים`
  if (n % 1 === 0.5) return `${Math.floor(n)} וחצי שקלים`
  return `${v} שקלים`
}

export function speechText(raw: string): string {
  return raw
    .replace(/⁠/g, '')
    .replace(/(10|[AKQJT2-9])([♠♥♦♣])/g, (_, r: string, s: string) => `${RANK_HE[r]} ${SUIT_HE[s]}`)
    .replace(/₪(\d+(?:\.\d+)?)/g, (_, v: string) => amountHe(v))
    .replace(/[־]/g, ' ')
    .replace(/\s+—\s+|—/g, ', ')
    .replace(/[✓✗]/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

let current: SpeechSynthesisUtterance | null = null

export function stopSpeaking(): void {
  if (!canSpeak()) return
  current = null
  window.speechSynthesis.cancel()
}

// Speak a text in Hebrew. Resolves when done (or stopped / unavailable).
export function speak(text: string): Promise<void> {
  return new Promise(resolve => {
    if (!canSpeak()) return resolve()
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(speechText(text))
    u.lang = 'he-IL'
    u.rate = 0.95
    const voice = window.speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').toLowerCase().startsWith('he'))
      ?? window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('iw'))
    if (voice) u.voice = voice
    u.onend = () => { if (current === u) current = null; resolve() }
    u.onerror = () => { if (current === u) current = null; resolve() }
    current = u
    window.speechSynthesis.speak(u)
  })
}

export function isSpeaking(): boolean {
  return current !== null
}
