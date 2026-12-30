import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isFootyLiveEvent } from '../../src/lib/found-footy-live'
import { BtopFrameStore } from '../../src/server/routes/btop'
import {
  createEventUpdateForwarder,
  createFixtureUpdateBatcher,
  foundFootyLiveTopic,
} from '../../src/server/routes/found-footy-live-bridge'

function example(name: string) {
  const path = new URL(`./fixtures/${name}.json`, import.meta.url)
  const message = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(message.version, 1)
  return message
}

test('shared status projection reaches the browser validator', () => {
  const envelope = example('found-footy.fixture.status')
  const { subject, payload } = envelope
  const type = foundFootyLiveTopic(subject, envelope, 'prod')
  assert.equal(type, 'fixture_status')
  assert.ok(isFootyLiveEvent({ type, fixtures: payload.fixtures }))
})

test('shared fixture update schedules the expected REST reads', async () => {
  const envelope = example('found-footy.fixture.update')
  const { subject, payload } = envelope
  assert.equal(foundFootyLiveTopic(subject, envelope, 'prod'), 'fixture_update')
  const batches: number[][] = []
  const batcher = createFixtureUpdateBatcher(async ids => { batches.push(ids) })
  batcher.add(payload.fixture_ids)
  await batcher.flush()
  assert.deepEqual(batches, [payload.fixture_ids])
})

test('shared event update requests the changed event and its parent', async () => {
  const envelope = example('found-footy.event.update')
  const { subject, payload } = envelope
  assert.equal(foundFootyLiveTopic(subject, envelope, 'prod'), 'event_update')
  const requests: unknown[] = []
  const forward = createEventUpdateForwarder({
    async fetchEvent(id, fixture) { requests.push([id, fixture]); return null },
    async fetchFixtures(ids) { requests.push(ids); return [] },
    broadcast() {},
    record() {},
  })
  await forward(payload)
  assert.deepEqual(requests, [[payload.event_id, payload.fixture_id], [payload.fixture_id]])
})

test('shared btop delta applies only after a synchronized snapshot', () => {
  const message = example('btop.node.frame')
  const { node, sequence } = message.payload
  const store = new BtopFrameStore(5000, [node])
  assert.equal(store.ingest(message, message.subject), false)
  const frame = { t: 'f', c: Array.from({ length: 132 * 43 }, () => [' ', null, null, 0]) }
  const snapshot = { ...message, payload: { ...message.payload, sequence: sequence - 1, frame } }
  const synced = new BtopFrameStore(5000, [node])
  assert.ok(synced.ingest(snapshot, message.subject))
  assert.ok(synced.ingest(message, message.subject))
  assert.equal(synced.ingest(message, message.subject), false)
})
