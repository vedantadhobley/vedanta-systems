// Run against each candidate origin (nginx and Express) before promotion.
import assert from 'node:assert/strict'

const origin = new URL(process.argv[2]).origin
async function get(path) {
  return fetch(new URL(path, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  })
}

const health = await get('/api/health')
assert.equal(health.status, 200)
const summary = await health.json()
assert.equal(summary.status, 'ok')
assert.equal(summary.projects['found-footy'], '/api/found-footy/health')
assert.doesNotMatch(JSON.stringify(summary), /btop/i)

for (const path of [
  '/api/btop', '/api/btop/', '/api/btop/nodes', '/api/btop/nodes/',
  '/api/btop/luv/health', '/api/btop/joi/health',
  '/api/btop/luv/stream', '/api/btop/joi/stream',
  '/api/btop-luv/health', '/api/btop-joi/stream', '/api/BTOP/nodes',
]) {
  const response = await get(path)
  await response.body?.cancel()
  assert.equal(response.status, 404, path)
}
console.log('Portal health passed. Monitor paths returned 404.')
