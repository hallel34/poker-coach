// A small DevTools client: one page, over a plain WebSocket (Node 22 has one). Playwright's Android driver
// hangs on current WebViews, and the emulator test needs only this much.
export async function connect(base, match = () => true, ms = 60000) {
  const end = Date.now() + ms; let t
  for (;;) {
    t = await fetch(`${base}/json`, { signal: AbortSignal.timeout(5000) }).then(r => r.json()).then(l => l.find(x => x.type === 'page' && match(x.url)), () => null)
    if (t) break
    if (Date.now() > end) throw new Error('timeout: no page to connect to')
    await new Promise(r => setTimeout(r, 500))
  }
  const ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]*/, base.replace('http', 'ws')))
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('DevTools refused the connection')); setTimeout(() => rej(new Error('timeout: DevTools')), 15000) })
  let id = 0, closed = false; const waiting = new Map(), on = {}
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id) } else on[d.method]?.(d.params) }
  ws.onclose = () => { closed = true; for (const f of waiting.values()) f({ error: { message: 'DevTools: closed' } }); waiting.clear() }
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id, k = setTimeout(() => { waiting.delete(n); rej(new Error(`timeout: ${method}`)) }, 30000)
    waiting.set(n, d => { clearTimeout(k); if (d.error) rej(new Error(d.error.message)); else res(d.result) }); ws.send(JSON.stringify({ id: n, method, params }))
  })
  const page = {
    errors: [], requests: [], other: null, rejoin: null,
    async evaluate(f, arg) {
      if (page.other) return page.other.evaluate(f, arg)
      if (closed && page.rejoin) { page.other = await page.rejoin(); page.other.rejoin = page.rejoin; page.other.errors = page.errors; page.other.requests = page.requests; return page.other.evaluate(f, arg) }
      const r = await send('Runtime.evaluate', { expression: `(${f})(${JSON.stringify(arg) ?? ''})`, awaitPromise: true, returnByValue: true, userGesture: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    },
    async waitFor(f, arg, limit = 40000) {
      const stop = Date.now() + limit
      for (;;) { const x = await page.evaluate(f, arg).catch(() => null); if (x) return x; if (Date.now() > stop) throw new Error(`timeout: ${String(f).slice(0, 120)} ${arg ?? ''}`); await new Promise(r => setTimeout(r, 250)) }
    },
    has: sel => page.waitFor(s => !!document.querySelector(s), sel),
    click: async sel => { await page.has(sel); await page.evaluate(s => document.querySelector(s).click(), sel) },
    reload: () => page.evaluate(() => { setTimeout(() => location.reload(), 50) }),
    close: () => { page.rejoin = null; page.other?.close(); ws.close() },
  }
  on['Runtime.exceptionThrown'] = p => page.errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text)
  on['Network.requestWillBeSent'] = p => page.requests.push(p.request.url)
  await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable')
  return page
}
