import type { EntityName } from '../types/legal-tender'

export function formatMoney(minorUnits: string | null | undefined): string {
  if (minorUnits == null) return 'Not reported'
  if (!/^-?(0|[1-9]\d*)$/.test(minorUnits)) return 'Invalid reported amount'
  const amount = BigInt(minorUnits)
  const absolute = amount < 0n ? -amount : amount
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${amount < 0n ? '-' : ''}$${whole}.${(absolute % 100n).toString().padStart(2, '0')}`
}

export function fieldText(value: unknown): string {
  if (value == null) return 'Not reported'
  if (value === '') return '(empty string)'
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)
}

export function stateText(value: string | undefined): string {
  return value ? value.replace(/_/g, ' ') : 'Not reported'
}

export function candidateName(name: EntityName): string {
  const names = [...new Set((name.assertions ?? []).map(assertion => assertion.raw_name))]
  if (!names.length) return name.entity_id
  return `${names.join(' / ')}${name.state.includes('conflict') ? ' (conflicting names)' : ''}`
}
