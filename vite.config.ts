import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

// Round 10 (P0): one id per build. It goes into
//  - every JS / CSS file name, so a file never keeps its name while its exports change (the
//    "equity-D3QocUWJ.js does not provide an export named 'a'" crash: an old copy from the service
//    worker's cache next to a new Table),
//  - the service worker's cache name (dist/sw.js), so each deploy starts a fresh cache and the old
//    one is deleted on activate; the changed sw.js also makes browsers install the new worker.
const BUILD_ID = (process.env.BUILD_ID ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`).replace(/[^a-z0-9]/gi, '')

function swBuildId(): Plugin {
  let outDir = 'dist'
  return {
    name: 'sw-build-id',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const f = join(outDir, 'sw.js')
      // round 13: every JS / CSS file's sha256, so the worker never keeps a file cut in the middle
      const dir = join(outDir, 'assets')
      const hashes: Record<string, string> = {}
      if (existsSync(dir)) for (const n of readdirSync(dir)) if (/\.(m?js|css)$/.test(n)) hashes[`/assets/${n}`] = createHash('sha256').update(readFileSync(join(dir, n))).digest('hex')
      if (existsSync(f)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('__BUILD_ID__', BUILD_ID).replace('__ASSET_HASHES__', JSON.stringify(hashes)))
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), swBuildId()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), __IN_APP__: JSON.stringify(mode === 'app') }, // mode app: the store app (npm run build:app)
  build: {
    outDir: mode === 'app' ? 'dist-app' : 'dist',
    rollupOptions: {
      output: {
        minifyInternalExports: false,
        entryFileNames: `assets/[name]-[hash]-${BUILD_ID}.js`,
        chunkFileNames: `assets/[name]-[hash]-${BUILD_ID}.js`,
        assetFileNames: a => (/\.css$/.test(a.names?.[0] ?? a.name ?? '') ? `assets/[name]-[hash]-${BUILD_ID}[extname]` : 'assets/[name]-[hash][extname]'),
      },
    },
  },
}))
