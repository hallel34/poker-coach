// Runs the final-round e2e suites in order, REPEAT times (default 1; the definition of done is 3 in a row).
//   node tests/e2e/run.mjs            — uses dist/ as it is (build first)
//   REPEAT=3 node tests/e2e/run.mjs   — three full passes; any failure stops with exit 1
//   ONLY=invariants,text-scan …       — a subset
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..')
const SUITES = ['invariants', 'persona-new', 'persona-regular', 'persistence', 'text-scan', 'no-crash', 'layout']
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const repeat = Number(process.env.REPEAT ?? 1)
execFileSync('node', ['tests/compile-tests.mjs'], { cwd: ROOT, stdio: 'ignore' })
if (!existsSync(join(ROOT, process.env.DIST_DIR ?? 'dist', 'index.html'))) throw new Error('no build: run npm run build first')
const builds = process.env.PERSIST_BUILDS ?? mkdtempSync(join(tmpdir(), 'pb-builds-')) // two builds, made once
const results = []
for (let r = 1; r <= repeat; r++) {
  for (const s of SUITES) {
    if (only && !only.has(s)) continue
    const t0 = Date.now()
    console.log(`\n▶ ${s} (pass ${r}/${repeat})`)
    const res = spawnSync('node', [join(HERE, `${s}.spec.mjs`)], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, PERSIST_BUILDS: builds } })
    results.push({ s, r, ok: res.status === 0, secs: (Date.now() - t0) / 1000 })
    if (res.status !== 0) { console.log(`\n✗ ${s} failed on pass ${r}`); process.exit(1) }
  }
}
console.log(`\n✓ all e2e suites passed ${repeat}× in a row: ${results.map(x => `${x.s}#${x.r} ${x.secs.toFixed(0)}s`).join(', ')}`)
