import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { createContributionReader } from './github'
import { githubToken } from './github-token'

const username = 'example'
const token = 'fixture_only'
const start = Date.UTC(2026, 11, 29)
const ttl = 15 * 60 * 1000
const day = { date: '2026-12-28', count: 2, level: 'FIRST_QUARTILE' }
const saved = { username, contributions: [day], fetchedAt: new Date(start).toISOString() }
const empty = { cache: 'empty', payload: { username, contributions: [], fetchedAt: null } }

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'calendar-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return { dir, cacheFile: join(dir, 'calendar.json') }
}

function graph(count = 2, login = username) {
  return {
    data: {
      viewer: { login },
      user: { contributionsCollection: { contributionCalendar: {
        weeks: [{ contributionDays: [{
          date: day.date, contributionCount: count, contributionLevel: day.level, extra: 'not public',
        }] }],
      } } },
    },
  }
}

function response(count = 2) {
  return new Response(JSON.stringify(graph(count)))
}

test('file credential overrides the old variable and fails closed', async t => {
  const { dir } = await fixture(t)
  const env = { GITHUB_TOKEN: 'old', GITHUB_TOKEN_FILE: join(dir, 'token') }
  assert.equal(githubToken({ GITHUB_TOKEN: 'old' }), 'old')
  assert.equal(githubToken(env), '')
  await writeFile(env.GITHUB_TOKEN_FILE, token + '\n')
  assert.equal(githubToken(env), token)
  for (const invalid of ['', 'one\ntwo', 'x'.repeat(4097)]) {
    await writeFile(env.GITHUB_TOKEN_FILE, invalid)
    assert.equal(githubToken(env), '')
  }
})

test('cold readers share one bounded request and persist only the public projection', async t => {
  const { dir, cacheFile } = await fixture(t)
  let requests = 0
  const read = createContributionReader({
    username, token, cacheFile, now: () => start,
    request: async (url, options) => {
      requests++
      assert.equal(url, 'https://api.github.com/graphql')
      assert.equal(options.method, 'POST')
      assert.equal(options.redirect, 'error')
      assert.ok(options.signal)
      assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer ' + token)
      assert.deepEqual(JSON.parse(String(options.body)).variables, { username })
      return response()
    },
  })
  for (const result of await Promise.all([read(), read(), read()])) {
    assert.deepEqual(result, { cache: 'refresh', payload: saved })
  }
  assert.deepEqual(await read(), { cache: 'hit', payload: saved })
  assert.equal(requests, 1)
  assert.deepEqual(await readdir(dir), ['calendar.json'])
  assert.equal((await stat(cacheFile)).mode & 0o777, 0o600)
  assert.deepEqual(JSON.parse(await readFile(cacheFile, 'utf8')), saved)
})

test('restart keeps the original expiry and serves stale during one background refresh', async t => {
  const { cacheFile } = await fixture(t)
  await writeFile(cacheFile, JSON.stringify(saved))
  let now = start + ttl - 1
  let requests = 0
  let release!: (value: Response) => void
  const pending = new Promise<Response>(resolve => { release = resolve })
  const read = createContributionReader({
    username, token, cacheFile, now: () => now,
    request: () => { requests++; return pending },
  })
  assert.deepEqual(await read(), { cache: 'hit', payload: saved })
  assert.equal(requests, 0)
  now++
  const first = await read()
  assert.equal(first.cache, 'stale')
  assert.deepEqual(first.payload, saved)
  assert.ok(first.refreshing)
  assert.equal((await read()).refreshing, first.refreshing)
  assert.equal(requests, 1)
  release(response(3))
  await first.refreshing
  const latest = { username, contributions: [{ ...day, count: 3 }], fetchedAt: new Date(now).toISOString() }
  assert.deepEqual(await read(), { cache: 'hit', payload: latest })
  assert.deepEqual(JSON.parse(await readFile(cacheFile, 'utf8')), latest)
})

test('offline restarts sanitize the last good file and reject invalid or unrelated data', async t => {
  const { cacheFile } = await fixture(t)
  const restart = () => createContributionReader({ username, token: '', cacheFile, now: () => start + ttl })()
  assert.deepEqual(await restart(), empty)
  await writeFile(cacheFile, JSON.stringify({ ...saved, extra: 'private', contributions: [{ ...day, extra: 'private' }] }))
  const cached = await restart()
  assert.equal(cached.cache, 'stale')
  assert.deepEqual(cached.payload, saved)
  for (const invalid of [
    { ...saved, username: 'other' }, { ...saved, fetchedAt: 'invalid' },
    { ...saved, fetchedAt: new Date(start + 2 * ttl).toISOString() },
    { ...saved, contributions: [] }, { ...saved, contributions: [day, day] },
    { ...saved, contributions: [{ ...day, level: 'not a level' }] },
    { ...saved, contributions: [{ ...day, date: '2026-02-29' }] },
  ]) {
    await writeFile(cacheFile, JSON.stringify(invalid))
    assert.deepEqual(await restart(), empty)
  }
  await writeFile(cacheFile, '{')
  assert.deepEqual(await restart(), empty)
  await writeFile(cacheFile, JSON.stringify(saved) + ' '.repeat(128 * 1024))
  assert.deepEqual(await restart(), empty)
})

test('bad credentials, owner mismatches and invalid replies cannot replace a saved calendar', async t => {
  const { cacheFile } = await fixture(t)
  await writeFile(cacheFile, JSON.stringify(saved))
  for (const request of [
    async () => new Response(null, { status: 401 }),
    async () => new Response(JSON.stringify(graph(3, 'other'))),
    async () => new Response(JSON.stringify({ ...graph(3), errors: [{ message: 'private' }] })),
    async () => response(-1),
    async () => new Response('{'),
    async () => new Response(JSON.stringify(graph(3)) + ' '.repeat(128 * 1024)),
    async () => { throw new Error('timeout') },
  ]) {
    const read = createContributionReader({ username, token, cacheFile, request, now: () => start + ttl })
    const stale = await read()
    assert.equal(stale.cache, 'stale')
    await stale.refreshing
    assert.deepEqual((await read()).payload, saved)
    assert.deepEqual(JSON.parse(await readFile(cacheFile, 'utf8')), saved)
  }
})

test('empty on a cold failure, bounded backoff and recovery on the next eligible read', async () => {
  let now = start
  let requests = 0
  const read = createContributionReader({
    username, token, now: () => now,
    request: async () => ++requests === 1 ? new Response(null, { status: 403 }) : response(),
  })
  assert.deepEqual(await read(), empty)
  now += 59_999
  assert.deepEqual(await read(), empty)
  assert.equal(requests, 1)
  now++
  assert.equal((await read()).cache, 'refresh')
  assert.equal(requests, 2)
})

test('a storage failure keeps the in-memory result and removes the temporary file', async t => {
  const { dir, cacheFile } = await fixture(t)
  await mkdir(cacheFile)
  const read = createContributionReader({
    username, token, cacheFile, now: () => start, request: async () => response(),
  })
  assert.deepEqual(await read(), { cache: 'refresh', payload: saved })
  assert.deepEqual(await read(), { cache: 'hit', payload: saved })
  assert.deepEqual(await readdir(dir), ['calendar.json'])
})
