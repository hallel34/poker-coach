// The training room (2026-12-22): questions from real hands, with a calculated answer and the reason.
import { useEffect, useRef, useState } from 'react'
import './pro.css'
import { money } from '../stakes'
import { WithCodes } from '../HandCode'
import { Sep } from '../Stat'
import { IconCards, IconChevron, IconEye, IconPercent, IconRepeat, IconCheck, IconX } from '../Icons'
import { coachAdvice } from '../coach'
import type { IdeaId } from '../scenarios'
import { play } from '../sound'
import { haptic } from '../haptics'
import { replay } from './record'
import { inputOf } from './grade'
import type { DrillKind, Question } from './drills'
import { makeQuestion, ownMistakes, ownQuestion } from './drills'
import { loadHands } from './store'
import { P } from './strings'
import { MiniTable } from './Bits'
import { hundred, saysAt } from './HandReview'
import { totalPot } from '../tableEngine'

const ROUND = 5
export default function Lab({ start, onDecision, onDrill }: { start?: { kind: DrillKind; hand?: number }; onDecision: (ok: boolean, idea: IdeaId) => void; onDrill: () => void }) {
  const [kind, setKind] = useState<DrillKind | null>(start?.kind ?? null)
  const [own] = useState(() => ownMistakes(loadHands()))
  const T = P.lab
  if (kind) return <Round key={kind} kind={kind} hand={start?.hand} onDecision={onDecision} onExit={() => setKind(null)} />
  const cards = [
    { k: 'mine' as const, t: T.mine.t, d: T.mine.d(own.length), icon: <IconRepeat size={22} />, off: !own.length },
    { k: 'price' as const, t: T.price.t, d: T.price.d, icon: <IconPercent size={22} />, off: false },
    { k: 'read' as const, t: T.read.t, d: T.read.d, icon: <IconEye size={22} />, off: false },
  ]
  return (
    <div className="pro">
      <h1 className="page">{T.title}</h1>
      {' '}<p className="sub">{T.sub}</p>
      {' '}<div className="day-list">
        {cards.map(c => (
          <button key={c.k} type="button" className="day-card lab-card" disabled={c.off} onClick={() => setKind(c.k)}>
            <div className="day-num">{c.icon}</div>{' '}<div><div className="t">{c.t}<Sep t=". " /></div>{' '}<div className="s">{c.d}</div></div>
          </button>
        ))}
        {' '}<button type="button" className="day-card" onClick={onDrill}><div className="day-num"><IconCards size={22} /></div>{' '}<div><div className="t">{T.other}<Sep t=". " /></div>{' '}<div className="s">תרגול מהיר לפי נושא</div></div>{' '}<IconChevron size={18} className="node-chev" /></button>
      </div>
    </div>
  )
}

