// Friday: a place per unit, small table ambience, a gentle break line, and the opponents' faces.
// Ideas only (inspired by a home-game feel); every text here is our own. Pure — no DOM.

export interface Place { id: string; name: string; ambience: string[] }
export const PLACES: Place[] = [
  { id: 'balcony', name: 'מרפסת בערב שישי', ambience: ['מישהו הביא פיצה משפחתית.', 'ריח של מנגל מהשכנים.', 'הטלפון של דני מצלצל. הוא מתעלם.'] },
  { id: 'parents', name: 'סלון אצל ההורים', ambience: ['אמא שואלת מי רוצה קפה.', 'יש עוגה במטבח, אבל רק אחרי היד.', 'הטלוויזיה דולקת בלי קול.'] },
  { id: 'kibbutz', name: 'חדר אוכל בקיבוץ', ambience: ['מגש בורקס עובר מסביב לשולחן.', 'מישהו עדיין מחפש את הקומקום.', 'בחוץ מתחילה הקרנה של סרט.'] },
  { id: 'miluim', name: 'אוהל במילואים', ambience: ['קפה שחור בכוס פלסטיק.', 'הקשר מצפצף. כולם מסתכלים, ואז ממשיכים.', 'מישהו מחלק ופלים מהחבילה מהבית.'] },
  { id: 'galilee', name: 'צימר בגליל', ambience: ['האח דולקת.', 'מישהו מכין שקשוקה באמצע הלילה.', 'הטלפון בלי קליטה. סוף סוף.'] },
  { id: 'final', name: 'שולחן הגמר', ambience: ['כולם שותקים.', 'מישהו הביא מפה ירוקה במיוחד.', 'הפיצה נשארה בקופסה. אין זמן.'] },
]
// unit i of a path → its place (units after the sixth stay at the final table)
export const placeForUnit = (i: number): Place => PLACES[Math.max(0, Math.min(i, PLACES.length - 1))]
export const ambienceLine = (p: Place, handNo: number): string => p.ambience[handNo % p.ambience.length]

// After 30 continuous minutes: a gentle break line, worded for everyone.
export const BREAK_MS = 30 * 60 * 1000
export const BREAK_LINE = 'מהבית שואלים מתי חוזרים. אולי הפסקה קטנה?'
export const needsBreak = (sessionStart: number, now: number, shownAlready: boolean): boolean =>
  !shownAlready && now - sessionStart >= BREAK_MS

// The opponent's face after a hand (and a defeated face on the path once beaten).
export type Face = 'calm' | 'smile' | 'sour' | 'defeated'
export type HandEvent = 'bluff-won' | 'won' | 'folded' | 'lost'
export function faceFor(e: HandEvent): Face {
  return e === 'bluff-won' || e === 'won' ? 'smile' : e === 'folded' || e === 'lost' ? 'sour' : 'calm'
}
export const FACE_LABEL: Record<Face, string> = { calm: 'רגוע', smile: 'מחייך', sour: 'פרצוף חמוץ', defeated: 'מובס' }
