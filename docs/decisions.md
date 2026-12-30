# Decisions

Append-only log of architectural decisions for vedanta-systems.
Current-period entries are below; earlier entries are preserved in the
[decision archive](./decisions/README.md). Newest at the bottom. Each entry: date · short title · context ·
decision · consequences. When a decision is later reversed, *add a
new entry* — never edit history in place.

Entries preserve their recorded context, including superseded source-only
stages. They are not current deployment status. Use the
[release index](../deploy/releases/README.md) for deployed evidence and the
[documentation index](./README.md) for current behavior owners.

---

## 2026-10-05 — preserve the selected day across midnight and wake

**Decision.** Data freshness and calendar selection are separate concerns.
Refresh the current-day value, today marker, navigation index, and authoritative
fixture data without changing the user's selected calendar date or resetting
disclosures. Midnight makes a selected today historical; the check becomes
the arrow toward the new today. A future selection that becomes today gains
the check without navigation. A fresh ordinary-route load selects the actual
current day; explicit historical and shared-target routes retain their context.

Keep playing carryover in the actual current-day view. Keep all selected dates
live through route-owned SSE. A resumed tab reconnects and takes a snapshot
from the BFF's immediate connection marker, not from the next match event.
No backend contract or NATS change is required.

**Status.** Implemented in source, not deployed. This supersedes
automatic live-date advancement. The deployed bundle still follows today on
midnight/recovery and can delay a future-selected day's marker/carryover until
an unrelated render. The [live-data contract](./found-footy-live-data.md#selected-date-and-current-day)
and [correctness work list](./todo.md#now--found-footy-presentation-and-media-correctness)
own implementation and boundary acceptance.

Desktop Chromium and mobile-sized WebKit acceptance passes for local/UTC
midnight without match messages, ten-minute suspension, marker updates,
disclosure preservation, carryover, historical inline updates, shared-target
revalidation, reload, local clip opening, and Back/Forward. Type-checking,
focused consumer tests, and the production asset build pass. Physical-iPhone
acceptance and failed-snapshot retry (FF-105) remain separate work.

## 2026-10-06 — complete snapshot recovery independently of SSE health

**Decision.** A request to recover the Found Footy window remains pending
until a valid latest-generation REST snapshot succeeds. SSE heartbeats prove
transport activity, not recovery of missed messages. Health messages, inline
updates, targeted reads, and shared-target lookups cannot complete recovery.

Keep one in-flight snapshot and one recovery timer in the route-owned provider.
Coalesce new signals for 250 milliseconds; abort and invalidate superseded
reads. Failed reads retry after 1, 2, 4, 8, 16, then 30 seconds, capped at
30 seconds until success. Retain the existing 15-second request deadline,
last-good fixtures, and concurrent live-message replay. Stop retrying after
success; do not add steady polling or restart healthy SSE for a REST failure.

Hidden, page-cache, and offline suspension cancel current work but retain the
obligation. Resume replaces the stream and recovers from its connection marker.
Route exit cancels timers, aborts requests, and invalidates late responses.
Shared-target revalidation stays independent and cannot block snapshot retries.

**Status.** Implemented in source, not deployed. Desktop Chromium and
mobile-sized WebKit checks cover healthy-stream failures, initial failure,
capped backoff, suspension, timeout, supersession, replay, and route exit.
Physical-phone and public-production verification remain follow-ups. Deploy
with the selected-date correction after approval; no BFF, Found Footy, or NATS
contract change is required. The
[live-data contract](./found-footy-live-data.md#ff-105--retry-failed-recovery-snapshots)
owns the policy; the [correctness work list](./todo.md#now--found-footy-presentation-and-media-correctness)
owns the release gate. This corrects FF-105 without adding football-domain
knowledge or a shared connection framework.

## 2026-10-09 — release calendar selection and snapshot retry

Frontend `c2807d5`, including calendar correction `7b49672`, is deployed.
This completes the source-only release states recorded on October 5 and 6;
their runtime decisions are unchanged. Only the frontend was recreated. The
BFF, producer, NATS wire contract, and durable services did not change.

Public Chromium/mobile-WebKit calendar and retry acceptance passed. The real
SSE/REST check also recovered through five browser-local HTTP 502 responses
while heartbeats stayed healthy, then stopped retrying without reloading or
changing the selected date. Existing tabs need one reload to obtain the new
bundle; physical-phone acceptance remains separate. The
[release record](../deploy/releases/2026-10-09-calendar-retry.md) owns exact
images, verification, and rollback; do not edit the earlier dated status into
a claim that production was already fixed then.

## 2026-10-10 — lock a competition open when any displayed fixture is a final

Use producer-owned `league.round_kind: final` to lock the selected-date
competition section open. The previous all-fixtures-must-be-finals rule hid a
final when its competition also had a third-place match that day. Any final
now locks the whole section open; its individual fixtures and events still
use normal disclosure. Keep the simple rule without match-count thresholds,
separate final groups, or an auto-open-but-collapsible mode. Revisit if a larger
mixed schedule creates an observed UX problem.

Found Footy owns round classification. This site's accordion behavior is
frontend presentation policy, not a new producer contract field. Source only;
production deployment is a separate approved step. See the
[consumer contract](./found-footy-live-data.md#fixture-contract).

## 2026-10-10 — reconcile on foreground even without visibility change

The deployed provider listens for visibility, page-cache, and network events
but misses window-focus/document-resume returns without visibilitychange.
Add those signals to the existing coordinator; do not create a new connection
framework. Document freeze suspends work. Resume/restore replaces SSE and
requests a snapshot directly. Window focus also requests a snapshot but keeps
an existing healthy stream. Focus on an input/button is not a foreground
signal. Hidden/offline suppression, capped retry, abort/generation protection,
live replay, selected-date preservation, and route-exit disposal still apply.

Do not wait for a new match message or connection marker to request foreground
data. A later SSE connection marker still reconciles after registration and
may supersede the earlier read. Source only; this addresses the reported gap,
not proof of which lifecycle signals a physical installed app emits. See
[snapshot recovery](./found-footy-live-data.md#snapshot-and-recovery) and
[the browser regressions](../tests/found-footy-connectivity/README.md).

Source/dev acceptance passes in desktop Chromium and mobile-sized WebKit for
final/third-place disclosure, focus-only snapshot recovery, resume without a
connection marker, freeze, coalesced foreground signals, hidden/offline
suppression, element-focus exclusion, failed-read retry, and listener cleanup.
The full calendar/retry suite, type-check, focused consumer tests, and
production asset build also pass. This does not prove physical installed-app
event delivery; deployment and that device check remain separate steps.

Deployment follow-up: frontend `dd2775b` is live. Public lifecycle, finals,
calendar, and recovery acceptance passes in Chromium and mobile-sized WebKit,
including real-SSE/REST retries. Two test-startup races were corrected without
changing deployed runtime code. The API and producer are unchanged; physical
installed-app acceptance remains open. Exact artifacts, the test-run breakdown,
and rollback are in [the release record](../deploy/releases/2026-10-10-foreground-finals.md).

## 2026-10-15 — clear playback intent when dismissing a video overlay

Closing Found Footy's player previously hid only the modal, leaving its `v`
and `s` parameters in the address bar. Reload therefore reopened the clip.
Reflect the selected-date URL with native history replacement on all dismiss
paths, preserving Router metadata and history length. Keep a historical `d`
when the selected day is not today, including a selection that crossed midnight.

Dismissal is an overlay operation, not date navigation. Keep the mounted source
route, disclosures, retained historical context, document position, and live
stream unchanged. This extends the existing non-navigation URL reflection
contract; do not add origin markers, Router transitions, scroll repairs, or
another modal route. Recovery may revalidate the source context but must not
reopen the player or restore its video URL. Real reload/history restoration
reads the clean date URL without resolving the dismissed target; an out-of-window
fixture is retained for the mounted session, not persisted behind that clean URL.

Implemented in source; deployment is a separate step. The
[media contract](./found-footy-media.md#delivery-and-entry-paths) owns the behavior
and [browser suite](../tests/found-footy-connectivity/README.md) owns acceptance.

Type-checking, changed-file lint, focused consumer/BFF tests, and the production
asset build pass. The optional external-NATS test remains skipped without
`NATS_TEST_URL`. The complete development browser suite passes in desktop
Chromium and mobile-sized WebKit, including URL cleanup, scroll/disclosure
preservation, retained-target recovery, clean reload, Back/Forward, midnight,
and the existing snapshot-retry/foreground matrix. No production deployment,
upstream push, backend change, or physical-device acceptance occurred.

Deployment follow-up: frontend `b3a2673` is live. Public Chromium/mobile-WebKit
URL cleanup, retained-context recovery, scroll/disclosure, Back/Forward, and
reload checks pass. API/producer/NATS identities are unchanged; no backend or
schema changed. Exact artifacts and rollback are recorded in
[the release record](../deploy/releases/2026-10-15-video-url-cleanup.md).

## 2026-10-15 — separate current documentation from historical evidence

Keep one owner for each behavior. Topic contracts describe implementation;
the refoundation plan owns migration order; TODO holds unfinished work.
Decisions preserve rationale and release records preserve deployed identities,
verification limits, and rollback. Other documents link to these owners
instead of maintaining parallel rules or release ledgers.

Earlier decisions are preserved by period through the
[decision index](./decisions/README.md). Completed checklist evidence and dated
observations are preserved in the [history index](./history/README.md).
September rollout sections moved out of the infrastructure runbook retain
their original headings as forwarding links. This reorganization does not
change runtime behavior, declare pending acceptance complete, or deploy code.

## 2026-10-18 — keep the goal-score layout when event scores are unknown

Found Footy now derives provisional event scores from its surviving event
timeline independently of the fixture scoreboard. Preserve that producer
projection without calculating scores or checking aggregate parity here.

Goal headings always retain both teams and the scoreline structure. Render
unknown `score_after` values as `?`, not a team-only heading, zero,
`score_before`, or the fixture's current/final score. Highlight a scoring side
only when the backend supplies it. Non-goal headings are unchanged. The shared
formatter applies this policy to event rows, video titles, and BFF sharing-card
goal scorelines. Non-goal sharing-card titles keep their existing format.

Keep existing authoritative fixture replacements, targeted event replacements,
and missing-parent recovery. No DTO, endpoint, NATS route, or schema changes are
needed. The [live-data contract](./found-footy-live-data.md#fixture-contract)
owns the behavior. Production deployment remains a separate step.

Focused consumer/BFF tests, type-checking, changed-file lint, the production
asset build, and documentation-link checks pass. The external-NATS test stays
skipped without `NATS_TEST_URL`; live routing and recovery code are unchanged.
Focused DOM checks pass on the normal dev frontend in desktop Chromium and
mobile-sized WebKit for known/unknown/corrected goal headings, independent
fixture scores, and retained disclosure. These use controlled snapshots and
stream messages, not physical-iPhone acceptance. The runner's raw Docker
hostname was rejected by Vite's host allowlist; using the configured dev
ingress passed without an application or configuration change. No production
deployment or upstream push occurred.

## 2026-11-17 — preserve native event precision without weakening identity

Accept nullable event minutes and name-only players/assists without fabricating
clock values or actor IDs. Preserve explicit period and producer presentation
state through ordinary reads, search, targeted updates and retained links.
Team, fixture and event identity remain required; clock/actor enrichment replaces
the same event UUID. Unknown chronology never borrows the fixture scoreboard.

Remove the clean model's dependency on `debounce_count`, but preserve a supplied
raw counter on the BFF wire for older clients during rollout. Deploy the scoped
BFF before the compatible frontend; native nullable responses remain gated on
frontend deployment and old-client handling. No endpoint, NATS or browser
lifecycle change is needed. The [live-data contract](./found-footy-live-data.md#fixture-contract)
owns the behavior; the release index owns actual deployment evidence.

## 2026-12-29 — remove the portal's two legacy database integrations

The [joi candidate](../deploy/joi/README.md) keeps Workspace and Found
Footy. Remove Spin Cycle and Long Exposure from navigation, startup,
BFF registration, health, database configuration and release inputs.
A leftover credential must never enable a retired service. Preserve
the dormant source and historical data separately. Keep monitoring
private. The same-origin Found Footy URL prevents a development or
rehearsal browser from crossing into production.

## 2026-12-29 — make contributions optional across restarts

The portal and Found Footy must work when GitHub is unreachable or
the credential expires. The [calendar route](./architecture.md#portal-owned-external-data--github-contributions)
owns freshness. Each API instance saves one validated public projection,
serves old data while it refreshes on demand and returns an empty result
on a cold failure. Both online and offline deployments use the same
images. Cache loss affects only the graph. The portal needs no additional
worker, schedule or database for this feature.

## 2026-12-30 — use one Found Footy subject set per host

Separate brokers on luv and joi isolate the two deployments. Subscribe
once to the [local live feed](./found-footy-live-data.md#message-routing)
and check the producer stamp and envelope subject. Roll the producer,
subscriber and broker policy together. Keeping both subject sets active
would duplicate REST reads and browser updates.
