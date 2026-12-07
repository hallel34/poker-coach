import { Sep } from '../Stat'
// "כללי המשחק החכם" on the path (2026-12-05): one section per unit, its lessons in order, and
// "X/Y כללים יושבים" from ruleMastery.ts. The advanced unit (חוסמים) opens after the first six.
// Lazy-loaded with the rules data, so the home screen bundle stays small.
import { placeForUnit } from '../friday/places'
import { RULE_UNITS, RULE_LESSONS, rulesOfUnit, SMART_RULES, BEFORE_ADVANCED } from './smartRules'
import { loadRuleProgress, settledCount, ruleLessonState, loadRuleLessons, advancedOpen } from './ruleMastery'
import { IconCheck, IconLock, IconBook } from '../Icons'
import { kv } from '../hebrew'

export default function RulesPath({ onLesson, onLocked }: { onLesson: (id: string) => void; onLocked: (msg: string) => void }) {
  const done = loadRuleLessons()
  const prog = loadRuleProgress()
  const all = SMART_RULES.map(r => r.id)
  const advOpen = advancedOpen(done)
  return (
    <section className="rules-path" aria-labelledby="rules-path-h">
      <h2 id="rules-path-h" className="rules-path-h">כללי המשחק החכם</h2>
      {' '}<p className="rules-path-sub">{`${settledCount(prog, all)}/${all.length} כללים יושבים`}</p>
      {' '}{RULE_UNITS.map((u, ui) => {
        const ids = rulesOfUnit(u.id).map(r => r.id)
        const lessons = RULE_LESSONS.filter(l => l.unit === u.id)
        const lockedUnit = !!u.advanced && !advOpen
        return (
          <div key={u.id} className={`rules-unit${lockedUnit ? ' locked' : ''}`} data-unit={u.id}>
            {' '}<div className="rules-unit-h">
              <span className="zz-letter" aria-hidden="true">{ui + 1}</span>
              {' '}<span className="rules-unit-t"><b className="rut-title">{u.title}<Sep /></b>{' '}<small className="rut-desc">{lockedUnit ? `נפתח אחרי ${BEFORE_ADVANCED.length} היחידות הראשונות` : `${settledCount(prog, ids)}/${ids.length} כללים יושבים · ${u.sub}`}<Sep /></small>{' '}<small className="rules-unit-place">{placeForUnit(ui).name}</small></span>
            </div>
            {' '}<div className="rules-lessons">
              {lessons.map(l => {
                const st = ruleLessonState(done, l.id)
                const label = kv(`שיעור ${l.part}`, `${l.rules.length} כללים`)
                return (
                  <button key={l.id} type="button" className={`rules-lesson ${st}`} data-lesson={l.id}
                    aria-label={`${u.title}, ${label}${st === 'done' ? ' — הושלם' : st === 'locked' ? ' — נעול' : ''}`}
                    onClick={() => st === 'locked' ? onLocked(lockedUnit ? 'החוסמים נפתחים אחרי שמסיימים את שש היחידות הראשונות.' : 'השיעור הזה נפתח אחרי שמסיימים את השיעור שלפניו.') : onLesson(l.id)}>
                    <span className={`pnode ${st === 'done' ? 'done' : st === 'open' ? 'open rules-open' : 'locked'}`} aria-hidden="true">
                      {st === 'done' ? <IconCheck size={18} /> : st === 'locked' ? <IconLock size={16} /> : <IconBook size={18} />}
                    </span>
                    {' '}<span className="rules-lesson-t">{label}</span>{' '}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </section>
  )
}
