import assert from 'node:assert/strict'
import { createServer, request, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import test, { type TestContext } from 'node:test'
import express from 'express'

import { createLegalTenderRouter } from './legal-tender'

const FUNDING = '/v1/candidates/H0XX00001/cycles/2024/funding/' + 'a'.repeat(64)
const RECEIPTS = FUNDING + '/receipts/C00000001'
const MAX_BYTES = 1 << 20

type Config = Parameters<typeof createLegalTenderRouter>[0]

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve((server.address() as AddressInfo).port)
    })
  })
}

function close(server: Server): Promise<void> {
  server.closeAllConnections()
  return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function startPortal(t: TestContext, handler: RequestListener, config: Partial<Config> = {}) {
  const upstream = createServer(handler)
  const port = await listen(upstream)
  t.after(() => close(upstream))
  const app = express()
  const router = createLegalTenderRouter({ apiUrl: `http://127.0.0.1:${port}`, environment: 'development', ...config })
  if (router) app.use('/api/legal-tender', router)
  const portal = createServer(app)
  const portalPort = await listen(portal)
  t.after(() => close(portal))
  return `http://127.0.0.1:${portalPort}/api/legal-tender`
}

// node:http preserves invalid/raw paths that fetch normalizes before sending.
function rawRequest(base: string, suffix: string, method = 'GET') {
  return new Promise<{ status: number; body: string; allow: string | undefined }>((resolve, reject) => {
    const url = new URL(base)
    const req = request(url.origin, { path: url.pathname + suffix, method }, res => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(Buffer.from(chunk)))
      res.once('error', reject)
      res.once('end', () => resolve({ status: res.statusCode!, body: Buffer.concat(chunks).toString(), allow: res.headers.allow }))
    })
    req.once('error', reject)
    req.end()
  })
}

function json(response: Parameters<RequestListener>[1], body = '{"ok":true}\n', status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(body)
}

test('forwards only the fixed read-route families with original query bytes', async t => {
  const received: string[] = []
  const base = await startPortal(t, (req, res) => { received.push(req.url!); json(res) })
  const legacy = '/v1/candidates/H0XX00001/funding/' + 'a'.repeat(64)
  const paths = [
    '/v1/candidates', FUNDING, FUNDING + '/evidence/outside_spending?limit=2&cursor=abc_-',
    RECEIPTS + '?cursor=abc_-&limit=50', RECEIPTS + '/search?name=O%27BRIEN+%26+CO&limit=2',
    RECEIPTS + '/search?cursor=abc_-', RECEIPTS + '/9007199254740993',
    RECEIPTS + '/9007199254740993/references', FUNDING + '/outside-spending/' + 'b'.repeat(64) + '/record',
    legacy, legacy + '/evidence/receipts?limit=1',
  ]
  for (const path of paths) assert.equal((await fetch(base + path)).status, 200, path)
  assert.deepEqual(received, paths)
})

test('preserves JSON money, ordinals, whitespace and navigation bytes without parsing', async t => {
  const body = '{  "amount_cents":9007199254740993,"negative":-9223372036854775808,"ordinal":18446744073709551615,"next_path":"' + RECEIPTS + '?cursor=abc_-","name":"José" }\n'
  const base = await startPortal(t, (_req, res) => json(res, body))
  const response = await fetch(base + FUNDING)
  assert.equal(response.status, 200)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(body))
  assert.match(response.headers.get('Content-Type')!, /^application\/json/)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff')
})

test('preserves source error statuses and JSON instead of reporting empty success', async t => {
  let status = 400
  const base = await startPortal(t, (_req, res) => {
    res.setHeader('Retry-After', status === 429 ? '1' : 'http://private-source/path')
    json(res, '{"error":"source_unavailable"}\n', status)
  })
  for (const code of [400, 404, 409, 429, 503]) {
    status = code
    const response = await fetch(base + FUNDING)
    assert.equal(response.status, code)
    assert.equal(await response.text(), '{"error":"source_unavailable"}\n')
    assert.equal(response.headers.get('Retry-After'), code === 429 ? '1' : null)
  }
})

