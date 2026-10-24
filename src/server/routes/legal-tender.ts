import { Router } from 'express'

const MAX_RESPONSE_BYTES = 1 << 20
const REQUEST_TIMEOUT_MS = 20_000
const PAGE_QUERY = ['limit', 'cursor']
const FUNDING_PATH = '/v1/candidates/[A-Za-z0-9_-]+/cycles/[0-9]{4}/funding/[A-Za-z0-9_-]+'
const LEGACY_FUNDING_PATH = '/v1/candidates/[A-Za-z0-9_-]+/funding/[A-Za-z0-9_-]+'
const ROUTES = [
  { path: /^\/v1\/candidates$/, query: [] },
  { path: new RegExp(`^${FUNDING_PATH}$`), query: [] },
  { path: new RegExp(`^${FUNDING_PATH}/evidence/[A-Za-z0-9_-]+$`), query: PAGE_QUERY },
  { path: new RegExp(`^${FUNDING_PATH}/receipts/[A-Za-z0-9_-]+$`), query: PAGE_QUERY },
  { path: new RegExp(`^${FUNDING_PATH}/receipts/[A-Za-z0-9_-]+/search$`), query: ['name', ...PAGE_QUERY] },
  { path: new RegExp(`^${FUNDING_PATH}/receipts/[A-Za-z0-9_-]+/[1-9][0-9]*$`), query: [] },
  { path: new RegExp(`^${FUNDING_PATH}/receipts/[A-Za-z0-9_-]+/[1-9][0-9]*/references$`), query: [] },
  { path: new RegExp(`^${FUNDING_PATH}/outside-spending/[A-Za-z0-9_-]+/record$`), query: [] },
  { path: new RegExp(`^${LEGACY_FUNDING_PATH}$`), query: [] },
  { path: new RegExp(`^${LEGACY_FUNDING_PATH}/evidence/[A-Za-z0-9_-]+$`), query: PAGE_QUERY },
]

interface LegalTenderConfig {
  apiUrl: string
  environment: string | undefined
  timeoutMs?: number
}

function validQuery(raw: string, allowed: string[]): boolean {
  try {
    // URLSearchParams tolerates broken escapes that the source API rejects.
    decodeURIComponent(raw.replace(/\+/g, ' '))
    if (raw.includes(';')) return false
    const query = new URLSearchParams(raw)
    const seen = new Set<string>()
    for (const [key, value] of query) {
      if (!allowed.includes(key) || seen.has(key) || !value) return false
      seen.add(key)
    }
    return true
  } catch {
    return false
  }
}

async function boundedBody(response: Response): Promise<Buffer> {
  if (!response.body || Number(response.headers.get('Content-Length')) > MAX_RESPONSE_BYTES) {
    await response.body?.cancel()
    throw new Error('Invalid upstream response')
  }
  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel()
        throw new Error('Upstream response too large')
      }
      chunks.push(Buffer.from(value))
    }
    return Buffer.concat(chunks, size)
  } finally {
    reader.releaseLock()
  }
}

// Returning null makes development availability an explicit mount decision.
// Neither a configured URL nor the existing broader isDev flag enables production.
export function createLegalTenderRouter(config: LegalTenderConfig): Router | null {
  if (config.environment !== 'development' || !config.apiUrl) return null

  let origin: string
  try {
    const url = new URL(config.apiUrl)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) throw new Error('Invalid origin')
    origin = url.origin
  } catch {
    // Never include a configured address or credentials in startup/public errors.
    throw new Error('Invalid LEGAL_TENDER_API_URL origin')
  }

  const router = Router({ caseSensitive: true, strict: true })
  router.use(async (req, res) => {
    res.set({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    if (req.method !== 'GET') {
      res.set('Allow', 'GET').status(405).json({ error: 'method_not_allowed' })
      return
    }
    // Express may remove a duplicate slash at the mount boundary. Validate the
    // original suffix so that normalization cannot widen this route allowlist.
    const requestTarget = req.originalUrl.slice(req.baseUrl.length)
    if (requestTarget.length > 4096 || requestTarget.includes('#')) {
      res.status(400).json({ error: 'invalid_query' })
      return
    }
    const queryStart = requestTarget.indexOf('?')
    const path = queryStart < 0 ? requestTarget : requestTarget.slice(0, queryStart)
    const rawQuery = queryStart < 0 ? '' : requestTarget.slice(queryStart + 1)
    // Match the raw path: encoded separators, dots, backslashes, duplicate slashes
    // and absolute URLs never enter URL resolution against the configured origin.
    const route = ROUTES.find(candidate => candidate.path.test(path))
    if (!route) {
      res.status(404).json({ error: 'not_found' })
      return
    }
    if (!validQuery(rawQuery, route.query)) {
      res.status(400).json({ error: 'invalid_query' })
      return
    }

    const controller = new AbortController()
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, config.timeoutMs ?? REQUEST_TIMEOUT_MS)
    timeout.unref()
    const abort = () => controller.abort()
    const disconnected = () => { if (!res.writableEnded) abort() }
    req.once('aborted', abort)
    res.once('close', disconnected)
    try {
      const upstream = await fetch(origin + requestTarget, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        redirect: 'manual',
        signal: controller.signal,
      })
      if (upstream.status < 200 || (upstream.status >= 300 && upstream.status < 400) ||
          !/^application\/json(?:\s*;|$)/i.test(upstream.headers.get('Content-Type') || '')) {
        await upstream.body?.cancel()
        throw new Error('Invalid upstream response')
      }
      const body = await boundedBody(upstream)
      if (res.destroyed) return
      const retryAfter = upstream.headers.get('Retry-After')
      if (retryAfter && /^(0|[1-9][0-9]{0,8})$/.test(retryAfter)) res.set('Retry-After', retryAfter)
      // Do not parse or reserialize: Go money/ordinals can exceed JS safe integers.
      // Buffer the complete bounded body so partial failures never publish a prefix.
      res.status(upstream.status).end(body)
    } catch {
      controller.abort()
      if (!res.destroyed) {
        res.status(timedOut ? 504 : 502).json({
          error: timedOut ? 'legal_tender_upstream_timeout' : 'legal_tender_upstream_unavailable',
        })
      }
    } finally {
      clearTimeout(timeout)
      req.off('aborted', abort)
      res.off('close', disconnected)
    }
  })
  return router
}
