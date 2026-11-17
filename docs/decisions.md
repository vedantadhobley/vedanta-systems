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

Deployment follow-up: frontend and BFF `9fec751` are live. Public health,
bundle identity, SSE, both btop feeds, sharing-card/media reads, and focused
Chromium/mobile-WebKit goal-layout checks pass. Found Footy, NATS, ingress,
and storage identities are unchanged. Exact artifacts, verification limits,
and rollback are recorded in
[the release record](../deploy/releases/2026-10-18-goal-score-layout.md).

## 2026-10-21 — make search responses belong to the current query

One search box can have overlapping HTTP requests. A 300 ms debounce prevents
some starts but cannot cancel a fetch that already began. A slower previous
query could overwrite newer results or clear their loading state after typing,
clearing, or leaving search.

Give the route-owned search an abort controller and request generation.
Invalidate at the input change, not at the next fetch. Guard success and failure
state updates so even an abort-ignoring response cannot commit after ownership
changes. Enter/exit resets and route disposal clear both pending debounce and
in-flight work. Clear previous-query rows/count instead of revealing them under
a different query if the new request fails.

Keep the existing debounce, minimum length, backend matching/provenance, and
NATS/SSE paths. No shared connection/search framework or dependency is needed.
Active-query revalidation and error/freshness feedback remain separate work.
The [search contract](./found-footy-live-data.md#search-request-ownership) owns
the behavior. Source only; deployment remains a separately approved step.

The [search browser regressions](../tests/found-footy-connectivity/search.mjs)
pass in desktop Chromium and mobile-sized WebKit against the normal dev
frontend. Held responses cover native cancellation, abort-ignoring old-last
completion, success/failure during the next debounce, clear and search-session
re-entry, previous-row leakage after a new query fails, and route-exit timer/
fetch cleanup. The default browser runner includes these cases; its
[acceptance guide](../tests/found-footy-connectivity/README.md#search-request-ownership)
also exposes the focused command.

The existing consumer/BFF suite, type-check, production asset build, JavaScript
syntax, and changed-document links pass. The optional external-NATS case remains
skipped without `NATS_TEST_URL`. Lint reports no errors and the same pre-existing
Fast Refresh export warning in `FootyStreamContext.tsx`; strict zero-warning
lint therefore still fails. No BFF/producer runtime, infrastructure, dependency,
or production changes were made. This correction needs only a frontend release.

## 2026-10-21 — narrow the supported frontend without retiring integrations

The supported frontend is Workspace, Found Footy, and vedanta-systems with both
luv and joi btop monitors. Remove About/resume, Spin Cycle, and Long Exposure
from navigation, route rendering, and App imports. Unmount Spin Cycle's global
provider so supported routes do not start its browser requests. Preserve the
dormant browser source, backend routes/services, data, assets, and dependencies;
the backend integrations remain configured unchanged and may still run.

Legacy About URLs replace-navigate to `/`; Spin Cycle and Long Exposure URLs
replace-navigate to `/workspace`, including nested paths. Drop old queries and
fragments. This is a dev/source scope slice, not a production deployment,
backend migration, or authorization to delete dormant work. The
[architecture](./architecture.md#frontend-runtime) owns the runtime boundary.

Stop planning modernization of the removed surfaces. Photos remains planned
until its content, storage, and upload contract is agreed. Keep the existing
visual design; prioritize stepped expansion/handoff and optional subtle
fuzzy/emissive text in exploration. Expensive rays or light tracing are not a
prerequisite, and visual implementation remains paused. The
[refoundation plan](./plans/frontend-refoundation.md#supported-scope) owns scope
and migration order; this decision does not change pending search deployment
or physical-device acceptance.

The [portal-scope browser regression](../tests/portal-scope.mjs) checks supported
navigation, legacy redirects, and absence of Spin Cycle browser requests.
It passes in desktop Chromium and mobile-sized WebKit with controlled Found
Footy/btop transports, including retired API/module-load exclusion and active
route stream mount/exit cleanup. Type-checking, zero-warning App lint, and the
production asset build pass. These checks do not prove physical-phone or live
producer acceptance; no production deployment occurred.

Superseded deferred discoveries remain in the
[retired frontend backlog](./history/2026-10-21-retired-frontend-backlog.md),
not as scheduled modernization in the active TODO.

## 2026-10-21 — isolate route loading and capture layout at commit

Load Found Footy and vedanta-systems through separate lazy route modules.
Found Footy's provider and URL adapter stay with its browser; both btop
monitors stay with their route. Home and Workspace load neither surface nor
the project-description Markdown/diagram renderer. Keep the existing shell
and show a plain in-layout loading status while a route module arrives.

Move Found Footy's result-region geometry into `DynamicRegion`. Capture the
region's actual boundary and extent immediately before DOM mutation; replace
removed height locally and restore that boundary before paint. Use React's
[snapshot lifecycle](https://react.dev/reference/react/Component#getSnapshotBeforeUpdate)
in one small class because hooks have no equivalent pre-mutation lifecycle.
The shell supplies scrolling operations through `ScrollSurfaceContext`.

This supersedes click-time and request-time layout captures for Found Footy.
Each accepted commit owns its snapshot, so no second asynchronous transaction
identity or hold-until-date-settles timer is needed. Existing data generations
still reject stale requests. Scrolling during a pending response is preserved
at its latest position. Space belongs to the region, growth consumes it, and
scroll/resize releases it only when completely below the viewport.

Date labels must never temporarily show another date's fixtures to hold
height. Remove that placeholder behavior. Search loading/results and live
snapshot changes now use the same geometry contract as disclosure. Local
overflow-anchor exclusion replaces Found Footy's root-class mutation. Keep
the legacy hook for dormant Spin Cycle source only.

The guarantee is the results boundary, not arbitrary surviving rows or
intrinsic image/font resizing. The state owner must rerender the region with
its structural children. Document scrolling remains the only enabled profile;
contained desktop/standalone scrolling and physical-phone acceptance remain
open. No visual redesign, backend change, dependency change, or production
deployment is included. The [shell plan](./plans/frontend-shell.md#current-layout-stability-transaction)
owns this contract and [layout acceptance](../tests/layout-stability/README.md)
owns the browser scenarios.

Validation passes: type-check, scoped App/route/shared-layout lint, the existing
Found Footy consumer/BFF tests (optional external-NATS case skipped), legacy
spacer tests, and the production asset build. The
[portal checks](../tests/portal-scope.mjs) verify cold-route module isolation,
stream cleanup, redirects, and retained-share history in Chromium and
mobile-sized WebKit. The layout matrix passes in both engines for collapse,
repeated expansion, scroll/resize release, date replacement, snapshot shrink,
search replacement, and clean Home exit. Existing video-URL cases and targeted
stale-search cases also pass. Chromium uses native wheel input; mobile WebKit
uses `scrollBy`, which does not prove touch momentum or physical-phone behavior.

The main entry bundle measures 237.04 kB (75.63 kB gzip), compared with the
preceding scope slice's 961.40 kB (282.52 kB gzip). This is the entry JavaScript
file, not total route transfer size: project/diagram chunks now load on demand.
Existing large-chunk and stale browser-data build warnings remain.

## 2026-10-23 — preview contained scrolling without changing production

Keep the universal header in scrolling content. Give bottom navigation its
own row in a viewport-height grid so the native content scrollbar ends at the
navigation's top edge. Do not simulate a scrollbar or apply a visual redesign.

Enable this profile in dev for fine-pointer/hover sessions. Keep document
scrolling for ordinary touch sessions and production builds; explicit dev
query overrides permit comparison and physical-phone preview. Select once
per shell mount, not at a viewport-width breakpoint. The
[shell plan](./plans/frontend-shell.md#contained-application-profile) owns the
profile and history contract.

The shell supplies the active scroll owner to retained-space handling,
scroll-to-top, and diagnostics. Found Footy's existing commit-bound geometry
continues to preserve its result boundary. Native document history does not
restore a nested scroll surface, so contained cross-path Back/Forward uses a
bounded session-local offset map. Same-path date and video navigation remain
outside shell restoration. Restore against current extent, without inventing
old disclosure state or retrying against asynchronous content.

The [browser checks](../tests/layout-stability/README.md) cover both scroll
profiles, short routes, native desktop input, the navigation boundary, retained
space, and cross-path history. Type-check, scoped lint, and the production
asset build pass. Existing build warnings remain. This is dev acceptance, not
physical-iPhone acceptance or production deployment; mobile browser bars,
keyboard, momentum, rotation, and installed-app behavior remain device gates.

## 2026-10-23 — isolate the contained shell from document overscroll

Mobile preview feedback exposed a gap in the contained shell: its viewport
grid fit correctly, but the document and body still computed to vertical
`overflow: auto`, with no vertical overscroll boundary. Short-page geometry
checks could pass while the outer page remained eligible for edge gestures.

Let `AppShell` own a contained-only root class and remove it on unmount. Disable
outer overflow and vertical overscroll, and suppress vertical overscroll on the
native inner scroll surface. Do not intercept touch events or hide the real
content scrollbar. Keep document mode and production profile selection unchanged.
The [shell contract](./plans/frontend-shell.md#contained-application-profile)
owns the details. Regression assertions check computed ownership as well as
geometry; physical iOS bounce/indicator acceptance remains unverified.

The root-ownership regression failed on mobile-sized WebKit before the change
and passes afterward. The full shell smoke and contained layout matrices,
type-check, scoped lint, asset build, and documentation link checks pass.
Nothing was deployed to production.

## 2026-10-23 — compare a document-native scrollbar library in dev

The contained mobile preview removed duplicate overscroll indicators, but
physical feedback then reported loss of browser-toolbar collapse and native
pull-to-refresh. Do not assume those browser behaviors are proven by headless
geometry tests or solve them by inventing touch gestures.

Evaluate [OverlayScrollbars](https://kingsora.github.io/OverlayScrollbars/)
in document/body mode under `?scrollProfile=overlay`. This intentionally tests
a library-owned scrollbar UI while leaving document scrolling intact. It
supersedes the earlier prohibition on any scrollbar replacement for this
explicit experiment only. It does not adopt a custom scrolling engine or
promote contained scrolling to phones. The library is a pinned dev dependency;
both its JavaScript and CSS load behind a dev-only dynamic import.

Keep the body-mode cancellation safeguard and verify the instance's actual
scroll owner. Cancellation or import failure leaves native document scrolling.
The [shell comparison contract](./plans/frontend-shell.md#document-scrollbar-comparison)
owns the independent track placement, short-page overflow policy, passive rail
wheel integration, cleanup, and physical-device acceptance requirements.

The complete shell matrix and overlay layout matrix pass in Chromium and
mobile-sized WebKit, including native desktop wheel/keyboard/thumb dragging,
short-page indicator hiding, above-nav rail geometry, and retained-space
transactions. Native iPhone toolbar, refresh, zoom, and keyboard acceptance
remain open. Default profiles and production are unchanged.

Local/shared video-URL regressions also pass in both engines. Type-check,
scoped lint, and asset build pass; built JavaScript/CSS contains no
OverlayScrollbars module or stylesheet. Existing runtime engine-version and
build-data/chunk warnings remain outside this preview's scope.


## 2026-10-24 — Legal Tender investigator uses the existing development portal

The user selected this portal for Legal Tender's user-facing workflow. Add a
lazy, development-only Workspace route at `/workspace/legal-tender` and a narrow
same-origin HTTP adapter at `/api/legal-tender`. Legal Tender retains all source,
financial and identity meaning; the portal preserves exact JSON bytes in transit
and exact numeric lexemes in browser display. No direct database integration or
new event subscription is selected.

The [integration contract](./legal-tender.md) owns the route, read limits and
activation blocker. This implements a neutral investigator within the current
shell; it does not resume the paused visual redesign. Production disables both
the route and adapter. Source checks pass; retained-data browser acceptance and
private release remain separate work.


## 2026-10-24: use the existing development route as Legal Tender's debug preview

The user wants to inspect the working investigator before public-product
acceptance. Reuse `/workspace/legal-tender` in the existing dev portal, labelled
private debug preview. Its private reader serves selected immutable copies;
no second UI container, hostname or public deployment is needed. Native selects
keep browser interaction and use a dark color scheme. The
[integration checkpoint](./legal-tender.md#private-preview-checkpoint--2026-10-24)
records browser acceptance and remaining release limits.


## 2026-10-24 — withdraw Legal Tender portal integration

Vedanta selected a standalone Legal Tender development viewer in its owning
repository and assigned product-interface design to the dedicated frontend
agent. This supersedes both earlier 2026-10-24 decisions to put the investigator
and debug preview in this portal.

Remove the development route, navigation, lazy import, Express adapter mount,
Compose URL and integration-only source/test files. Preserve the dated browser
checkpoint as historical evidence. No production declaration or service is
changed, and the Legal Tender reader remains owned by its backend workstream.
A future product integration requires the frontend agent's scope and transport
decision with Vedanta. The [frontend handoff](./legal-tender.md) owns this boundary.

## 2026-10-27 — render producer-owned dismissal subtype

Consume optional `presentation.dismissal_type` without deriving football
meaning in the browser. Only a red-card event with exact `second_yellow` gets
stacked yellow/red cards; every other red-card subtype uses one red card.
Keep the producer label for visible text and accessibility. Preserve unknown
values through transport so future producer additions degrade to one red card.

The BFF already forwards the complete presentation object. This needs an
optional type declaration and regressions, not a new adapter or message route.
The [live-data contract](./found-footy-live-data.md#fixture-contract) owns the
behavior. Release the scoped frontend on the existing production baseline;
unfinished development shell work is not part of this change.

## 2026-11-17 — preserve missing precision and bound the player viewport

Accept nullable event minutes and named actors without numeric IDs, retaining
strict team/fixture identity. Preserve producer period/state, omit unknown clock
text, and ignore confirmation counters in the clean model; retain the producer's
counter only as a wire extra for old tabs during consumer rollout. Replace
retained targets in place without sorting; removed targets get a separate
historical section rather than an invented timeline position. The
[live-data contract](./found-footy-live-data.md#fixture-contract) owns the details.

Give the player one CSS viewport budget for metadata and uncropped media;
rotation changes geometry, not playback or navigation. Native fullscreen stays
browser-owned. The [media contract](./found-footy-media.md#viewport-bounded-player-sourcedev)
owns layout and acceptance. Both changes are source/dev only pending rollout.
