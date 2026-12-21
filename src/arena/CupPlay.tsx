// A cup in play: the practice table with rising blinds (Table.tsx, the `cup` prop), the strip above it, and the
// result. Every move is saved, so a cup can be left in the middle of a hand and picked up from the same spot.
import { useEffect, useRef, useState } from 'react'
import Table from '../Table'
import type { Journey } from '../journey'
import type { IdeaId } from '../scenarios'
import { Sep } from '../Stat'
import { N } from '../hebrew'
import { SeatFace } from '../Faces'
import { play } from '../sound'
import { haptic } from '../haptics'
import { countFrame, reducedMotion } from '../motion'
import type { Cup, Result, Run } from './cup'
import { cupById, bigBlind, levelOfHand, handsToNext, playersLeft, runOver, afterHand, addDecision, addAct, isGraded, finishCup, saveRun, dropRun, rngOf } from './cup'
import { A, placeHe } from './strings'
import type { TrophyKind } from './Art'
import { Trophy, Tilt, Stars, metalOf } from './Art'

export function CupPlay({ run0, journey, onJourney, onDecision, onHand, onLeave, onDone, sound }: {
  run0: Run; journey: Journey; onJourney: (fn: (j: Journey) => Journey) => void
  onDecision: (ok: boolean, idea: IdeaId) => void; onHand: () => void
  onLeave: () => void; onDone: (r: Run, result: Result) => void
  sound: { on: boolean; toggle: () => void }
}) {
  const [run, setRun] = useState(run0)
  const [cup] = useState(() => cupById(run.cup)) // fixed for the whole run: a week can end in the middle of one
  const result = useRef<Result | null>(null)
  const over = runOver(run)
  const update = (fn: (r: Run) => Run) => setRun(r => { const n = fn(r); if (n !== r && !runOver(n)) saveRun(n); return n })
  // the cup is decided: paid and recorded at once, not when the button is tapped (the app may be closed before)
  useEffect(() => {
    if (!over || result.current) return
    const f = finishCup(journey, run)
    result.current = f.result
    dropRun(run.cup)
    onJourney(j => finishCup(j, run).j)
  }, [over]) // eslint-disable-line react-hooks/exhaustive-deps
  // while a finished hand is still on screen the strip shows that hand's level, not the next one's
  const [shown, setShown] = useState(run.handNo)
  const bb = bigBlind(shown), left = playersLeft(run)
  const rank = 1 + run.stacks.filter(x => x > run.stacks[0]).length
  const [up, setUp] = useState(false)
  const lastBb = useRef(bb)
  useEffect(() => {
    if (lastBb.current === bb) return
    lastBb.current = bb; setUp(true); play('combo'); haptic('medium')
    const t = window.setTimeout(() => setUp(false), 2200)
    return () => window.clearTimeout(t)
  }, [bb])
  const strip = (
    <div className={`ar-strip${up ? ' up' : ''}`} role="status" aria-live="polite">
      <span className="ar-strip-l"><b>{A.level(levelOfHand(shown) + 1, bb / 2, bb)}</b><Sep t=". " />{' '}<span>{A.up(handsToNext(shown))}</span></span>
      <Sep t=". " />{' '}<span className="ar-strip-r"><b>{A.left(left)}</b><Sep t=". " />{' '}<span>{run.stacks[0] > 0 ? A.rank(rank, left) : A.still}</span></span>
    </div>
  )
  return (
    <Table sound={sound} onHandDone={() => onHand()} onDecision={onDecision} cup={{
      title: A.cup[run.cup], seats: cup.seats, over, strip,
      hand: { handNo: run.handNo, button: run.button, stacks: run.stacks, bb: bigBlind(run.handNo), acts: run.acts },
      rng: k => rngOf(`${run.seed}|${k}`),
      isGraded,
      onDeal: setShown,
      onAct: a => update(r => addAct(r, a)),
      onDecision: ok => update(r => addDecision(r, ok)),
      onHandEnd: stacks => update(r => afterHand(r, stacks)),
      onExit: () => (over && result.current ? onDone(run, result.current) : onLeave()),
    }} />
  )
}

