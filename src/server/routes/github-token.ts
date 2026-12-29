import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs'

// A selected file takes precedence even when absent. Never fall back to a
// different account's environment credential on a failed mount.
export function githubToken(env: NodeJS.ProcessEnv): string {
  const path = env.GITHUB_TOKEN_FILE
  if (!path) return env.GITHUB_TOKEN?.trim() || ''
  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const stat = fstatSync(fd)
      if (!stat.isFile() || stat.size > 4096) return ''
      const data = Buffer.alloc(stat.size)
      if (readSync(fd, data, 0, data.length, 0) !== data.length) return ''
      const token = data.toString('utf8').trim()
      return /^[a-zA-Z0-9_]+$/.test(token) ? token : ''
    } finally {
      closeSync(fd)
    }
  } catch {
    return ''
  }
}
