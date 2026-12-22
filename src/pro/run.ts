// Runs the analysis of a finished hand in small slices between frames, so the table keeps moving
// (2026-12-22). One hand at a time; the result is saved once.
import type { HandRec } from './record'
import { replay } from './record'
import type { Judged } from './grade'
import { judge } from './grade'
import { rangesAt, startStudy } from './analyse'
import { findHand, loadHands, saveJudged } from './store'

export const DEALS = 400 // simulated deals per decision
const SLICE_MS = 9
const pause = () => new Promise<void>(r => setTimeout(r, 12))
export async function analyseHand(r: HandRec, onStep?: (done: number, of: number) => void): Promise<Judged[]> {
  const st = replay(r), mine = r.a.flatMap((a, k) => (a[0] === 0 ? [k] : [])), out: Judged[] = []
  for (const [n, k] of mine.entries()) {
    const mark = r.mk[n] ?? 'ok'
    if (st[k].street === 'preflop') { out.push(judge(st[k], r.a[k], mark, null)); continue }
    const s = startStudy(st[k], rangesAt(r, st, k), r.a[k], (r.id % 1e6) * 31 + k)
    await pause()
    for (let done = 0; done < DEALS;) {
      const t = performance.now()
      while (done < DEALS && performance.now() - t < SLICE_MS) { s.run(5); done += 5 }
      await pause()
    }
    out.push(judge(st[k], r.a[k], mark, s.result()))
    onStep?.(n + 1, mine.length)
  }
  return out
}

const jobs = new Map<number, Promise<Judged[]>>()
let tail: Promise<unknown> = Promise.resolve()
// the same hand asked twice shares one run
export function analysed(r: HandRec): Promise<Judged[]> {
  const had = findHand(r.id)?.j ?? r.j
  if (had) return Promise.resolve(had)
  let job = jobs.get(r.id)
  if (!job) {
    job = tail.then(() => analyseHand(r)).then(js => { saveJudged(r.id, js); return js })
    tail = job.catch(() => {})
    jobs.set(r.id, job)
    void job.catch(() => {}).then(() => jobs.delete(r.id))
  }
  return job
}
// hands whose analysis was cut off (the app was closed in the middle) are finished later
export function finishAnalyses(): void { for (const r of loadHands().filter(x => !x.j).slice(0, 5)) void analysed(r).catch(() => {}) }