test('rejects writes, health/admin paths, absolute URLs, traversal and encoded separators locally', async t => {
  let calls = 0
  const base = await startPortal(t, (_req, res) => { calls++; json(res) })
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
    const response = await rawRequest(base, FUNDING, method)
    assert.equal(response.status, 405, method)
    assert.equal(response.allow, 'GET')
  }
  for (const path of [
    '/healthz', '/admin', '/v1/candidates/', '/V1/candidates', FUNDING + '/refresh',
    '//v1/candidates', '/http://secret.example/v1/candidates',
    FUNDING + '/../admin', FUNDING + '/%2e%2e/admin', FUNDING.replace('H0XX00001', '%2Fadmin'),
    FUNDING.replace('H0XX00001', '%252Fadmin'), FUNDING.replace('H0XX00001', 'H0XX00001\\admin'),
    RECEIPTS + '/0', RECEIPTS + '/01',
  ]) assert.equal((await rawRequest(base, path)).status, 404, path)
  assert.equal(calls, 0)
})

test('rejects unknown, duplicate, empty, malformed and inappropriate query keys locally', async t => {
  let calls = 0
  const base = await startPortal(t, (_req, res) => { calls++; json(res) })
  for (const path of [
    '/v1/candidates?limit=1', FUNDING + '?cursor=abc', FUNDING + '?url=http://secret.example',
    FUNDING + '/evidence/receipts?name=SMITH', RECEIPTS + '?limit=2&limit=3',
    RECEIPTS + '?cursor=', RECEIPTS + '?cursor=%xx', RECEIPTS + '?cursor=%C0%AF',
    RECEIPTS + '?limit=1;other=2', RECEIPTS + '?cursor=abc#private', RECEIPTS + '/1?limit=1', RECEIPTS + '/1/references?cursor=abc',
    FUNDING + '/outside-spending/abc/record?cursor=abc', RECEIPTS + '/search?url=http://secret.example',
    RECEIPTS + '/search?name=SMITH&name=JONES', RECEIPTS + '?cursor=' + 'a'.repeat(4096),
  ]) assert.equal((await rawRequest(base, path)).status, 400, path)
  assert.equal(calls, 0)
})

