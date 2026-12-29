import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Router } from 'express'

const CACHE_TTL_MS = 15 * 60 * 1000
const RETRY_MS = 60 * 1000
const MAX_BYTES = 128 * 1024
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'] as const

interface GitHubConfig {
  token: string
  username: string
  cacheFile?: string
  now?: () => number
  request?: (url: string, options: RequestInit) => Promise<Response>
}

interface ContributionDay {
  date: string
  count: number
  level: typeof LEVELS[number]
}

interface Calendar {
  username: string
  contributions: ContributionDay[]
  fetchedAt: string
}

interface GitHubGraphQLResponse {
  data?: {
    viewer?: { login: string }
    user?: {
      contributionsCollection: {
        contributionCalendar: {
          weeks: Array<{
            contributionDays: Array<{
              contributionCount: number
              contributionLevel: ContributionDay['level']
              date: string
            }>
          }>
        }
      }
    } | null
  }
  errors?: unknown[]
}

// Project even the on-disk copy onto the public fields. Never replay arbitrary cached JSON.
function validate(value: Calendar, username: string, now: number): Calendar {
  const { fetchedAt, contributions } = value
  const timestamp = Date.parse(fetchedAt)
  if (value.username !== username || !Number.isFinite(timestamp) || timestamp > now ||
      new Date(timestamp).toISOString() !== fetchedAt || !Array.isArray(contributions) ||
      !contributions.length || contributions.length > 54 * 7) throw new Error('Invalid calendar')

  let previous = ''
  const days = contributions.map(({ date, count, level }) => {
    if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
        new Date(date).toISOString().slice(0, 10) !== date || date <= previous ||
        !Number.isSafeInteger(count) || count < 0 || !LEVELS.includes(level)) {
      throw new Error('Invalid contribution day')
    }
    previous = date
    return { date, count, level }
  })
  return { username, contributions: days, fetchedAt }
}

async function load(file: string, username: string, now: number): Promise<Calendar | undefined> {
  try {
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Invalid cache file')
      const buffer = Buffer.alloc(stat.size)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
      if (bytesRead !== buffer.length) throw new Error('Incomplete cache file')
      return validate(JSON.parse(buffer.toString('utf8')), username, now)
    } finally {
      await handle.close()
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[github] Cannot load saved calendar')
    return undefined
  }
}

async function save(file: string, payload: Calendar) {
  const temp = file + '.' + randomUUID()
  try {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    await writeFile(temp, JSON.stringify(payload), { flag: 'wx', mode: 0o600 })
    await rename(temp, file)
  } catch {
    await unlink(temp).catch(() => {})
    console.warn('[github] Cannot persist calendar. Keeping the in-memory copy.')
  }
}

async function fetchCalendar({ username, token, request = fetch }: GitHubConfig, now: () => number) {
  const response = await request('https://api.github.com/graphql', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'vedanta-systems',
    },
    body: JSON.stringify({
      query: `
        query ContributionCalendar($username: String!) {
          viewer { login }
          user(login: $username) {
            contributionsCollection {
              contributionCalendar {
                weeks {
                  contributionDays { contributionCount contributionLevel date }
                }
              }
            }
          }
        }
      `,
      variables: { username },
    }),
  })

  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error('Calendar unavailable')
  }
  // Bound decoded bytes as well as the request time, including compressed replies.
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new Error('Calendar too large')
    }
    chunks.push(value)
  }

  const result: GitHubGraphQLResponse = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (result.errors?.length || result.data?.viewer?.login.toLowerCase() !== username.toLowerCase()) {
    throw new Error('Calendar owner or query invalid')
  }
  const weeks = result.data?.user?.contributionsCollection.contributionCalendar.weeks
  if (!weeks || weeks.length > 54) throw new Error('Missing calendar')
  const time = now()
  return validate({
    username,
    contributions: weeks.flatMap(week => week.contributionDays.map(day => ({
      date: day.date,
      count: day.contributionCount,
      level: day.contributionLevel,
    }))),
    fetchedAt: new Date(time).toISOString(),
  }, username, time)
}

// Each API instance owns one file and one refresh. A read is the only refresh trigger.
export function createContributionReader(config: GitHubConfig) {
  const { username, cacheFile, token, now = Date.now } = config
  let current: Calendar | undefined
  let inFlight: Promise<void> | undefined
  let retryAt = 0
  const startup = cacheFile
    ? load(cacheFile, username, now()).then(saved => { current = saved })
    : undefined

  function refresh() {
    if (!token || now() < retryAt) return
    if (!inFlight) {
      inFlight = fetchCalendar(config, now)
        .then(async payload => {
          current = payload
          if (cacheFile) await save(cacheFile, payload)
        })
        .catch(() => {
          retryAt = now() + RETRY_MS
          console.warn('[github] Calendar refresh unavailable')
        })
        .finally(() => { inFlight = undefined })
    }
    return inFlight
  }

  return async function read() {
    await startup
    if (current) {
      if (Date.parse(current.fetchedAt) + CACHE_TTL_MS > now()) {
        return { cache: 'hit', payload: current }
      }
      return { cache: 'stale', payload: current, refreshing: refresh() }
    }
    await refresh()
    return current
      ? { cache: 'refresh', payload: current }
      : { cache: 'empty', payload: { username, contributions: [], fetchedAt: null } }
  }
}

export function createGitHubRouter(config: GitHubConfig): Router {
  const router = Router()
  const read = createContributionReader(config)
  router.get('/contributions', async (_req, res) => {
    const { cache, payload } = await read()
    // The BFF owns freshness. A downstream stale hit must not restart the TTL.
    res.set('Cache-Control', 'no-store')
    res.set('X-Contributions-Cache', cache)
    res.json(payload)
  })
  return router
}
