# Found Footy live-data lifecycle

This document describes the source contract for Found Footy live data. Fixture
visibility and navigation policy live in
[timezone-aware fixture scoping](./found-footy-timezone.md). Found Footy's
producer contract is authoritative in its `docs/api.md`.

**Frontend recovery release (2026-10-09):** `c2807d5` deploys the selected-date
correction and FF-105 retry. Public calendar/retry acceptance and real-SSE/REST
recovery pass in desktop Chromium and mobile-sized WebKit. The BFF and producer
are unchanged; physical-phone acceptance remains separate. See
[the rollout record](../deploy/releases/2026-10-09-calendar-retry.md).

**Foreground/finals release (2026-10-10), deployed as `dd2775b`:** recovery also
handles window focus and document freeze/resume. It requests a snapshot
directly, including when no visibility change or new SSE marker arrives.
Competition sections lock open when any displayed fixture is a final.
Source/dev and public acceptance pass in Chromium and mobile-sized WebKit,
including real-SSE/REST recovery. Physical installed-app acceptance remains
separate. See [the rollout record](../deploy/releases/2026-10-10-foreground-finals.md).

**Release state (2026-09-08):** FF-085/FF-086 is **deployed, validating**.
The coordinated rollout used consumer `ca1f8e5`, Found Footy `3723ce2`
(includes producer `dbc2a76`), and shared schemas `fcfb28f`. Only `event.update`
is routed; there is no dual-subject listener. Deployment and connection checks passed, while
natural event-to-React acceptance remains open. See
[post-rollout verification](#post-rollout-verification) and
[the coordinated release gate](#coordinated-release-gate).

**Presentation-contract rollout (2026-09-18):** Found Footy deployed
`d256c7e`, including additive producer commits `921e187` and `41b7d5e`.
Vedanta Systems consumer `64dd22e` deployed support for that contract
directly. Existing tabs still need one reload because reconnecting replaces
data but cannot replace an already-loaded JavaScript bundle. See the
[deployment record](../deploy/INFRA-NOTES.md#9-found-footy-public-presentation-consumer-rollout--2026-09-18).

## System path

```text
found-footy workers
  -> Core NATS found-footy.<env>.*
  -> vedanta-systems BFF
  -> targeted browser SSE
  -> React fixture collection

found-footy read API
  -> authoritative REST snapshot and targeted BFF reads
```

Core NATS and browser SSE do not replay missed messages. REST is truth; live
messages reduce latency and read volume.

## Fixture contract

Found Footy's REST resource contains internal processing `state` and public
`presentation_state`, but the clean BFF/browser resource omits processing
state entirely. `presentation_state` (`playing`, `finished`, `upcoming`, or
`deferred`) alone controls grouping, live badges, and finished winner
highlighting. The BFF and React do not classify API-Football status codes.

The complete inline indicator projection is:

```json
{
  "presentation_state": "playing",
  "clock": { "minute": 62, "extra": null },
  "status": { "short": "2H", "long": "Second Half" },
  "display": "clock"
}
```

`display` selects the indicator generically. `clock` formats the nullable
minute and extra time. `status` renders `status.short`; `status.long` supplies
accessible or expanded context. Provider codes remain visible data, not
consumer control flow. Winner fields and non-null penalty fields come directly
from the backend.

The browser consumes producer-owned league presentation directly:
`priority`, `round_label`, and `round_kind`. It never sorts by provider league
ID or parses the provider's raw round string.

The frontend owns accordion policy: a competition section stays locked open
when any fixture in its selected-date view has `round_kind: final`. A same-day
third-place match therefore stays visible too. Fixtures and events inside the
section still expand normally. No auto-open-but-collapsible mode or match-count
limit is added. Found Footy owns final classification, not this site's accordion
behavior; no producer field or NATS message is needed for this rule.

Each event carries `kind`, `presentation_state`, `presentation.label`,
`presentation.team_side`, nullable `presentation.score_before` and
`presentation.score_after`, and videos with explicit `share_id`. React selects
icons, typography, highlighting, and layout from those fields. It does not
parse raw event type/detail, reconstruct discovery state, compare team IDs to
infer a side, count goals to invent historical score, or parse a share ID from
a media URL. Event presentation state and video presence are independent.
When score context or team side is null, the browser leaves it unknown; it
never falls back to the fixture's current/final score.

## NATS to SSE mapping

### Account cutover preparation (2026-09-10)

Both BFF bridges accept the server-only `NATS_CREDS_FILE`. A configured missing
or malformed file fails closed; it never falls back to anonymous access.
`BTOP_NATS_CREDS` can override only the btop bridge's identity. The opt-in
`docker-compose.nats-auth.yml` mounts one environment's consumer credential
read-only and refuses a missing source path. The base deployment is unchanged.

Account policy and rollout are owned by NATS through the cross-project
[btop plan](../../../vedanta-dhobley/docs/plans/btop-multinode.md). The live
broker remains unauthenticated. Found Footy already supports
`NATS_CREDS_FILE`, but its worker credential mounts require a coordinated
producer deployment. That rollout is deferred until joi becomes the production
environment; see the [workspace decision](../../../vedanta-dhobley/docs/decisions/2026-09-10-defer-nats-authentication.md).
Keep the existing live configuration unchanged. Never enable broker
authentication independently or make it a prerequisite for btop.

The isolated `docker-compose.nats-test.yml` proves authenticated targeted
event delivery, zero-clip completion, REST snapshot recovery after disconnect,
and real btop full-frame recovery through SSE. It uses disposable credentials
and only test networks, not the live producer, broker, or browser. Run it after
the NATS auth and Control private-exporter harnesses, and remove it before them.

### Message routing

The BFF retains one environment-wide subscription:
`found-footy.<env>.>`.

| NATS suffix | BFF action | Browser SSE action |
|---|---|---|
| `fixture.status` | Forward the complete projection | Replace the four presentation fields by fixture ID without fetching or reordering |
| `fixture.update` | Union IDs across the short coalescing window and fetch `/api/v1/fixtures?ids=...` once | Replace only those IDs, then regroup and reorder by `presentation_state` and `last_activity_at` |
| `event.update` | Fetch `/api/v1/events?ids=<event_id>` and emit SSE `event_update` with both IDs and the complete event projection | Replace the existing event inside `fixture_id`; preserve fixture recency and order. Recover the complete parent if membership is missing |
| NATS connect or reconnect | Emit `resync` | Take a complete fixture snapshot |

`fixture.status` replaces the obsolete `fixture.clock` path. A minute change
and a provider status transition that remains in one presentation group use
the inline path. Kickoff, final whistle, postponed resumption, score/event
changes, and other presentation boundaries use targeted `fixture.update`.

The BFF resolves dirty signals once and broadcasts their resulting resource
projection to all connected browsers. It does not turn ordinary fixture or
event updates into a generic window refresh. `event.update` covers asynchronous
clip changes and discovery completion, including completion with zero clips.
Provider-driven event additions, removals, and corrections remain
`fixture.update` responsibilities.

### Event recovery

- A valid event response contains the complete public event projection. React
  replaces an existing row by ID. It never appends a partial row because the
  producer owns event-array order.
- A missing event or parent triggers
  `GET /api/found-footy/fixtures?ids=<fixture_id>`. Requests deduplicate by
  parent, have a 15-second deadline, and are capped at 16 pending event
  recoveries. Overflow requests a full resynchronization.
- Parent recovery replaces the complete fixture, then replays later live
  messages. A later authoritative fixture replacement/removal wins over an
  older parent read. A late read cannot overwrite an already recovered event.
  If the recovered parent still lacks the target event, the browser requests
  resynchronization rather than inventing membership or ordering.
- An empty, mismatched, or failed event read is **not deletion evidence**.
  The BFF recovers its parent and emits an authoritative `fixture_update`.
  If that also fails or returns no parent, it emits `resync`. The browser
  likewise requests resynchronization when its parent recovery fails.
- Event updates patch the retained shared target and existing search-result
  copies too. A stale retained target must not mask a newer event completion.

Only authoritative fixture membership can remove an event from the normal
collection. An `event_update` never carries a null event as a deletion command.

## Browser state and ordering

The provider stores one bounded snapshot collection. It does not maintain
processing-state buckets. A `v=<event-id>` route may add one independent
retained target projection; that target never changes snapshot membership or
the ordinary date index. If the target fixture is already in the snapshot, its
directly requested event is merged by ID so a removed event can remain visible.

Structural replacements remove the requested IDs, insert the authoritative
responses, deduplicate, and order:

1. playing by `last_activity_at` descending;
2. finished by `last_activity_at` descending;
3. upcoming by kickoff;
4. deferred by kickoff.

Equal recency uses kickoff and fixture ID as deterministic tie breakers.
Inline `fixture.status` and `event.update` applications preserve the exact
fixture array order. Clip changes and discovery completion do not create
fixture recency; recovered parents use the backend's existing recency.

Found Footy supplies fixture event arrays in deterministic match-clock order.
The current UI reverses a copy only to render recent events first. Equal-clock
goals can carry null score context when their real order is unknowable; the
consumer preserves that uncertainty.

`last_activity_at` comes from Found Footy. Polls, clock ticks, and ordinary
within-group status changes do not advance it. The portal never manufactures a
recency timestamp.

## Snapshot and recovery

The Found Footy route owns one browser SSE connection while the document is
visible. Selected date, search, and video playback
do not open, close, or replace it. Route exit, `visibilitychange` to hidden,
`pagehide`, document `freeze`, and browser offline close it. A visible stream
with no message for 75 seconds is treated as stalled; the BFF heartbeat
interval is 30 seconds.

The browser requests a complete `GET /api/found-footy/fixtures` snapshot on:

- initial provider setup;
- every SSE connection marker, including reconnection;
- BFF-to-NATS connect or reconnect;
- foreground recovery after visible `visibilitychange`, `pageshow`, document
  `resume`, window `focus`, or browser `online`;
- active-timezone midnight while the document is visible; and
- timezone-mode change.

Visibility, page-cache, freeze/resume, window-focus, and network recovery
signals share the existing wake/retry coordinator. Each wake requests a
snapshot directly, even if an existing SSE connection looks healthy or a new
connection marker has not arrived. Focus on an input/button does not count as
window focus. Hidden/offline signals do not fetch; disposal removes listeners.

Window-focus recovery retains healthy SSE. Resume, page restore, and online
recovery replace it; visibility recovery reconnects a closed stream. A burst
coalesces into one recovery snapshot. A later new connection marker can
supersede an earlier read: it still requests a snapshot after the BFF registers
the browser, closing the non-replaying gap. Opening a video does not weaken
live-data correctness and requires no later recovery.
Changing dates filters the retained complete fixture window and performs no
network request.

Midnight and wake update the active-timezone current day independently of the
selected calendar date. See [calendar selection](#selected-date-and-current-day).

Requests have an abort controller and generation. Only the newest snapshot may
commit. A shared journal retains the latest 200 live messages. Snapshot,
parent, and retained-target reads replay later messages before committing, so
an older REST response cannot overwrite newer stream state. If the required
history has overflowed, the response cannot commit; request fresh recovery.
A failed refresh retains the last valid fixture collection. A NATS disconnect
also invalidates in-flight bridge reads; reconnect forces a new REST snapshot.

### FF-105 — retry failed recovery snapshots

**Release status:** deployed on October 9 in frontend `c2807d5`; see
[the rollout record](../deploy/releases/2026-10-09-calendar-retry.md). Found
Footy's October 3 isolated Chromium and WebKit reproduction used deployed
consumer assets: an initial snapshot succeeded, SSE reconnected, the recovery
snapshot returned HTTP 502, and healthy heartbeats continued without a snapshot
retry. Reload acquired the new minute. This establishes the failure path, not
the cause of the user's original stale tab.

The browser now retains one pending full-window recovery obligation. Only a
valid snapshot for the latest recovery generation completes it. Heartbeats,
health messages, inline updates, targeted reads, and successful shared-target
lookups cannot complete that obligation.

- Keep the last valid fixture collection while recovery is pending.
- Allow at most one snapshot request and one scheduled recovery timer.
- Coalesce new recovery signals for 250 milliseconds. A new signal invalidates
  and aborts an older in-flight read, or brings a delayed retry forward.
- After failure, retry after 1, 2, 4, 8, 16, then 30 seconds; retain the
  30-second cap until success. Each read has a 15-second abort deadline.
  Invalid response shapes and live-journal overflow also require a retry.
- Hidden, page-cache, and offline suspension abort the read and cancel the
  timer without dropping the obligation. Foreground requests prompt recovery
  rather than retaining the old backoff; resume also replaces SSE.
- Route exit cancels work and invalidates late responses. A newer recovery
  signal also prevents an older response from clearing the pending obligation.
- Successful recovery stops retries. This is not an ongoing polling loop and
  does not restart healthy SSE just because REST failed.

The [browser acceptance suite](../tests/found-footy-connectivity/README.md)
covers healthy-heartbeat failures, initial-load failure, capped backoff,
suspension, timeouts, stale responses, concurrent message replay, and route
exit in desktop Chromium and mobile-sized WebKit. Physical-phone acceptance
remains a separate check. No producer, NATS contract, or football-domain logic
change is needed. Public acceptance and follow-ups remain in
[the correctness work list](./todo.md#now--found-footy-presentation-and-media-correctness).

While a shared target remains in the URL, recovery also reacquires its targeted
fixture, event, and media state. Snapshot replacement cannot discard that
projection. Target requests have their own abort controller and generation, so
an older share lookup cannot overwrite a newer URL or clean date action. A
transient revalidation failure keeps the last valid target visible; an
authoritative target `404` clears it. Shared-target revalidation runs
independently; it cannot delay a full-window snapshot retry.

## Bounded delivery diagnostics

The BFF records `nats_receipt`, `targeted_event`, `targeted_fixture`,
`parent_recovery`, and `sse_delivery` in `[found-footy-live]` JSON logs. The
browser records receipt, application, snapshots, and parent recovery under
`[FootyLive]`. Outcomes distinguish received, applied/written, ignored, failed,
and recovery paths. Event and fixture IDs correlate targeted updates; logs do
not include event bodies, player names, media URLs, or tokens.

Each instance retains 100 recent records and emits at most 60 console records
per minute. The next emitted record reports suppressed output. The browser's
provider exposes `getLiveDiagnostics()` for inspection through React tooling;
there is no public diagnostic endpoint. SSE `written` means accepted by the
server response buffer, **not** proof of browser application. Slow SSE clients
with more than 1 MiB buffered are disconnected and recover with a snapshot.

Successful backend publication in the Mbappé incident is established. The
exact delivery failure is not. Missing completion publication and the former
replacement-only client were separate defects; these diagnostics do not
retroactively prove which hop failed.

## Coordinated release gate

1. Before deployment, the backend owner must verify **zero active discovery
   workflows** and record the check time. Recheck if the release is delayed.
   A quiet fixture window alone is not this check.
2. Stage the exact producer, BFF, frontend, and schema commits together.
   Producer `3723ce2` corrected its earlier transitional-listener guidance;
   both sides now document the coordinated hard cutover.
3. Coordinate producer workers/API and this frontend/API release in that
   window. No temporary dual-subject route exists. A quiet window limits
   exposure; it does not make mixed versions compatible.
4. Reload existing browser sessions onto the new frontend bundle. Reconnect
   replaces REST data but cannot upgrade an already-loaded old JavaScript
   consumer. With the new bundle, SSE and NATS reconnect both force a full
   fixture snapshot. Subscribe before emitting the NATS-connect resync.
5. Verify exact release identities and health, then trace a clip update and
   zero-candidate completion from NATS receipt through client application.
   Verify targeted missing-event/parent recovery and reconnect recovery.
6. If rollback is needed, roll back producer and consumers together. Do not
   leave a split-subject deployment. Record release evidence only after it runs.

Found Footy's retained `PublishEventVideo` Temporal activity name is workflow
history compatibility, not permission to retain the old NATS subject.

### Reproducible verification

Run `npm run type-check` and `npm run test:found-footy` for the focused suite.
The latter skips the real-NATS case unless `NATS_TEST_URL` is set. The isolated
Docker gate runs it too, without host ports or production services:

```sh
docker compose -f docker-compose.test.yml up --abort-on-container-exit --exit-code-from tests
docker compose -f docker-compose.test.yml down
```

That integration test publishes through real NATS, reads BFF SSE, applies the
client state function, and interrupts the BFF connection to check resync and
REST recovery. It is not a physical-browser test. Validation also builds both
production Dockerfiles and smoke-loads the BFF router from its built image;
the API image must include the shared event and diagnostics helpers.

The [browser connectivity harness](../tests/found-footy-connectivity/README.md)
uses the normal dev frontend and real BFF SSE endpoint with a controlled public
fixture snapshot. It proves one connection across date/video interactions and
one snapshot after a coalesced wake burst in Chromium and mobile-sized WebKit.

**Pre-deployment verification (2026-09-08):** all 38 focused tests passed in the
isolated NATS gate, with no skipped tests. Type-check, both production image
builds, and the API-image router smoke test passed. Changed-file ESLint has no
errors and retains the provider's pre-existing Fast Refresh warning. Existing
Node/dependency and bundle-size warnings remain in the audit backlog. At that
point no deployment or natural browser-session acceptance had occurred.

### Post-rollout verification

The independent read-only check on 2026-09-08 confirmed:

- Both Found Footy workers, API, and Twitter reported the full `3723ce2`
  release identity; all four application containers had zero restarts.
- All 27 deployed BFF source files and dependency manifests checked matched
  `ca1f8e5`. Running frontend/BFF image IDs matched the release record.
- Public browser HTML served `index-ivFie9qv.js`. Its bytes matched the running
  frontend container; it contained `event_update` and no `event_video` path.
- Public health and fixture REST returned HTTP 200; all returned fixtures
  passed the root presentation-shape check.
- NATS connection `1320` subscribed to `found-footy.prod.>` with zero pending
  bytes. Public SSE delivered `connected`, healthy state, a heartbeat, and
  fresh connection/health messages after closing and reopening the request.

At that check NATS had delivered no messages to the new BFF connection, so
this is deployment and connection evidence, not proof of a natural event
changing React state. Clip changes and no-candidate completion must still be
traced through browser application. No synthetic production events were sent.
The backend release record reports no migration or manual data repairs;
this independent check did not audit database mutation history.

Existing browser tabs must load the new bundle. Keep FF-085/FF-086 validating
until the natural event acceptance passes.

## Selected date and current day

The provider stores `currentDate` (the selected calendar date) separately from
reactive `today`. There is no live/pinned mode or automatic-follow flag.
Midnight and wake recovery update the current-day value, date index, and
today marker without changing the selected date or resetting disclosure state.
The selected day becomes historical when midnight passes; its check becomes
the arrow toward today. A selected future day that becomes today gains the
check without navigation or an unrelated SSE message.

Opening the ordinary route afresh or reloading it selects the actual current
day. Explicit historical `d` and shared `v` routes retain their requested
context. Only deliberate date navigation, route restoration, or shared-target
resolution changes the selected date. Today still includes playing carryover;
an older selected kickoff date continues receiving live updates through the
same route-owned stream.

A shared target's programmatic timezone-local date selection preserves `v`
and `s`; only a user date action or restored clean history entry releases it.
Historical entries use `d=YYYY-MM-DD`, while the canonical today route omits
`d`. The route applies its default date once per navigation entry, rather than
reapplying it every time today changes. Local clip URL reflection remains an
overlay operation, not route navigation.

Player dismissal likewise reflects the selected-date URL without navigation,
removing `v` and `s`. It keeps disclosure, scroll, the mounted source's retained
target, and stream ownership unchanged. A subsequent reload/history restoration
reads the clean date URL and does not resolve or play the old share. See
[media entry and dismissal](./found-footy-media.md#delivery-and-entry-paths).

Wake recovery must continue taking an authoritative snapshot. The BFF writes
its `connected` marker immediately after registering the new stream, before
waiting for upstream health. The browser requests a snapshot from that marker,
with a 250-millisecond coalescing delay; it does not wait for the next fixture
event or heartbeat. The silent-stream watchdog remains a fallback when normal
browser lifecycle recovery is missed.

**Release status:** deployed on October 9 in frontend `c2807d5`.
It supersedes the previous live/pinned automatic-advancement policy. The
[browser acceptance suite](../tests/found-footy-connectivity/README.md) owns
midnight, wake, marker, carryover, disclosure, history, and shared-target
coverage. The [FF-105 retry correction](#ff-105--retry-failed-recovery-snapshots)
is deployed in the same release.

## Remaining re-foundation work

FF-077 fixes the data contract, targeted delivery, request ordering, carryover,
and recovery triggers. The broader frontend re-foundation still
owns:

- exposing freshness separately from transport health in the visible UI;
- physical-phone wake/recovery acceptance;
- aborting superseded search requests;
- resolving the next-match-day staging cutoff; and
- the accessible interaction/component migration.

Those items remain in the
[frontend re-foundation plan](./plans/frontend-refoundation.md) and
[project todo](./todo.md).
