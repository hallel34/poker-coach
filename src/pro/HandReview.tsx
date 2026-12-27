// One hand, move by move, and what every decision of the player was worth (2026-12-22).
import { useEffect, useMemo, useState } from 'react'
import './pro.css'
import { money } from '../stakes'
import { WithCodes } from '../HandCode'
import { IconChevron } from '../Icons'
import { Sep } from '../Stat'
import { coachAdvice } from '../coach'
import type { HSB } from '../tableEngine'
import { totalPot } from '../tableEngine'
import type { HandRec } from './record'
import { replay, unpackCards } from './record'
import type { Judged } from './grade'
import { adviceFamily, familyOf, inputOf } from './grade'
import type { RangeView } from './analyse'
import { rangeOf, viewRange } from './analyse'
import { DEALS, analysed } from './run'
import { P } from './strings'
import { priceAt } from '../numbers'
import { NumbersList } from '../Numbers'
import { S } from '../strings'
import { Fold, GradePill, MiniTable, signed } from './Bits'

// what every seat did last on this street, up to move k
export function saysAt(r: HandRec, st: HSB[], k: number): string[] {
  const out = ['', '', '', '', '']
  const street = k > 0 ? st[k - 1].street : st[0].street
  for (let i = 0; i < k; i++) {
    const [seat, kind] = r.a[i]
    if (kind === 'fold' || st[i].street === street) out[seat] = P.move(r.a[i], seat === 0)
  }
  return st[k].street !== street && st[k].street !== 'done' && st[k].street !== 'showdown' ? out.map((x, i) => (st[k].seats[i].folded ? x : '')) : out
}
// the player who matters most in this decision: whoever bet, else the last one who put the price up, else the only one left
export function mainRival(r: HandRec, st: HSB[], k: number): number {
  const h = st[k], live = h.seats.flatMap((s, i) => (i > 0 && !s.folded ? [i] : []))
  const bettor = live.find(i => h.currentBet > 0 && h.seats[i].cRound === h.currentBet)
  if (bettor) return bettor
  for (let i = k - 1; i >= 0; i--) if (live.includes(r.a[i][0]) && ['bet', 'raise', 'shove'].includes(r.a[i][1])) return r.a[i][0]
  return live.length === 1 ? live[0] : 0
}
const pc = (x: number) => Math.round(x * 100)
// three shares that add up to exactly 100
export function hundred(v: RangeView): [number, number, number] { const a = pc(v.strong), b = Math.min(100 - a, pc(v.pair)); return [a, b, 100 - a - b] }

export function OptionBars({ j, mine }: { j: Judged; mine: number }) {
  const max = Math.max(1, ...j.o.map(o => Math.abs(o[2])))
  return (
    <ul className="pro-opts">
      {j.o.map(([k, to, ev], i) => (
        <li key={`${k}${to}`} className={`${i === j.best ? 'best' : ''}${i === mine ? ' mine' : ''}`}>
          <span className="po-name">{P.option(k, to)}<Sep /></span>
          {' '}<span className="po-track" aria-hidden="true"><i className={ev < 0 ? 'neg' : ''} style={{ width: `${Math.max(1.5, (50 * Math.abs(ev)) / max)}%` }} /></span>
          {' '}<b className="po-ev">{signed(ev)}<Sep t=" " /></b>
          {' '}<span className="po-tags">{i === j.best && <em className="t-best">{P.review.best}<Sep t=" " /></em>}{i === mine && <>{' '}<em>{P.review.mine}<Sep t=" " /></em></>}</span>
        </li>
      ))}
    </ul>
  )
}

function Decision({ r, st, k, n, of, j, onShow, onPractise }: { r: HandRec; st: HSB[]; k: number; n: number; of: number; j: Judged; onShow: () => void; onPractise?: () => void }) {
  const h = st[k], inp = inputOf(h), adv = coachAdvice(inp), T = P.review
  const [, kind, to] = r.a[k]
  const mine = j.o.findIndex(o => o[0] === kind && (kind === 'bet' || kind === 'raise' ? o[1] === to : true))
  const rival = j.pre ? 0 : mainRival(r, st, k)
  const view = useMemo(() => (rival ? viewRange(rangeOf(st, r.a, k, rival, [...h.seats[0].hole!, ...h.board]), h.seats[0].hole!, h.board) : null), [r, st, k, rival, h])
  const price = priceAt(h), need = price.call > 0 ? Math.round((100 * price.call) / (price.pot + price.call)) : 0
  const bestFam = j.best >= 0 ? familyOf(j.o[j.best][0]) : null
  const ruled = !j.pre && j.g === 2 && j.loss >= 15 && adviceFamily(adv).includes(familyOf(kind === 'shove' && to <= h.currentBet ? 'call' : kind))
  return (
    <section className="pro-dec" aria-label={T.decision(n, of)}>
      <header>
        <button type="button" className="pro-jump" onClick={onShow}>{`${P.street[h.street]} · ${T.decision(n, of)}`}</button>
        {' '}<GradePill g={j.g} />
      </header>
      {' '}<p className="pro-sit">{T.pot(totalPot(h), inp.toCall)}{' '}<b>{`${P.move(r.a[k], true)}.`}</b></p>
      {' '}<p className="pro-cost">{j.pre ? T.costPre : j.loss > 0 ? T.cost(j.loss) : mine >= 0 && mine !== j.best ? T.costSmall : T.costNone}</p>
      {ruled && <>{' '}<p className="pro-note">{T.rule}</p></>}
      {!j.pre && <>
        {' '}<h4>{T.options}</h4>
        {' '}<OptionBars j={j} mine={mine} />
        {' '}<p className="pro-small">{T.optionsNote}</p>
      </>}
      {' '}<h4>{T.think}</h4>
      {' '}<ul className="pro-think">
        {j.pre ? <>
          <li>{T.planPre(money(adv.action))}</li>{' '}<li><WithCodes text={money(adv.why)} />{price.short && ` ${S.pro.shortPot}`}</li>
        </> : <>
          {view && <><li>{T.who(h.seats[rival].name, ...hundred(view))}</li>{' '}<li>{T.where(pc(view.behind), pc(view.ahead))}</li>{' '}</>}
          <li>{inp.toCall > 0 ? T.price(j.eq, need) : T.free(j.eq)}{inp.toCall > 0 && j.eq > need + 3 && bestFam === 'fold' ? ` ${T.priceBut}` : inp.toCall > 0 && j.eq < need - 3 && bestFam === 'call' ? ` ${T.priceDraw}` : ''}</li>
          {' '}<li>{T.plan(P.option(j.o[j.best][0], j.o[j.best][1]))}</li>
        </>}
      </ul>
      {' '}<Fold title={S.pro.numbers}><NumbersList h={h} chance={j.pre ? undefined : { pct: j.eq, deals: DEALS, vs: 'moves', opps: h.seats.filter((s, i) => i > 0 && !s.folded).length }} bet={familyOf(kind) === 'up' && to > h.currentBet ? to - h.seats[0].cRound : undefined} /></Fold>
      {onPractise && j.g <= 1 && <>{' '}<button type="button" className="link-btn pro-again" onClick={onPractise}>{T.again}</button></>}
    </section>
  )
}

