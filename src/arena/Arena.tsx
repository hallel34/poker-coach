// The arena (2026-12-21): the cups, the season and the trophy cabinet, one tab. Lazy chunk with its own styles.
// Virtual prizes only: every one is shown in advance, none is random and none can be bought.
import { useEffect, useRef, useState } from 'react'
import './arena.css'
import type { Journey } from '../journey'
import type { GameState } from '../game'
import type { IdeaId } from '../scenarios'
import { streakOf } from '../game'
import { recordHand, weekKey } from '../journey'
import { CARDBACK_HE, FELT_HE, CoinIcon } from '../Journey'
import { IconChevron, IconFlame, IconLock, IconCheck, IconCards } from '../Icons'
import { Sep, Said } from '../Stat'
import { joinText, N } from '../hebrew'
import { Dialog, useDialogDismiss } from '../Dialog'
import { SeatFace, PlayerCard } from '../Faces'
import { LADDER } from '../friday/ladder'
import { Bear } from '../Brand'
import { play } from '../sound'
import { haptic } from '../haptics'
import { reducedMotion } from '../motion'
import { loadLadder } from '../friday/ladder'
import type { Reward, Step } from './season'
import { seasonKey, themeOf, daysLeft, seasonSteps, seasonXp, collected, ready, nextStep, collect, actual, settleSeason } from './season'
import type { Cup, CupId, Result, Run } from './cup'
import { CUPS, weekCup, cupById, record, isOpen, loadRun, saveRun, dropRun, newRun, START_CHIPS, LEVEL_HANDS, LEVELS, STAR_AT, STAR_CHIPS } from './cup'
import { A, placeHe } from './strings'
import type { TrophyKind, Metal } from './Art'
import { Trophy, Tilt, Scene, Chest, Stars, metalOf } from './Art'
import { CupPlay, CupResult } from './CupPlay'

export type ArenaView = { kind: 'arena' } | { kind: 'season' } | { kind: 'trophies' } | { kind: 'cup'; id: CupId }
interface Props {
  page: ArenaView['kind']; cupId: CupId | null
  game: GameState; journey: Journey; onJourney: (fn: (j: Journey) => Journey) => void
  go: (v: ArenaView) => void; onBack: () => void; onFriday: () => void; onPath: () => void
  onDecision: (ok: boolean, idea: IdeaId) => void
  sound: { on: boolean; toggle: () => void }
}

const rewardText = (r: Reward): string => (r.kind === 'coins' ? A.reward.coins(r.n) : r.kind === 'freeze' ? A.reward.freeze : r.kind === 'cardBack' ? A.reward.cardBack(CARDBACK_HE[r.id]) : r.kind === 'felt' ? A.reward.felt(FELT_HE[r.id]) : A.reward.badge)
export function RewardArt({ r, big = false }: { r: Reward; big?: boolean }) {
  const cls = `ar-prize${big ? ' big' : ''}`
  if (r.kind === 'coins') return <span className={cls} aria-hidden="true"><CoinIcon size={big ? 92 : 30} /></span>
  if (r.kind === 'freeze') return <span className={`${cls} fz`} aria-hidden="true"><IconFlame size={big ? 80 : 26} /></span>
  if (r.kind === 'badge') return <span className={cls} aria-hidden="true"><Trophy kind="season" metal="gold" size={big ? 150 : 44} /></span>
  return <span className={cls} aria-hidden="true"><span className={r.kind === 'cardBack' ? `ar-back look-opt cb cb-${r.id}` : `ar-felt fe-${r.id}`} /></span>
}

