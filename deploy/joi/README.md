# Isolated portal release

The December 29 candidate pairs the [portal services](./compose.yaml)
with the Found Footy test deployment. It has no access to production
data, external networks, host ports or the live tunnel. Use an explicit
project name, a new internal bridge for each network and
`--env-file /dev/null`. Control owns ingress, host settings, promotion
and rollback. This file alone cannot replace the public deployment.

| Network | Portal member | Interface |
|---|---|---|
| `ingress` | frontend | Public Caddy candidate reaches nginx at `vedanta-systems:3000`. |
| `portal` | frontend and api | Only the internal alias `vedanta-systems-prod-api:3001` is fixed by the nginx image. |
| `footy` | api | Go reads at `found-footy-api:8081`, presigned redirects to `garage:3900`, event subscription through `nats:4222`. |

The static build uses `/api/found-footy` on the current origin. Keep
`/api/health` internal. Only the application health checks and test
clients need it. The browser calls the same-origin contribution route.
The [calendar route](../../docs/architecture.md#portal-owned-external-data--github-contributions)
returns an empty result when no cache or credential exists. The graph
stays hidden. Control supplies a writable, per-instance cache directory
and optionally a read-only token file and API outbound network.
Mount the directory so that a same-directory rename survives replacement.
The frontend receives neither mount. Keep both out of release archives.
Project README links still depend on external access from the browser.

## Release and recovery

The production base `125e641` includes the private monitor guard.
The candidate removed the two retired integrations in `9cdaa62` and
`b288cee`. The frontend remains at `a5adbb8` with the resilient calendar.
The API at `f5c46dd` uses the [local Found Footy subjects](../../docs/found-footy-live-data.md#message-routing).
Switch or roll back the API, broker policy and producer together.
No working copy from the exploration branch enters either image.
The [declaration](./compose.yaml) records both exact image IDs.
Retain those images as private archives and verify their IDs after load.

To reproduce the application files on Linux x86-64, run
`bash deploy/joi/rebuild.sh /absolute/path/to/new-directory`. The
[offline recipe](./rebuild.sh) checks the local Node, nginx and previous
API images, verifies the lockfile against that API's dependency tree,
and compiles a clean source archive. It creates two untagged local
images and checks the built web files, nginx configuration, API sources
and package manifests. Image metadata can differ on rebuild. Keep the
selected pair unchanged until a separate release passes acceptance.
The current compiler uses Node 18. Several frontend packages declare
newer Node requirements. Qualify a runtime upgrade separately.

## Isolated acceptance

Use a disposable PostgreSQL, Go read API, Garage and NATS fixture with
the Rehearsal Cup match. Run the [direct API check](../../tests/check-joi-api.mjs)
in the trial API with inert values for both retired database URIs and
`BTOP_NODES`. Use `node --input-type=module -` with the script on stdin.
Verify only the expected projects appear and all retired routes return 404.

Run the [browser check](../../tests/check-joi-portal.mjs) on the ingress
bridge using the existing browser test image with a 1 GiB cap, two CPUs,
256 MiB shared memory, a 384 MiB Node heap and writable temporary directories
only. The test uses real fixture reads and a native event stream. On a
bridge without a default route, WebKit reports the device offline. The
test supplies the connectivity hint and observes actual SSE messages.
Both engines must hide the graph on a real empty response. Only the two
subsequent calendar replies are simulated, to check recovery and retention.
Football data and the event stream use the live fixture.

Run `node --import tsx --test src/server/routes/github.test.ts` in the
project test environment to verify concurrent requests, stale reads,
bounded retries, persistence, bad credentials and write failures.

On December 29, desktop Chromium and mobile-sized WebKit opened Workspace,
the project and the match without legacy requests. Both received the
connected and healthy messages. Both denied retired APIs, public card
renderer access, refresh, photos and PDF paths. Direct Express checks
also passed with the old configuration keys present. These checks cover
the portal origin. Verify Caddy, public access, event delivery and media
through Control before switching traffic.