export default function HandReview({ rec, onPractise }: { rec: HandRec; onPractise?: () => void }) {
  const st = useMemo(() => replay(rec), [rec])
  const mine = useMemo(() => rec.a.flatMap((a, k) => (a[0] === 0 ? [k] : [])), [rec])
  const [at, setAt] = useState(() => st.length - 1)
  const [js, setJs] = useState<Judged[] | null | 'failed'>(rec.j ?? null)
  useEffect(() => {
    let live = true
    analysed(rec).then(x => { if (live) setJs(x) }, () => { if (live) setJs('failed') })
    return () => { live = false }
  }, [rec])
  const T = P.review, last = at === st.length - 1
  const shown = last ? rec.sh.map(x => (x ? unpackCards(x) : null)) : undefined
  const done = Array.isArray(js) ? js : null
  const worst = done?.length ? done.reduce((a, j, i) => (j.g < done[a].g || (j.g === done[a].g && j.loss > done[a].loss) ? i : a), 0) : -1
  const clean = done !== null && done.length > 0 && done.every(j => j.g >= 2)
  const verdict = !done?.length ? null : clean ? (rec.net < 0 ? T.luckBad : T.clean) : rec.net > 0 ? T.luckGood : null
  const move = at === 0 ? T.deal : `${rec.a[at - 1][0] === 0 ? '' : `${st[at].seats[rec.a[at - 1][0]].name} `}${P.move(rec.a[at - 1], rec.a[at - 1][0] === 0)}`
  return (
    <div className="pro-review">
      <h2 id="pro-review-h" className="pro-h">{T.title(rec.no)}</h2>
      {' '}<p className={`pro-net ${rec.net > 0 ? 'up' : rec.net < 0 ? 'down' : ''}`}>{rec.net > 0 ? T.won(rec.net) : rec.net < 0 ? T.lost(-rec.net) : T.even}</p>
      {' '}<MiniTable h={st[at]} shown={shown} says={saysAt(rec, st, at)} focus={at > 0 ? rec.a[at - 1][0] : undefined} />
      {' '}<div className="pro-steps">
        <button type="button" className="icon-btn" aria-label={T.prev} disabled={at === 0} onClick={() => setAt(a => Math.max(0, a - 1))}><IconChevron size={20} className="flip" /></button>
        {' '}<span className="pro-step-t" role="status"><b>{P.street[at === 0 ? 'preflop' : st[at - 1].street]}<Sep t=" · " /></b>{' '}{move}</span>
        {' '}<button type="button" className="icon-btn" aria-label={T.next} disabled={last} onClick={() => setAt(a => Math.min(st.length - 1, a + 1))}><IconChevron size={20} /></button>
      </div>
      {' '}<input className="pro-scrub" type="range" min={0} max={st.length - 1} value={at} aria-label={T.title(rec.no)} aria-valuetext={move} onChange={e => setAt(Number(e.target.value))} />
      {!mine.length ? <>{' '}<p className="pro-note">{T.none}</p></>
        : js === 'failed' ? <>{' '}<p className="pro-note" role="alert">{T.failed}</p></>
        : !done ? <>{' '}<div className="pro-working" role="status"><i aria-hidden="true" />{T.working}</div></>
        : <>
          {verdict && <>{' '}<p className="pro-verdict">{verdict}</p></>}
          {worst >= 0 && done[worst].g <= 1 && done.length > 1 && <>{' '}<button type="button" className="pro-key" onClick={() => document.getElementById(`pro-dec-${worst}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}><b>{T.key}<Sep t=": " /></b>{' '}<span>{`${P.street[st[mine[worst]].street]}, ${P.move(rec.a[mine[worst]], true)}`}<Sep t=". " /></span>{' '}<GradePill g={done[worst].g} /></button></>}
          {mine.map((k, n) => done[n] && <div key={k} id={`pro-dec-${n}`}>{' '}<Decision r={rec} st={st} k={k} n={n + 1} of={mine.length} j={done[n]} onShow={() => { setAt(k); document.getElementById('pro-review-h')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }} onPractise={onPractise} /></div>)}
          {' '}<Fold title={T.how}>{T.howText.map(x => <p key={x}>{x}</p>)}</Fold>
        </>}
    </div>
  )
}
