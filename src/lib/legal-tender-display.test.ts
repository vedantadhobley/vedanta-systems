import assert from 'node:assert/strict'
import test from 'node:test'
import { candidateName, fieldText, formatMoney } from './legal-tender-display'

test('money stays exact beyond JavaScript safe integers and preserves cents and signs', () => {
  assert.equal(formatMoney('900719925474099312345'), '$9,007,199,254,740,993,123.45')
  assert.equal(formatMoney('-9223372036854775808'), '-$92,233,720,368,547,758.08')
  assert.equal(formatMoney('0'), '$0.00')
  assert.equal(formatMoney('-1'), '-$0.01')
  assert.equal(formatMoney('101'), '$1.01')
  assert.equal(formatMoney(null), 'Not reported')
  assert.equal(formatMoney(undefined), 'Not reported')
  for (const amount of ['1.2', '1e5', '01', ' 100', 'NaN']) assert.equal(formatMoney(amount), 'Invalid reported amount')
})

test('original values distinguish absent, empty, false and zero', () => {
  assert.equal(fieldText(null), 'Not reported')
  assert.equal(fieldText(''), '(empty string)')
  assert.equal(fieldText(false), 'false')
  assert.equal(fieldText('0'), '0')
  assert.equal(fieldText('  literal name  '), '  literal name  ')
})

test('conflicting source name assertions remain visible', () => {
  assert.equal(candidateName({ entity_id: 'H0AA00001', entity_kind: 'candidate', state: 'conflicting', assertions: [
    { fact_id: '1', occurrence_id: '1', raw_name: 'A NAME' },
    { fact_id: '2', occurrence_id: '2', raw_name: 'ANOTHER NAME' },
    { fact_id: '3', occurrence_id: '3', raw_name: 'A NAME' },
  ] }), 'A NAME / ANOTHER NAME (conflicting names)')
})