function useCount(to: number, ms = 900): number {
  const [v, setV] = useState(() => (reducedMotion() ? to : 0))
  useEffect(() => {
    if (reducedMotion()) { setV(to); return }
    let raf = 0; const t0 = performance.now()
    const f = (t: number) => { setV(countFrame(0, to, t - t0, ms)); if (t - t0 < ms) raf = requestAnimationFrame(f) }
    raf = requestAnimationFrame(f)
    return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return v
}

export function CupResult({ run, result: r, cup, streak, xp, onAgain, onBack }: { run: Run; result: Result; cup: Cup; streak: number; xp: number; onAgain: () => void; onBack: () => void }) {
  const won = r.place === 1, chips = r.chips + r.starChips, shown = useCount(chips)
  useEffect(() => { play(r.place <= 3 ? 'win' : 'tap'); if (won) haptic('success') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const name = (seat: number) => (seat === 0 ? A.you : cup.seats[seat - 1])
  const out = [...run.outs].sort((a, b) => a.place - b.place)
  const still = run.stacks.map((x, i) => ({ i, x })).filter(x => x.x > 0).sort((a, b) => b.x - a.x)
  const rows = [...still.map(x => ({ seat: x.i, text: won ? placeHe(1) : A.still, place: won ? 1 : 0 })), ...out.map(o => ({ seat: o.seat, text: placeHe(o.place), place: o.place }))]
  const share = async () => {
    try { const { shareOrDownload } = await import('../share'); await shareOrDownload({ kind: 'cup', cup: { title: A.cup[cup.id], place: r.place, pct: r.pct }, xp, streak }) } catch { /* sharing is optional */ }
  }
  return (
    <div className={`ar ar-result p-${r.place}`}>
      <div className={`ar-stage k-${cup.id}`}>{won && <span className="ar-beam" aria-hidden="true" />}<Tilt className={r.place <= 3 ? 'pop' : ''}><Trophy kind={cup.id as TrophyKind} metal={metalOf(r.place)} size={200} /></Tilt></div>
      {' '}<h1 className="page">{won ? A.resultWon(A.cup[cup.id]) : A.resultPlace(r.place)}<Sep t=". " /></h1>
      {' '}<p className="sub">{A.resultSub(r.hands)}</p>
      {' '}<div className="ar-score" role="group" aria-label={r.pct === null ? A.noQuality : `${A.starsLabel(r.stars)}. ${A.quality(r.pct)}`}>
        <Stars n={r.stars} size={44} />{' '}<b aria-hidden="true">{r.pct === null ? A.noQuality : A.quality(r.pct)}<Sep t=". " /></b>
      </div>
      {' '}{r.stars >= 2 && r.place >= 4 && <p className="ar-say">{A.luck}</p>}
      {' '}{won && r.pct !== null && r.stars === 0 && <p className="ar-say">{A.lucky}</p>}
      {' '}{chips > 0 && <div className="ar-chips"><b className="num">+{shown}<Sep t=": " /></b>{' '}<span>{[r.chips ? `${r.chips} ${A.gotPlace}` : '', r.starChips ? `${r.starChips} ${A.gotStars}` : ''].filter(Boolean).join(' · ')}</span></div>}
      {' '}{r.practice ? <p className="muted">{A.practiceNote}</p> : r.paidBefore ? <p className="muted">{A.paidBefore}</p> : null}
      {' '}{r.opened && <div className="ar-note">{A.opened(A.cup[r.opened])}</div>}
      {' '}<button className="big-btn" onClick={() => { void share() }}>{A.share}</button>
      {' '}<button className="big-btn ghost" onClick={onAgain}>{cup.id === 'week' ? A.practice : A.again}</button>
      {' '}<button className="big-btn ghost" onClick={onBack}>{A.back}</button>
      {' '}<h2 className="ar-h2">{A.table}</h2>
      {' '}<ol className="ar-rows">{rows.map(x => <li key={x.seat} className={x.seat === 0 ? 'me' : ''}><span className={`ar-pl m-${metalOf(x.place)}`} aria-hidden="true">{x.place || '·'}</span>{' '}{x.seat > 0 && <SeatFace seat={name(x.seat)} face={x.place > 1 ? 'defeated' : 'smile'} size={36} />}{' '}<b>{name(x.seat)}<Sep t=": " /></b>{' '}<span>{x.text}{!x.place && ` · ${N.chip(run.stacks[x.seat])}`}</span></li>)}</ol>
    </div>
  )
}
