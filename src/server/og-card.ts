import type { Fixture, FootyEvent, SharedMediaState } from '../types/found-footy'

const origin = 'https://vedanta.systems'
const imageUrl = `${origin}/og-image.png?v=3`

export function parseCardRequest(rawUri: string | undefined): URL {
  const path = rawUri?.startsWith('/') && !rawUri.startsWith('//') ? rawUri : '/'
  const url = new URL(path, origin)
  return url.origin === origin ? url : new URL('/', origin)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  })[character]!)
}

function eventTitle(fixture: Fixture, event: FootyEvent): string {
  const player = event.player?.name || 'Unknown'
  const teamName = event.team?.name || (event.presentation.team_side === 'home'
    ? fixture.home.name : event.presentation.team_side === 'away' ? fixture.away.name : '')
  const label = event.presentation.label
  const score = event.presentation.score_after
  if (event.kind !== 'goal' || !score) {
    return teamName ? `${player} (${teamName}) — ${label}` : `${player} — ${label}`
  }

  const scoreLine = event.presentation.team_side === 'home'
    ? `${fixture.home.name} (${score.home}) - ${score.away} ${fixture.away.name}`
    : event.presentation.team_side === 'away'
      ? `${fixture.home.name} ${score.home} - (${score.away}) ${fixture.away.name}`
      : `${fixture.home.name} ${score.home} - ${score.away} ${fixture.away.name}`
  const normalizedLabel = label.toLowerCase()
  const tag = normalizedLabel === 'penalty goal' ? ' (pen.)'
    : normalizedLabel === 'own goal' ? ' (o.g.)'
      : event.assist?.name ? ` (${event.assist.name})` : ''
  return `${player}${tag} — ${scoreLine}`
}

function eventSubtitle(event: FootyEvent): string {
  const time = event.extra ? `${event.minute}+${event.extra}'` : `${event.minute}'`
  const player = event.player?.name || 'Unknown'
  const assist = event.assist?.name ? ` (${event.assist.name})` : ''
  return `${time} ${event.presentation.label} - ${player}${assist}`
}

export function renderDefaultCard(path: string): string {
  const title = path.includes('/workspace/found-footy') ? 'Found Footy | Vedanta Systems'
    : path.includes('/workspace') ? 'Workspace | Vedanta Systems' : 'Vedanta Systems'
  const pageUrl = escapeHtml(new URL(path, origin).href)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Vedanta Systems">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:url" content="${pageUrl}">
  <meta property="og:image" content="${imageUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:image" content="${imageUrl}">
  <meta http-equiv="refresh" content="0;url=${pageUrl}">
</head>
<body>
  <p>Redirecting to <a href="${pageUrl}">${escapeHtml(title)}</a>...</p>
</body>
</html>`
}

export function renderEventCard(
  fixture: Fixture,
  event: FootyEvent,
  shareId: string | null,
  mediaState: SharedMediaState | null,
): string {
  const title = eventTitle(fixture, event)
  const description = `${eventSubtitle(event)}${fixture.league.name ? ` | ${fixture.league.name}` : ''}`
  const pageUrl = new URL('/workspace/found-footy', origin)
  pageUrl.searchParams.set('v', event.id)
  if (shareId) pageUrl.searchParams.set('s', shareId)
  const escapedPageUrl = escapeHtml(pageUrl.href)
  const videoUrl = shareId && mediaState === 'available'
    ? `${origin}/api/found-footy/video/${encodeURIComponent(shareId)}` : null
  // A superseded share may no longer be in the event's active list. Its URL
  // still resolves, but its current dimensions are unavailable in this DTO.
  const video = event.videos.find(candidate => candidate.share_id === shareId)
  const width = video?.width || 1280
  const height = video?.height || 720

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)} | Found Footy</title>
  <meta property="og:type" content="video.other">
  <meta property="og:site_name" content="Vedanta Systems">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapedPageUrl}">
  <meta property="og:image" content="${imageUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  ${videoUrl ? `<meta property="og:video" content="${videoUrl}">
  <meta property="og:video:secure_url" content="${videoUrl}">
  <meta property="og:video:type" content="video/mp4">
  <meta property="og:video:width" content="${width}">
  <meta property="og:video:height" content="${height}">` : ''}
  <meta name="twitter:card" content="${videoUrl ? 'player' : 'summary_large_image'}">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${imageUrl}">
  ${videoUrl ? `<meta name="twitter:player" content="${escapedPageUrl}">
  <meta name="twitter:player:stream" content="${videoUrl}">
  <meta name="twitter:player:stream:content_type" content="video/mp4">
  <meta name="twitter:player:width" content="${width}">
  <meta name="twitter:player:height" content="${height}">` : ''}
  <meta http-equiv="refresh" content="0;url=${escapedPageUrl}">
</head>
<body>
  <p>Redirecting to <a href="${escapedPageUrl}">${escapeHtml(title)}</a>...</p>
</body>
</html>`
}
