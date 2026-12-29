// Run via stdin in the isolated BFF with inert legacy inputs intentionally set.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

assert.ok(process.env.SPIN_CYCLE_POSTGRES_URI && process.env.LONG_EXPOSURE_POSTGRES_URI)
for (const name of ['spin-cycle', 'long-exposure']) {
  assert.equal(existsSync('src/server/routes/' + name + '.ts'), false)
}

const base = 'http://127.0.0.1:3001/api'
const get = path => fetch(base + path, { signal: AbortSignal.timeout(4500) })
const { projects } = await (await get('/health')).json()
assert.deepEqual(Object.keys(projects), ['found-footy', 'github-contributions'])
for (const path of [
  '/spin-cycle/health', '/spin-cycle/stream',
  '/long-exposure/latest', '/long-exposure/health', '/btop/nodes',
]) {
  assert.equal((await get(path)).status, 404, path)
}
assert.equal((await (await get('/found-footy/health')).json()).health.overall, 'healthy')
console.log('Direct Express routes and inventory passed with legacy inputs deliberately present.')
