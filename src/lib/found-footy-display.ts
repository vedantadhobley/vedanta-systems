import type { Fixture, FootyEvent } from '@/types/found-footy'

// Compose backend-owned event presentation into the current visual grammar.
// Event scores are provisional. Unknown context keeps the same goal layout;
// never substitute the fixture scoreboard or reconstruct the event timeline.
export function formatEventTitle(fixture: Fixture, event: FootyEvent): string {
  if (event.kind !== 'goal') return `<<${event.team.name}>>`
  const score = event.presentation.score_after
  const side = event.presentation.team_side
  const home = score?.home ?? '?'
  const away = score?.away ?? '?'
  if (side === 'home') return `<<${fixture.home.name} (${home})>> - ${away} ${fixture.away.name}`
  if (side === 'away') return `${fixture.home.name} ${home} - <<(${away}) ${fixture.away.name}>>`
  return `${fixture.home.name} ${home} - ${away} ${fixture.away.name}`
}

export function formatEventSubtitle(event: FootyEvent): string {
  const time = event.extra ? `${event.minute}+${event.extra}'` : `${event.minute}'`
  const player = event.player?.name || 'Unknown'
  return event.assist?.name
    ? `${time} ${event.presentation.label} - <<${player}>> (${event.assist.name})`
    : `${time} ${event.presentation.label} - <<${player}>>`
}
