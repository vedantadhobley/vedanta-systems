# Found Footy calendar and snapshot-retry rollout — 2026-10-09

## Release

Frontend `c2807d559756a0398bbcb0c3cb5a9dd011dd056a` started at
16:13:37 UTC. It includes calendar correction `7b49672` and FF-105 snapshot
retry `c2807d5`.

- Image: `sha256:9b01e96695cf816137612fc1e2a170eee0763e589f7c238f78f7dcac808940b5`.
- Tags: `vedanta-systems-prod-frontend:latest` and
  `vedanta-systems-frontend:c2807d5`.
- OCI revision label: `c2807d559756a0398bbcb0c3cb5a9dd011dd056a`.
- Public assets: `index-D1M6xT7e.js` and `index-DCKSJ0LB.css`.
- API remains on `sha256:fa2a2625154f1f2c185f0546f48510668a627e49bd31f5fbe71fb2ed3ad42030`;
  its container identity and October 3 start time are unchanged.

**Status:** deployed and browser-verified. Physical-device acceptance remains
separate.

## Behavior

Midnight and wake refresh reactive today, its marker, and fixture data without
changing the selected date or closing disclosures. A fresh ordinary-route load
selects today; explicit historical and shared routes preserve their context.

A failed full-window snapshot now leaves recovery pending, even with healthy
SSE heartbeats. Single-flight retries use 1/2/4/8/16/30-second delays, capped at
30 seconds until a valid latest-generation snapshot succeeds. Suspension
cancels work without dropping the obligation; resume recovers promptly, and
route exit cancels timers and invalidates late reads. Successful recovery stops
retries. This is not steady polling or a page reload.

The [live-data contract](../../docs/found-footy-live-data.md) owns these rules.
The updated-clip visual preview remains development-only; this release does
not enable replacement notifications in production.

## Build and deployment

TypeScript, 40 focused consumer tests, changed-source lint, and the production
TypeScript/Vite image build passed. One opt-in external-NATS integration test
was skipped because `NATS_TEST_URL` was unset. Changed-source lint retained
one existing React fast-refresh warning; existing engine/dependency and bundle
size warnings remain outside this release.

The temporary builder used a 4 GiB/two-CPU cap and the existing 1536 MiB Node
build heap. It was removed after the explicit build-success marker. The exact
revision was labeled and tagged before deployment. Isolated nginx validation
passed before replacing the public frontend.

Only `frontend` was recreated:

```sh
docker compose -f docker-compose.yml up -d --no-deps --no-build frontend
```

The API, Found Footy services, NATS, telemetry relays, ingress, and databases
were not restarted. No migration, manual data repair, remote-node action, or
upstream push occurred.

## Verification

Public home, workspace, Found Footy, and btop-page routes serve the new bundle.
JavaScript/CSS assets, portal and Found Footy health, the authoritative fixture
shape, and both online/synchronized btop health checks passed. nginx syntax
passed after deployment. Running-service identity comparison found only the
frontend changed.

The complete desktop-Chromium/mobile-WebKit suite passed against the deployed
public bundle. It covers midnight without match messages, preserved date and
disclosures, today markers, carryover, shared-target/history behavior,
sleep/wake, failed initial/recovery snapshots, exact capped backoff,
hidden/offline suspension, supersession, timeout, message replay, and route
exit. Initial lifecycle cases use real public SSE; calendar/retry cases control
browser clock, REST responses, and SSE delivery.

The separate real-SSE/REST recovery check passed in both engines against the
exact deployed JavaScript bundle. Five browser-local HTTP 502 responses kept
recovery pending across a real BFF heartbeat. The next real REST read succeeded
without reloading the page or restarting healthy SSE; retries stopped and the
selected historical date stayed selected. Failures were injected only after
wake, in the disposable browser. No server error or outage was induced.
The [acceptance runbook](../../tests/found-footy-connectivity/README.md) owns
both checks. Public SSE independently returned its connection marker and healthy
upstream state. An available retained-share card and two-byte MP4 range also
passed through the replaced frontend.

The first live-check attempt recovered correctly but failed a test assumption
of exactly two lifetime SSE connections. Native initial `pageshow` can replace
a startup connection. The corrected check measures stream stability from the
failed wake read and arms failures only after initial loading. No frontend
runtime correction was required during deployment.

Physical iPhone acceptance remains separate from mobile-sized WebKit.
Existing tabs need one reload to obtain the new JavaScript; reconnect alone
does not upgrade a running client.

## Rollback

The exact preceding frontend is retained as
`vedanta-systems-frontend:pre-calendar-retry-20261009`, image
`sha256:0df37f2c72e9e537278707e94de1a3be99828c19a6a8f343a3499a3be70ef776`.

If rollback is authorized, retag that image as
`vedanta-systems-prod-frontend:latest`, recreate only `frontend` with
`--no-deps --no-build`, and repeat public health, asset, SSE, and browser
checks. The API and producer require no rollback for this frontend-only change.
