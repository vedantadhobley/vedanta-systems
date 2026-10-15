# FF-085/FF-086 event-update cutover — 2026-09-08

Historical release evidence preserved from the live-data contract. This is a
record of the September 8 inspection, not a claim about the currently deployed
image or newly completed natural-delivery validation. See the
[release index](./README.md) and [current live-data contract](../../docs/found-footy-live-data.md).

**Release state (2026-09-08):** FF-085/FF-086 is **deployed, validating**.
The coordinated rollout used consumer `ca1f8e5`, Found Footy `3723ce2`
(includes producer `dbc2a76`), and shared schemas `fcfb28f`. Only `event.update`
is routed; there is no dual-subject listener. Deployment and connection checks passed, while
natural event-to-React acceptance remains open. See
[post-rollout verification](../../docs/found-footy-live-data.md#post-rollout-verification) and
[the coordinated release gate](../../docs/found-footy-live-data.md#coordinated-release-gate).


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
