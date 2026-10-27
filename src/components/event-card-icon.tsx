import type { FootyEvent } from '@/types/found-footy'

/** Only the producer's explicit subtype distinguishes a second-yellow dismissal. */
export function EventCardIcon({ event }: { event: Pick<FootyEvent, 'kind' | 'presentation'> }) {
  if (event.kind !== 'red_card') return null
  const secondYellow = event.presentation.dismissal_type === 'second_yellow'
  return (
    <span
      role="img"
      aria-label={event.presentation.label}
      title={event.presentation.label}
      data-dismissal-icon={secondYellow ? 'second_yellow' : 'single_red'}
      className="relative inline-block flex-shrink-0"
      style={{ width: secondYellow ? 13 : 10, height: secondYellow ? 17 : 14 }}
    >
      {secondYellow && (
        <span aria-hidden="true" data-card="yellow" className="absolute"
          style={{ width: 10, height: 14, top: 0, left: 0, background: '#f5c542' }} />
      )}
      <span aria-hidden="true" data-card="red" className="absolute"
        style={{ width: 10, height: 14, bottom: 0, right: 0, background: '#e5484d' }} />
    </span>
  )
}
