// Performance budget: what a first visit downloads must stay ≤ 250 KB gzip
// (entry JS + its static imports + CSS + fonts). Lazy screens (lesson, drill,
// table) and the analytics library are not counted — they load on demand.
// Run after `npx vite build`:  node tests/budget.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const BUDGET_KB = 250
const dist = new URL('../dist/', import.meta.url)
const html = readFileSync(new URL('index.html', dist), 'utf8')
const first = new Set([...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]))
for (const f of readdirSync(new URL('assets/', dist))) if (f.endsWith('.woff2')) first.add(`assets/${f}`)
let total = 0
const rows = []
for (const f of first) {
  const buf = readFileSync(new URL(f, dist))
  const kb = (f.endsWith('.woff2') ? buf.length : gzipSync(buf).length) / 1024
  total += kb; rows.push(`${kb.toFixed(1).padStart(6)} KB  ${f}`)
}
console.log(rows.join('\n'))
console.log(`first load: ${total.toFixed(1)} KB of ${BUDGET_KB} KB budget`)
if (total > BUDGET_KB) { console.error('BUDGET EXCEEDED'); process.exit(1) }
const fonts = readdirSync(new URL('assets/', dist)).filter(f => /\.woff2?$/.test(f))
const families = new Set(fonts.map(f => f.replace(/-\d+-[\w-]+\.woff2?$/, '')))
if (families.size > 2 || fonts.some(f => f.endsWith('.woff'))) { console.error(`fonts: ${[...families].join(', ')} (max 2 families, woff2 only)`); process.exit(1) }
console.log(`fonts: ${fonts.length} files, families: ${[...families].join(', ')}`)
console.log('BUDGET OK')
