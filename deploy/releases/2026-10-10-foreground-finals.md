# Found Footy foreground recovery and finals rollout — 2026-10-10

## Release

Frontend `dd2775b7f5479fd1e5b6ab98faff4895c72d5582` started at
23:46:43 UTC.

- Image: `sha256:3e3b0054afd97dbe4751bf8e75f31bd5820840a87a007f594b28c0df7b7ece29`.
- Tags: `vedanta-systems-prod-frontend:latest` and
  `vedanta-systems-frontend:dd2775b`.
- OCI revision label: `dd2775b7f5479fd1e5b6ab98faff4895c72d5582`.
- Public assets: `index-CCXRCPZ0.js` and `index-DCKSJ0LB.css`.
- API remains on `sha256:fa2a2625154f1f2c185f0546f48510668a627e49bd31f5fbe71fb2ed3ad42030`;
  its container identity and October 3 start time are unchanged.

**Status:** deployed and public browser-verified. Physical installed-app
acceptance remains separate.

## Behavior and ownership

Window focus requests an authoritative snapshot even if visibility did not
change and SSE appears healthy. It does not restart a healthy stream.
Document freeze suspends work; resume replaces SSE and directly requests a
snapshot without waiting for a connection marker or match update. A later
marker still reconciles after stream registration to close the delivery gap.
Existing coalescing, hidden/offline gates, retry, abort/generation protection,
live-message replay, and route-exit disposal remain.

This complements [FF-105](./2026-10-09-calendar-retry.md): that release retries
a requested snapshot that fails; this release covers returns that previously
did not request one. Neither reloads the page or changes the selected date.

Any displayed fixture with `league.round_kind: final` locks its selected-date
competition section open, including a same-day third-place match. Individual
fixture/event disclosure remains manual. A final on another date does not
lock the current group.

Found Footy owns football meaning and supplies the final classification.
React owns disclosure policy and browser lifecycle recovery. No new backend
UI-policy field, provider-code interpretation, score reconstruction, or
connection framework was added. See the
[live-data contract](../../docs/found-footy-live-data.md).

## Build and deployment

Type-checking, focused consumer tests, the complete source/dev
Chromium/mobile-WebKit suite, and the production Docker TypeScript/Vite build
passed before replacement. The optional external-NATS test remained skipped
because `NATS_TEST_URL` was unset. Existing lint and bundle/dependency warnings
remain outside this release.

The temporary builder had a 4 GiB/two-CPU cap and the existing 1536 MiB Node
build heap. It was removed after the explicit build-success marker. The clean
source commit was labeled and tagged; isolated nginx validation passed before
recreating only `frontend` with `--no-deps --no-build`. Live nginx validation
also passed.

The API, Found Footy services, NATS, telemetry relays, ingress, and databases
were not restarted. Standing-service identities were unchanged except the
frontend. Found Footy independently started disposable discovery browsers
during the observation window. No migration, manual data repair, remote-node
action, or upstream push occurred.

## Verification

Before replacement, public routes, API health, the clean presentation
contract, SSE connection/health, both synchronized btop feeds, an iMessage
playable-share card, and a two-byte video range passed.

Post-deployment public routes serve the exact new bundle. Assets, API health,
the clean presentation contract, SSE connection/health, synchronized luv/joi
btop feeds, a playable iMessage card, and a two-byte MP4 range passed.

Real-SSE/REST recovery also passed against the exact deployed bundle in desktop
Chromium and mobile-sized WebKit. Browser-local failures kept recovery pending
through a real heartbeat; the next successful REST read stopped retries without
restarting healthy SSE or changing the selected historical date.

The public suite passed lifecycle, finals, and calendar cases in both engines
and every Chromium recovery case. Two recovery-harness startup races required
correction: an element-focus baseline included late initial page-load recovery;
then a WebKit setup advanced the clock before React registered its initial
snapshot timer, producing no request. The harness now waits for native initial
`pageshow` and provider stream registration before advancing the clock, and
records lifecycle signals on failure. No production runtime change was made
for either harness correction. Every recovery case then passed in separate
desktop-Chromium and mobile-WebKit runs, with explicit
`FOUND_FOOTY_CHROMIUM_RECOVERY_ACCEPTANCE_PASS` and
`FOUND_FOOTY_WEBKIT_RECOVERY_ACCEPTANCE_PASS` markers. Together these runs
complete the public lifecycle/finals/calendar/recovery matrix. The
complete-suite run stopped on the setup failure; the corrected recovery matrix
was then verified separately. JavaScript syntax, diff whitespace, and release
documentation links also pass.

Engine tests use synthetic lifecycle events; they do not prove which events a
physical installed iPhone app emits. The
[acceptance runbook](../../tests/found-footy-connectivity/README.md) owns the
commands.

Existing tabs need one reload to load this JavaScript. Reconnecting SSE updates
data but cannot replace a running bundle. Then verify app-switch and sleep
recovery on the physical iPhone without reloading.

## Rollback

The exact preceding frontend is retained as
`vedanta-systems-frontend:pre-foreground-finals-20261010`, image
`sha256:9b01e96695cf816137612fc1e2a170eee0763e589f7c238f78f7dcac808940b5`.

If rollback is authorized, retag that image as
`vedanta-systems-prod-frontend:latest`, recreate only `frontend` with
`--no-deps --no-build`, and repeat public health, assets, SSE, cards, media
range, and browser checks. The API and producer require no rollback.
