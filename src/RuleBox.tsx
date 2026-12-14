import { Labeled } from './Stat'
import { useMemo, useState } from 'react'
import { SPOT_RULES, ONE_OPPONENT_NOTE } from './rules'
import { equity, winShare } from './equity'
import { parseCards } from './scenarios'
import { withCards } from './RichText'

// "הכלל" + "מתי זה אחרת" + the numbers behind them, for one spot-type.
// `folded`: show the rule, with the rest one tap away (the hand review).
export default function RuleBox({ type, folded = false }: { type: string | null | undefined; folded?: boolean }) {
  const r = type ? SPOT_RULES[type] : undefined
  const [open, setOpen] = useState(!folded)
  const lines = useMemo(() => (r?.matchups ?? []).map(x => {
    const eq = equity(parseCards(x.hero), parseCards(x.vs), x.board ? parseCards(x.board) : [])
    return `${x.heroLabel} מול ${x.vsLabel}${x.board ? ` על לוח ${x.board}` : ''}: ${winShare(eq)}%.${x.note ? ` ${x.note}` : ''}`
  }), [r])
  if (!r) return null
  return (
    <div className="rule-box">
      <div className="rule-line"><Labeled title="הכלל">{withCards(r.rule)}</Labeled></div>
      {' '}{open ? (
        <>
          {r.unless && <div className="rule-line"><Labeled title="מתי זה אחרת">{withCards(r.unless)}</Labeled></div>}
          {' '}{(lines.length > 0 || r.numbers) && (
            <div className="rule-numbers">
              <b>{'המספרים: '}</b>
              {' '}<ul>
                {lines.map((l, i) => <li key={i}>{withCards(l)}</li>)}
                {' '}{r.numbers && <li>{withCards(r.numbers)}</li>}
              </ul>
              {' '}{lines.length > 0 && <div className="rule-note">{ONE_OPPONENT_NOTE}</div>}
            </div>
          )}
        </>
      ) : (r.unless || lines.length > 0 || r.numbers) ? (
        <button type="button" className="review-more rule-more" onClick={() => setOpen(true)}>{r.unless ? 'מתי זה אחרת?' : 'המספרים'}</button>
      ) : null}
    </div>
  )
}