function Round({ kind, hand, onDecision, onExit }: { kind: DrillKind; hand?: number; onDecision: (ok: boolean, idea: IdeaId) => void; onExit: () => void }) {
  const T = P.lab
  const [mine] = useState(() => { const all = ownMistakes(loadHands()); const first = all.filter(o => o.rec.id === hand); return [...first, ...all.filter(o => o.rec.id !== hand)].slice(0, ROUND) })
  const of = kind === 'mine' ? mine.length : ROUND
  const [n, setN] = useState(0)
  const [ok, setOk] = useState(0)
  const [q, setQ] = useState<Question | null | 'failed'>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [tries, setTries] = useState(0)
  const seed = useRef(Math.floor(Math.random() * 1e6))
  useEffect(() => {
    let live = true
    const go = async () => (kind === 'mine' ? (mine[n] ? ownQuestion(mine[n]) : null) : makeQuestion(kind, seed.current + n * 13 + tries * 101))
    if (n < of) go().then(x => { if (live) setQ(x ?? 'failed') }, () => { if (live) setQ('failed') })
    return () => { live = false }
  }, [n, kind, mine, of, tries])
  const next = () => { setQ(null); setPicked(null); setN(x => x + 1) }
  if (n >= of) return (
    <div className="pro">
      <section className="pro-card lab-end">
        <h1 className="page">{T.roundTitle}</h1>
        {' '}<p className="lab-score">{T.score(ok, of)}</p>
        {' '}{kind !== 'mine' && <button type="button" className="big-btn" onClick={() => { seed.current = Math.floor(Math.random() * 1e6); setN(0); setOk(0); setQ(null) }}>{T.more}</button>}
        {' '}<button type="button" className="big-btn secondary" onClick={onExit}>{T.title}</button>
      </section>
    </div>
  )
  const head = <><h1 className="page">{T[kind].t}</h1>{' '}<p className="sub" role="status">{T.round(n + 1, of)}</p></>
  if (q === null) return <div className="pro">{head}{' '}<div className="pro-working" role="status"><i aria-hidden="true" />{T.loading}</div></div>
  if (q === 'failed') return <div className="pro">{head}{' '}<p className="pro-note">{T.failed}</p>{' '}<button type="button" className="big-btn" onClick={() => { if (kind === 'mine') next(); else { setQ(null); setTries(t => t + 1) } }}>{kind === 'mine' ? T.next : T.retry}</button></div>
  const h = q.h, name = q.who ? h.seats[q.who].name : '', inp = inputOf(h), adv = coachAdvice(inp)
  const label = (key: string, i: number) => (kind === 'read' ? T.reads[key] : q.answers[i].opt ? P.option(q.answers[i].opt!.kind, q.answers[i].opt!.to) : P.family[key])
  const answer = (i: number) => {
    if (picked !== null) return
    const good = i === q.right
    setPicked(i); if (good) setOk(x => x + 1)
    play(good ? 'correct' : 'wrong'); haptic(good ? 'success' : 'error')
    onDecision(good, kind === 'price' ? 'draws' : 'reads')
  }
  const s = q.view ? hundred(q.view) : null
  return (
    <div className="pro">
      {head}
      {' '}<MiniTable h={h} says={saysAt(q.rec, replay(q.rec), q.at)} focus={q.who || undefined} />
      {' '}<p className="lab-q">{kind === 'price' ? T.askPrice(name, inp.toCall) : kind === 'read' ? T.askRead(name) : `${T.askMine} ${P.review.pot(totalPot(h), inp.toCall)}`}</p>
      {' '}<div className="lab-answers">
        {q.answers.map((a, i) => (
          <button key={a.key} type="button" disabled={picked !== null} className={`lab-a${picked === null ? '' : i === q.right ? ' right' : i === picked ? ' wrong' : ' dim'}`} onClick={() => answer(i)}>
            {picked !== null && i === q.right && <IconCheck size={18} />}{picked === i && i !== q.right && <IconX size={18} />}<span>{label(a.key, i)}</span>
          </button>
        ))}
      </div>
      {picked !== null && <>
        {' '}<section className={`pro-card lab-fb ${picked === q.right ? 'ok' : 'no'}`} role="status">
          <b>{picked === q.right ? T.right : T.wrong}<Sep t=". " /></b>
          {' '}{kind === 'price' && <><p>{T.price1(q.eq, q.need)} {T.pays(q.answers[1].ev ?? 0)}</p>{' '}<p><WithCodes text={money(adv.why)} /></p></>}
          {kind === 'read' && s && <><p>{T.read1(name, ...s)}</p>{' '}<p className="pro-small">{T.readTip}</p></>}
          {kind === 'mine' && <><p>{T.mine1(q.preflop ? money(adv.action) : label(q.answers[q.right].key, q.right), q.preflop ? null : q.answers[q.right].ev ?? null)}</p>{q.preflop && <>{' '}<p><WithCodes text={money(adv.why)} /></p></>}</>}
        </section>
        {' '}<button type="button" className="big-btn" onClick={next}>{n + 1 < of ? T.next : T.done}</button>
      </>}
    </div>
  )
}
