// "הניתוח שלי" (2026-12-22): the level, the numbers of the player's real hands, and the list of hands.
// Every number comes from hands played on this device; one without enough cases behind it is not shown.
import { useEffect, useState } from 'react'
import './pro.css'
import { Sep, Said } from '../Stat'
import { joinText } from '../hebrew'
import { IconChevron, IconLock } from '../Icons'
import type { HandRec } from './record'
import { unpackCards } from './record'
import type { Grade } from './grade'
import type { ProStats } from './stats'
import { ENOUGH, LEVELS, POSITIONS, aggression, avgLoss, levelNow, pct, trend, winRate } from './stats'
import { loadHands, loadStats } from './store'
import { finishAnalyses } from './run'
import { P } from './strings'
import { Cards, GradePill, signed } from './Bits'

// what a player who follows the coach's hand tables gets at this table: 24,000 simulated hands (tests check it)
export const COACH_REF = { vpip: 18, pfr: 17, af: 3.8, wtsd: 69 } as const

function LevelCard({ s }: { s: ProStats }) {
  const L = P.level, now = levelNow(s)
  if (!now) return (
    <section className="pro-card pro-level"><h2 className="pro-h3">{L.title}</h2>{' '}<p>{L.empty(LEVELS[0].need - s.dec.length)}</p>{' '}<p className="pro-small">{L.note}</p></section>
  )
  const t = trend(s)
  return (
    <section className="pro-card pro-level">
      <h2 className="pro-h3">{L.title}</h2>
      {' '}<p className="pl-name">{L.names[now.level.id]}</p>
      {' '}<p className="pl-score">{L.score(now.q)}</p>
      {' '}<ol className="pl-steps" aria-hidden="true">{LEVELS.map(l => <li key={l.id} className={l.id === now.level.id ? 'on' : l.id < now.level.id ? 'past' : ''}><i /><span>{L.names[l.id]}</span></li>)}</ol>
      {' '}<p>{now.next ? `${joinText([L.next(L.names[now.next.id], now.next.at), now.missing ? L.missing(now.missing) : null], ', ')}.` : L.top}</p>
      {t && <>{' '}<p>{L.up(t.now, t.before)}</p></>}
      {' '}<p className="pro-small">{L.note}</p>
    </section>
  )
}

function Decisions({ s }: { s: ProStats }) {
  if (s.dec.length < ENOUGH.quality) return null
  const n = ([3, 2, 1, 0] as Grade[]).map(g => ({ g, n: s.dec.filter(d => d[1] === g).length })), cost = avgLoss(s.dec)
  return (
    <section className="pro-card">
      <h2 className="pro-h3">{P.stats.decisions}</h2>
      {' '}<div className="pro-dist" aria-hidden="true">{n.filter(x => x.n).map(x => <i key={x.g} className={['bad', 'low', 'good', 'top'][x.g]} style={{ flexGrow: x.n }} />)}</div>
      {' '}<ul className="pro-legend">{n.map(x => <Said as="li" key={x.g} text={joinText([P.gradeMany[x.g], x.n], ': ')}><i className={['bad', 'low', 'good', 'top'][x.g]} /><span>{P.gradeMany[x.g]}</span>{' '}<b>{x.n}</b></Said>)}</ul>
      {cost !== null && cost > 0 && <>{' '}<p>{P.stats.cost(cost)}</p></>}
    </section>
  )
}

interface HabitProps { m: { t: string; k: string; d: string }; value: string | null; missing: string; bar?: number; mark?: number; reference?: string }
function Habit({ m, value, missing, bar, mark, reference }: HabitProps) {
  return (
    <li className={`pro-habit${value === null ? ' locked' : ''}`}>
      <div className="ph-top"><b>{m.t}<Sep t=" " /></b>{' '}<span className="ph-k"><bdi dir="ltr">{m.k}</bdi><Sep t=": " /></span>{' '}<span className="ph-v">{value === null ? <IconLock size={16} /> : <bdi dir="ltr">{value}</bdi>}</span></div>
      {value !== null && bar !== undefined && <>{' '}<div className="ph-track" aria-hidden="true"><i style={{ width: `${Math.min(100, bar)}%` }} />{mark !== undefined && <u style={{ insetInlineStart: `${mark}%` }} />}</div></>}
      {' '}<p>{value === null ? `${missing}. ` : ''}{m.d}{value !== null && reference ? ` ${reference}.` : ''}</p>
    </li>
  )
}
function Habits({ s }: { s: ProStats }) {
  const T = P.stats, W = T.what, w = winRate(s), af = aggression(s)
  const share = (key: 'vpip' | 'pfr' | 'tb' | 'f3' | 'wtsd', what: string, reference?: number): HabitProps => {
    const v = pct(s[key], ENOUGH[key])
    return { m: T[key], value: v === null ? null : `${v}%`, missing: T.locked(ENOUGH[key] - s[key].of, what), bar: v ?? 0, mark: reference, reference: reference === undefined ? undefined : T.ref(`${reference}%`) }
  }
  return (
    <section className="pro-card">
      <h2 className="pro-h3">{T.habits}</h2>
      {' '}<p className="pro-small">{T.habitsNote}</p>
      {' '}<ul className="pro-habits">
        <Habit {...share('vpip', W.hand, COACH_REF.vpip)} />
        {' '}<Habit {...share('pfr', W.hand, COACH_REF.pfr)} />
        {' '}<Habit m={T.af} value={af === null ? null : String(af)} missing={T.locked(Math.max(1, ENOUGH.af - s.up - s.calls), W.act)} bar={(af ?? 0) * 25} mark={COACH_REF.af * 25} reference={T.ref(COACH_REF.af)} />
        {' '}<Habit {...share('wtsd', W.flop, COACH_REF.wtsd)} />
        {' '}<Habit {...share('tb', W.raise)} />
        {' '}<Habit {...share('f3', W.re)} />
        {' '}<Habit m={T.win} value={w === null ? null : `${w.bb > 0 ? '+' : ''}${w.bb}`} missing={T.locked(ENOUGH.win - s.hands, W.hand)} reference={w ? T.winMargin(w.bb - w.margin, w.bb + w.margin).replace(/\.$/, '') : undefined} />
      </ul>
    </section>
  )
}