// ---------- opening a prize ----------
function RevealBody({ r, look, onWear }: { r: Reward; look: Journey['look']; onWear: (l: Journey['look']) => void }) {
  const [open, setOpen] = useState(reducedMotion)
  const close = useDialogDismiss()
  useEffect(() => {
    if (open) { play('unlock'); haptic('success'); return }
    const t = window.setTimeout(() => setOpen(true), 1000)
    return () => window.clearTimeout(t)
  }, [open])
  const wearable = r.kind === 'cardBack' || r.kind === 'felt'
  const worn = wearable && look[r.kind] === r.id
  return (
    <div className={`ar-open${open ? ' done' : ''}`}>
      <div className="ar-open-stage" onClick={() => setOpen(true)}>
        <span className="ar-beam" aria-hidden="true" />
        <span className="ar-open-item"><RewardArt r={r} big /></span>
        <Chest open={open} />
      </div>
      {' '}<div className="ar-open-t" role="status">
        <span className="ar-kicker">{open ? A.won : A.opening}<Sep t=": " /></span>
        {' '}{open && <><b id="ar-open-h">{rewardText(r)}<Sep t=". " /></b>{' '}<span>{A.rewardSub[r.kind]}</span></>}
      </div>
      {' '}<div className="ar-open-btns">
        {open && wearable && <button className="big-btn" disabled={worn} onClick={() => { onWear({ ...look, [r.kind]: r.id }); play('card') }}>{worn ? A.worn : A.wear}</button>}
        {' '}{open && <button className="big-btn ghost" onClick={close}>{A.close}</button>}
      </div>
    </div>
  )
}
export function Reveal({ r, look, onWear, onClose }: { r: Reward; look: Journey['look']; onWear: (l: Journey['look']) => void; onClose: () => void }) {
  return <Dialog className="ar-reveal" label={A.won} onClose={onClose}><RevealBody r={r} look={look} onWear={onWear} /></Dialog>
}

// ---------- the hub ----------
const Faces = ({ cup, size = 40 }: { cup: Cup; size?: number }) => <span className="ar-faces" aria-hidden="true">{cup.seats.map(s => <SeatFace key={s} seat={s} size={size} />)}</span>
const weekDaysLeft = (d = new Date()) => 7 - d.getDay()

