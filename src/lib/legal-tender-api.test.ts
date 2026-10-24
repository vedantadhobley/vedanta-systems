import assert from 'node:assert/strict'
import test from 'node:test'
import { legalTenderApiPath, parseLegalTenderJson } from './legal-tender-api'
import { resourceForPath } from './legal-tender-resource'

test('original numeric source tokens survive without IEEE-754 rounding', () => {
  const parsed = parseLegalTenderJson('{"amount":900719925474099312345,"decimal":123456789012345.67,"negative":-0.01,"exponent":1.23e+42,"count":8,"quoted":"amount 99 \\"still quoted\\"","null":null,"memo":false}')
  assert.deepEqual(parsed, { amount: '900719925474099312345', decimal: '123456789012345.67', negative: '-0.01', exponent: '1.23e+42', count: '8', quoted: 'amount 99 "still quoted"', null: null, memo: false })
  for (const invalid of ['{"v":01}', '{"v":NaN}', '{"v":+2}', '{"v":1.}', '{"v":true,}']) assert.throws(() => parseLegalTenderJson(invalid))
})

test('service paths keep their exact pinned continuation while rejecting origin and traversal changes', () => {
  const path = '/v1/candidates/S6OH00163/cycles/2024/funding/abc/receipts/C00000001/search?cursor=AbC_-123'
  assert.equal(legalTenderApiPath(path), '/api/legal-tender' + path)
  assert.equal(legalTenderApiPath('/v1/candidates'), '/api/legal-tender/v1/candidates')
  for (const invalid of [
    'https://other.test/v1/candidates', '//other.test/v1/candidates', '/api/legal-tender/v1/candidates', '/v1/candidates-other',
    '/v1/candidates/../healthz', '/v1/candidates/%2e%2e/healthz', '/v1/candidates/%252e%252e', '/v1/candidates/a%2fb',
    '/v1/candidates/a%5cb', '/v1/candidates/a#fragment', '/v1/candidates/ space', '/v1/candidates/%zz',
  ]) assert.throws(() => legalTenderApiPath(invalid), invalid)
})

test('switching candidate or query hides old data and errors before request effects run', () => {
  const oldState = { path: '/old-view', data: { secret: 'old occurrence' }, error: null, loading: false }
  assert.deepEqual(resourceForPath(oldState, '/new-view'), { path: '/new-view', data: null, error: null, loading: true })
  assert.deepEqual(resourceForPath({ ...oldState, error: 'old failure' }, null), { path: null, data: null, error: null, loading: false })
  assert.equal(resourceForPath(oldState, '/old-view'), oldState)
})
