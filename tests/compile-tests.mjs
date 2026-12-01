// Compile the pure TS modules into /tmp/pokertest so tests/run-tests.mjs
// can import them in Node. Import specifiers are rewritten to the layout
// the tests expect: './poker' -> './poker.mjs', './x' -> './x.js'.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync, renameSync, rmSync, mkdirSync, copyFileSync } from 'node:fs'

const SRC = ['shuffle', 'stakes', 'poker', 'scenarios', 'mastery', 'quizgen', 'data', 'coach', 'game', 'exam', 'equity', 'rules', 'skills', 'prefs', 'speech', 'demo', 'terms', 'hands', 'hands-select', 'hands-raise', 'hands-weakace', 'hands-reads', 'hands-draws', 'cheatsheet', 'journey', 'bots', 'analytics', 'posthog', 'tableEngine', 'daily', 'share', 'wordmark', 'brand', 'hebrew', 'coins', 'cloud', 'scoring', 'strings', 'nick']
const BUILD = '/tmp/pokertest-build'
const OUT = '/tmp/pokertest'
rmSync(BUILD, { recursive: true, force: true })
mkdirSync(BUILD, { recursive: true })
mkdirSync(OUT, { recursive: true })

execFileSync('npx', ['tsc', '--ignoreConfig', ...SRC.map(s => `src/${s}.ts`),
  '--outDir', BUILD, '--module', 'esnext', '--target', 'es2022',
  '--moduleResolution', 'bundler', '--skipLibCheck', '--noEmitOnError', 'false',
], { cwd: new URL('..', import.meta.url).pathname, stdio: 'inherit' })

for (const f of readdirSync(BUILD)) {
  if (!f.endsWith('.js')) continue
  let code = readFileSync(`${BUILD}/${f}`, 'utf8')
  code = code.replace(/from '(\.\/[a-z-]+)'/g, (_m, p) => `from '${p === './poker' ? './poker.mjs' : `${p}.js`}'`)
  writeFileSync(`${BUILD}/${f}`, code)
}
renameSync(`${BUILD}/poker.js`, `${BUILD}/poker.mjs`)
for (const f of readdirSync(BUILD)) copyFileSync(`${BUILD}/${f}`, `${OUT}/${f}`)
console.log('compiled ->', OUT)