function Hub({ journey: j, go, onFriday }: Props) {
  const key = seasonKey(), theme = themeOf(key), xp = seasonXp(j, key), next = nextStep(j, key), wait = ready(j, key).length
  const prev = seasonSteps(key).filter(s => s.at <= xp).at(-1)?.at ?? 0
  const pct = next ? Math.round((100 * (xp - prev)) / (next.at - prev)) : 100
  const wk = weekCup(), mine = j.arena.week?.key === weekKey() ? j.arena.week : null
  const got = shelfItems(j).filter(x => x.metal !== 'dark').length, all = shelfItems(j).length
  return (
    <div className="ar">
      <h1 className="page">{A.title}<Sep t=". " /></h1>
      {' '}<p className="sub">{A.sub}</p>
      {' '}<button className={`ar-hero th-${theme}`} onClick={() => go({ kind: 'season' })} aria-label={joinText([A.season[theme], next ? A.seasonNext(next.at - xp) : A.seasonAll, A.seasonLeft(daysLeft()), wait ? A.ready(wait) : A.seasonOpen], '. ')}>
        <Scene theme={theme} />
        <span className="ar-hero-bear" aria-hidden="true"><Bear pose="crown" size={150} eager /></span>
        <span className="ar-hero-t" aria-hidden="true">
          <span className="ar-kicker">{A.seasonLeft(daysLeft())}<Sep t=". " /></span>
          <b className="ar-hero-h">{A.season[theme]}</b>
          <span className="ar-bar"><i style={{ width: `${pct}%` }} /></span>
          <span className="ar-hero-n">{next && <RewardArt r={next.reward} />}<span>{next ? A.seasonNext(next.at - xp) : A.seasonAll}</span></span>
          <span className={`ar-pill${wait ? ' hot' : ''}`}>{wait ? A.ready(wait) : A.seasonOpen}</span>
        </span>
      </button>

      {' '}<button className="ar-week" onClick={() => go({ kind: 'cup', id: 'week' })}
        aria-label={joinText([A.cup.week, A.cupSub.week, loadRun('week') ? A.resumeShort : mine ? A.weekMine(mine.place, mine.pct) : A.weekEnds(weekDaysLeft())], '. ')}>
        <span className="ar-week-t" aria-hidden="true"><b>{A.cup.week}</b><span>{A.cupSub.week}</span><Faces cup={wk} /><span className="ar-week-s">{loadRun('week') ? A.resumeShort : mine ? A.weekMine(mine.place, mine.pct) : A.weekEnds(weekDaysLeft())}</span></span>
        <span className="ar-week-cup"><Trophy kind="week" metal={mine ? metalOf(mine.place) : 'dark'} size={104} /></span>
      </button>

      {' '}<h2 className="ar-h2">{A.cups}</h2>
      {' '}<ul className="ar-cups">
        {CUPS.map(c => {
          const open = isOpen(j, c), r = record(j, c.id), run = open && loadRun(c.id)
          const st = !open ? A.cupLock(A.cup[c.needs!]) : run ? A.resumeShort : r.played ? A.best(r.best) : A.notYet
          return (
            <li key={c.id}>
              <button className={`ar-cup k-${c.id}${open ? '' : ' locked'}`} disabled={!open} onClick={() => go({ kind: 'cup', id: c.id })} aria-label={joinText([A.cup[c.id], A.cupSub[c.id], st, r.stars ? A.starsLabel(r.stars) : ''], '. ')}>
                <span className="ar-cup-art"><Trophy kind={c.id as TrophyKind} metal={metalOf(r.best)} size={86} /></span>
                <span className="ar-cup-t" aria-hidden="true"><b>{A.cup[c.id]}</b><span>{A.cupSub[c.id]}</span><Faces cup={c} size={36} /><small>{!open && <IconLock size={13} />}{st}</small></span>
                <span className="ar-cup-e" aria-hidden="true">{r.stars > 0 ? <Stars n={r.stars} size={16} /> : null}{open && <IconChevron size={18} />}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {' '}<button className="ar-room-btn" onClick={() => go({ kind: 'trophies' })} aria-label={joinText([A.room, A.roomSub(got, all)], '. ')}>
        <span className="ar-room-mini" aria-hidden="true">{shelfItems(j).slice(0, 4).map(x => <Trophy key={x.id} kind={x.kind} metal={x.metal} size={52} />)}</span>
        <span className="ar-room-t" aria-hidden="true"><b>{A.room}</b><span>{A.roomSub(got, all)}</span></span><IconChevron size={18} />
      </button>
      {' '}<button className="ar-room-btn" onClick={onFriday} aria-label={joinText([A.friday, A.fridaySub], '. ')}>
        <span className="ar-faces" aria-hidden="true">{['דני', 'שגיא', 'האלוף'].map(s => <SeatFace key={s} seat={s} size={44} />)}</span>
        <span className="ar-room-t" aria-hidden="true"><b>{A.friday}</b><span>{A.fridaySub}</span></span><IconChevron size={18} />
      </button>
    </div>
  )
}

// ---------- the season ----------
function Season({ journey: j, onJourney }: Props) {
  const key = seasonKey(), theme = themeOf(key), xp = seasonXp(j, key), got = collected(j, key), steps = seasonSteps(key)
  const [show, setShow] = useState<Reward | null>(null)
  const nextAt = nextStep(j, key)?.n
  const cur = useRef<HTMLLIElement | null>(null)
  useEffect(() => { cur.current?.scrollIntoView({ block: 'center', behavior: 'auto' }) }, [])
  const take = (s: Step) => { setShow(actual(j, s.reward)); onJourney(x => collect(x, key, s.n)) }
  const firstReady = steps.find(s => s.at <= xp && !got.includes(s.n))?.n
  return (
    <div className="ar">
      <div className={`ar-hero flat th-${theme}`}>
        <Scene theme={theme} />
        <div className="ar-hero-t"><span className="ar-kicker">{A.seasonLeft(daysLeft())}<Sep t=". " /></span>{' '}<h1 className="ar-hero-h">{A.season[theme]}<Sep t=". " /></h1>{' '}<span className="ar-hero-xp"><b>{A.at(xp)}</b><Sep t=". " /></span></div>
      </div>
      {' '}<p className="sub">{A.seasonHow}</p>
      {' '}<ol className={`ar-steps th-${theme}`}>
        {steps.map((s, i) => {
          const reached = s.at <= xp, has = got.includes(s.n), from = i ? steps[i - 1].at : 0
          const fill = Math.max(0, Math.min(1, (xp - from) / (s.at - from)))
          return (
            <li key={s.n} ref={s.n === (firstReady ?? nextAt) ? cur : undefined} className={`ar-step${reached ? ' reached' : ''}${has ? ' has' : ''}${s.n === 12 ? ' last' : ''}`} style={{ ['--f' as string]: fill }}>
              <span className="ar-dot" aria-hidden="true">{has ? <IconCheck size={16} /> : s.n}</span>
              <span className="ar-step-c">
                <RewardArt r={s.reward} />
                {' '}<Said className="ar-step-t" text={joinText([A.step(s.n), rewardText(s.reward), A.at(s.at), has ? A.collected : ''], '. ')}><b>{rewardText(s.reward)}</b>{' '}<small>{A.at(s.at)}</small></Said>
                {' '}{has ? <span className="ar-tag" aria-hidden="true">{A.collected}</span> : reached ? <button className="big-btn ar-take" onClick={() => take(s)} aria-label={`${A.collect}: ${rewardText(s.reward)}`}>{A.collect}</button> : <span className="ar-tag" aria-hidden="true"><IconLock size={14} /></span>}
              </span>
            </li>
          )
        })}
      </ol>
      {show && <Reveal r={show} look={j.look} onWear={look => onJourney(x => ({ ...x, look }))} onClose={() => setShow(null)} />}
    </div>
  )
}

// ---------- the trophy cabinet ----------
interface Item { id: string; kind: TrophyKind; metal: Metal; name: string; sub: string; shelf: keyof typeof A.shelves; count?: number }
function shelfItems(j: Journey): Item[] {
  const key = seasonKey(), beaten = Object.values(loadLadder()).filter(r => r?.beatAt).length
  const cups = (['home', 'city', 'champ', 'week'] as CupId[]).map((id): Item => { const r = record(j, id); return { id, kind: id as TrophyKind, metal: metalOf(r.best), name: A.cup[id], sub: r.played ? A.best(r.best) : A.notYet, shelf: 'cups', count: r.won } })
  const league = (['gold', 'silver', 'bronze'] as Metal[]).map((m, i): Item => { const n = j.trophies[i]; return { id: `league${i}`, kind: 'medal', metal: n ? m : 'dark', name: A.league[i], sub: A.times(n), shelf: 'league', count: n } })
  const seasons = [...new Set([...j.arena.badges, key])].slice(-3).map((k): Item => { const has = j.arena.badges.includes(k); return { id: k, kind: 'season', metal: has ? 'gold' : 'dark', name: A.badgeName(A.season[themeOf(k)], k), sub: has ? A.rewardSub.badge : A.badgeMissing, shelf: 'seasons' } })
  return [...cups, ...league, { id: 'crown', kind: 'crown', metal: beaten >= 6 ? 'gold' : 'dark', name: A.crown, sub: A.crownSub(beaten), shelf: 'friday' }, ...seasons]
}
function Room({ journey: j }: Props) {
  const items = shelfItems(j)
  const [open, setOpen] = useState<Item | null>(null)
  return (
    <div className="ar">
      <h1 className="page">{A.room}<Sep t=". " /></h1>
      {' '}<p className="sub">{A.roomSub(items.filter(x => x.metal !== 'dark').length, items.length)}. {A.roomHint}</p>
      {' '}<div className="ar-cabinet">
        {(Object.keys(A.shelves) as (keyof typeof A.shelves)[]).map(sh => (
          <section key={sh} className="ar-shelf">
            <h2>{A.shelves[sh]}</h2>
            {' '}<div className="ar-shelf-row">
              {items.filter(x => x.shelf === sh).map(x => (
                <button key={x.id} className={`ar-item m-${x.metal}`} onClick={() => { setOpen(x); play(x.metal === 'dark' ? 'tap' : 'ding') }} aria-label={joinText([x.name, x.sub], '. ')}>
                  <Trophy kind={x.kind} metal={x.metal} size={78} />{(x.count ?? 0) > 1 && <span className="ar-count" aria-hidden="true">×{x.count}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {open && (
        <Dialog className="ar-reveal" labelledBy="ar-item-h" onClose={() => setOpen(null)}>
          <div className="ar-open done still">
            <Tilt className={`m-${open.metal}`}><Trophy kind={open.kind} metal={open.metal} size={250} /></Tilt>
            {' '}<div className="ar-open-t"><b id="ar-item-h">{open.name}<Sep t=": " /></b>{' '}<span>{open.sub}</span></div>
          </div>
        </Dialog>
      )}
    </div>
  )
}

// ---------- a cup: before, during, after ----------
function CupPage(p: Props & { cupId: CupId }) {
  const { journey: j, onJourney, cupId: id, onBack } = p
  const cup = cupById(id), week = id === 'week'
  const [saved, setSaved] = useState<Run | null>(() => loadRun(id))
  const [run, setRun] = useState<Run | null>(null)
  const [end, setEnd] = useState<{ run: Run; result: Result } | null>(null)
  const [show, setShow] = useState<Reward | null>(null)
  useEffect(() => { window.scrollTo?.(0, 0) }, [end])
  const begin = (fresh = false) => { const r = (!fresh && saved) || newRun(j, id); saveRun(r); setEnd(null); setRun(r) }
  if (run) return <CupPlay key={run.seed} run0={run} journey={j} onJourney={onJourney} onDecision={p.onDecision} onHand={() => onJourney(x => recordHand(x))} sound={p.sound}
    onLeave={() => { setSaved(loadRun(id)); setRun(null) }}
    onDone={(r, result) => { setSaved(null); setRun(null); setEnd({ run: r, result }); setShow(result.look) }} />
  if (end) return <><CupResult run={end.run} result={end.result} cup={cup} streak={streakOf(p.game)} xp={p.game.xp} onAgain={() => begin()} onBack={onBack} />{show && <Reveal r={show} look={j.look} onWear={look => onJourney(x => ({ ...x, look }))} onClose={() => setShow(null)} />}</>
  const mine = week && j.arena.week?.key === weekKey() ? j.arena.week : null
  const r = record(j, id)
  if (!isOpen(j, cup)) return <div className="ar"><h1 className="page">{A.cup[id]}<Sep t=". " /></h1>{' '}<p className="sub">{A.cupLock(A.cup[cup.needs!])}</p></div>
  return (
    <div className="ar ar-intro">
      <div className={`ar-stage k-${id}`}><Tilt><Trophy kind={id as TrophyKind} metal={metalOf(week ? mine?.place ?? 0 : r.best)} size={130} /></Tilt></div>
      {' '}<h1 className="page">{A.cup[id]}<Sep t=". " /></h1>
      {' '}<p className="sub">{mine ? A.weekMine(mine.place, mine.pct) : week ? `${A.cupSub.week}. ${A.weekEnds(weekDaysLeft())}.` : A.cupSub[id]}</p>
      {' '}<button className="big-btn" onClick={() => begin()}>{saved ? A.resume(saved.handNo) : mine ? A.practice : week ? A.startWeek : A.start}</button>
      {' '}{saved && !week && <button className="link-btn ar-restart" onClick={() => { dropRun(id); begin(true) }}>{A.restart}</button>}
      {' '}<h2 className="ar-h2">{A.opponents}</h2>
      {' '}<ul className="ar-opps">{cup.seats.map(s => <li key={s}><PlayerCard seat={s} nick={LADDER.find(c => c.seat === s)?.nick ?? A.nick[s]} /></li>)}</ul>
      {' '}<h2 className="ar-h2">{A.prizesH}</h2>
      {' '}<ul className="ar-prizes">
        {cup.prize.map((n, i) => <li key={n}><Trophy kind={id as TrophyKind} metal={metalOf(i + 1)} size={46} />{' '}<b>{placeHe(i + 1)}<Sep t=": " /></b>{' '}<span>{N.chip(n)}</span></li>)}
      </ul>
      {' '}{cup.look && <div className="ar-look"><RewardArt r={cup.look} />{' '}<span><b>{A.firstWin}<Sep t=": " /></b>{' '}<span>{rewardText(cup.look)}</span></span></div>}
      {' '}<ul className="ar-starlist">{STAR_AT.map((x, i) => <li key={x}><Stars n={i + 1} size={16} />{' '}<Said text={joinText([A.starsLabel(i + 1), A.quality(x), N.chip(STAR_CHIPS[i + 1])], '. ')}><span>{A.quality(x)}</span>{' '}<b>{N.chip(STAR_CHIPS[i + 1])}</b></Said></li>)}</ul>
      {' '}<p className="muted">{week ? A.prizeOnceWeek : A.prizeOnce}</p>
      {' '}<h2 className="ar-h2">{A.rulesH}</h2>
      {' '}<ul className="ar-rules">{A.rules(N.chip(START_CHIPS), LEVEL_HANDS).map(x => <li key={x}>{x}</li>)}</ul>
      {' '}<div className="ar-levels" role="group" aria-label={`${A.rulesH}: ${LEVELS.slice(0, 6).join(', ')}`}><div aria-hidden="true">{LEVELS.slice(0, 6).map((bb, i) => <span key={bb} style={{ ['--h' as string]: `${26 + i * 13}px` }}><i />{' '}<small>{bb}</small></span>)}</div></div>
    </div>
  )
}

export default function Arena(p: Props) {
  const { journey: j, onJourney, page } = p
  const [settled, setSettled] = useState(0)
  useEffect(() => {
    const r = settleSeason(j)
    if (r.got.length) { setSettled(r.got.length); onJourney(x => settleSeason(x).j) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!p.game.doneNodes.length && !p.game.xp) return (
    <div className="ar ar-locked"><Trophy kind="champ" metal="dark" size={150} />{' '}<h1 className="page">{A.title}<Sep t=". " /></h1>{' '}<p className="sub"><IconCards size={16} />{' '}{A.locked}</p>{' '}<button className="big-btn" onClick={p.onPath}>{A.toPath}</button>
      {' '}<h2 className="ar-h2">{A.cups}</h2>
      {' '}<ul className="ar-cups">
        {CUPS.map(c => (
          <li key={c.id}><div className={`ar-cup k-${c.id} soon`}>
            <span className="ar-cup-art" aria-hidden="true"><Trophy kind={c.id as TrophyKind} metal="gold" size={86} /></span>
            {' '}<span className="ar-cup-t"><b>{A.cup[c.id]}<Sep t=". " /></b>{' '}<span>{A.cupSub[c.id]}<Sep t="." /></span>{' '}<Faces cup={c} size={36} /></span>
          </div></li>
        ))}
      </ul></div>
  )
  return (
    <>
      {settled > 0 && <div className="ar-note" role="status">{A.settled(settled)}</div>}
      {page === 'season' ? <Season {...p} /> : page === 'trophies' ? <Room {...p} /> : page === 'cup' && p.cupId ? <CupPage key={p.cupId} {...p} cupId={p.cupId} /> : <Hub {...p} />}
    </>
  )
}
