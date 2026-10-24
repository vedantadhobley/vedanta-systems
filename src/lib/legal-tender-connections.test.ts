import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LegalTenderConnection } from '../components/legal-tender-evidence'
import type { ConnectionEvidence } from '../types/legal-tender'

const connection: ConnectionEvidence = {
  from_committee_id: 'C00000001', authorized_committee_id: 'C00000003',
  has_missing_reported_dates: true, has_decreasing_reported_dates: true,
  has_same_day_hops: true, has_nonpositive_amount: true,
  allocated_amount_minor_units: null,
  hops: [null, '20000', '19999', '19999'].map((date, index) => ({
    source_row_ordinal: String(index + 1), sub_id: `source-${index}`,
    sender_committee_id: 'C00000001', reported_recipient_committee_id: 'C00000003',
    signed_amount_minor_units: index === 0 ? '-1' : '0', flow_role: 'contribution',
    transaction_type: '15K', reporting_role: 'recipient', date_days: date,
  })),
}

function markup(value: ConnectionEvidence): string {
  return renderToStaticMarkup(createElement(LegalTenderConnection, { connection: value }))
}

test('connection cards expose every published qualification and preserve reported date gaps and order', () => {
  const html = markup(connection)
  for (const label of ['Missing reported dates', 'Decreasing known dates along the path', 'Same-day hops', 'Zero or negative hop amounts']) {
    assert.ok(html.includes(`${label}</dt><dd class="break-words [overflow-wrap:anywhere]">Yes</dd>`), label)
  }
  assert.ok(html.includes('Reported date, source day: Not reported'))
  assert.ok(html.indexOf('source day: 20000') < html.indexOf('source day: 19999'))
  assert.equal(html.match(/source day: 19999/g)?.length, 2)
  assert.ok(html.includes('-$0.01'))
  assert.ok(html.includes('path order does not establish chronology'))
  assert.ok(html.includes('Source day counts days since 1970-01-01'))
})

test('unflagged control does not invent a path qualification or complete missing dates', () => {
  const html = markup({ ...connection, has_missing_reported_dates: false, has_decreasing_reported_dates: false, has_same_day_hops: false, has_nonpositive_amount: false })
  assert.equal(html.match(/>No<\/dd>/g)?.length, 4)
  assert.equal(html.match(/>Yes<\/dd>/g)?.length ?? 0, 0)
  assert.ok(html.includes('Reported date, source day: Not reported'))
})
