// PokerBear offline support. No data leaves the device; nothing is tracked.
// Round 10 (P0): the cache is per build. Before, one cache ('pokerbear-v1') served built files
// cache-first for ever; a file that kept its name while its exports changed came back old next to
// new code ("does not provide an export named 'a'") and the app could not recover.
//  - CACHE carries the build id (written into dist/sw.js at build time), and activate deletes
//    every other cache, so a deploy never mixes files of two builds;
//  - only a real answer is kept: status 200 and a content type that fits the file (a JS file that
//    came back as an HTML page is never cached);
//  - skipWaiting + clients.claim: a new worker takes over at once (the page reloads itself once).
const BUILD = '__BUILD_ID__'
const CACHE = 'pokerbear-' + BUILD
const SHELL = ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png']

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting() })

const TYPES = { js: /javascript/, mjs: /javascript/, css: /text\/css/, png: /image\/png/, svg: /image\/svg/, webp: /image\/webp/, jpg: /image\/jpe?g/, woff: /font|octet/, woff2: /font|octet/, webmanifest: /json|manifest/, html: /text\/html/ }
function fits(url, res) {
  if (!res || !res.ok || res.status !== 200 || res.type === 'opaque') return false
  const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1]
  const want = ext ? TYPES[ext.toLowerCase()] : TYPES.html
  return !want || want.test(res.headers.get('content-type') || '')
}
function keep(req, url, res) {
  if (fits(url, res)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}) }
  return res
}

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // other sites (accounts) are never cached
  if (url.pathname === '/sw.js') return
  if (req.mode === 'navigate') {
    // pages: always the network first (the newest build), the saved page only when offline
    e.respondWith(fetch(req).then(res => {
      if (fits(new URL('/index.html', url), res)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('/index.html', copy)).catch(() => {}) }
      return res
    }).catch(() => caches.match('/index.html', { cacheName: CACHE }).then(r => r || Response.error())))
    return
  }
  if (url.pathname.startsWith('/assets/') || /\.(png|svg|webp|jpg|woff2?|webmanifest)$/.test(url.pathname)) {
    // a built file's name carries the build id, so a saved copy is the right one for this build
    e.respondWith(caches.match(req, { cacheName: CACHE }).then(hit => hit || fetch(req).then(res => keep(req, url, res))))
  }
})
