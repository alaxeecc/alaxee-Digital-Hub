import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getSystemMetrics } from './system-metrics.mjs'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const HOST = '127.0.0.1'
const PORT = 5173
const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.md', 'text/markdown; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.ico', 'image/x-icon'],
])

let shuttingDown = false

const server = http.createServer(async (req, res) => {
  const requestHost = String(req.headers.host ?? '').toLowerCase()
  if (!['127.0.0.1:5173', 'localhost:5173'].includes(requestHost)) {
    res.writeHead(421, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Misdirected Request')
    return
  }
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`)
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ app: 'alaxee-vertical-monitor', state: 'ready', port: PORT }))
    return
  }
  if (req.method === 'GET' && url.pathname === '/api/system') {
    try {
      const metrics = await getSystemMetrics()
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(metrics))
    } catch {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify({ error: 'system_metrics_unavailable' }))
    }
    return
  }
  if (req.method === 'POST' && url.pathname === '/shutdown') {
    if (req.headers.origin) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('Forbidden')
      return
    }
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end('{"state":"shutting_down"}')
    if (!shuttingDown) {
      shuttingDown = true
      setTimeout(() => server.close(() => process.exit(0)), 80).unref()
    }
    return
  }
  if (!['GET', 'HEAD'].includes(req.method ?? '')) {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', 'allow': 'GET, HEAD' })
    res.end('Method Not Allowed')
    return
  }

  let pathname
  try { pathname = decodeURIComponent(url.pathname) } catch {
    res.writeHead(400); res.end('Bad Request'); return
  }
  if (pathname === '/') pathname = '/index.html'
  const filePath = path.resolve(ROOT, `.${pathname}`)
  if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
    res.writeHead(403); res.end('Forbidden'); return
  }

  try {
    const info = await stat(filePath)
    if (!info.isFile()) throw new Error('not_file')
    const body = await readFile(filePath)
    res.writeHead(200, {
      'content-type': MIME.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream',
      'content-length': body.length,
      'cache-control': 'no-store, max-age=0',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' http://127.0.0.1:17438 http://localhost:17438; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    })
    if (req.method === 'HEAD') res.end()
    else res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Not Found')
  }
})

server.requestTimeout = 5000
server.headersTimeout = 6000
server.keepAliveTimeout = 2000
server.on('error', (error) => {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : 'unknown'
  process.stderr.write(`ALAXEE_MONITOR_PREVIEW_ERROR ${String(code)}\n`)
  process.exitCode = 1
})
server.listen(PORT, HOST, () => {
  process.stdout.write(`ALAXEE_MONITOR_PREVIEW_READY http://${HOST}:${PORT}\n`)
})

process.once('SIGINT', () => server.close(() => process.exit(0)))
process.once('SIGTERM', () => server.close(() => process.exit(0)))
