// Compile the pure TS modules into /tmp/pokertest so tests/run-tests.mjs
// can import them in Node. Import specifiers are rewritten to the layout
// the tests expect: './poker' -> './poker.mjs', './x' -> './x.js'.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync, renameSync, rmSync, mkdirSync, copyFileSync } from 'node:fs'

const SRC = ['shuffle', 'stakes', 'appMode', 'poker', 'ownHand', 'leaks', 'scenarios', 'mastery', 'quizgen', 'data', 'coach', 'game', 'exam', 'equity', 'rules', 'skills', 'prefs', 'speech', 'demo', 'terms', 'hands', 'hands-select', 'hands-raise', 'hands-weakace', 'hands-reads', 'hands-draws', 'cheatsheet', 'journey', 'bots', 'analytics', 'posthog', 'tableEngine', 'daily', 'share', 'wordmark', 'brand', 'hebrew', 'coins', 'cloud', 'league', 'scoring', 'strings', 'nick', 'reminders', 'motion', 'haptics', 'exercises/model', 'exercises/gen', 'exercises/grade', 'exercises/plan', 'content/smartRules', 'content/smartMath', 'content/smartExercises', 'content/ruleMastery', 'coachEngine', 'why', 'numbers', 'content/jargon', 'friday/ladder', 'friday/daily', 'friday/group', 'friday/places', 'arena/season', 'arena/cup', 'pro/record', 'pro/analyse', 'pro/grade', 'pro/stats', 'pro/store', 'pro/drills', 'heartPolicy', 'safeStore', 'boot', 'safeLoad', 'build-id.d']
const BUILD = '/tmp/pokertest-build'
const OUT = '/tmp/pokertest'
rmSync(BUILD, { recursive: true, force: true })
mkdirSync(BUILD, { recursive: true })
mkdirSync(OUT, { recursive: true })

execFileSync('npx', ['tsc', '--ignoreConfig', ...SRC.map(s => `src/${s}.ts`),
  '--outDir', BUILD, '--module', 'esnext', '--target', 'es2022',
  '--moduleResolution', 'bundler', '--skipLibCheck', '--noEmitOnError', 'false',
], { cwd: new URL('..', import.meta.url).pathname, stdio: 'inherit' })

// files may sit in sub-folders (src/exercises/…): fix every relative import, at any depth
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`])
for (const f of walk(BUILD)) {
  if (!f.endsWith('.js')) continue
  let code = readFileSync(f, 'utf8')
  code = code.replace(/from '((?:\.\.?\/)+(?:[A-Za-z-]+\/)*[A-Za-z-]+)'/g, (_m, p) => `from '${/(^|\/)poker$/.test(p) ? `${p}.mjs` : `${p}.js`}'`)
  writeFileSync(f, code)
}
renameSync(`${BUILD}/poker.js`, `${BUILD}/poker.mjs`)
for (const f of walk(BUILD)) { const rel = f.slice(BUILD.length + 1); if (rel.includes('/')) mkdirSync(`${OUT}/${rel.slice(0, rel.lastIndexOf('/'))}`, { recursive: true }); copyFileSync(f, `${OUT}/${rel}`) }
console.log('compiled ->', OUT)
