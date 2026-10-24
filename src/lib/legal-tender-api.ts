const prefix = '/api/legal-tender'

/** Accept only canonical service paths. A response cannot redirect browser requests. */
export function legalTenderApiPath(path: string): string {
  if (path.length > 4096 || !/^\/v1\/candidates(?:\/|\?|$)/.test(path) || /[\\\s#]/.test(path)) {
    throw new Error('Invalid Legal Tender navigation path')
  }
  const pathname = path.split('?')[0]
  for (const segment of pathname.split('/')) {
    let decoded: string
    try { decoded = decodeURIComponent(segment) } catch { throw new Error('Invalid Legal Tender navigation path') }
    if (decoded === '.' || decoded === '..' || /[\\/\s?#%]/.test(decoded)) {
      throw new Error('Invalid Legal Tender navigation path')
    }
  }
  return prefix + path
}

/** Retain numeric source lexemes before JSON.parse can round them. */
export function parseLegalTenderJson(text: string): unknown {
  const exact = text.replace(/"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
    token => token.startsWith('"') ? token : JSON.stringify(token))
  return JSON.parse(exact)
}

export async function fetchLegalTender<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(legalTenderApiPath(path), { signal, headers: { Accept: 'application/json' } })
  const body = await response.text()
  if (!response.ok) {
    let code = ''
    try {
      const parsed = parseLegalTenderJson(body) as { error?: unknown }
      if (typeof parsed.error === 'string' && /^[a-z_]+$/.test(parsed.error)) code = `: ${parsed.error.replace(/_/g, ' ')}`
    } catch { /* HTTP status remains visible for non-JSON transport errors. */ }
    throw new Error(`Legal Tender request failed (${response.status})${code}`)
  }
  return parseLegalTenderJson(body) as T
}
