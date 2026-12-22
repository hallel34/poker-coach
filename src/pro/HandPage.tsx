// One saved hand as a page of its own (from the list in "הניתוח שלי").
import { useState } from 'react'
import './pro.css'
import { findHand } from './store'
import HandReview from './HandReview'
import { P } from './strings'

export default function HandPage({ id, onPractise, onGone }: { id: number; onPractise: () => void; onGone: () => void }) {
  const [rec] = useState(() => findHand(id))
  if (!rec) return <div className="pro"><p className="pro-note">{P.review.gone}</p>{' '}<button type="button" className="big-btn" onClick={onGone}>{P.title}</button></div>
  return <div className="pro"><HandReview rec={rec} onPractise={onPractise} /></div>
}