test('does not forward browser credentials or upstream internal headers', async t => {
  const base = await startPortal(t, (req, res) => {
    assert.equal(req.headers.authorization, undefined)
    assert.equal(req.headers.cookie, undefined)
    assert.equal(req.headers['x-private-source'], undefined)
    res.setHeader('Set-Cookie', 'source=secret')
    res.setHeader('X-Private-Source', '/storage/private')
    json(res)
  })
  const response = await fetch(base + FUNDING, { headers: { Authorization: 'Bearer browser-secret', Cookie: 'session=secret', 'X-Private-Source': 'secret' } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.equal(response.headers.get('X-Private-Source'), null)
})

test('never mounts outside explicit development even with a configured upstream', async t => {
  let calls = 0
  for (const environment of ['production', 'test', '', undefined]) {
    const base = await startPortal(t, (_req, res) => { calls++; json(res) }, { environment })
    assert.equal((await fetch(base + '/v1/candidates')).status, 404)
    assert.equal(createLegalTenderRouter({ apiUrl: 'http://user:secret@private/path', environment }), null)
  }
  const base = await startPortal(t, (_req, res) => { calls++; json(res) }, { apiUrl: '' })
  assert.equal((await fetch(base + '/v1/candidates')).status, 404)
  assert.equal(calls, 0)
})

test('rejects configured credentials and non-origin URLs without exposing them', () => {
  for (const apiUrl of ['http://user:secret@private/', 'file:///storage/private', 'http://private/path', 'http://private/?token=secret', 'http://private/#secret', 'broken-secret']) {
    assert.throws(() => createLegalTenderRouter({ apiUrl, environment: 'development' }), { message: 'Invalid LEGAL_TENDER_API_URL origin' })
  }
})

test('does not follow redirects or forward upstream addresses and non-JSON failures', async t => {
  const paths: string[] = []
  let redirect = true
  const base = await startPortal(t, (req, res) => {
    paths.push(req.url!)
    if (redirect) {
      res.writeHead(302, { Location: '/storage/private?secret=hidden', 'Content-Type': 'application/json' })
    } else {
      res.writeHead(500, { 'Content-Type': 'text/html' })
    }
    res.end('private diagnostic http://secret.example/storage')
  })
  for (const state of [true, false]) {
    redirect = state
    const response = await fetch(base + FUNDING)
    assert.equal(response.status, 502)
    assert.equal(response.headers.get('Location'), null)
    assert.deepEqual(await response.json(), { error: 'legal_tender_upstream_unavailable' })
  }
  assert.deepEqual(paths, [FUNDING, FUNDING])
})

test('accepts the exact 1 MiB bound and rejects larger declared or streamed bodies', async t => {
  const exact = '{"data":"' + 'x'.repeat(MAX_BYTES - 12) + '"}\n'
  assert.equal(Buffer.byteLength(exact), MAX_BYTES)
  let mode = 'exact'
  const base = await startPortal(t, (_req, res) => {
    res.setHeader('Content-Type', 'application/json')
    if (mode === 'declared') {
      res.setHeader('Content-Length', MAX_BYTES + 1)
      res.end('oversize-private-content')
    } else if (mode === 'streamed') {
      res.write(exact)
      res.end('oversize-private-content')
    } else {
      res.end(exact)
    }
  })
  const accepted = await fetch(base + FUNDING)
  assert.equal(accepted.status, 200)
  assert.equal(await accepted.text(), exact)
  for (const value of ['declared', 'streamed']) {
    mode = value
    const response = await fetch(base + FUNDING)
    assert.equal(response.status, 502, value)
    assert.deepEqual(await response.json(), { error: 'legal_tender_upstream_unavailable' })
  }
})

test('converts broken upstream streams to one generic failure without a partial JSON prefix', async t => {
  const base = await startPortal(t, (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.write('{"private":"/storage/secret')
    setTimeout(() => res.destroy(), 10)
  })
  const response = await fetch(base + FUNDING)
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'legal_tender_upstream_unavailable' })
})

test('bounds an unresponsive upstream and cancels its request', async t => {
  let upstreamClosed!: () => void
  const closed = new Promise<void>(resolve => { upstreamClosed = resolve })
  const base = await startPortal(t, (_req, res) => { res.once('close', upstreamClosed) }, { timeoutMs: 50 })
  const response = await fetch(base + FUNDING)
  assert.equal(response.status, 504)
  assert.deepEqual(await response.json(), { error: 'legal_tender_upstream_timeout' })
  await closed
})

test('cancels the upstream read when the browser disconnects', async t => {
  let upstreamStarted!: () => void
  let upstreamClosed!: () => void
  const started = new Promise<void>(resolve => { upstreamStarted = resolve })
  const closed = new Promise<void>(resolve => { upstreamClosed = resolve })
  const base = await startPortal(t, (_req, res) => {
    res.once('close', upstreamClosed)
    upstreamStarted()
  })
  const controller = new AbortController()
  const pending = fetch(base + FUNDING, { signal: controller.signal })
  await started
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  await closed
})

test('returns generic transport failure after prior success without serving cached results', async t => {
  let available = true
  const base = await startPortal(t, (req, res) => {
    if (available) json(res, '{"amount_cents":9007199254740993}\n')
    else req.socket.destroy()
  })
  assert.equal((await fetch(base + FUNDING)).status, 200)
  available = false
  const response = await fetch(base + FUNDING)
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'legal_tender_upstream_unavailable' })
})

test('keeps the deadline active through stalled body reads without publishing a prefix', async t => {
  let upstreamClosed!: () => void
  const closed = new Promise<void>(resolve => { upstreamClosed = resolve })
  const base = await startPortal(t, (_req, res) => {
    res.once('close', upstreamClosed)
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.write('{"private":"/storage/secret')
  }, { timeoutMs: 50 })
  const response = await fetch(base + FUNDING)
  assert.equal(response.status, 504)
  assert.deepEqual(await response.json(), { error: 'legal_tender_upstream_timeout' })
  await closed
})