function Positions({ s }: { s: ProStats }) {
  const T = P.stats
  if (s.hands < ENOUGH.pos) return null
  return (
    <section className="pro-card">
      <h2 className="pro-h3">{T.positions}</h2>
      {' '}<table className="pro-pos">
        <thead><tr>{T.posHead.map((x, i) => <th key={x} scope="col">{x}{i < 3 && <Sep />}</th>)}</tr></thead>
        <tbody>{POSITIONS.map(p => {
          const x = s.pos[p]
          return <tr key={p}><th scope="row">{P.pos[p]}<Sep /></th><td>{x.hands}<Sep /></td><td>{x.hands >= ENOUGH.pos ? `${Math.round((100 * x.played) / x.hands)}%` : '—'}<Sep /></td><td className={x.net > 0 ? 'up' : x.net < 0 ? 'down' : ''}>{signed(x.net)}</td></tr>
        })}</tbody>
      </table>
      {' '}<p className="pro-small">{T.posNote}</p>
    </section>
  )
}

function HandRow({ r, onOpen }: { r: HandRec; onOpen: () => void }) {
  const worst = r.j?.length ? (Math.min(...r.j.map(j => j.g)) as Grade) : null
  return (
    <li><button type="button" className="pro-hand" onClick={onOpen}>
      <Cards cs={unpackCards(r.me)} />
      {' '}<span className="phd-board">{r.bd ? <Cards cs={unpackCards(r.bd)} /> : <small>{P.street.preflop}<Sep /></small>}</span>
      {' '}<span className={`phd-net ${r.net > 0 ? 'up' : r.net < 0 ? 'down' : ''}`}>{signed(r.net)}<Sep /></span>
      {' '}{worst === null ? <small className="phd-wait">{r.j ? '—' : P.stats.pending}</small> : <GradePill g={worst} />}
      {' '}<IconChevron size={16} className="node-chev" />
    </button></li>
  )
}

export default function MyGame({ onHand, onLab, onTable }: { onHand: (id: number) => void; onLab: () => void; onTable: () => void }) {
  const [data, setData] = useState(() => ({ s: loadStats(), hands: loadHands() }))
  const [bad, setBad] = useState(false)
  const [all, setAll] = useState(false)
  const T = P.stats, waiting = data.hands.some(r => !r.j)
  // hands whose analysis is still running (or was cut off) fill in while the screen is open
  useEffect(() => {
    if (!waiting) return
    finishAnalyses()
    const t = window.setInterval(() => setData({ s: loadStats(), hands: loadHands() }), 1500)
    return () => window.clearInterval(t)
  }, [waiting])
  if (!data.s.hands) return (
    <div className="pro">
      <h1 className="page">{P.title}</h1>
      {' '}<section className="pro-card pro-empty"><h2 className="pro-h3">{T.emptyTitle}</h2>{' '}<p>{T.empty}</p>{' '}<button className="big-btn" onClick={onTable}>{T.sit}</button></section>
      {' '}<button type="button" className="pro-link" onClick={onLab}><b>{P.lab.title}<Sep t=". " /></b>{' '}<span>{P.lab.entry}</span>{' '}<IconChevron size={18} className="node-chev" /></button>
    </div>
  )
  const list = data.hands.filter(r => !bad || r.j?.some(j => j.g <= 1))
  return (
    <div className="pro">
      <h1 className="page">{P.title}</h1>
      {' '}<p className="sub">{T.hands(data.s.hands)}</p>
      {' '}<div className="pro-cols">
        <div><LevelCard s={data.s} />{' '}<Decisions s={data.s} />{' '}<Positions s={data.s} /></div>
        {' '}<div><Habits s={data.s} /></div>
      </div>
      {' '}<button type="button" className="pro-link" onClick={onLab}><b>{P.lab.title}<Sep t=". " /></b>{' '}<span>{P.lab.entry}</span>{' '}<IconChevron size={18} className="node-chev" /></button>
      {' '}<section className="pro-card">
        <h2 className="pro-h3">{T.list}</h2>
        {' '}<div className="pro-filter" role="group" aria-label={T.list}>
          <button type="button" className={`chip-opt${!bad ? ' on' : ''}`} aria-pressed={!bad} onClick={() => setBad(false)}>{T.all}</button>
          {' '}<button type="button" className={`chip-opt${bad ? ' on' : ''}`} aria-pressed={bad} onClick={() => setBad(true)}>{T.bad}</button>
        </div>
        {' '}{list.length ? <ul className="pro-hands">{list.slice(0, all ? undefined : 10).map(r => <HandRow key={r.id} r={r} onOpen={() => onHand(r.id)} />)}</ul> : <p>{T.noBad}</p>}
        {list.length > 10 && !all && <>{' '}<button type="button" className="link-btn" onClick={() => setAll(true)}>{S_MORE(list.length - 10)}</button></>}
        {' '}<p className="pro-small">{T.device}</p>
      </section>
    </div>
  )
}
const S_MORE = (n: number) => (n === 1 ? 'עוד יד אחת' : `עוד ${n} ידיים`)
